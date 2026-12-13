import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditOutcome, Prisma } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  AssignSpecialtyDoctorsDto,
  CreateSpecialtyDto,
  QuerySpecialtiesDto,
  UpdateSpecialtyDto,
  UpdateSpecialtyStatusDto,
} from './dto/specialties.dto';

@Injectable()
export class SpecialtiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(query: QuerySpecialtiesDto) {
    const where: Prisma.SpecialtyWhereInput = {
      deletedAt: null,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.q
        ? {
            OR: [
              { code: { contains: query.q.trim(), mode: 'insensitive' } },
              { name: { contains: query.q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const items = await this.prisma.specialty.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        doctorSpecialties: {
          where: { isActive: true, doctor: { deletedAt: null } },
          include: {
            doctor: {
              select: {
                id: true,
                shortCode: true,
                cmpNumber: true,
                isActive: true,
                user: {
                  select: { firstName: true, lastName: true, secondLastName: true },
                },
              },
            },
          },
        },
      },
    });

    return items.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      description: s.description,
      defaultDurationMin: s.defaultDurationMin,
      isActive: s.isActive,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      activeDoctorsCount: s.doctorSpecialties.filter((ds) => ds.doctor.isActive).length,
      doctors: s.doctorSpecialties.map((ds) => ({
        doctorId: ds.doctor.id,
        shortCode: ds.doctor.shortCode,
        cmpNumber: ds.doctor.cmpNumber,
        isActive: ds.doctor.isActive,
        isPrimary: ds.isPrimary,
        fullName: [ds.doctor.user.firstName, ds.doctor.user.lastName, ds.doctor.user.secondLastName]
          .filter(Boolean)
          .join(' '),
      })),
    }));
  }

  async getById(id: string) {
    const specialty = await this.prisma.specialty.findFirst({
      where: { id, deletedAt: null },
      include: {
        doctorSpecialties: {
          where: { isActive: true, doctor: { deletedAt: null } },
          include: {
            doctor: {
              select: {
                id: true,
                shortCode: true,
                cmpNumber: true,
                isActive: true,
                user: {
                  select: { firstName: true, lastName: true, secondLastName: true },
                },
              },
            },
          },
        },
      },
    });

    if (!specialty) {
      throw new NotFoundException('Especialidad no encontrada');
    }

    return {
      id: specialty.id,
      code: specialty.code,
      name: specialty.name,
      description: specialty.description,
      defaultDurationMin: specialty.defaultDurationMin,
      isActive: specialty.isActive,
      createdAt: specialty.createdAt,
      updatedAt: specialty.updatedAt,
      doctors: specialty.doctorSpecialties.map((ds) => ({
        doctorId: ds.doctor.id,
        shortCode: ds.doctor.shortCode,
        cmpNumber: ds.doctor.cmpNumber,
        isActive: ds.doctor.isActive,
        isPrimary: ds.isPrimary,
        fullName: [ds.doctor.user.firstName, ds.doctor.user.lastName, ds.doctor.user.secondLastName]
          .filter(Boolean)
          .join(' '),
      })),
    };
  }

  async create(dto: CreateSpecialtyDto, actor: AuthenticatedPrincipal, request: Request) {
    const code = dto.code.trim().toUpperCase();
    const name = dto.name.trim();

    const duplicate = await this.prisma.specialty.findFirst({
      where: { OR: [{ code }, { name: { equals: name, mode: 'insensitive' } }] },
      select: { id: true, code: true, name: true },
    });
    if (duplicate) {
      throw new ConflictException({
        error: 'DUPLICATE_SPECIALTY',
        message: 'Ya existe una especialidad con ese código o nombre',
      });
    }

    const created = await this.prisma.specialty.create({
      data: {
        code,
        name,
        description: dto.description?.trim() ?? null,
        defaultDurationMin: dto.defaultDurationMin ?? 20,
        isActive: true,
        createdByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SPECIALTY_CREATED',
      entityName: 'specialties',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        code: created.code,
        name: created.name,
        defaultDurationMin: created.defaultDurationMin,
      },
    });

    return this.getById(created.id);
  }

  async update(
    id: string,
    dto: UpdateSpecialtyDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.specialty.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Especialidad no encontrada');
    }

    if (dto.name !== undefined) {
      const trimmed = dto.name.trim();
      const dup = await this.prisma.specialty.findFirst({
        where: {
          id: { not: id },
          name: { equals: trimmed, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (dup) {
        throw new ConflictException({
          error: 'DUPLICATE_SPECIALTY',
          message: 'Ya existe otra especialidad con ese nombre',
        });
      }
    }

    const updated = await this.prisma.specialty.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.defaultDurationMin !== undefined
          ? { defaultDurationMin: dto.defaultDurationMin }
          : {}),
        updatedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SPECIALTY_UPDATED',
      entityName: 'specialties',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: {
        name: existing.name,
        description: existing.description,
        defaultDurationMin: existing.defaultDurationMin,
      },
      newValues: {
        name: updated.name,
        description: updated.description,
        defaultDurationMin: updated.defaultDurationMin,
      },
    });

    return this.getById(id);
  }

  async updateStatus(
    id: string,
    dto: UpdateSpecialtyStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.specialty.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Especialidad no encontrada');
    }

    if (!dto.isActive) {
      const activeSchedules = await this.prisma.doctorSchedule.count({
        where: { specialtyId: id, isActive: true },
      });
      if (activeSchedules > 0) {
        throw new ConflictException({
          error: 'ACTIVE_SCHEDULES_DEPENDENCY',
          message: `No se puede desactivar la especialidad porque tiene ${activeSchedules} horario(s) médico(s) activo(s) asignado(s)`,
        });
      }
    }

    const updated = await this.prisma.specialty.update({
      where: { id },
      data: {
        isActive: dto.isActive,
        updatedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SPECIALTY_STATUS_CHANGED',
      entityName: 'specialties',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { isActive: existing.isActive },
      newValues: { isActive: updated.isActive },
    });

    return this.getById(id);
  }

  async assignDoctors(
    id: string,
    dto: AssignSpecialtyDoctorsDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const specialty = await this.prisma.specialty.findFirst({
      where: { id, deletedAt: null },
    });
    if (!specialty) {
      throw new NotFoundException('Especialidad no encontrada');
    }
    if (!specialty.isActive && dto.doctorIds.length > 0) {
      throw new ConflictException({
        error: 'INACTIVE_SPECIALTY',
        message: 'No se pueden asignar médicos a una especialidad inactiva',
      });
    }

    const doctors =
      dto.doctorIds.length > 0
        ? await this.prisma.doctor.findMany({
            where: { id: { in: dto.doctorIds }, deletedAt: null, isActive: true },
            select: { id: true },
          })
        : [];

    if (doctors.length !== dto.doctorIds.length) {
      throw new BadRequestException(
        'Uno o más médicos seleccionados no existen o se encuentran inactivos',
      );
    }

    const existingLinks = await this.prisma.doctorSpecialty.findMany({
      where: { specialtyId: id, isActive: true },
      select: { doctorId: true },
    });
    const toDeactivate = existingLinks
      .map((l) => l.doctorId)
      .filter((doctorId) => !dto.doctorIds.includes(doctorId));

    if (toDeactivate.length > 0) {
      const conflictingSchedules = await this.prisma.doctorSchedule.count({
        where: {
          specialtyId: id,
          doctorId: { in: toDeactivate },
          isActive: true,
        },
      });
      if (conflictingSchedules > 0) {
        throw new ConflictException({
          error: 'ACTIVE_SCHEDULES_DEPENDENCY',
          message:
            'No se puede desvincular un médico de esta especialidad mientras mantenga horarios activos en ella',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (toDeactivate.length > 0) {
        await tx.doctorSpecialty.updateMany({
          where: { specialtyId: id, doctorId: { in: toDeactivate } },
          data: { isActive: false },
        });
      }

      for (const doctorId of dto.doctorIds) {
        await tx.doctorSpecialty.upsert({
          where: { doctorId_specialtyId: { doctorId, specialtyId: id } },
          update: { isActive: true },
          create: {
            doctorId,
            specialtyId: id,
            isActive: true,
            isPrimary: false,
            createdByUserId: actor.userId,
          },
        });
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SPECIALTY_DOCTORS_UPDATED',
      entityName: 'specialties',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { doctorIds: existingLinks.map((l) => l.doctorId) },
      newValues: { doctorIds: dto.doctorIds },
    });

    return this.getById(id);
  }
}
