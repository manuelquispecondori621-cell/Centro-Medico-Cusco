import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  AppointmentType,
  AuditOutcome,
  BookingChannel,
  Prisma,
  QueuePriority,
  ScheduleExceptionType,
  WaitingQueueStatus,
} from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { parseIsoCalendarDate } from '../patients/age.util';
import { formatUtcTime, timeRangesOverlap, utcTimeToMinutes } from '../schedules/time.util';
import {
  AGENDA_APPOINTMENT_STATUSES,
  type AgendaAppointmentStatus,
  canTransitionAgendaStatus,
  dbStatusesForFilter,
  getAllowedNextAgendaStatuses,
  parseStatusInputToDb,
  SLOT_RELEASING_DB_STATUSES,
  toAgendaStatus,
} from './appointment-status.util';
import type {
  CancelAppointmentDto,
  ChangeAppointmentStatusDto,
  CheckInAppointmentDto,
  CreateAppointmentDto,
  QueryAppointmentsDto,
  QueryDailyAppointmentsDto,
  QueryWaitingQueueDto,
  QueryWeeklyAppointmentsDto,
  UpdateAppointmentDto,
  UpdateWaitingQueueEntryDto,
} from './dto/appointments.dto';
import {
  addDaysToIsoDate,
  getLimaDayBounds,
  getMondayOfIsoWeek,
  getTodayLimaDateStr,
  toLimaParts,
} from './lima-date.util';
import { buildWhatsappReminderLink } from './whatsapp-reminder.util';

const BLOCKING_EXCEPTION_TYPES = new Set<ScheduleExceptionType>([
  ScheduleExceptionType.BLOCKED,
  ScheduleExceptionType.VACATION,
  ScheduleExceptionType.MEDICAL_LEAVE,
]);

const EXTRA_WINDOW_EXCEPTION_TYPES = new Set<ScheduleExceptionType>([
  ScheduleExceptionType.EXTRA_SHIFT,
  ScheduleExceptionType.RESCHEDULED_WINDOW,
]);

const PRIORITY_RANK: Record<QueuePriority, number> = {
  [QueuePriority.URGENT]: 0,
  [QueuePriority.PREFERENTIAL]: 1,
  [QueuePriority.NORMAL]: 2,
};

const USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  secondLastName: true,
} satisfies Prisma.UserSelect;

const APPOINTMENT_INCLUDE = {
  patient: {
    select: {
      id: true,
      medicalRecordNumber: true,
      firstName: true,
      lastName: true,
      secondLastName: true,
      phone: true,
      whatsappPhone: true,
      whatsappOptIn: true,
      identifiers: {
        where: { deletedAt: null, isPrimary: true },
        take: 1,
        select: { identifierType: true, identifierNumber: true },
      },
    },
  },
  doctor: {
    select: {
      id: true,
      shortCode: true,
      cmpNumber: true,
      user: { select: { firstName: true, lastName: true, secondLastName: true } },
    },
  },
  specialty: { select: { id: true, code: true, name: true, defaultDurationMin: true } },
  consultingRoom: { select: { id: true, code: true, name: true, floor: true } },
  createdByUser: { select: USER_SUMMARY_SELECT },
  updatedByUser: { select: USER_SUMMARY_SELECT },
  cancelledByUser: { select: USER_SUMMARY_SELECT },
  waitingQueueEntry: {
    include: {
      consultingRoom: { select: { id: true, code: true, name: true } },
    },
  },
} satisfies Prisma.AppointmentInclude;

const APPOINTMENT_DETAIL_INCLUDE = {
  ...APPOINTMENT_INCLUDE,
  statusHistory: {
    orderBy: { changedAt: 'asc' as const },
    include: {
      changedByUser: { select: USER_SUMMARY_SELECT },
    },
  },
} satisfies Prisma.AppointmentInclude;

type AppointmentRow = Prisma.AppointmentGetPayload<{ include: typeof APPOINTMENT_INCLUDE }>;
type AppointmentDetailRow = Prisma.AppointmentGetPayload<{
  include: typeof APPOINTMENT_DETAIL_INCLUDE;
}>;

function formatPersonName(parts: {
  firstName: string;
  lastName: string;
  secondLastName?: string | null;
}): string {
  return [parts.firstName, parts.lastName, parts.secondLastName].filter(Boolean).join(' ');
}

function serializeUserSummary(
  user: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
    secondLastName: string | null;
  } | null,
) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    fullName: formatPersonName(user),
  };
}

function generateAppointmentCode(limaDateStr: string): string {
  const compact = limaDateStr.replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `CIT-${compact}-${suffix}`;
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private serializeAppointment(row: AppointmentRow) {
    const startLima = toLimaParts(row.startsAt);
    const endLima = toLimaParts(row.endsAt);
    const patientFullName = formatPersonName(row.patient);
    const doctorFullName = formatPersonName(row.doctor.user);
    const primaryId = row.patient.identifiers[0] ?? null;
    const status = toAgendaStatus(row.status);

    const whatsappReminder = buildWhatsappReminderLink({
      appointmentCode: row.appointmentCode,
      dbStatus: row.status,
      startsAt: row.startsAt,
      patientFirstName: row.patient.firstName,
      patientWhatsappPhone: row.patient.whatsappPhone,
      patientPhone: row.patient.phone,
      patientWhatsappOptIn: row.patient.whatsappOptIn,
      doctorFullName,
      specialtyName: row.specialty.name,
      consultingRoomName: row.consultingRoom?.name ?? null,
    });

    return {
      id: row.id,
      appointmentCode: row.appointmentCode,
      status,
      dbStatus: row.status,
      allowedNextStatuses: getAllowedNextAgendaStatuses(row.status),
      paymentStatusDecoupled: true as const,
      date: startLima.dateStr,
      startTime: startLima.timeStr,
      endTime: endLima.timeStr,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      durationMin: Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60_000),
      appointmentType: row.appointmentType,
      bookingChannel: row.bookingChannel,
      reason: row.reason,
      cancellationReason: row.cancellationReason,
      cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
      version: row.version,
      patient: {
        id: row.patient.id,
        medicalRecordNumber: row.patient.medicalRecordNumber,
        fullName: patientFullName,
        firstName: row.patient.firstName,
        lastName: row.patient.lastName,
        secondLastName: row.patient.secondLastName,
        phone: row.patient.phone,
        whatsappPhone: row.patient.whatsappPhone,
        whatsappOptIn: row.patient.whatsappOptIn,
        primaryIdentifier: primaryId,
      },
      doctor: {
        id: row.doctor.id,
        shortCode: row.doctor.shortCode,
        cmpNumber: row.doctor.cmpNumber,
        fullName: doctorFullName,
      },
      specialty: row.specialty,
      consultingRoom: row.consultingRoom,
      waitingQueue: row.waitingQueueEntry
        ? {
            id: row.waitingQueueEntry.id,
            ticketNumber: row.waitingQueueEntry.ticketNumber,
            queueDate: row.waitingQueueEntry.queueDate.toISOString().slice(0, 10),
            priority: row.waitingQueueEntry.priority,
            status: row.waitingQueueEntry.status,
            checkedInAt: row.waitingQueueEntry.checkedInAt.toISOString(),
            calledAt: row.waitingQueueEntry.calledAt?.toISOString() ?? null,
            attendedAt: row.waitingQueueEntry.attendedAt?.toISOString() ?? null,
            completedAt: row.waitingQueueEntry.completedAt?.toISOString() ?? null,
            consultingRoom: row.waitingQueueEntry.consultingRoom,
          }
        : null,
      whatsappReminder,
      createdBy: serializeUserSummary(row.createdByUser),
      updatedBy: serializeUserSummary(row.updatedByUser),
      cancelledBy: serializeUserSummary(row.cancelledByUser),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private serializeAppointmentDetail(row: AppointmentDetailRow) {
    return {
      ...this.serializeAppointment(row),
      statusHistory: row.statusHistory.map((h) => ({
        id: h.id,
        previousStatus: h.previousStatus ? toAgendaStatus(h.previousStatus) : null,
        previousDbStatus: h.previousStatus,
        newStatus: toAgendaStatus(h.newStatus),
        newDbStatus: h.newStatus,
        reason: h.reason,
        changedBy: serializeUserSummary(h.changedByUser),
        changedAt: h.changedAt.toISOString(),
      })),
    };
  }

  private summarizeByStatus(items: Array<{ status: AgendaAppointmentStatus }>) {
    const byStatus: Record<AgendaAppointmentStatus, number> = {
      PROGRAMADA: 0,
      EN_ESPERA: 0,
      EN_CONSULTA: 0,
      ATENDIDA: 0,
      CANCELADA: 0,
      NO_ASISTIO: 0,
    };
    for (const item of items) {
      byStatus[item.status] += 1;
    }
    return { total: items.length, byStatus };
  }

  private rethrowPostgresConcurrencyError(err: unknown): never {
    const message = err instanceof Error ? err.message : String(err);
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';

    if (
      message.includes('appointments_no_overlapping_doctor_slot_excl') ||
      message.includes('23P01')
    ) {
      if (message.includes('appointments_no_overlapping_room_slot_excl')) {
        throw new ConflictException({
          error: 'CONSULTING_ROOM_CONFLICT',
          message: 'El consultorio físico ya tiene una cita reservada en el rango horario indicado',
        });
      }
      throw new ConflictException({
        error: 'APPOINTMENT_SLOT_CONFLICT',
        message: 'El médico ya tiene una cita activa reservada en el rango horario indicado',
      });
    }

    if (message.includes('excepción de agenda bloqueante') || message.includes('P0001')) {
      throw new ConflictException({
        error: 'SCHEDULE_EXCEPTION_CONFLICT',
        message: 'El médico tiene una excepción bloqueante activa en el horario solicitado',
      });
    }

    if (code === 'P2002') {
      throw new ConflictException({
        error: 'APPOINTMENT_CONFLICT',
        message: 'Conflicto de concurrencia al registrar la cita; intente nuevamente',
      });
    }

    throw err;
  }

  /**
   * Valida dentro de una transacción PostgreSQL (con bloqueo consultivo por médico)
   * que el rango horario pertenece al horario vigente del médico, no cae en feriado,
   * descanso ni excepción bloqueante, y no se solapa con otra cita del médico o consultorio.
   */
  private async validateAndResolveSlotInTx(
    tx: Prisma.TransactionClient,
    params: {
      doctorId: string;
      specialtyId: string;
      requestedConsultingRoomId: string | null | undefined;
      startsAt: Date;
      endsAt: Date;
      excludeAppointmentId?: string;
    },
  ): Promise<{ resolvedConsultingRoomId: string | null }> {
    if (Number.isNaN(params.startsAt.getTime()) || Number.isNaN(params.endsAt.getTime())) {
      throw new BadRequestException('Fechas de inicio o fin inválidas');
    }

    if (params.endsAt <= params.startsAt) {
      throw new BadRequestException('La hora de fin debe ser posterior a la hora de inicio');
    }

    const durationMin = (params.endsAt.getTime() - params.startsAt.getTime()) / 60_000;
    if (durationMin < 5 || durationMin > 240) {
      throw new BadRequestException('La duración de la cita debe estar entre 5 y 240 minutos');
    }

    const startLima = toLimaParts(params.startsAt);
    const endLima = toLimaParts(params.endsAt);
    if (startLima.dateStr !== endLima.dateStr) {
      throw new BadRequestException(
        'La cita debe iniciar y finalizar dentro del mismo día calendario (America/Lima)',
      );
    }

    // Serializa concurrencia de reserva/modificación para el mismo médico a nivel PostgreSQL
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.doctorId}))`;

    const [doctor, specialty, doctorSpecialty] = await Promise.all([
      tx.doctor.findFirst({
        where: { id: params.doctorId, deletedAt: null },
        select: { id: true, isActive: true },
      }),
      tx.specialty.findFirst({
        where: { id: params.specialtyId, deletedAt: null },
        select: { id: true, isActive: true },
      }),
      tx.doctorSpecialty.findFirst({
        where: {
          doctorId: params.doctorId,
          specialtyId: params.specialtyId,
          isActive: true,
        },
        select: { id: true },
      }),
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
        message: 'El médico seleccionado no atiende la especialidad indicada',
      });
    }

    const targetCalendarDate = parseIsoCalendarDate(startLima.dateStr);

    // 1. Verificar feriados activos
    const holiday = await tx.clinicHoliday.findFirst({
      where: { holidayDate: targetCalendarDate, isActive: true },
      select: { id: true, name: true },
    });
    if (holiday) {
      throw new ConflictException({
        error: 'CLINIC_HOLIDAY_BLOCKED',
        message: `No se puede agendar el ${startLima.dateStr} porque es feriado activo (${holiday.name})`,
      });
    }

    // 2. Consultar excepciones activas que solapen el rango solicitado
    const overlappingExceptions = await tx.doctorScheduleException.findMany({
      where: {
        doctorId: params.doctorId,
        isActive: true,
        startsAt: { lt: params.endsAt },
        endsAt: { gt: params.startsAt },
      },
      select: {
        id: true,
        exceptionType: true,
        startsAt: true,
        endsAt: true,
        reason: true,
        consultingRoomId: true,
      },
    });

    const blockingExc = overlappingExceptions.find((e) =>
      BLOCKING_EXCEPTION_TYPES.has(e.exceptionType),
    );
    if (blockingExc) {
      throw new ConflictException({
        error: 'SCHEDULE_EXCEPTION_CONFLICT',
        message: `El médico tiene un bloqueo activo (${blockingExc.exceptionType}): ${blockingExc.reason}`,
      });
    }

    // 3. Verificar pertenencia a horario regular vigente (respetando descansos) o turno extra
    const activeSchedules = await tx.doctorSchedule.findMany({
      where: {
        doctorId: params.doctorId,
        specialtyId: params.specialtyId,
        dayOfWeek: startLima.dayOfWeek,
        isActive: true,
        validFrom: { lte: targetCalendarDate },
        OR: [{ validTo: null }, { validTo: { gte: targetCalendarDate } }],
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        breakStartTime: true,
        breakEndTime: true,
        consultingRoomId: true,
      },
    });

    let matchedScheduleRoomId: string | null = null;
    let fitsRegularSchedule = false;
    let blockedByBreak = false;

    for (const sched of activeSchedules) {
      const schedStartMin = utcTimeToMinutes(sched.startTime);
      const schedEndMin = utcTimeToMinutes(sched.endTime);

      if (startLima.minutesOfDay >= schedStartMin && endLima.minutesOfDay <= schedEndMin) {
        if (sched.breakStartTime && sched.breakEndTime) {
          const breakStartMin = utcTimeToMinutes(sched.breakStartTime);
          const breakEndMin = utcTimeToMinutes(sched.breakEndTime);
          if (
            timeRangesOverlap(
              startLima.minutesOfDay,
              endLima.minutesOfDay,
              breakStartMin,
              breakEndMin,
            )
          ) {
            blockedByBreak = true;
            continue;
          }
        }
        fitsRegularSchedule = true;
        matchedScheduleRoomId = sched.consultingRoomId;
        break;
      }
    }

    const coveringExtraShift = overlappingExceptions.find(
      (e) =>
        EXTRA_WINDOW_EXCEPTION_TYPES.has(e.exceptionType) &&
        e.startsAt <= params.startsAt &&
        e.endsAt >= params.endsAt,
    );

    if (!fitsRegularSchedule && !coveringExtraShift) {
      if (blockedByBreak) {
        throw new ConflictException({
          error: 'OUTSIDE_DOCTOR_SCHEDULE',
          message: 'El horario solicitado coincide con el descanso intrajornada del médico',
        });
      }
      const availableWindows = activeSchedules
        .map((s) => `${formatUtcTime(s.startTime)}-${formatUtcTime(s.endTime)}`)
        .join(', ');
      throw new ConflictException({
        error: 'OUTSIDE_DOCTOR_SCHEDULE',
        message: availableWindows
          ? `El horario ${startLima.timeStr}-${endLima.timeStr} está fuera del horario vigente del médico (${availableWindows})`
          : `El médico no tiene horario de atención vigente para esa especialidad el ${startLima.dateStr}`,
      });
    }

    const resolvedConsultingRoomId =
      params.requestedConsultingRoomId !== undefined
        ? params.requestedConsultingRoomId
        : (matchedScheduleRoomId ?? coveringExtraShift?.consultingRoomId ?? null);

    if (resolvedConsultingRoomId) {
      const room = await tx.consultingRoom.findFirst({
        where: { id: resolvedConsultingRoomId, deletedAt: null },
        select: { id: true, isActive: true },
      });
      if (!room || !room.isActive) {
        throw new ConflictException({
          error: 'INACTIVE_CONSULTING_ROOM',
          message: 'El consultorio seleccionado no existe o se encuentra inactivo',
        });
      }
    }

    // 4. Verificar doble reserva por médico
    const overlappingDoctorAppt = await tx.appointment.findFirst({
      where: {
        doctorId: params.doctorId,
        deletedAt: null,
        status: { notIn: SLOT_RELEASING_DB_STATUSES },
        startsAt: { lt: params.endsAt },
        endsAt: { gt: params.startsAt },
        ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
      },
      select: { id: true, appointmentCode: true, startsAt: true, endsAt: true },
    });

    if (overlappingDoctorAppt) {
      throw new ConflictException({
        error: 'APPOINTMENT_SLOT_CONFLICT',
        message: `El médico ya tiene una cita reservada (${overlappingDoctorAppt.appointmentCode}) en el horario solicitado`,
      });
    }

    // 5. Verificar doble reserva por consultorio físico
    if (resolvedConsultingRoomId) {
      const overlappingRoomAppt = await tx.appointment.findFirst({
        where: {
          consultingRoomId: resolvedConsultingRoomId,
          deletedAt: null,
          status: { notIn: SLOT_RELEASING_DB_STATUSES },
          startsAt: { lt: params.endsAt },
          endsAt: { gt: params.startsAt },
          ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
        },
        select: { id: true, appointmentCode: true },
      });

      if (overlappingRoomAppt) {
        throw new ConflictException({
          error: 'CONSULTING_ROOM_CONFLICT',
          message: `El consultorio ya está ocupado por la cita ${overlappingRoomAppt.appointmentCode} en ese horario`,
        });
      }
    }

    return { resolvedConsultingRoomId };
  }

  // ==================== CREATE APPOINTMENT ====================

  async createAppointment(
    dto: CreateAppointmentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, deletedAt: null },
      select: { id: true, isActive: true, isDeceased: true },
    });
    if (!patient || !patient.isActive || patient.isDeceased) {
      throw new ConflictException({
        error: 'INACTIVE_PATIENT',
        message: 'El paciente seleccionado no existe, está inactivo o figura como fallecido',
      });
    }

    const startLima = toLimaParts(startsAt);

    let created: AppointmentDetailRow;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const { resolvedConsultingRoomId } = await this.validateAndResolveSlotInTx(tx, {
          doctorId: dto.doctorId,
          specialtyId: dto.specialtyId,
          requestedConsultingRoomId: dto.consultingRoomId,
          startsAt,
          endsAt,
        });

        const appointment = await tx.appointment.create({
          data: {
            appointmentCode: generateAppointmentCode(startLima.dateStr),
            patientId: dto.patientId,
            doctorId: dto.doctorId,
            specialtyId: dto.specialtyId,
            consultingRoomId: resolvedConsultingRoomId,
            startsAt,
            endsAt,
            appointmentType: dto.appointmentType ?? AppointmentType.FIRST_VISIT,
            bookingChannel: dto.bookingChannel ?? BookingChannel.FRONT_DESK,
            status: AppointmentStatus.SCHEDULED,
            reason: dto.reason?.trim() || null,
            createdByUserId: actor.userId,
          },
        });

        await tx.appointmentStatusHistory.create({
          data: {
            appointmentId: appointment.id,
            previousStatus: null,
            newStatus: AppointmentStatus.SCHEDULED,
            reason: dto.reason?.trim() || 'Cita programada desde recepción',
            changedByUserId: actor.userId,
          },
        });

        return tx.appointment.findUniqueOrThrow({
          where: { id: appointment.id },
          include: APPOINTMENT_DETAIL_INCLUDE,
        });
      });
    } catch (err) {
      this.rethrowPostgresConcurrencyError(err);
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'APPOINTMENT_CREATED',
      entityName: 'appointments',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        appointmentCode: created.appointmentCode,
        patientId: created.patientId,
        doctorId: created.doctorId,
        specialtyId: created.specialtyId,
        startsAt: created.startsAt.toISOString(),
        endsAt: created.endsAt.toISOString(),
        status: toAgendaStatus(created.status),
      },
    });

    return this.serializeAppointmentDetail(created);
  }

  // ==================== UPDATE / RESCHEDULE APPOINTMENT ====================

  async updateAppointment(
    id: string,
    dto: UpdateAppointmentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    let updated: AppointmentDetailRow;
    let previousSnapshot: Record<string, unknown> = {};

    try {
      updated = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.appointment.findFirst({
          where: { id, deletedAt: null },
        });
        if (!existing) {
          throw new NotFoundException('Cita no encontrada');
        }

        if (dto.version !== undefined && dto.version !== existing.version) {
          throw new ConflictException({
            error: 'APPOINTMENT_VERSION_CONFLICT',
            message:
              'La cita fue modificada por otro usuario. Recargue la agenda antes de guardar cambios.',
          });
        }

        const currentAgendaStatus = toAgendaStatus(existing.status);
        const isReschedulingTimeOrDoctor =
          dto.startsAt !== undefined ||
          dto.endsAt !== undefined ||
          (dto.doctorId !== undefined && dto.doctorId !== existing.doctorId) ||
          (dto.specialtyId !== undefined && dto.specialtyId !== existing.specialtyId);

        if (
          currentAgendaStatus === 'ATENDIDA' ||
          currentAgendaStatus === 'CANCELADA' ||
          currentAgendaStatus === 'NO_ASISTIO'
        ) {
          throw new ConflictException({
            error: 'APPOINTMENT_NOT_MODIFIABLE',
            message: `No se puede modificar una cita en estado ${currentAgendaStatus}`,
          });
        }

        if (isReschedulingTimeOrDoctor && currentAgendaStatus !== 'PROGRAMADA') {
          throw new ConflictException({
            error: 'APPOINTMENT_NOT_RESCHEDULABLE',
            message: `Solo se puede reprogramar horario/médico cuando la cita está en estado PROGRAMADA (actual: ${currentAgendaStatus})`,
          });
        }

        const nextDoctorId = dto.doctorId ?? existing.doctorId;
        const nextSpecialtyId = dto.specialtyId ?? existing.specialtyId;
        const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
        const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;

        const { resolvedConsultingRoomId } = await this.validateAndResolveSlotInTx(tx, {
          doctorId: nextDoctorId,
          specialtyId: nextSpecialtyId,
          requestedConsultingRoomId:
            dto.consultingRoomId !== undefined ? dto.consultingRoomId : existing.consultingRoomId,
          startsAt: nextStartsAt,
          endsAt: nextEndsAt,
          excludeAppointmentId: existing.id,
        });

        previousSnapshot = {
          doctorId: existing.doctorId,
          specialtyId: existing.specialtyId,
          consultingRoomId: existing.consultingRoomId,
          startsAt: existing.startsAt.toISOString(),
          endsAt: existing.endsAt.toISOString(),
          reason: existing.reason,
          version: existing.version,
        };

        await tx.appointment.update({
          where: { id: existing.id },
          data: {
            doctorId: nextDoctorId,
            specialtyId: nextSpecialtyId,
            consultingRoomId: resolvedConsultingRoomId,
            startsAt: nextStartsAt,
            endsAt: nextEndsAt,
            ...(dto.appointmentType !== undefined ? { appointmentType: dto.appointmentType } : {}),
            ...(dto.bookingChannel !== undefined ? { bookingChannel: dto.bookingChannel } : {}),
            ...(dto.reason !== undefined ? { reason: dto.reason.trim() || null } : {}),
            version: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });

        if (isReschedulingTimeOrDoctor) {
          const nextLima = toLimaParts(nextStartsAt);
          await tx.appointmentStatusHistory.create({
            data: {
              appointmentId: existing.id,
              previousStatus: existing.status,
              newStatus: existing.status,
              reason: `Cita modificada/reprogramada para ${nextLima.dateStr} ${nextLima.timeStr}`,
              changedByUserId: actor.userId,
            },
          });
        }

        return tx.appointment.findUniqueOrThrow({
          where: { id: existing.id },
          include: APPOINTMENT_DETAIL_INCLUDE,
        });
      });
    } catch (err) {
      this.rethrowPostgresConcurrencyError(err);
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'APPOINTMENT_UPDATED',
      entityName: 'appointments',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: previousSnapshot,
      newValues: {
        doctorId: updated.doctorId,
        specialtyId: updated.specialtyId,
        consultingRoomId: updated.consultingRoomId,
        startsAt: updated.startsAt.toISOString(),
        endsAt: updated.endsAt.toISOString(),
        version: updated.version,
      },
    });

    return this.serializeAppointmentDetail(updated);
  }

  // ==================== CANCEL APPOINTMENT WITH REASON ====================

  async cancelAppointment(
    id: string,
    dto: CancelAppointmentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    return this.changeAppointmentStatus(
      id,
      { status: 'CANCELADA', reason: dto.reason },
      actor,
      request,
    );
  }

  // ==================== CHECK-IN (REGISTRAR LLEGADA + COLA DE ESPERA) ====================

  async checkInAppointment(
    id: string,
    dto: CheckInAppointmentDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.appointment.findFirst({
        where: { id, deletedAt: null },
        include: { waitingQueueEntry: true },
      });
      if (!existing) {
        throw new NotFoundException('Cita no encontrada');
      }

      if (!canTransitionAgendaStatus(existing.status, AppointmentStatus.CHECKED_IN)) {
        throw new ConflictException({
          error: 'INVALID_APPOINTMENT_STATUS_TRANSITION',
          message: `No se puede registrar llegada desde el estado ${toAgendaStatus(existing.status)}`,
        });
      }

      const targetRoomId = dto.consultingRoomId ?? existing.consultingRoomId ?? null;
      if (targetRoomId) {
        const room = await tx.consultingRoom.findFirst({
          where: { id: targetRoomId, deletedAt: null, isActive: true },
          select: { id: true },
        });
        if (!room) {
          throw new ConflictException({
            error: 'INACTIVE_CONSULTING_ROOM',
            message: 'El consultorio seleccionado no existe o está inactivo',
          });
        }
      }

      const queueDateStr = toLimaParts(existing.startsAt).dateStr;
      const queueDate = parseIsoCalendarDate(queueDateStr);

      await tx.appointment.update({
        where: { id: existing.id },
        data: {
          status: AppointmentStatus.CHECKED_IN,
          consultingRoomId: targetRoomId,
          version: { increment: 1 },
          updatedByUserId: actor.userId,
        },
      });

      await tx.appointmentStatusHistory.create({
        data: {
          appointmentId: existing.id,
          previousStatus: existing.status,
          newStatus: AppointmentStatus.CHECKED_IN,
          reason: dto.note?.trim() || 'Llegada registrada en recepción',
          changedByUserId: actor.userId,
        },
      });

      if (!existing.waitingQueueEntry) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`waiting_queue:${queueDateStr}`}))`;
        const countForDay = await tx.waitingQueueEntry.count({
          where: { queueDate },
        });
        const ticketNumber = `T-${String(countForDay + 1).padStart(3, '0')}`;

        await tx.waitingQueueEntry.create({
          data: {
            appointmentId: existing.id,
            consultingRoomId: targetRoomId,
            ticketNumber,
            queueDate,
            priority: dto.priority ?? QueuePriority.NORMAL,
            status: WaitingQueueStatus.WAITING,
            checkedInAt: new Date(),
            createdByUserId: actor.userId,
          },
        });
      }

      return tx.appointment.findUniqueOrThrow({
        where: { id: existing.id },
        include: APPOINTMENT_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'APPOINTMENT_CHECKED_IN',
      entityName: 'appointments',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        status: toAgendaStatus(updated.status),
        ticketNumber: updated.waitingQueueEntry?.ticketNumber ?? null,
        priority: updated.waitingQueueEntry?.priority ?? null,
      },
    });

    return this.serializeAppointmentDetail(updated);
  }

  // ==================== CHANGE STATUS (STATE MACHINE + QUEUE SYNC) ====================

  async changeAppointmentStatus(
    id: string,
    dto: ChangeAppointmentStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const targetDbStatus = parseStatusInputToDb(dto.status);
    const targetAgendaStatus = toAgendaStatus(targetDbStatus);
    const trimmedReason = dto.reason?.trim() || null;

    if (targetAgendaStatus === 'CANCELADA' && (!trimmedReason || trimmedReason.length < 3)) {
      throw new BadRequestException(
        'Para cancelar una cita es obligatorio indicar un motivo de cancelación (mínimo 3 caracteres)',
      );
    }

    if (targetAgendaStatus === 'EN_ESPERA') {
      return this.checkInAppointment(
        id,
        { priority: dto.priority, note: trimmedReason ?? undefined },
        actor,
        request,
      );
    }

    let previousAgendaStatus: AgendaAppointmentStatus = 'PROGRAMADA';
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.appointment.findFirst({
        where: { id, deletedAt: null },
        include: { waitingQueueEntry: true },
      });
      if (!existing) {
        throw new NotFoundException('Cita no encontrada');
      }

      if (dto.version !== undefined && dto.version !== existing.version) {
        throw new ConflictException({
          error: 'APPOINTMENT_VERSION_CONFLICT',
          message:
            'La cita fue modificada por otro usuario. Recargue la agenda antes de cambiar su estado.',
        });
      }

      previousAgendaStatus = toAgendaStatus(existing.status);

      if (!canTransitionAgendaStatus(existing.status, targetDbStatus)) {
        throw new ConflictException({
          error: 'INVALID_APPOINTMENT_STATUS_TRANSITION',
          message: `Transición de estado no permitida: ${previousAgendaStatus} -> ${targetAgendaStatus}`,
        });
      }

      const isCancel = targetDbStatus === AppointmentStatus.CANCELLED;

      await tx.appointment.update({
        where: { id: existing.id },
        data: {
          status: targetDbStatus,
          ...(isCancel
            ? {
                cancellationReason: trimmedReason,
                cancelledAt: now,
                cancelledByUserId: actor.userId,
              }
            : {}),
          version: { increment: 1 },
          updatedByUserId: actor.userId,
        },
      });

      await tx.appointmentStatusHistory.create({
        data: {
          appointmentId: existing.id,
          previousStatus: existing.status,
          newStatus: targetDbStatus,
          reason: trimmedReason ?? `Cambio de estado a ${targetAgendaStatus}`,
          changedByUserId: actor.userId,
        },
      });

      if (existing.waitingQueueEntry) {
        const queueUpdate: Prisma.WaitingQueueEntryUpdateInput = {
          updatedByUser: { connect: { id: actor.userId } },
        };

        if (targetDbStatus === AppointmentStatus.IN_CONSULTATION) {
          queueUpdate.status = WaitingQueueStatus.IN_ATTENTION;
          queueUpdate.calledAt = existing.waitingQueueEntry.calledAt ?? now;
          queueUpdate.attendedAt = now;
        } else if (targetDbStatus === AppointmentStatus.COMPLETED) {
          queueUpdate.status = WaitingQueueStatus.COMPLETED;
          queueUpdate.completedAt = now;
        } else if (targetDbStatus === AppointmentStatus.CANCELLED) {
          queueUpdate.status = WaitingQueueStatus.CANCELLED;
        } else if (targetDbStatus === AppointmentStatus.NO_SHOW) {
          queueUpdate.status = WaitingQueueStatus.SKIPPED;
        }

        await tx.waitingQueueEntry.update({
          where: { id: existing.waitingQueueEntry.id },
          data: queueUpdate,
        });
      }

      return tx.appointment.findUniqueOrThrow({
        where: { id: existing.id },
        include: APPOINTMENT_DETAIL_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action:
        targetDbStatus === AppointmentStatus.CANCELLED
          ? 'APPOINTMENT_CANCELLED'
          : 'APPOINTMENT_STATUS_CHANGED',
      entityName: 'appointments',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { status: previousAgendaStatus },
      newValues: {
        status: targetAgendaStatus,
        reason: trimmedReason,
      },
    });

    return this.serializeAppointmentDetail(updated);
  }

  // ==================== QUERIES: LIST, DAILY, WEEKLY, BY DOCTOR, BY SPECIALTY ====================

  async listAppointments(query: QueryAppointmentsDto) {
    const where: Prisma.AppointmentWhereInput = {
      deletedAt: null,
      ...(query.doctorId ? { doctorId: query.doctorId } : {}),
      ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
      ...(query.patientId ? { patientId: query.patientId } : {}),
    };

    if (query.date) {
      const { start, end } = getLimaDayBounds(query.date);
      where.startsAt = { gte: start, lte: end };
    } else if (query.dateFrom || query.dateTo) {
      where.startsAt = {
        ...(query.dateFrom ? { gte: getLimaDayBounds(query.dateFrom).start } : {}),
        ...(query.dateTo ? { lte: getLimaDayBounds(query.dateTo).end } : {}),
      };
    }

    if (query.status) {
      where.status = { in: dbStatusesForFilter(query.status) };
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { appointmentCode: { contains: q, mode: 'insensitive' } },
        { patient: { firstName: { contains: q, mode: 'insensitive' } } },
        { patient: { lastName: { contains: q, mode: 'insensitive' } } },
        { patient: { secondLastName: { contains: q, mode: 'insensitive' } } },
        { patient: { medicalRecordNumber: { contains: q, mode: 'insensitive' } } },
        {
          patient: {
            identifiers: {
              some: { deletedAt: null, identifierNumber: { contains: q, mode: 'insensitive' } },
            },
          },
        },
      ];
    }

    const rows = await this.prisma.appointment.findMany({
      where,
      include: APPOINTMENT_INCLUDE,
      orderBy: { startsAt: 'asc' },
    });

    const items = rows.map((row) => this.serializeAppointment(row));
    return {
      items,
      summary: this.summarizeByStatus(items),
      availableStatuses: AGENDA_APPOINTMENT_STATUSES,
    };
  }

  async getDailyAppointments(query: QueryDailyAppointmentsDto) {
    const date = query.date ?? getTodayLimaDateStr();
    const result = await this.listAppointments({
      date,
      doctorId: query.doctorId,
      specialtyId: query.specialtyId,
      status: query.status,
    });

    const holiday = await this.prisma.clinicHoliday.findFirst({
      where: { holidayDate: parseIsoCalendarDate(date), isActive: true },
      select: { name: true },
    });

    return {
      date,
      isHoliday: Boolean(holiday),
      holidayName: holiday?.name ?? null,
      items: result.items,
      summary: result.summary,
    };
  }

  async getWeeklyAppointments(query: QueryWeeklyAppointmentsDto) {
    const anchor = query.weekStart ?? getTodayLimaDateStr();
    const weekStart = getMondayOfIsoWeek(anchor);
    const weekEnd = addDaysToIsoDate(weekStart, 6);

    const [result, holidays] = await Promise.all([
      this.listAppointments({
        dateFrom: weekStart,
        dateTo: weekEnd,
        doctorId: query.doctorId,
        specialtyId: query.specialtyId,
        status: query.status,
      }),
      this.prisma.clinicHoliday.findMany({
        where: {
          isActive: true,
          holidayDate: {
            gte: parseIsoCalendarDate(weekStart),
            lte: parseIsoCalendarDate(weekEnd),
          },
        },
        select: { holidayDate: true, name: true },
      }),
    ]);

    const holidayByDate = new Map(
      holidays.map((h) => [h.holidayDate.toISOString().slice(0, 10), h.name]),
    );

    const days = Array.from({ length: 7 }, (_, idx) => {
      const dateStr = addDaysToIsoDate(weekStart, idx);
      const dayItems = result.items.filter((item) => item.date === dateStr);
      const holidayName = holidayByDate.get(dateStr) ?? null;
      return {
        date: dateStr,
        dayOfWeek: idx + 1,
        isHoliday: holidayName !== null,
        holidayName,
        appointments: dayItems,
        count: dayItems.length,
      };
    });

    return {
      weekStart,
      weekEnd,
      days,
      summary: result.summary,
    };
  }

  async getAppointmentsByDoctor(doctorId: string, query: QueryAppointmentsDto) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, deletedAt: null },
      select: { id: true },
    });
    if (!doctor) {
      throw new NotFoundException('Médico no encontrado');
    }
    return this.listAppointments({ ...query, doctorId });
  }

  async getAppointmentsBySpecialty(specialtyId: string, query: QueryAppointmentsDto) {
    const specialty = await this.prisma.specialty.findFirst({
      where: { id: specialtyId, deletedAt: null },
      select: { id: true },
    });
    if (!specialty) {
      throw new NotFoundException('Especialidad no encontrada');
    }
    return this.listAppointments({ ...query, specialtyId });
  }

  async getAppointmentById(id: string) {
    const row = await this.prisma.appointment.findFirst({
      where: { id, deletedAt: null },
      include: APPOINTMENT_DETAIL_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Cita no encontrada');
    }
    return this.serializeAppointmentDetail(row);
  }

  async getWhatsappReminder(id: string) {
    const detail = await this.getAppointmentById(id);
    return {
      appointmentId: detail.id,
      appointmentCode: detail.appointmentCode,
      appointmentStatus: detail.status,
      ...detail.whatsappReminder,
    };
  }

  // ==================== WAITING QUEUE MANAGEMENT ====================

  async listWaitingQueue(query: QueryWaitingQueueDto) {
    const dateStr = query.date ?? getTodayLimaDateStr();
    const queueDate = parseIsoCalendarDate(dateStr);

    const rows = await this.prisma.waitingQueueEntry.findMany({
      where: {
        queueDate,
        ...(query.consultingRoomId ? { consultingRoomId: query.consultingRoomId } : {}),
        appointment: {
          deletedAt: null,
          ...(query.doctorId ? { doctorId: query.doctorId } : {}),
          ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
        },
      },
      include: {
        consultingRoom: { select: { id: true, code: true, name: true, floor: true } },
        appointment: { include: APPOINTMENT_INCLUDE },
      },
      orderBy: [{ checkedInAt: 'asc' }],
    });

    const sorted = [...rows].sort((a, b) => {
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      return a.checkedInAt.getTime() - b.checkedInAt.getTime();
    });

    const nowMs = Date.now();
    const items = sorted.map((entry) => {
      const endRefMs = entry.attendedAt?.getTime() ?? entry.completedAt?.getTime() ?? nowMs;
      const waitMinutes = Math.max(
        0,
        Math.round((endRefMs - entry.checkedInAt.getTime()) / 60_000),
      );
      return {
        id: entry.id,
        ticketNumber: entry.ticketNumber,
        queueDate: entry.queueDate.toISOString().slice(0, 10),
        priority: entry.priority,
        queueStatus: entry.status,
        waitMinutes,
        checkedInAt: entry.checkedInAt.toISOString(),
        calledAt: entry.calledAt?.toISOString() ?? null,
        attendedAt: entry.attendedAt?.toISOString() ?? null,
        completedAt: entry.completedAt?.toISOString() ?? null,
        consultingRoom: entry.consultingRoom,
        appointment: this.serializeAppointment(entry.appointment),
      };
    });

    return {
      date: dateStr,
      summary: {
        total: items.length,
        waiting: items.filter(
          (i) =>
            i.queueStatus === WaitingQueueStatus.WAITING ||
            i.queueStatus === WaitingQueueStatus.CALLED,
        ).length,
        inAttention: items.filter((i) => i.queueStatus === WaitingQueueStatus.IN_ATTENTION).length,
        completed: items.filter((i) => i.queueStatus === WaitingQueueStatus.COMPLETED).length,
      },
      items,
    };
  }

  async updateWaitingQueueEntry(
    id: string,
    dto: UpdateWaitingQueueEntryDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.waitingQueueEntry.findUnique({
      where: { id },
      include: { appointment: true },
    });
    if (!existing) {
      throw new NotFoundException('Registro de cola de espera no encontrado');
    }

    if (dto.action === 'START_CONSULTATION') {
      return this.changeAppointmentStatus(
        existing.appointmentId,
        { status: 'EN_CONSULTA', reason: dto.reason ?? 'Paciente ingresó a consultorio' },
        actor,
        request,
      );
    }

    if (dto.action === 'COMPLETE') {
      return this.changeAppointmentStatus(
        existing.appointmentId,
        { status: 'ATENDIDA', reason: dto.reason ?? 'Atención finalizada' },
        actor,
        request,
      );
    }

    if (dto.action === 'SKIP') {
      return this.changeAppointmentStatus(
        existing.appointmentId,
        { status: 'NO_ASISTIO', reason: dto.reason ?? 'Paciente no respondió al llamado en sala' },
        actor,
        request,
      );
    }

    if (dto.action === 'CANCEL') {
      return this.changeAppointmentStatus(
        existing.appointmentId,
        {
          status: 'CANCELADA',
          reason: dto.reason?.trim() || 'Cancelado desde gestión de cola de espera',
        },
        actor,
        request,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.consultingRoomId) {
        const room = await tx.consultingRoom.findFirst({
          where: { id: dto.consultingRoomId, deletedAt: null, isActive: true },
          select: { id: true },
        });
        if (!room) {
          throw new ConflictException({
            error: 'INACTIVE_CONSULTING_ROOM',
            message: 'El consultorio seleccionado no existe o está inactivo',
          });
        }
      }

      const entry = await tx.waitingQueueEntry.update({
        where: { id },
        data: {
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.consultingRoomId !== undefined ? { consultingRoomId: dto.consultingRoomId } : {}),
          ...(dto.action === 'CALL'
            ? { status: WaitingQueueStatus.CALLED, calledAt: new Date() }
            : {}),
          updatedByUserId: actor.userId,
        },
      });

      if (dto.consultingRoomId !== undefined) {
        await tx.appointment.update({
          where: { id: existing.appointmentId },
          data: {
            consultingRoomId: dto.consultingRoomId,
            version: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });
      }

      return entry;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'WAITING_QUEUE_UPDATED',
      entityName: 'waiting_queue',
      entityId: updated.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        priority: updated.priority,
        status: updated.status,
        action: dto.action ?? null,
      },
    });

    return this.getAppointmentById(existing.appointmentId);
  }
}
