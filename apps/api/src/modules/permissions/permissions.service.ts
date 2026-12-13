import { ConflictException, Injectable } from '@nestjs/common';
import { AuditOutcome } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreatePermissionDto } from './dto/permissions.dto';

@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPermissions(moduleFilter?: string) {
    return this.prisma.permission.findMany({
      where: moduleFilter ? { module: moduleFilter } : undefined,
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }

  async createPermission(
    dto: CreatePermissionDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.permission.findFirst({
      where: {
        OR: [{ code: dto.code }, { module: dto.module, action: dto.action }],
      },
    });
    if (existing) {
      throw new ConflictException('El permiso ya existe');
    }

    const created = await this.prisma.permission.create({
      data: {
        code: dto.code.trim(),
        module: dto.module.trim(),
        action: dto.action.trim(),
        description: dto.description?.trim() ?? null,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'PERMISSION_CREATED',
      entityName: 'permissions',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { code: created.code, module: created.module, action: created.action },
    });

    return created;
  }
}
