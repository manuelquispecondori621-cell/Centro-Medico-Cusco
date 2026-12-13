import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditOutcome } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../../core/database/prisma.service';
import { AuditService } from '../../../modules/audit/audit.service';
import type { AuthenticatedPrincipal } from '../authenticated-principal.interface';
import type { ResourcePolicyName } from './resource-policy.types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROTECTED_ADMIN_PERMISSIONS = [
  'users.manage',
  'roles.manage',
  'permissions.manage',
  'audit.read',
];

@Injectable()
export class ResourcePolicyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async enforce(
    policy: ResourcePolicyName,
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    switch (policy) {
      case 'SESSION_OWNERSHIP_OR_ADMIN':
        await this.enforceSessionOwnership(principal, request);
        return;
      case 'USER_READ_SELF_OR_PERMISSION':
        await this.enforceUserReadAccess(principal, request);
        return;
      case 'USER_SESSIONS_ACCESS':
        await this.enforceUserSessionsAccess(principal, request);
        return;
      case 'USER_NOT_SELF_MUTATION':
        await this.enforceNotSelfMutation(principal, request);
        return;
      case 'USER_ROLE_ASSIGNMENT_POLICY':
        await this.enforceUserRoleAssignment(principal, request);
        return;
      case 'SYSTEM_ROLE_PROTECTION_POLICY':
        await this.enforceSystemRoleProtection(principal, request);
        return;
      case 'CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN':
        await this.enforceConsultationDoctorOwnership(principal, request);
        return;
    }
  }

  private async deny(
    principal: AuthenticatedPrincipal,
    request: Request,
    entityName: string,
    entityId: string | null,
    errorCode: string,
    message: string,
    policy: ResourcePolicyName,
  ): Promise<never> {
    await this.auditService.record({
      actorUserId: principal.userId,
      sessionId: principal.sessionId,
      action: 'RESOURCE_ACCESS_DENIED',
      entityName,
      entityId,
      outcome: AuditOutcome.DENIED,
      request,
      metadata: {
        policy,
        errorCode,
        method: request.method,
        path: request.originalUrl || request.url,
      },
    });

    throw new ForbiddenException({ error: errorCode, message });
  }

  private async enforceSessionOwnership(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const sessionId = request.params['sessionId'];
    if (typeof sessionId !== 'string' || !UUID_REGEX.test(sessionId)) {
      return;
    }

    const targetSession = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
      select: { id: true, userId: true },
    });

    if (!targetSession) {
      throw new NotFoundException('Sesión no encontrada');
    }

    const isOwner = targetSession.userId === principal.userId;
    const canManageAny = principal.permissions.includes('sessions.manage_any');
    if (!isOwner && !canManageAny) {
      await this.deny(
        principal,
        request,
        'user_sessions',
        sessionId,
        'RESOURCE_ACCESS_DENIED',
        'No está autorizado para gestionar la sesión de otro usuario',
        'SESSION_OWNERSHIP_OR_ADMIN',
      );
    }
  }

  private async enforceUserReadAccess(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const targetUserId = request.params['id'];
    if (typeof targetUserId !== 'string' || !UUID_REGEX.test(targetUserId)) {
      return;
    }

    const isSelf = targetUserId === principal.userId;
    const canReadAny = principal.permissions.includes('users.read');
    if (!isSelf && !canReadAny) {
      await this.deny(
        principal,
        request,
        'users',
        targetUserId,
        'RESOURCE_ACCESS_DENIED',
        'No está autorizado para consultar la cuenta de otro usuario',
        'USER_READ_SELF_OR_PERMISSION',
      );
    }
  }

  private async enforceUserSessionsAccess(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const targetUserId = request.params['id'];
    if (typeof targetUserId !== 'string' || !UUID_REGEX.test(targetUserId)) {
      return;
    }

    const isSelf = targetUserId === principal.userId;
    const canManageAny = principal.permissions.includes('sessions.manage_any');
    if (!isSelf && !canManageAny) {
      await this.deny(
        principal,
        request,
        'users',
        targetUserId,
        'RESOURCE_ACCESS_DENIED',
        'No está autorizado para consultar las sesiones de otro usuario',
        'USER_SESSIONS_ACCESS',
      );
    }
  }

  private async enforceNotSelfMutation(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const targetUserId =
      typeof request.params['id'] === 'string'
        ? request.params['id']
        : typeof body['userId'] === 'string'
          ? body['userId']
          : null;

    if (targetUserId && targetUserId === principal.userId) {
      await this.deny(
        principal,
        request,
        'users',
        targetUserId,
        'SELF_RESOURCE_MUTATION_FORBIDDEN',
        'No puede desactivar, eliminar o emitir recuperación de emergencia sobre su propia cuenta activa',
        'USER_NOT_SELF_MUTATION',
      );
    }
  }

  private async enforceUserRoleAssignment(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const targetUserId = request.params['id'];
    const body = (request.body ?? {}) as Record<string, unknown>;
    const roleCodes = Array.isArray(body['roleCodes'])
      ? body['roleCodes'].filter((v): v is string => typeof v === 'string')
      : [];

    if (
      targetUserId === principal.userId &&
      principal.roles.includes('ADMIN') &&
      !roleCodes.includes('ADMIN')
    ) {
      await this.deny(
        principal,
        request,
        'users',
        targetUserId,
        'RESOURCE_POLICY_VIOLATION',
        'No puede retirar el rol ADMIN de su propia cuenta activa',
        'USER_ROLE_ASSIGNMENT_POLICY',
      );
    }

    if (roleCodes.length > 0 && !principal.roles.includes('ADMIN')) {
      const requestedRoles = await this.prisma.role.findMany({
        where: { code: { in: roleCodes }, deletedAt: null },
        include: {
          rolePermissions: {
            include: { permission: { select: { code: true } } },
          },
        },
      });

      const principalPerms = new Set(principal.permissions);
      for (const role of requestedRoles) {
        const hasHigherPrivilege = role.rolePermissions.some(
          (rp) => !principalPerms.has(rp.permission.code),
        );
        if (hasHigherPrivilege) {
          await this.deny(
            principal,
            request,
            'roles',
            role.id,
            'PRIVILEGE_ESCALATION_FORBIDDEN',
            'No puede asignar un rol que contiene permisos superiores a los propios',
            'USER_ROLE_ASSIGNMENT_POLICY',
          );
        }
      }
    }
  }

  private async enforceSystemRoleProtection(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const roleId = request.params['id'];
    if (typeof roleId !== 'string' || !UUID_REGEX.test(roleId)) {
      return;
    }

    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, code: true, isSystem: true },
    });

    if (!role) {
      throw new NotFoundException('Rol no encontrado');
    }

    const body = (request.body ?? {}) as Record<string, unknown>;

    if (role.isSystem && body['isActive'] === false) {
      await this.deny(
        principal,
        request,
        'roles',
        role.id,
        'PROTECTED_SYSTEM_RESOURCE',
        'No se puede desactivar un rol de sistema protegido',
        'SYSTEM_ROLE_PROTECTION_POLICY',
      );
    }

    if (role.code === 'ADMIN' && Array.isArray(body['permissionCodes'])) {
      const nextCodes = body['permissionCodes'].filter((v): v is string => typeof v === 'string');
      const missingCore = PROTECTED_ADMIN_PERMISSIONS.filter((p) => !nextCodes.includes(p));
      if (missingCore.length > 0) {
        await this.deny(
          principal,
          request,
          'roles',
          role.id,
          'PROTECTED_SYSTEM_RESOURCE',
          'No se pueden retirar permisos administrativos críticos del rol ADMIN',
          'SYSTEM_ROLE_PROTECTION_POLICY',
        );
      }
    }
  }

  private async enforceConsultationDoctorOwnership(
    principal: AuthenticatedPrincipal,
    request: Request,
  ): Promise<void> {
    const consultationId = request.params['id'];
    if (typeof consultationId !== 'string' || !UUID_REGEX.test(consultationId)) {
      return;
    }

    const consultation = await this.prisma.consultation.findFirst({
      where: { id: consultationId, deletedAt: null },
      select: { id: true, doctorId: true },
    });

    if (!consultation) {
      throw new NotFoundException('Consulta médica no encontrada');
    }

    const isAdmin = principal.roles.includes('ADMIN');
    const isAssignedDoctor =
      principal.doctorId !== null && principal.doctorId === consultation.doctorId;

    if (!isAdmin && !isAssignedDoctor) {
      await this.deny(
        principal,
        request,
        'consultations',
        consultation.id,
        'CONSULTATION_ACCESS_DENIED',
        'Solo el médico tratante asignado a la atención está autorizado para modificar, firmar o enmendar esta consulta',
        'CONSULTATION_DOCTOR_OWNERSHIP_OR_ADMIN',
      );
    }
  }
}
