import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuditOutcome, UserStatus } from '@prisma/client';
import type { Request } from 'express';
import type { ApiEnv } from '@clinica/validations';
import { PrismaService } from '../../../core/database/prisma.service';
import { AuditService } from '../../../modules/audit/audit.service';
import { sha256Hex } from '../../utils/crypto.util';
import type { AuthenticatedPrincipal } from '../authenticated-principal.interface';
import { ALLOW_PASSWORD_CHANGE_REQUIRED_KEY, IS_PUBLIC_KEY } from '../security.decorators';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<ApiEnv, true>,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const cookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const cookies = (request.cookies ?? {}) as Record<string, unknown>;
    const rawSessionToken = cookies[cookieName];

    if (typeof rawSessionToken !== 'string' || rawSessionToken.trim().length < 16) {
      throw new UnauthorizedException({
        error: 'AUTHENTICATION_REQUIRED',
        message: 'Se requiere una sesión autenticada válida',
      });
    }

    const tokenHash = sha256Hex(rawSessionToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: {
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
                      include: {
                        permission: { select: { code: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session || session.revokedAt !== null) {
      throw new UnauthorizedException({
        error: 'INVALID_OR_REVOKED_SESSION',
        message: 'La sesión no es válida o fue revocada',
      });
    }

    const now = new Date();
    if (session.expiresAt <= now) {
      await this.auditService.record({
        actorUserId: session.userId,
        sessionId: session.id,
        action: 'AUTH_SESSION_EXPIRED',
        entityName: 'user_sessions',
        entityId: session.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { expiresAt: session.expiresAt.toISOString() },
      });

      throw new UnauthorizedException({
        error: 'SESSION_EXPIRED',
        message: 'La sesión ha expirado; inicie sesión nuevamente',
      });
    }

    const user = session.user;
    if (user.deletedAt !== null || user.status === UserStatus.INACTIVE) {
      await this.auditService.record({
        actorUserId: user.id,
        sessionId: session.id,
        action: 'AUTH_USER_INACTIVE_DENIED',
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

    if (user.status === UserStatus.LOCKED || (user.lockedUntil && user.lockedUntil > now)) {
      await this.auditService.record({
        actorUserId: user.id,
        sessionId: session.id,
        action: 'AUTH_USER_LOCKED_DENIED',
        entityName: 'users',
        entityId: user.id,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: { lockedUntil: user.lockedUntil?.toISOString() ?? null },
      });

      throw new ForbiddenException({
        error: 'USER_LOCKED',
        message: 'La cuenta de usuario se encuentra bloqueada temporalmente',
      });
    }

    const allowPwdChangeRequired = this.reflector.getAllAndOverride<boolean>(
      ALLOW_PASSWORD_CHANGE_REQUIRED_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (user.mustChangePassword && !allowPwdChangeRequired) {
      throw new ForbiddenException({
        error: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Debe cambiar su contraseña antes de acceder a este recurso',
      });
    }

    const rolesSet = new Set<string>();
    const permissionsSet = new Set<string>();
    for (const userRole of user.userRoles) {
      rolesSet.add(userRole.role.code);
      for (const rp of userRole.role.rolePermissions) {
        permissionsSet.add(rp.permission.code);
      }
    }

    const principal: AuthenticatedPrincipal = {
      userId: user.id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      sessionId: session.id,
      csrfTokenHash: session.csrfTokenHash,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      roles: Array.from(rolesSet).sort(),
      permissions: Array.from(permissionsSet).sort(),
      doctorId: user.doctorProfile?.id ?? null,
    };

    request.user = principal;

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { lastActivityAt: now },
    });

    return true;
  }
}
