import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditOutcome } from '@prisma/client';
import type { Request } from 'express';
import { AuditService } from '../../../modules/audit/audit.service';
import { ANY_PERMISSIONS_KEY, REQUIRED_PERMISSIONS_KEY } from '../security.decorators';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const anyPermissions = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const hasRequired = Boolean(requiredPermissions && requiredPermissions.length > 0);
    const hasAny = Boolean(anyPermissions && anyPermissions.length > 0);

    if (!hasRequired && !hasAny) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const principal = request.user;
    if (!principal) {
      throw new ForbiddenException({
        error: 'INSUFFICIENT_PERMISSIONS',
        message: 'Permisos insuficientes para realizar esta operación',
      });
    }

    const missingRequired = (requiredPermissions ?? []).filter(
      (perm) => !principal.permissions.includes(perm),
    );
    const satisfiedAny =
      !hasAny || (anyPermissions ?? []).some((perm) => principal.permissions.includes(perm));

    if (missingRequired.length > 0 || !satisfiedAny) {
      await this.auditService.record({
        actorUserId: principal.userId,
        sessionId: principal.sessionId,
        action: 'AUTHORIZATION_PERMISSION_DENIED',
        entityName: 'route_permission',
        entityId: request.originalUrl || request.url,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: {
          method: request.method,
          requiredPermissions: requiredPermissions ?? [],
          anyPermissions: anyPermissions ?? [],
          missingPermissions: missingRequired,
        },
      });

      throw new ForbiddenException({
        error: 'INSUFFICIENT_PERMISSIONS',
        message: 'No cuenta con los permisos necesarios para ejecutar esta operación',
      });
    }

    return true;
  }
}
