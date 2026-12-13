import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditOutcome } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateRoleDto, UpdateRoleDto, UpdateRolePermissionsDto } from './dto/roles.dto';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      where: { deletedAt: null },
      orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
      include: {
        rolePermissions: {
          include: {
            permission: {
              select: { id: true, code: true, module: true, action: true, description: true },
            },
          },
        },
      },
    });

    return roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      isActive: r.isActive,
      permissions: r.rolePermissions.map((rp) => rp.permission),
    }));
  }

  async getRoleById(id: string) {
    const role = await this.prisma.role.findFirst({
      where: { id, deletedAt: null },
      include: {
        rolePermissions: {
          include: {
            permission: {
              select: { id: true, code: true, module: true, action: true, description: true },
            },
          },
        },
      },
    });
    if (!role) {
      throw new NotFoundException('Rol no encontrado');
    }
    return {
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      isActive: role.isActive,
      permissions: role.rolePermissions.map((rp) => rp.permission),
    };
  }

  async createRole(dto: CreateRoleDto, actor: AuthenticatedPrincipal, request: Request) {
    const existing = await this.prisma.role.findUnique({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Ya existe un rol con el código '${dto.code}'`);
    }

    const permissionCodes = dto.permissionCodes ?? [];
    const permissions =
      permissionCodes.length > 0
        ? await this.prisma.permission.findMany({
            where: { code: { in: permissionCodes } },
            select: { id: true, code: true },
          })
        : [];

    if (permissions.length !== permissionCodes.length) {
      throw new BadRequestException('Uno o más códigos de permiso no existen');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          code: dto.code,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          isSystem: false,
          isActive: true,
          createdByUserId: actor.userId,
        },
      });

      for (const perm of permissions) {
        await tx.rolePermission.create({
          data: {
            roleId: role.id,
            permissionId: perm.id,
            grantedByUserId: actor.userId,
          },
        });
      }

      return role;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ROLE_CREATED',
      entityName: 'roles',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { code: created.code, name: created.name, permissionCodes },
    });

    return this.getRoleById(created.id);
  }

  async updateRole(
    id: string,
    dto: UpdateRoleDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.role.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, code: true, name: true, description: true, isActive: true },
    });
    if (!existing) {
      throw new NotFoundException('Rol no encontrado');
    }

    await this.prisma.role.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ROLE_UPDATED',
      entityName: 'roles',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: existing,
      newValues: dto,
    });

    return this.getRoleById(id);
  }

  async updateRolePermissions(
    id: string,
    dto: UpdateRolePermissionsDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const role = await this.prisma.role.findFirst({
      where: { id, deletedAt: null },
      include: {
        rolePermissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });
    if (!role) {
      throw new NotFoundException('Rol no encontrado');
    }

    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: dto.permissionCodes } },
      select: { id: true, code: true },
    });

    if (permissions.length !== dto.permissionCodes.length) {
      throw new BadRequestException('Uno o más códigos de permiso no existen');
    }

    const previousCodes = role.rolePermissions.map((rp) => rp.permission.code).sort();

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      for (const perm of permissions) {
        await tx.rolePermission.create({
          data: {
            roleId: id,
            permissionId: perm.id,
            grantedByUserId: actor.userId,
          },
        });
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityName: 'roles',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { permissions: previousCodes },
      newValues: { permissions: [...dto.permissionCodes].sort() },
    });

    return this.getRoleById(id);
  }
}
