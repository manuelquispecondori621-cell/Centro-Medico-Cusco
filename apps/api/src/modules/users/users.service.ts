import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditOutcome, Prisma, UserStatus } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PasswordHasherService } from '../auth/password-hasher.service';
import type {
  AssignUserRolesDto,
  CreateUserDto,
  QueryUsersDto,
  UpdateUserDto,
  UpdateUserStatusDto,
} from './dto/users.dto';

const SAFE_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  firstName: true,
  lastName: true,
  secondLastName: true,
  phone: true,
  status: true,
  mustChangePassword: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  userRoles: {
    where: { revokedAt: null, role: { isActive: true, deletedAt: null } },
    select: {
      role: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly auditService: AuditService,
  ) {}

  async listUsers(query: QueryUsersDto) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.roleCode
        ? {
            userRoles: {
              some: {
                revokedAt: null,
                role: { code: query.roleCode, isActive: true, deletedAt: null },
              },
            },
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { username: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { firstName: { contains: query.q, mode: 'insensitive' } },
              { lastName: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: SAFE_USER_SELECT,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((u) => ({
        ...u,
        roles: u.userRoles.map((ur) => ur.role),
        userRoles: undefined,
      })),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async getUserById(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: SAFE_USER_SELECT,
    });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return {
      ...user,
      roles: user.userRoles.map((ur) => ur.role),
      userRoles: undefined,
    };
  }

  async createUser(dto: CreateUserDto, actor: AuthenticatedPrincipal, request: Request) {
    const username = dto.username.trim();
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Ya existe un usuario con ese nombre de usuario o correo');
    }

    const roleCodes = dto.roleCodes ?? [];
    const roles =
      roleCodes.length > 0
        ? await this.prisma.role.findMany({
            where: { code: { in: roleCodes }, isActive: true, deletedAt: null },
            select: { id: true, code: true },
          })
        : [];

    if (roles.length !== roleCodes.length) {
      throw new BadRequestException('Uno o más códigos de rol no existen o están inactivos');
    }

    const passwordHash = await this.passwordHasher.hash(dto.temporaryPassword);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          secondLastName: dto.secondLastName?.trim() ?? null,
          phone: dto.phone?.trim() ?? null,
          status: UserStatus.PENDING_PASSWORD_CHANGE,
          mustChangePassword: true,
          createdByUserId: actor.userId,
        },
        select: SAFE_USER_SELECT,
      });

      for (const role of roles) {
        await tx.userRole.create({
          data: {
            userId: user.id,
            roleId: role.id,
            assignedByUserId: actor.userId,
          },
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: SAFE_USER_SELECT,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'USER_CREATED',
      entityName: 'users',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        username: created.username,
        email: created.email,
        roles: roleCodes,
        status: created.status,
      },
    });

    return {
      ...created,
      roles: created.userRoles.map((ur) => ur.role),
      userRoles: undefined,
    };
  }

  async updateUser(
    id: string,
    dto: UpdateUserDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        secondLastName: true,
        phone: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
        ...(dto.secondLastName !== undefined ? { secondLastName: dto.secondLastName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        updatedByUserId: actor.userId,
      },
      select: SAFE_USER_SELECT,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'USER_UPDATED',
      entityName: 'users',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: existing,
      newValues: {
        email: updated.email,
        firstName: updated.firstName,
        lastName: updated.lastName,
        secondLastName: updated.secondLastName,
        phone: updated.phone,
      },
    });

    return {
      ...updated,
      roles: updated.userRoles.map((ur) => ur.role),
      userRoles: undefined,
    };
  }

  async updateUserStatus(
    id: string,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const now = new Date();
    const shouldRevokeSessions =
      dto.status === UserStatus.INACTIVE || dto.status === UserStatus.LOCKED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === UserStatus.ACTIVE
            ? { failedLoginAttempts: 0, lockedUntil: null }
            : {}),
          updatedByUserId: actor.userId,
        },
        select: SAFE_USER_SELECT,
      });

      if (shouldRevokeSessions) {
        await tx.userSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: {
            revokedAt: now,
            revokedReason: `USER_STATUS_${dto.status}`,
          },
        });
      }

      return user;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'USER_STATUS_CHANGED',
      entityName: 'users',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { status: existing.status },
      newValues: { status: updated.status },
      metadata: { reason: dto.reason ?? null, sessionsRevoked: shouldRevokeSessions },
    });

    return {
      ...updated,
      roles: updated.userRoles.map((ur) => ur.role),
      userRoles: undefined,
    };
  }

  async softDeleteUser(id: string, actor: AuthenticatedPrincipal, request: Request) {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, username: true, status: true },
    });
    if (!existing) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          status: UserStatus.INACTIVE,
          deletedAt: now,
          updatedByUserId: actor.userId,
        },
      });
      await tx.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'USER_SOFT_DELETED' },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'USER_SOFT_DELETED',
      entityName: 'users',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { status: existing.status, deletedAt: null },
      newValues: { status: UserStatus.INACTIVE, deletedAt: now.toISOString() },
    });

    return { message: 'Usuario desactivado y eliminado lógicamente', id };
  }

  async assignRoles(
    id: string,
    dto: AssignUserRolesDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        userRoles: {
          where: { revokedAt: null },
          include: { role: { select: { id: true, code: true } } },
        },
      },
    });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const targetRoles = await this.prisma.role.findMany({
      where: { code: { in: dto.roleCodes }, isActive: true, deletedAt: null },
      select: { id: true, code: true },
    });

    if (targetRoles.length !== dto.roleCodes.length) {
      throw new BadRequestException('Uno o más roles solicitados no existen o están inactivos');
    }

    const previousCodes = user.userRoles.map((ur) => ur.role.code).sort();
    const targetRoleIds = new Set(targetRoles.map((r) => r.id));
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.updateMany({
        where: {
          userId: id,
          revokedAt: null,
          roleId: { notIn: Array.from(targetRoleIds) },
        },
        data: { revokedAt: now },
      });

      for (const role of targetRoles) {
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: id, roleId: role.id } },
          update: { revokedAt: null, assignedByUserId: actor.userId, assignedAt: now },
          create: { userId: id, roleId: role.id, assignedByUserId: actor.userId },
        });
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'USER_ROLES_UPDATED',
      entityName: 'users',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { roles: previousCodes },
      newValues: { roles: [...dto.roleCodes].sort() },
    });

    return this.getUserById(id);
  }

  async listUserSessions(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return this.prisma.userSession.findMany({
      where: { userId },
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
}
