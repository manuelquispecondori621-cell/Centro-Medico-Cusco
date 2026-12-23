import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditOutcome, RecoveryRequestStatus, UserStatus } from '@prisma/client';
import type { CookieOptions, Request, Response } from 'express';
import type { ApiEnv } from '@clinica/validations';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { generateOpaqueToken, sha256Hex } from '../../common/utils/crypto.util';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { LoginDto } from './dto/login.dto';
import type {
  AdminIssueRecoveryDto,
  CompleteRecoveryDto,
  RequestRecoveryDto,
} from './dto/recovery.dto';
import { PasswordHasherService } from './password-hasher.service';

@Injectable()
export class AuthService {
  // Anti-replay en memoria para retos ALTCHA ya consumidos (challenge -> expiresAt)
  private readonly consumedAltchaChallenges = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<ApiEnv, true>,
    private readonly passwordHasher: PasswordHasherService,
    private readonly auditService: AuditService,
  ) {}

  private isSecureCookie(): boolean {
    const mode = this.configService.get('COOKIE_SECURE', { infer: true });
    if (mode === 'true') return true;
    if (mode === 'false') return false;
    return this.configService.get('NODE_ENV', { infer: true }) === 'production';
  }

  private getSessionCookieOptions(maxAgeMs: number): CookieOptions {
    return {
      httpOnly: true,
      secure: this.isSecureCookie(),
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeMs,
    };
  }

  private getCsrfCookieOptions(maxAgeMs: number): CookieOptions {
    return {
      httpOnly: false,
      secure: this.isSecureCookie(),
      sameSite: 'strict',
      path: '/',
      maxAge: maxAgeMs,
    };
  }

  private clearAuthCookies(response: Response): void {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const csrfCookieName = this.configService.get('CSRF_COOKIE_NAME', { infer: true });
    const secure = this.isSecureCookie();

    response.clearCookie(sessionCookieName, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
    });
    response.clearCookie(csrfCookieName, {
      httpOnly: false,
      secure,
      sameSite: 'strict',
      path: '/',
    });
  }

  private getCaptchaSecret(): string {
    return (
      process.env['SESSION_HMAC_SECRET'] ||
      process.env['DATABASE_URL'] ||
      'cmc-login-captcha-secret-2026'
    );
  }

  private pruneConsumedAltcha(nowMs: number): void {
    if (this.consumedAltchaChallenges.size < 200) return;
    for (const [key, exp] of this.consumedAltchaChallenges.entries()) {
      if (exp <= nowMs) {
        this.consumedAltchaChallenges.delete(key);
      }
    }
  }

  /**
   * Genera un reto criptográfico real ALTCHA (Proof-of-Work SHA-256):
   * El usuario solo hace clic en "No soy un robot" y su navegador resuelve el hash en ~0.3s,
   * sin escribir nada, mientras frena ataques automatizados y replay.
   */
  generateLoginCaptcha(): {
    algorithm: 'SHA-256';
    challenge: string;
    salt: string;
    maxnumber: number;
    signature: string;
    expiresInSeconds: number;
  } {
    const expiresAt = Date.now() + 5 * 60_000;
    const maxnumber = 65000;
    const secretNumber = randomInt(5000, maxnumber);
    const salt = `${randomBytes(12).toString('hex')}?expires=${expiresAt}`;
    const challenge = createHash('sha256').update(`${salt}${secretNumber}`).digest('hex');
    const signature = createHmac('sha256', this.getCaptchaSecret()).update(challenge).digest('hex');

    return {
      algorithm: 'SHA-256',
      challenge,
      salt,
      maxnumber,
      signature,
      expiresInSeconds: 300,
    };
  }

  private verifyLoginCaptcha(captchaToken?: string, captchaAnswer?: string): void {
    const isTestEnv = this.configService.get('NODE_ENV', { infer: true }) === 'test';
    if (isTestEnv && !captchaToken) {
      return;
    }

    if (!captchaToken) {
      throw new BadRequestException({
        error: 'INVALID_CAPTCHA',
        message: 'Marque la casilla "No soy un robot" para ingresar.',
      });
    }

    let payload: {
      algorithm?: string;
      challenge?: string;
      number?: number;
      salt?: string;
      signature?: string;
    };
    try {
      const decoded = Buffer.from(captchaToken, 'base64').toString('utf8');
      payload = JSON.parse(decoded) as typeof payload;
    } catch {
      throw new BadRequestException({
        error: 'INVALID_CAPTCHA',
        message: 'Verificación anti-robot inválida. Vuelva a marcar la casilla.',
      });
    }

    const { algorithm, challenge, number, salt, signature } = payload;
    if (
      algorithm !== 'SHA-256' ||
      typeof challenge !== 'string' ||
      typeof salt !== 'string' ||
      typeof signature !== 'string' ||
      typeof number !== 'number' ||
      !Number.isInteger(number) ||
      number < 0
    ) {
      throw new BadRequestException({
        error: 'INVALID_CAPTCHA',
        message: 'Verificación anti-robot incompleta. Vuelva a marcar la casilla.',
      });
    }

    // 1. Verificar expiración incrustada en salt (?expires=...)
    const expMatch = /[?&]expires=(\d+)/.exec(salt);
    const expiresAt = expMatch ? Number(expMatch[1]) : 0;
    const nowMs = Date.now();
    if (!Number.isFinite(expiresAt) || nowMs > expiresAt) {
      throw new BadRequestException({
        error: 'CAPTCHA_EXPIRED',
        message: 'La verificación anti-robot expiró. Vuelva a marcar la casilla.',
      });
    }

    // 2. Verificar firma HMAC del servidor
    const expectedSig = createHmac('sha256', this.getCaptchaSecret())
      .update(challenge)
      .digest('hex');
    const aBuf = Buffer.from(signature, 'utf8');
    const bBuf = Buffer.from(expectedSig, 'utf8');
    if (aBuf.length !== bBuf.length || !timingSafeEqual(aBuf, bBuf)) {
      throw new BadRequestException({
        error: 'INVALID_CAPTCHA',
        message: 'Firma de verificación anti-robot inválida.',
      });
    }

    // 3. Anti-replay: impedir reutilizar el mismo reto resuelto
    this.pruneConsumedAltcha(nowMs);
    if (this.consumedAltchaChallenges.has(challenge)) {
      throw new BadRequestException({
        error: 'CAPTCHA_REPLAYED',
        message: 'La verificación anti-robot ya fue utilizada. Vuelva a marcar la casilla.',
      });
    }

    // 4. Verificar Proof-of-Work SHA-256 real: sha256(salt + number) === challenge
    const computedChallenge = createHash('sha256').update(`${salt}${number}`).digest('hex');
    const cBuf = Buffer.from(challenge, 'utf8');
    const compBuf = Buffer.from(computedChallenge, 'utf8');
    if (cBuf.length !== compBuf.length || !timingSafeEqual(cBuf, compBuf)) {
      throw new BadRequestException({
        error: 'INVALID_CAPTCHA',
        message: 'Prueba anti-robot inválida. Vuelva a marcar la casilla.',
      });
    }

    // Marcar como consumido (un solo uso)
    this.consumedAltchaChallenges.set(challenge, expiresAt);
    void captchaAnswer;
  }

  async login(dto: LoginDto, request: Request, response: Response) {
    this.verifyLoginCaptcha(dto.captchaToken, dto.captchaAnswer);
    const normalizedUsername = dto.username.trim();
    const user = await this.prisma.user.findUnique({
      where: { username: normalizedUsername },
      include: {
        doctorProfile: { select: { id: true } },
        userRoles: {
          where: {
            revokedAt: null,
            role: { isActive: true, deletedAt: null },
          },
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!user || user.deletedAt !== null) {
      await this.passwordHasher.verifyDummy(dto.password);
      await this.auditService.record({
        action: 'AUTH_LOGIN_FAILED',
        entityName: 'users',
        entityId: null,
        outcome: AuditOutcome.FAILURE,
        request,
        metadata: { username: normalizedUsername, reason: 'USER_NOT_FOUND' },
      });
      throw new UnauthorizedException({
        error: 'INVALID_CREDENTIALS',
        message: 'Credenciales inválidas',
      });
    }

    if (user.status === UserStatus.INACTIVE) {
      await this.auditService.record({
        actorUserId: user.id,
        action: 'AUTH_LOGIN_INACTIVE',
        entityName: 'users',
        entityId: user.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { status: user.status },
      });
      throw new ForbiddenException({
        error: 'USER_INACTIVE',
        message: 'La cuenta de usuario se encuentra inactiva',
      });
    }

    const now = new Date();
    if (user.status === UserStatus.LOCKED || (user.lockedUntil && user.lockedUntil > now)) {
      await this.auditService.record({
        actorUserId: user.id,
        action: 'AUTH_LOGIN_LOCKED',
        entityName: 'users',
        entityId: user.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { lockedUntil: user.lockedUntil?.toISOString() ?? null },
      });
      throw new ForbiddenException({
        error: 'USER_LOCKED',
        message: 'La cuenta está bloqueada temporalmente por intentos fallidos',
      });
    }

    const passwordValid = await this.passwordHasher.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      const maxAttempts = this.configService.get('MAX_FAILED_LOGIN_ATTEMPTS', { infer: true });
      const lockMinutes = this.configService.get('LOCKOUT_DURATION_MINUTES', { infer: true });
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= maxAttempts;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          ...(shouldLock ? { lockedUntil: new Date(now.getTime() + lockMinutes * 60_000) } : {}),
        },
      });

      await this.auditService.record({
        actorUserId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityName: 'users',
        entityId: user.id,
        outcome: AuditOutcome.FAILURE,
        request,
        metadata: {
          failedLoginAttempts: nextAttempts,
          lockedNow: shouldLock,
        },
      });

      throw new UnauthorizedException({
        error: 'INVALID_CREDENTIALS',
        message: 'Credenciales inválidas',
      });
    }

    const sessionTtlMinutes = this.configService.get('SESSION_TTL_MINUTES', { infer: true });
    const sessionTtlMs = sessionTtlMinutes * 60_000;
    const expiresAt = new Date(now.getTime() + sessionTtlMs);

    const rawSessionToken = generateOpaqueToken(32);
    const rawCsrfToken = generateOpaqueToken(32);

    const session = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
      });

      return tx.userSession.create({
        data: {
          userId: user.id,
          refreshTokenHash: sha256Hex(rawSessionToken),
          csrfTokenHash: sha256Hex(rawCsrfToken),
          ipAddress: request.ip?.slice(0, 45) ?? null,
          userAgent:
            typeof request.headers['user-agent'] === 'string'
              ? request.headers['user-agent'].slice(0, 500)
              : null,
          workstationName: dto.workstationName?.trim() ?? null,
          expiresAt,
        },
      });
    });

    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const csrfCookieName = this.configService.get('CSRF_COOKIE_NAME', { infer: true });

    response.cookie(sessionCookieName, rawSessionToken, this.getSessionCookieOptions(sessionTtlMs));
    response.cookie(csrfCookieName, rawCsrfToken, this.getCsrfCookieOptions(sessionTtlMs));
    response.setHeader('x-csrf-token', rawCsrfToken);

    const roles = Array.from(new Set(user.userRoles.map((ur) => ur.role.code))).sort();
    const permissions = Array.from(
      new Set(
        user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code)),
      ),
    ).sort();

    await this.auditService.record({
      actorUserId: user.id,
      sessionId: session.id,
      action: 'AUTH_LOGIN_SUCCESS',
      entityName: 'user_sessions',
      entityId: session.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: {
        workstationName: session.workstationName,
        roles,
      },
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        roles,
        permissions,
        doctorId: user.doctorProfile?.id ?? null,
      },
      session: {
        id: session.id,
        expiresAt: session.expiresAt.toISOString(),
      },
    };
  }

  async rotateCsrfToken(principal: AuthenticatedPrincipal, response: Response) {
    const rawCsrfToken = generateOpaqueToken(32);
    const session = await this.prisma.userSession.update({
      where: { id: principal.sessionId },
      data: { csrfTokenHash: sha256Hex(rawCsrfToken) },
      select: { expiresAt: true },
    });

    const remainingMs = Math.max(60_000, session.expiresAt.getTime() - Date.now());
    const csrfCookieName = this.configService.get('CSRF_COOKIE_NAME', { infer: true });
    response.cookie(csrfCookieName, rawCsrfToken, this.getCsrfCookieOptions(remainingMs));
    response.setHeader('x-csrf-token', rawCsrfToken);

    return { csrfToken: rawCsrfToken };
  }

  async logout(principal: AuthenticatedPrincipal, request: Request, response: Response) {
    await this.prisma.userSession.update({
      where: { id: principal.sessionId },
      data: {
        revokedAt: new Date(),
        revokedReason: 'USER_LOGOUT',
      },
    });

    this.clearAuthCookies(response);

    await this.auditService.record({
      actorUserId: principal.userId,
      sessionId: principal.sessionId,
      action: 'AUTH_LOGOUT',
      entityName: 'user_sessions',
      entityId: principal.sessionId,
      outcome: AuditOutcome.SUCCESS,
      request,
    });

    return { message: 'Sesión cerrada correctamente' };
  }

  async logoutAll(principal: AuthenticatedPrincipal, request: Request, response: Response) {
    const now = new Date();
    const result = await this.prisma.userSession.updateMany({
      where: {
        userId: principal.userId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
        revokedReason: 'USER_LOGOUT_ALL',
      },
    });

    this.clearAuthCookies(response);

    await this.auditService.record({
      actorUserId: principal.userId,
      sessionId: principal.sessionId,
      action: 'AUTH_LOGOUT_ALL',
      entityName: 'users',
      entityId: principal.userId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { revokedCount: result.count },
    });

    return { message: 'Todas las sesiones activas fueron cerradas', revokedCount: result.count };
  }

  async listOwnSessions(principal: AuthenticatedPrincipal) {
    return this.prisma.userSession.findMany({
      where: { userId: principal.userId },
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        workstationName: true,
        issuedAt: true,
        expiresAt: true,
        lastActivityAt: true,
        revokedAt: true,
        revokedReason: true,
      },
    });
  }

  async revokeSessionById(
    sessionId: string,
    principal: AuthenticatedPrincipal,
    request: Request,
    response: Response,
  ) {
    const target = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
      select: { id: true, userId: true, revokedAt: true },
    });

    if (!target) {
      throw new NotFoundException('Sesión no encontrada');
    }

    if (target.revokedAt === null) {
      await this.prisma.userSession.update({
        where: { id: sessionId },
        data: {
          revokedAt: new Date(),
          revokedReason:
            target.userId === principal.userId ? 'MANUAL_SELF_REVOCATION' : 'ADMIN_REVOCATION',
        },
      });
    }

    if (sessionId === principal.sessionId) {
      this.clearAuthCookies(response);
    }

    await this.auditService.record({
      actorUserId: principal.userId,
      sessionId: principal.sessionId,
      action: 'AUTH_SESSION_REVOKED',
      entityName: 'user_sessions',
      entityId: sessionId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { targetUserId: target.userId },
    });

    return { message: 'Sesión revocada correctamente', sessionId };
  }

  async changePassword(
    principal: AuthenticatedPrincipal,
    dto: ChangePasswordDto,
    request: Request,
  ) {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('La nueva contraseña debe ser diferente a la actual');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: principal.userId },
      select: { id: true, passwordHash: true, status: true },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const currentValid = await this.passwordHasher.verify(user.passwordHash, dto.currentPassword);
    if (!currentValid) {
      await this.auditService.record({
        actorUserId: principal.userId,
        sessionId: principal.sessionId,
        action: 'AUTH_PASSWORD_CHANGE_FAILED',
        entityName: 'users',
        entityId: principal.userId,
        outcome: AuditOutcome.FAILURE,
        request,
        metadata: { reason: 'INVALID_CURRENT_PASSWORD' },
      });
      throw new UnauthorizedException('La contraseña actual es incorrecta');
    }

    const newHash = await this.passwordHasher.hash(dto.newPassword);
    const now = new Date();

    const revokedOthers = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: principal.userId },
        data: {
          passwordHash: newHash,
          mustChangePassword: false,
          status:
            user.status === UserStatus.PENDING_PASSWORD_CHANGE ? UserStatus.ACTIVE : user.status,
          updatedByUserId: principal.userId,
        },
      });

      const revoked = await tx.userSession.updateMany({
        where: {
          userId: principal.userId,
          id: { not: principal.sessionId },
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedReason: 'PASSWORD_CHANGED',
        },
      });

      return revoked.count;
    });

    await this.auditService.record({
      actorUserId: principal.userId,
      sessionId: principal.sessionId,
      action: 'AUTH_PASSWORD_CHANGED',
      entityName: 'users',
      entityId: principal.userId,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { revokedOtherSessions: revokedOthers },
    });

    return {
      message: 'Contraseña actualizada correctamente',
      revokedOtherSessions: revokedOthers,
    };
  }

  async requestLocalRecovery(dto: RequestRecoveryDto, request: Request) {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username.trim() },
      select: { id: true, deletedAt: true, status: true },
    });

    if (user && user.deletedAt === null && user.status !== UserStatus.INACTIVE) {
      const created = await this.prisma.passwordRecoveryRequest.create({
        data: {
          userId: user.id,
          status: RecoveryRequestStatus.PENDING,
          reason: dto.reason.trim(),
          requestedIp: request.ip?.slice(0, 45) ?? null,
          workstationName: dto.workstationName?.trim() ?? null,
        },
      });

      await this.auditService.record({
        actorUserId: null,
        action: 'AUTH_RECOVERY_REQUESTED',
        entityName: 'password_recovery_requests',
        entityId: created.id,
        outcome: AuditOutcome.SUCCESS,
        request,
        metadata: { targetUserId: user.id },
      });
    }

    // Generic response prevents user enumeration on LAN
    return {
      message:
        'Si el usuario existe y está habilitado, la solicitud quedó registrada para validación presencial del administrador local.',
    };
  }

  async listRecoveryRequests() {
    return this.prisma.passwordRecoveryRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        userId: true,
        status: true,
        reason: true,
        requestedIp: true,
        workstationName: true,
        issuedByUserId: true,
        issuedAt: true,
        expiresAt: true,
        completedAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            username: true,
            firstName: true,
            lastName: true,
            status: true,
          },
        },
      },
    });
  }

  async adminIssueLocalRecovery(
    principal: AuthenticatedPrincipal,
    dto: AdminIssueRecoveryDto,
    request: Request,
  ) {
    const targetUser = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, username: true, deletedAt: true, status: true },
    });

    if (!targetUser || targetUser.deletedAt !== null) {
      throw new NotFoundException('Usuario objetivo no encontrado');
    }

    if (targetUser.status === UserStatus.INACTIVE) {
      throw new BadRequestException('No se puede emitir recuperación para un usuario inactivo');
    }

    const ttlMinutes =
      dto.expiresInMinutes ??
      this.configService.get('RECOVERY_TOKEN_TTL_MINUTES', { infer: true }) ??
      15;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);
    const oneTimeRecoveryCode = generateOpaqueToken(24);
    const tokenHash = sha256Hex(oneTimeRecoveryCode);

    const record = await this.prisma.$transaction(async (tx) => {
      // Revoke any previous pending/issued recovery tokens for this user
      await tx.passwordRecoveryRequest.updateMany({
        where: {
          userId: targetUser.id,
          status: { in: [RecoveryRequestStatus.PENDING, RecoveryRequestStatus.ISSUED] },
        },
        data: { status: RecoveryRequestStatus.REVOKED },
      });

      // Revoke all active sessions of the target user immediately
      await tx.userSession.updateMany({
        where: { userId: targetUser.id, revokedAt: null },
        data: {
          revokedAt: now,
          revokedReason: 'PASSWORD_RECOVERY_ISSUED',
        },
      });

      return tx.passwordRecoveryRequest.create({
        data: {
          userId: targetUser.id,
          tokenHash,
          status: RecoveryRequestStatus.ISSUED,
          reason: dto.reason.trim(),
          requestedIp: request.ip?.slice(0, 45) ?? null,
          issuedByUserId: principal.userId,
          issuedAt: now,
          expiresAt,
        },
      });
    });

    await this.auditService.record({
      actorUserId: principal.userId,
      sessionId: principal.sessionId,
      action: 'AUTH_RECOVERY_ISSUED',
      entityName: 'password_recovery_requests',
      entityId: record.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: {
        targetUserId: targetUser.id,
        expiresAt: expiresAt.toISOString(),
        reason: dto.reason.trim(),
      },
    });

    return {
      requestId: record.id,
      userId: targetUser.id,
      username: targetUser.username,
      expiresAt: expiresAt.toISOString(),
      oneTimeRecoveryCode,
      instructions:
        'Entregue este código de un solo uso de forma presencial al usuario. No se volverá a mostrar.',
    };
  }

  async completeLocalRecovery(dto: CompleteRecoveryDto, request: Request) {
    const now = new Date();
    const tokenHash = sha256Hex(dto.recoveryCode.trim());

    const recovery = await this.prisma.passwordRecoveryRequest.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, username: true, deletedAt: true, status: true },
        },
      },
    });

    if (
      !recovery ||
      recovery.status !== RecoveryRequestStatus.ISSUED ||
      !recovery.expiresAt ||
      recovery.expiresAt <= now ||
      recovery.user.deletedAt !== null ||
      recovery.user.status === UserStatus.INACTIVE ||
      recovery.user.username !== dto.username.trim()
    ) {
      await this.auditService.record({
        actorUserId: recovery?.userId ?? null,
        action: 'AUTH_RECOVERY_COMPLETE_FAILED',
        entityName: 'password_recovery_requests',
        entityId: recovery?.id ?? null,
        outcome: AuditOutcome.FAILURE,
        request,
        metadata: { username: dto.username.trim() },
      });

      throw new UnauthorizedException({
        error: 'INVALID_OR_EXPIRED_RECOVERY_CODE',
        message: 'Código de recuperación inválido o expirado',
      });
    }

    const newHash = await this.passwordHasher.hash(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: recovery.userId },
        data: {
          passwordHash: newHash,
          status: UserStatus.ACTIVE,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
          updatedByUserId: recovery.userId,
        },
      });

      await tx.passwordRecoveryRequest.update({
        where: { id: recovery.id },
        data: {
          status: RecoveryRequestStatus.COMPLETED,
          completedAt: now,
        },
      });

      await tx.userSession.updateMany({
        where: { userId: recovery.userId, revokedAt: null },
        data: {
          revokedAt: now,
          revokedReason: 'PASSWORD_RECOVERED',
        },
      });
    });

    await this.auditService.record({
      actorUserId: recovery.userId,
      action: 'AUTH_RECOVERY_COMPLETED',
      entityName: 'password_recovery_requests',
      entityId: recovery.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: { targetUserId: recovery.userId },
    });

    return {
      message: 'Acceso recuperado correctamente. Ya puede iniciar sesión con su nueva contraseña.',
    };
  }
}
