import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, AuditOutcome, Prisma, ScheduleExceptionType } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { parseIsoCalendarDate } from '../patients/age.util';
import type {
  CreateConsultingRoomDto,
  CreateDoctorScheduleBatchDto,
  CreateDoctorScheduleDto,
  CreateHolidayDto,
  CreateScheduleExceptionDto,
  QueryAvailabilityDto,
  QueryExceptionsDto,
  QuerySchedulesDto,
  UpdateConsultingRoomDto,
  UpdateDoctorScheduleDto,
  UpdateHolidayDto,
  UpdateStatusDto,
} from './dto/schedules.dto';
import {
  dateRangesOverlap,
  formatUtcTime,
  generateSlotWindows,
  minutesToTimeString,
  timeRangesOverlap,
  utcTimeToMinutes,
  validateScheduleWindow,
} from './time.util';

const BLOCKING_EXCEPTION_TYPES = new Set<ScheduleExceptionType>([
  ScheduleExceptionType.BLOCKED,
  ScheduleExceptionType.VACATION,
  ScheduleExceptionType.MEDICAL_LEAVE,
]);

const SCHEDULE_INCLUDE = {
  doctor: {
    select: {
      id: true,
      shortCode: true,
      cmpNumber: true,
      user: { select: { firstName: true, lastName: true, secondLastName: true } },
    },
  },
  specialty: { select: { id: true, code: true, name: true } },
  consultingRoom: { select: { id: true, code: true, name: true, floor: true } },
} satisfies Prisma.DoctorScheduleInclude;

type ScheduleWithDetails = Prisma.DoctorScheduleGetPayload<{ include: typeof SCHEDULE_INCLUDE }>;

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private serializeSchedule(schedule: ScheduleWithDetails) {
    return {
      id: schedule.id,
      doctorId: schedule.doctorId,
      doctorShortCode: schedule.doctor.shortCode,
      doctorFullName: [
        schedule.doctor.user.firstName,
        schedule.doctor.user.lastName,
        schedule.doctor.user.secondLastName,
      ]
        .filter(Boolean)
        .join(' '),
      specialtyId: schedule.specialtyId,
      specialtyCode: schedule.specialty.code,
      specialtyName: schedule.specialty.name,
      consultingRoomId: schedule.consultingRoomId,
      consultingRoomCode: schedule.consultingRoom?.code ?? null,
      consultingRoomName: schedule.consultingRoom?.name ?? null,
      dayOfWeek: schedule.dayOfWeek,
      startTime: formatUtcTime(schedule.startTime),
      endTime: formatUtcTime(schedule.endTime),
      breakStartTime: formatUtcTime(schedule.breakStartTime),
      breakEndTime: formatUtcTime(schedule.breakEndTime),
      slotDurationMin: schedule.slotDurationMin,
      validFrom: schedule.validFrom.toISOString().slice(0, 10),
      validTo: schedule.validTo ? schedule.validTo.toISOString().slice(0, 10) : null,
      isActive: schedule.isActive,
      createdAt: schedule.createdAt,
      updatedAt: schedule.updatedAt,
    };
  }

  // ==================== CONSULTING ROOMS ====================

  async listConsultingRooms(isActive?: boolean) {
    return this.prisma.consultingRoom.findMany({
      where: {
        deletedAt: null,
        ...(isActive !== undefined ? { isActive } : {}),
      },
      orderBy: { code: 'asc' },
    });
  }

  async createConsultingRoom(
    dto: CreateConsultingRoomDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const code = dto.code.trim().toUpperCase();
    const dup = await this.prisma.consultingRoom.findUnique({ where: { code } });
    if (dup) {
      throw new ConflictException({
        error: 'DUPLICATE_CONSULTING_ROOM',
        message: `El consultorio '${code}' ya existe`,
      });
    }

    const created = await this.prisma.consultingRoom.create({
      data: {
        code,
        name: dto.name.trim(),
        floor: dto.floor?.trim() ?? null,
        area: dto.area?.trim() ?? null,
        isActive: true,
        createdByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTING_ROOM_CREATED',
      entityName: 'consulting_rooms',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { code: created.code, name: created.name },
    });

    return created;
  }

  async updateConsultingRoom(
    id: string,
    dto: UpdateConsultingRoomDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.consultingRoom.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Consultorio no encontrado');
    }

    const updated = await this.prisma.consultingRoom.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.floor !== undefined ? { floor: dto.floor.trim() } : {}),
        ...(dto.area !== undefined ? { area: dto.area.trim() } : {}),
        updatedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTING_ROOM_UPDATED',
      entityName: 'consulting_rooms',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { name: existing.name, floor: existing.floor, area: existing.area },
      newValues: { name: updated.name, floor: updated.floor, area: updated.area },
    });

    return updated;
  }

  async updateConsultingRoomStatus(
    id: string,
    dto: UpdateStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.consultingRoom.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Consultorio no encontrado');
    }

    if (!dto.isActive) {
      const activeSchedules = await this.prisma.doctorSchedule.count({
        where: { consultingRoomId: id, isActive: true },
      });
      if (activeSchedules > 0) {
        throw new ConflictException({
          error: 'ACTIVE_SCHEDULES_DEPENDENCY',
          message: `No se puede desactivar el consultorio porque tiene ${activeSchedules} horario(s) activo(s) asignado(s)`,
        });
      }
    }

    const updated = await this.prisma.consultingRoom.update({
      where: { id },
      data: { isActive: dto.isActive, updatedByUserId: actor.userId },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CONSULTING_ROOM_STATUS_CHANGED',
      entityName: 'consulting_rooms',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { isActive: existing.isActive },
      newValues: { isActive: updated.isActive },
    });

    return updated;
  }

  // ==================== DOCTOR SCHEDULES & BREAKS ====================

  async listSchedules(query: QuerySchedulesDto) {
    const items = await this.prisma.doctorSchedule.findMany({
      where: {
        ...(query.doctorId ? { doctorId: query.doctorId } : {}),
        ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
        ...(query.consultingRoomId ? { consultingRoomId: query.consultingRoomId } : {}),
        ...(query.dayOfWeek !== undefined ? { dayOfWeek: query.dayOfWeek } : {}),
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      },
      include: SCHEDULE_INCLUDE,
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    return items.map((s) => this.serializeSchedule(s));
  }

  private async assertNoScheduleContradictions(params: {
    excludeScheduleId?: string;
    doctorId: string;
    specialtyId: string;
    consultingRoomId: string | null;
    dayOfWeek: number;
    startMin: number;
    endMin: number;
    validFrom: Date;
    validTo: Date | null;
  }): Promise<void> {
    const [doctor, specialty, doctorSpecialty, consultingRoom] = await Promise.all([
      this.prisma.doctor.findFirst({
        where: { id: params.doctorId, deletedAt: null },
        select: { id: true, isActive: true },
      }),
      this.prisma.specialty.findFirst({
        where: { id: params.specialtyId, deletedAt: null },
        select: { id: true, isActive: true },
      }),
      this.prisma.doctorSpecialty.findFirst({
        where: {
          doctorId: params.doctorId,
          specialtyId: params.specialtyId,
          isActive: true,
        },
        select: { id: true },
      }),
      params.consultingRoomId
        ? this.prisma.consultingRoom.findFirst({
            where: { id: params.consultingRoomId, deletedAt: null },
            select: { id: true, isActive: true },
          })
        : Promise.resolve(null),
    ]);

    if (!doctor || !doctor.isActive) {
      throw new ConflictException({
        error: 'INACTIVE_DOCTOR',
        message: 'El médico seleccionado no existe o se encuentra inactivo',
      });
    }
    if (!specialty || !specialty.isActive) {
      throw new ConflictException({
        error: 'INACTIVE_SPECIALTY',
        message: 'La especialidad seleccionada no existe o se encuentra inactiva',
      });
    }
    if (!doctorSpecialty) {
      throw new ConflictException({
        error: 'DOCTOR_SPECIALTY_MISMATCH',
        message:
          'Asignación contradictoria: el médico no tiene asignada activamente esa especialidad',
      });
    }
    if (params.consultingRoomId && (!consultingRoom || !consultingRoom.isActive)) {
      throw new ConflictException({
        error: 'INACTIVE_CONSULTING_ROOM',
        message: 'El consultorio seleccionado no existe o se encuentra inactivo',
      });
    }

    // 1. Check same doctor overlapping schedule on same weekday & overlapping date validity
    const sameDoctorSchedules = await this.prisma.doctorSchedule.findMany({
      where: {
        doctorId: params.doctorId,
        dayOfWeek: params.dayOfWeek,
        isActive: true,
        ...(params.excludeScheduleId ? { id: { not: params.excludeScheduleId } } : {}),
      },
      select: { id: true, startTime: true, endTime: true, validFrom: true, validTo: true },
    });

    for (const other of sameDoctorSchedules) {
      if (
        dateRangesOverlap(params.validFrom, params.validTo, other.validFrom, other.validTo) &&
        timeRangesOverlap(
          params.startMin,
          params.endMin,
          utcTimeToMinutes(other.startTime),
          utcTimeToMinutes(other.endTime),
        )
      ) {
        throw new ConflictException({
          error: 'DOCTOR_SCHEDULE_OVERLAP',
          message: `El médico ya tiene un horario activo superpuesto ese día (${formatUtcTime(other.startTime)} - ${formatUtcTime(other.endTime)})`,
        });
      }
    }

    // 2. Check consulting room double-assignment on same weekday & overlapping date validity
    if (params.consultingRoomId) {
      const sameRoomSchedules = await this.prisma.doctorSchedule.findMany({
        where: {
          consultingRoomId: params.consultingRoomId,
          dayOfWeek: params.dayOfWeek,
          isActive: true,
          ...(params.excludeScheduleId ? { id: { not: params.excludeScheduleId } } : {}),
        },
        select: { id: true, startTime: true, endTime: true, validFrom: true, validTo: true },
      });

      for (const other of sameRoomSchedules) {
        if (
          dateRangesOverlap(params.validFrom, params.validTo, other.validFrom, other.validTo) &&
          timeRangesOverlap(
            params.startMin,
            params.endMin,
            utcTimeToMinutes(other.startTime),
            utcTimeToMinutes(other.endTime),
          )
        ) {
          throw new ConflictException({
            error: 'CONSULTING_ROOM_SCHEDULE_CONFLICT',
            message: `El consultorio ya está asignado a otro horario en ese rango (${formatUtcTime(other.startTime)} - ${formatUtcTime(other.endTime)})`,
          });
        }
      }
    }
  }

  async createSchedule(
    dto: CreateDoctorScheduleDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const validFrom = parseIsoCalendarDate(dto.validFrom);
    const validTo = dto.validTo ? parseIsoCalendarDate(dto.validTo) : null;
    if (validTo && validTo < validFrom) {
      throw new BadRequestException('validTo debe ser igual o posterior a validFrom');
    }

    const window = validateScheduleWindow({
      startTime: dto.startTime,
      endTime: dto.endTime,
      breakStartTime: dto.breakStartTime ?? null,
      breakEndTime: dto.breakEndTime ?? null,
      slotDurationMin: dto.slotDurationMin,
    });

    await this.assertNoScheduleContradictions({
      doctorId: dto.doctorId,
      specialtyId: dto.specialtyId,
      consultingRoomId: dto.consultingRoomId ?? null,
      dayOfWeek: dto.dayOfWeek,
      startMin: window.start.minutes,
      endMin: window.end.minutes,
      validFrom,
      validTo,
    });

    const created = await this.prisma.doctorSchedule.create({
      data: {
        doctorId: dto.doctorId,
        specialtyId: dto.specialtyId,
        consultingRoomId: dto.consultingRoomId ?? null,
        dayOfWeek: dto.dayOfWeek,
        startTime: window.start.utcDate,
        endTime: window.end.utcDate,
        breakStartTime: window.breakStart?.utcDate ?? null,
        breakEndTime: window.breakEnd?.utcDate ?? null,
        slotDurationMin: dto.slotDurationMin,
        validFrom,
        validTo,
        isActive: true,
        createdByUserId: actor.userId,
      },
      include: SCHEDULE_INCLUDE,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SCHEDULE_CREATED',
      entityName: 'doctor_schedules',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        doctorId: created.doctorId,
        specialtyId: created.specialtyId,
        consultingRoomId: created.consultingRoomId,
        dayOfWeek: created.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        breakStartTime: dto.breakStartTime ?? null,
        breakEndTime: dto.breakEndTime ?? null,
        slotDurationMin: dto.slotDurationMin,
      },
    });

    return this.serializeSchedule(created);
  }

  async createScheduleBatch(
    dto: CreateDoctorScheduleBatchDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const validFrom = parseIsoCalendarDate(dto.validFrom);
    const validTo = dto.validTo ? parseIsoCalendarDate(dto.validTo) : null;
    if (validTo && validTo < validFrom) {
      throw new BadRequestException('validTo debe ser igual o posterior a validFrom');
    }

    const window = validateScheduleWindow({
      startTime: dto.startTime,
      endTime: dto.endTime,
      breakStartTime: dto.breakStartTime ?? null,
      breakEndTime: dto.breakEndTime ?? null,
      slotDurationMin: dto.slotDurationMin,
    });

    const sortedDays = Array.from(new Set(dto.daysOfWeek)).sort((a, b) => a - b);
    const dayLabels: Record<number, string> = {
      1: 'Lunes',
      2: 'Martes',
      3: 'Miércoles',
      4: 'Jueves',
      5: 'Viernes',
      6: 'Sábado',
      7: 'Domingo',
    };

    for (const dayOfWeek of sortedDays) {
      try {
        await this.assertNoScheduleContradictions({
          doctorId: dto.doctorId,
          specialtyId: dto.specialtyId,
          consultingRoomId: dto.consultingRoomId ?? null,
          dayOfWeek,
          startMin: window.start.minutes,
          endMin: window.end.minutes,
          validFrom,
          validTo,
        });
      } catch (error: unknown) {
        if (error instanceof ConflictException) {
          const resp = error.getResponse();
          const baseMsg =
            typeof resp === 'object' && resp !== null && 'message' in resp
              ? String((resp as { message: unknown }).message)
              : error.message;
          const code =
            typeof resp === 'object' && resp !== null && 'error' in resp
              ? String((resp as { error: unknown }).error)
              : 'SCHEDULE_CONFLICT';
          throw new ConflictException({
            error: code,
            message: `${dayLabels[dayOfWeek] ?? `Día ${dayOfWeek}`}: ${baseMsg}`,
          });
        }
        throw error;
      }
    }

    const createdItems = await this.prisma.$transaction(
      sortedDays.map((dayOfWeek) =>
        this.prisma.doctorSchedule.create({
          data: {
            doctorId: dto.doctorId,
            specialtyId: dto.specialtyId,
            consultingRoomId: dto.consultingRoomId ?? null,
            dayOfWeek,
            startTime: window.start.utcDate,
            endTime: window.end.utcDate,
            breakStartTime: window.breakStart?.utcDate ?? null,
            breakEndTime: window.breakEnd?.utcDate ?? null,
            slotDurationMin: dto.slotDurationMin,
            validFrom,
            validTo,
            isActive: true,
            createdByUserId: actor.userId,
          },
          include: SCHEDULE_INCLUDE,
        }),
      ),
    );

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SCHEDULE_BATCH_CREATED',
      entityName: 'doctor_schedules',
      entityId: createdItems[0]?.id ?? null,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        doctorId: dto.doctorId,
        specialtyId: dto.specialtyId,
        consultingRoomId: dto.consultingRoomId ?? null,
        daysOfWeek: sortedDays,
        startTime: dto.startTime,
        endTime: dto.endTime,
        breakStartTime: dto.breakStartTime ?? null,
        breakEndTime: dto.breakEndTime ?? null,
        slotDurationMin: dto.slotDurationMin,
        createdCount: createdItems.length,
      },
    });

    return {
      createdCount: createdItems.length,
      items: createdItems.map((item) => this.serializeSchedule(item)),
    };
  }

  async updateSchedule(
    id: string,
    dto: UpdateDoctorScheduleDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.doctorSchedule.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Horario médico no encontrado');
    }

    const nextDay = dto.dayOfWeek ?? existing.dayOfWeek;
    const nextStartStr = dto.startTime ?? formatUtcTime(existing.startTime)!;
    const nextEndStr = dto.endTime ?? formatUtcTime(existing.endTime)!;
    const nextBreakStartStr =
      dto.breakStartTime === undefined
        ? formatUtcTime(existing.breakStartTime)
        : dto.breakStartTime;
    const nextBreakEndStr =
      dto.breakEndTime === undefined ? formatUtcTime(existing.breakEndTime) : dto.breakEndTime;
    const nextDuration = dto.slotDurationMin ?? existing.slotDurationMin;
    const nextValidFrom = dto.validFrom ? parseIsoCalendarDate(dto.validFrom) : existing.validFrom;
    const nextValidTo =
      dto.validTo === undefined
        ? existing.validTo
        : dto.validTo === null
          ? null
          : parseIsoCalendarDate(dto.validTo);
    const nextRoomId =
      dto.consultingRoomId === undefined ? existing.consultingRoomId : dto.consultingRoomId;
    const nextIsActive = dto.isActive ?? existing.isActive;

    if (nextValidTo && nextValidTo < nextValidFrom) {
      throw new BadRequestException('validTo debe ser igual o posterior a validFrom');
    }

    const window = validateScheduleWindow({
      startTime: nextStartStr,
      endTime: nextEndStr,
      breakStartTime: nextBreakStartStr,
      breakEndTime: nextBreakEndStr,
      slotDurationMin: nextDuration,
    });

    if (nextIsActive) {
      await this.assertNoScheduleContradictions({
        excludeScheduleId: id,
        doctorId: existing.doctorId,
        specialtyId: existing.specialtyId,
        consultingRoomId: nextRoomId,
        dayOfWeek: nextDay,
        startMin: window.start.minutes,
        endMin: window.end.minutes,
        validFrom: nextValidFrom,
        validTo: nextValidTo,
      });
    }

    const updated = await this.prisma.doctorSchedule.update({
      where: { id },
      data: {
        dayOfWeek: nextDay,
        consultingRoomId: nextRoomId,
        startTime: window.start.utcDate,
        endTime: window.end.utcDate,
        breakStartTime: window.breakStart?.utcDate ?? null,
        breakEndTime: window.breakEnd?.utcDate ?? null,
        slotDurationMin: nextDuration,
        validFrom: nextValidFrom,
        validTo: nextValidTo,
        isActive: nextIsActive,
        updatedByUserId: actor.userId,
      },
      include: SCHEDULE_INCLUDE,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SCHEDULE_UPDATED',
      entityName: 'doctor_schedules',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        dayOfWeek: nextDay,
        startTime: nextStartStr,
        endTime: nextEndStr,
        isActive: nextIsActive,
      },
    });

    return this.serializeSchedule(updated);
  }

  async deactivateSchedule(id: string, actor: AuthenticatedPrincipal, request: Request) {
    const existing = await this.prisma.doctorSchedule.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Horario médico no encontrado');
    }

    await this.prisma.doctorSchedule.update({
      where: { id },
      data: { isActive: false, updatedByUserId: actor.userId },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SCHEDULE_DEACTIVATED',
      entityName: 'doctor_schedules',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
    });

    return { message: 'Horario desactivado correctamente', id };
  }

  // ==================== EXCEPTIONS & TEMPORARY BLOCKS ====================

  async listExceptions(query: QueryExceptionsDto) {
    return this.prisma.doctorScheduleException.findMany({
      where: {
        ...(query.doctorId ? { doctorId: query.doctorId } : {}),
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      },
      orderBy: { startsAt: 'desc' },
      include: {
        doctor: {
          select: {
            id: true,
            shortCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        consultingRoom: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async createException(
    dto: CreateScheduleExceptionDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException('La fecha/hora de fin debe ser mayor a la de inicio');
    }

    const doctor = await this.prisma.doctor.findFirst({
      where: { id: dto.doctorId, deletedAt: null, isActive: true },
      select: { id: true },
    });
    if (!doctor) {
      throw new ConflictException('El médico seleccionado no existe o está inactivo');
    }

    if (dto.consultingRoomId) {
      const room = await this.prisma.consultingRoom.findFirst({
        where: { id: dto.consultingRoomId, deletedAt: null, isActive: true },
        select: { id: true },
      });
      if (!room) {
        throw new ConflictException('El consultorio seleccionado no existe o está inactivo');
      }
    }

    const overlapping = await this.prisma.doctorScheduleException.findMany({
      where: {
        doctorId: dto.doctorId,
        isActive: true,
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      select: { id: true, exceptionType: true },
    });

    const isNewBlocking = BLOCKING_EXCEPTION_TYPES.has(dto.exceptionType);
    const hasContradiction = overlapping.some((ex) => {
      const isExistingBlocking = BLOCKING_EXCEPTION_TYPES.has(ex.exceptionType);
      return isNewBlocking !== isExistingBlocking;
    });

    if (hasContradiction) {
      throw new ConflictException({
        error: 'SCHEDULE_EXCEPTION_CONFLICT',
        message:
          'Excepción contradictoria: existe un bloqueo y un turno extra superpuestos para el mismo médico',
      });
    }

    try {
      const created = await this.prisma.doctorScheduleException.create({
        data: {
          doctorId: dto.doctorId,
          consultingRoomId: dto.consultingRoomId ?? null,
          exceptionType: dto.exceptionType,
          startsAt,
          endsAt,
          reason: dto.reason.trim(),
          isActive: true,
          createdByUserId: actor.userId,
        },
      });

      await this.auditService.record({
        actorUserId: actor.userId,
        sessionId: actor.sessionId,
        action: 'SCHEDULE_EXCEPTION_CREATED',
        entityName: 'doctor_schedule_exceptions',
        entityId: created.id,
        outcome: AuditOutcome.SUCCESS,
        request,
        newValues: {
          doctorId: created.doctorId,
          exceptionType: created.exceptionType,
          startsAt: created.startsAt.toISOString(),
          endsAt: created.endsAt.toISOString(),
          reason: created.reason,
        },
      });

      return created;
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.message.includes('P0001')
      ) {
        throw new ConflictException({
          error: 'ACTIVE_APPOINTMENTS_CONFLICT',
          message:
            'Existen citas activas en el rango horario; reprograme o cancele antes de bloquear la agenda',
        });
      }
      throw error;
    }
  }

  async deactivateException(id: string, actor: AuthenticatedPrincipal, request: Request) {
    const existing = await this.prisma.doctorScheduleException.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Excepción de horario no encontrada');
    }

    await this.prisma.doctorScheduleException.update({
      where: { id },
      data: { isActive: false, updatedByUserId: actor.userId },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SCHEDULE_EXCEPTION_DEACTIVATED',
      entityName: 'doctor_schedule_exceptions',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
    });

    return { message: 'Excepción desactivada correctamente', id };
  }

  // ==================== CLINIC HOLIDAYS ====================

  async listHolidays(isActive?: boolean) {
    const items = await this.prisma.clinicHoliday.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { holidayDate: 'asc' },
    });

    return items.map((h) => ({
      ...h,
      holidayDate: h.holidayDate.toISOString().slice(0, 10),
    }));
  }

  async createHoliday(dto: CreateHolidayDto, actor: AuthenticatedPrincipal, request: Request) {
    const holidayDate = parseIsoCalendarDate(dto.holidayDate);
    const dup = await this.prisma.clinicHoliday.findUnique({ where: { holidayDate } });
    if (dup) {
      throw new ConflictException({
        error: 'DUPLICATE_HOLIDAY',
        message: `Ya existe un feriado registrado para la fecha ${dto.holidayDate}`,
      });
    }

    const created = await this.prisma.clinicHoliday.create({
      data: {
        holidayDate,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
        isNational: dto.isNational ?? true,
        isActive: true,
        createdByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'HOLIDAY_CREATED',
      entityName: 'clinic_holidays',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: { holidayDate: dto.holidayDate, name: created.name },
    });

    return {
      ...created,
      holidayDate: created.holidayDate.toISOString().slice(0, 10),
    };
  }

  async updateHoliday(
    id: string,
    dto: UpdateHolidayDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.clinicHoliday.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Feriado no encontrado');
    }

    const updated = await this.prisma.clinicHoliday.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.isNational !== undefined ? { isNational: dto.isNational } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'HOLIDAY_UPDATED',
      entityName: 'clinic_holidays',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { name: existing.name, isActive: existing.isActive },
      newValues: { name: updated.name, isActive: updated.isActive },
    });

    return {
      ...updated,
      holidayDate: updated.holidayDate.toISOString().slice(0, 10),
    };
  }

  // ==================== DAILY EFFECTIVE AVAILABILITY ====================

  async getDailyAvailability(query: QueryAvailabilityDto) {
    const targetDate = parseIsoCalendarDate(query.date);
    const jsDay = targetDate.getUTCDay(); // 0=Sun..6=Sat
    const dayOfWeek = jsDay === 0 ? 7 : jsDay; // 1=Mon..7=Sun

    const dayStartLima = new Date(`${query.date}T00:00:00-05:00`);
    const dayEndLima = new Date(`${query.date}T23:59:59-05:00`);

    const [doctor, holiday, schedules, exceptions, appointments] = await Promise.all([
      this.prisma.doctor.findFirst({
        where: { id: query.doctorId, deletedAt: null },
        select: {
          id: true,
          availabilityMode: true,
          defaultSlotDurationMin: true,
          doctorSpecialties: {
            where: { isActive: true },
            include: { specialty: { select: { id: true, name: true } } },
          },
        },
      }),
      this.prisma.clinicHoliday.findFirst({
        where: { holidayDate: targetDate, isActive: true },
      }),
      this.prisma.doctorSchedule.findMany({
        where: {
          doctorId: query.doctorId,
          dayOfWeek,
          isActive: true,
          validFrom: { lte: targetDate },
          OR: [{ validTo: null }, { validTo: { gte: targetDate } }],
          ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
        },
        include: SCHEDULE_INCLUDE,
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.doctorScheduleException.findMany({
        where: {
          doctorId: query.doctorId,
          isActive: true,
          startsAt: { lt: dayEndLima },
          endsAt: { gt: dayStartLima },
        },
      }),
      this.prisma.appointment.findMany({
        where: {
          doctorId: query.doctorId,
          deletedAt: null,
          status: {
            notIn: [
              AppointmentStatus.CANCELLED,
              AppointmentStatus.NO_SHOW,
              AppointmentStatus.RESCHEDULED,
            ],
          },
          startsAt: { lt: dayEndLima },
          endsAt: { gt: dayStartLima },
        },
        select: { startsAt: true, endsAt: true },
      }),
    ]);

    if (holiday) {
      return {
        date: query.date,
        dayOfWeek,
        availabilityMode: doctor?.availabilityMode ?? 'FIXED',
        isHoliday: true,
        holidayName: holiday.name,
        slots: [],
      };
    }

    const blockingExceptions = exceptions.filter((e) =>
      BLOCKING_EXCEPTION_TYPES.has(e.exceptionType),
    );

    const slots: Array<{
      startTime: string;
      endTime: string;
      startsAt: string;
      endsAt: string;
      specialtyId: string;
      specialtyName: string;
      consultingRoomId: string | null;
      consultingRoomCode: string | null;
      available: boolean;
      blockedReason: string | null;
    }> = [];

    for (const sched of schedules) {
      const windows = generateSlotWindows({
        startMin: utcTimeToMinutes(sched.startTime),
        endMin: utcTimeToMinutes(sched.endTime),
        breakStartMin: sched.breakStartTime ? utcTimeToMinutes(sched.breakStartTime) : null,
        breakEndMin: sched.breakEndTime ? utcTimeToMinutes(sched.breakEndTime) : null,
        slotDurationMin: sched.slotDurationMin,
      });

      for (const win of windows) {
        const startStr = minutesToTimeString(win.startMin);
        const endStr = minutesToTimeString(win.endMin);
        const slotStart = new Date(`${query.date}T${startStr}:00-05:00`);
        const slotEnd = new Date(`${query.date}T${endStr}:00-05:00`);

        const matchedException = blockingExceptions.find(
          (ex) => ex.startsAt < slotEnd && ex.endsAt > slotStart,
        );
        const matchedAppt = appointments.find(
          (ap) => ap.startsAt < slotEnd && ap.endsAt > slotStart,
        );

        const blockedReason = matchedException
          ? `${matchedException.exceptionType}: ${matchedException.reason}`
          : matchedAppt
            ? 'BOOKED'
            : null;

        slots.push({
          startTime: startStr,
          endTime: endStr,
          startsAt: slotStart.toISOString(),
          endsAt: slotEnd.toISOString(),
          specialtyId: sched.specialtyId,
          specialtyName: sched.specialty.name,
          consultingRoomId: sched.consultingRoomId,
          consultingRoomCode: sched.consultingRoom?.code ?? null,
          available: blockedReason === null,
          blockedReason,
        });
      }
    }

    // Especialistas por llamada (ON_CALL) sin grilla fija: generar bloques flexibles 08:00–20:00
    if (schedules.length === 0 && doctor?.availabilityMode === 'ON_CALL') {
      const matchedSpec =
        doctor.doctorSpecialties.find((ds) =>
          query.specialtyId ? ds.specialtyId === query.specialtyId : ds.isPrimary,
        ) ?? doctor.doctorSpecialties[0];

      if (matchedSpec) {
        const windows = generateSlotWindows({
          startMin: 8 * 60,
          endMin: 20 * 60,
          breakStartMin: null,
          breakEndMin: null,
          slotDurationMin: doctor.defaultSlotDurationMin || 20,
        });

        for (const win of windows) {
          const startStr = minutesToTimeString(win.startMin);
          const endStr = minutesToTimeString(win.endMin);
          const slotStart = new Date(`${query.date}T${startStr}:00-05:00`);
          const slotEnd = new Date(`${query.date}T${endStr}:00-05:00`);

          const matchedException = blockingExceptions.find(
            (ex) => ex.startsAt < slotEnd && ex.endsAt > slotStart,
          );
          const matchedAppt = appointments.find(
            (ap) => ap.startsAt < slotEnd && ap.endsAt > slotStart,
          );

          const blockedReason = matchedException
            ? `${matchedException.exceptionType}: ${matchedException.reason}`
            : matchedAppt
              ? 'BOOKED'
              : null;

          slots.push({
            startTime: startStr,
            endTime: endStr,
            startsAt: slotStart.toISOString(),
            endsAt: slotEnd.toISOString(),
            specialtyId: matchedSpec.specialtyId,
            specialtyName: matchedSpec.specialty.name,
            consultingRoomId: null,
            consultingRoomCode: null,
            available: blockedReason === null,
            blockedReason,
          });
        }
      }
    }

    return {
      date: query.date,
      dayOfWeek,
      availabilityMode: doctor?.availabilityMode ?? 'FIXED',
      isHoliday: false,
      holidayName: null,
      slots,
    };
  }
}
