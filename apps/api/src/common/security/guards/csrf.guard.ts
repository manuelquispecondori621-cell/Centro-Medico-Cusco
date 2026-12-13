import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditOutcome } from '@prisma/client';
import type { Request } from 'express';
import { AuditService } from '../../../modules/audit/audit.service';
import { sha256Hex, timingSafeHexEqual } from '../../utils/crypto.util';
import { SKIP_CSRF_KEY } from '../security.decorators';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skipCsrf || !request.user) {
      return true;
    }

    const headerValue = request.headers['x-csrf-token'];
    const rawCsrfToken = typeof headerValue === 'string' ? headerValue.trim() : '';

    if (
      rawCsrfToken.length < 16 ||
      !timingSafeHexEqual(request.user.csrfTokenHash, sha256Hex(rawCsrfToken))
    ) {
      await this.auditService.record({
        actorUserId: request.user.userId,
        sessionId: request.user.sessionId,
        action: 'AUTH_CSRF_DENIED',
        entityName: 'user_sessions',
        entityId: request.user.sessionId,
        outcome: AuditOutcome.DENIED,
        request,
        metadata: {
          method: request.method,
          path: request.originalUrl || request.url,
        },
      });

      throw new ForbiddenException({
        error: 'INVALID_CSRF_TOKEN',
        message: 'Token CSRF ausente o inválido para la sesión activa',
      });
    }

    return true;
  }
}
