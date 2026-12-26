import { randomBytes, randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  AppointmentType,
  AuditOutcome,
  BookingChannel,
  DoctorAvailabilityMode,
  IdentityDocumentType,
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
import { normalizeAndValidateIdentifier } from '../patients/identifier.util';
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
import { BlankRecordPdfService } from './blank-record-pdf.service';
import type {
  CancelAppointmentDto,
  ChangeAppointmentStatusDto,
  CheckInAppointmentDto,
  CompleteTriageDto,
  CreateAppointmentDto,
  CreateWalkInAttentionDto,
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
    private readonly blankRecordPdfService: BlankRecordPdfService,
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
      blankRecordPdfUrl: `/api/v1/appointments/${row.id}/blank-record-pdf`,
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
        select: { id: true, isActive: true, availabilityMode: true },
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

    if (!fitsRegularSchedule && !coveringExtraShift && doctor.availabilityMode !== DoctorAvailabilityMode.ON_CALL) {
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

  // ==================== WALK-IN / ATENCIÓN RÁPIDA (1 CLIC) ====================

  async createWalkInAttention(
    dto: CreateWalkInAttentionDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!dto.patientId && !dto.newPatient) {
      throw new BadRequestException(
        'Debe seleccionar un paciente existente (patientId) o ingresar los datos del nuevo paciente (newPatient)',
      );
    }

    const now = new Date();
    const limaNow = toLimaParts(now);

    let created: AppointmentDetailRow;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        // 1. Resolver o crear paciente en un solo paso
        let resolvedPatientId = dto.patientId ?? null;
        if (!resolvedPatientId && dto.newPatient) {
          const normalizedId = normalizeAndValidateIdentifier(
            dto.newPatient.identifierType ?? IdentityDocumentType.DNI,
            dto.newPatient.identifierNumber,
          );

          const existingIdentifier = await tx.patientIdentifier.findFirst({
            where: {
              identifierType: normalizedId.identifierType,
              identifierNumber: normalizedId.identifierNumber,
              deletedAt: null,
            },
            include: { patient: { select: { id: true, isActive: true, isDeceased: true } } },
          });

          if (existingIdentifier && existingIdentifier.patient.isActive && !existingIdentifier.patient.isDeceased) {
            resolvedPatientId = existingIdentifier.patientId;
          } else {
            const birthDate = dto.newPatient.birthDate
              ? parseIsoCalendarDate(dto.newPatient.birthDate)
              : new Date('1990-01-01T00:00:00.000Z');

            const year = now.getUTCFullYear();
            let medicalRecordNumber = `HC-${year}-${String(randomInt(100000, 999999))}`;
            for (let attempt = 0; attempt < 5; attempt += 1) {
              const dup = await tx.patient.findUnique({
                where: { medicalRecordNumber },
                select: { id: true },
              });
              if (!dup) break;
              medicalRecordNumber = `HC-${year}-${String(randomInt(100000, 999999))}`;
            }

            const newPatient = await tx.patient.create({
              data: {
                medicalRecordNumber,
                firstName: dto.newPatient.firstName.trim(),
                lastName: dto.newPatient.lastName.trim(),
                secondLastName: dto.newPatient.secondLastName?.trim() || null,
                birthDate,
                biologicalSex: dto.newPatient.biologicalSex,
                phone: dto.newPatient.phone?.trim() || null,
                whatsappPhone: dto.newPatient.phone?.trim() || null,
                whatsappOptIn: Boolean(dto.newPatient.whatsappOptIn),
                isActive: true,
                createdByUserId: actor.userId,
                identifiers: {
                  create: {
                    identifierType: normalizedId.identifierType,
                    identifierNumber: normalizedId.identifierNumber,
                    isPrimary: true,
                    createdByUserId: actor.userId,
                  },
                },
              },
            });
            resolvedPatientId = newPatient.id;
          }
        }

        if (!resolvedPatientId) {
          throw new BadRequestException('No se pudo resolver el paciente para la atención rápida');
        }

        const patient = await tx.patient.findFirst({
          where: { id: resolvedPatientId, deletedAt: null },
          select: { id: true, isActive: true, isDeceased: true },
        });
        if (!patient || !patient.isActive || patient.isDeceased) {
          throw new ConflictException({
            error: 'INACTIVE_PATIENT',
            message: 'El paciente seleccionado no existe, está inactivo o figura como fallecido',
          });
        }

        // 2. Resolver especialidad y médico (prioriza médico fijo de la especialidad si no se especificó)
        const specialty = await tx.specialty.findFirst({
          where: { id: dto.specialtyId, isActive: true, deletedAt: null },
          select: { id: true, name: true, defaultDurationMin: true },
        });
        if (!specialty) {
          throw new ConflictException({
            error: 'INACTIVE_SPECIALTY',
            message: 'La especialidad seleccionada no existe o está inactiva',
          });
        }

        let doctorId = dto.doctorId ?? null;
        let slotDurationMin = specialty.defaultDurationMin || 20;

        if (doctorId) {
          const doc = await tx.doctor.findFirst({
            where: { id: doctorId, isActive: true, deletedAt: null },
            select: { id: true, defaultSlotDurationMin: true },
          });
          if (!doc) {
            throw new ConflictException({
              error: 'INACTIVE_DOCTOR',
              message: 'El médico seleccionado no existe o está inactivo',
            });
          }
          slotDurationMin = doc.defaultSlotDurationMin || slotDurationMin;
        } else {
          const candidates = await tx.doctor.findMany({
            where: {
              isActive: true,
              deletedAt: null,
              doctorSpecialties: { some: { specialtyId: specialty.id, isActive: true } },
            },
            select: { id: true, availabilityMode: true, defaultSlotDurationMin: true },
            orderBy: [{ availabilityMode: 'asc' }, { createdAt: 'asc' }],
          });
          const fallbackAny =
            candidates[0] ??
            (await tx.doctor.findFirst({
              where: { isActive: true, deletedAt: null },
              select: { id: true, availabilityMode: true, defaultSlotDurationMin: true },
              orderBy: [{ availabilityMode: 'asc' }, { createdAt: 'asc' }],
            }));
          if (!fallbackAny) {
            throw new ConflictException({
              error: 'NO_ACTIVE_DOCTOR',
              message: 'No hay ningún médico activo registrado en el sistema para asignar la atención',
            });
          }
          doctorId = fallbackAny.id;
          slotDurationMin = fallbackAny.defaultSlotDurationMin || slotDurationMin;
        }

        // 3. Buscar un bloque libre inmediato para este médico (sin exigir horario rígido)
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctorId}))`;
        const { start: dayStart, end: dayEnd } = getLimaDayBounds(limaNow.dateStr);
        const todaysDoctorAppts = await tx.appointment.findMany({
          where: {
            doctorId,
            deletedAt: null,
            status: { notIn: SLOT_RELEASING_DB_STATUSES },
            startsAt: { lt: dayEnd },
            endsAt: { gt: dayStart },
          },
          select: { startsAt: true, endsAt: true },
          orderBy: { startsAt: 'asc' },
        });

        const durationMs = Math.max(10, Math.min(slotDurationMin, 60)) * 60_000;
        let candidateStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
        let candidateEnd = new Date(candidateStart.getTime() + durationMs);

        for (let guard = 0; guard < 60; guard += 1) {
          const conflict = todaysDoctorAppts.find(
            (ap) => ap.startsAt < candidateEnd && ap.endsAt > candidateStart,
          );
          if (!conflict) break;
          candidateStart = new Date(conflict.endsAt.getTime());
          candidateEnd = new Date(candidateStart.getTime() + durationMs);
        }

        // 4. Crear cita directamente en CHECKED_IN + ingresar a cola de espera (triaje/consulta)
        const appointment = await tx.appointment.create({
          data: {
            appointmentCode: generateAppointmentCode(limaNow.dateStr),
            patientId: resolvedPatientId,
            doctorId,
            specialtyId: specialty.id,
            consultingRoomId: null,
            startsAt: candidateStart,
            endsAt: candidateEnd,
            appointmentType: AppointmentType.FIRST_VISIT,
            bookingChannel: BookingChannel.FRONT_DESK,
            status: AppointmentStatus.CHECKED_IN,
            reason: dto.reason?.trim() || null,
            createdByUserId: actor.userId,
          },
        });

        await tx.appointmentStatusHistory.create({
          data: {
            appointmentId: appointment.id,
            previousStatus: null,
            newStatus: AppointmentStatus.CHECKED_IN,
            reason: 'Atención rápida (walk-in) registrada en recepción',
            changedByUserId: actor.userId,
          },
        });

        const queueDate = parseIsoCalendarDate(limaNow.dateStr);
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`waiting_queue:${limaNow.dateStr}`}))`;
        const countForDay = await tx.waitingQueueEntry.count({ where: { queueDate } });
        const ticketNumber = `T-${String(countForDay + 1).padStart(3, '0')}`;

        await tx.waitingQueueEntry.create({
          data: {
            appointmentId: appointment.id,
            consultingRoomId: null,
            ticketNumber,
            queueDate,
            priority: dto.priority ?? QueuePriority.NORMAL,
            status: WaitingQueueStatus.WAITING,
            checkedInAt: now,
            createdByUserId: actor.userId,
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
      action: 'WALK_IN_ATTENTION_CREATED',
      entityName: 'appointments',
      entityId: created.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        appointmentCode: created.appointmentCode,
        patientId: created.patientId,
        specialtyId: created.specialtyId,
        doctorId: created.doctorId,
        ticketNumber: created.waitingQueueEntry?.ticketNumber ?? null,
      },
    });

    return this.serializeAppointmentDetail(created);
  }

  // ==================== HOJA DE HISTORIA CLÍNICA EN BLANCO (PDF) ====================

  async generateBlankRecordPdf(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const appt = await this.prisma.appointment.findFirst({
      where: { id, deletedAt: null },
      include: {
        patient: {
          include: {
            identifiers: {
              where: { deletedAt: null },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
            },
          },
        },
        specialty: { select: { name: true } },
      },
    });

    if (!appt) {
      throw new NotFoundException('Atención / cita no encontrada');
    }

    const clinicNameRow = await this.prisma.systemMetadata.findUnique({
      where: { key: 'clinic_name' },
      select: { value: true },
    });

    const primaryId = appt.patient.identifiers[0] ?? null;
    const documentLabel = primaryId
      ? `${primaryId.identifierType}: ${primaryId.identifierNumber}`
      : 'Sin documento';

    const buffer = await this.blankRecordPdfService.generatePdfBuffer({
      clinicName: clinicNameRow?.value || 'Centro Médico Cusco',
      patientFullName: formatPersonName(appt.patient),
      specialtyName: appt.specialty.name,
      documentLabel,
      biologicalSex: appt.patient.biologicalSex,
    });

    return {
      buffer,
      filename: `HC-Blanco-${appt.appointmentCode}.pdf`,
    };
  }

  async generateBlankPrescriptionPdf(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const appt = await this.prisma.appointment.findFirst({
      where: { id, deletedAt: null },
      include: {
        patient: {
          include: {
            identifiers: {
              where: { deletedAt: null },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
            },
          },
        },
        specialty: { select: { name: true } },
        doctor: {
          include: {
            user: { select: { firstName: true, lastName: true, secondLastName: true } },
          },
        },
      },
    });

    if (!appt) {
      throw new NotFoundException('Atención / cita no encontrada');
    }

    const clinicNameRow = await this.prisma.systemMetadata.findUnique({
      where: { key: 'clinic_name' },
      select: { value: true },
    });

    const primaryId = appt.patient.identifiers[0] ?? null;
    const documentLabel = primaryId
      ? `${primaryId.identifierType}: ${primaryId.identifierNumber}`
      : 'Sin documento';

    const birth = appt.patient.birthDate ? new Date(appt.patient.birthDate) : null;
    const ageYears = birth
      ? Math.max(0, Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000)))
      : null;

    const docFullName = appt.doctor?.user ? formatPersonName(appt.doctor.user) : null;
    const docLicense = appt.doctor
      ? `${appt.doctor.professionalLicenseType} ${appt.doctor.cmpNumber}${appt.doctor.rneNumber ? ` · RNE ${appt.doctor.rneNumber}` : ''}`
      : null;

    const issueDateLabel = new Date().toLocaleDateString('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const buffer = await this.blankRecordPdfService.generateBlankPrescriptionPdfBuffer({
      clinicName: clinicNameRow?.value || 'Centro Médico Cusco',
      patientFullName: formatPersonName(appt.patient),
      medicalRecordNumber: appt.patient.medicalRecordNumber,
      documentLabel,
      ageLabel: ageYears !== null ? `${ageYears} años` : '—',
      biologicalSex: appt.patient.biologicalSex,
      specialtyName: appt.specialty.name,
      doctorFullName: docFullName,
      doctorLicenseLabel: docLicense,
      issueDateLabel,
    });

    return {
      buffer,
      filename: `Receta-Blanco-${appt.appointmentCode}.pdf`,
    };
  }

  async generatePatientBlankRecordPdf(
    patientId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, deletedAt: null },
      include: {
        identifiers: {
          where: { deletedAt: null },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          take: 1,
        },
        appointments: {
          where: { deletedAt: null },
          orderBy: { startsAt: 'desc' },
          take: 1,
          include: { specialty: { select: { name: true } } },
        },
      },
    });
    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    const clinicNameRow = await this.prisma.systemMetadata.findUnique({
      where: { key: 'clinic_name' },
      select: { value: true },
    });
    const primaryId = patient.identifiers[0] ?? null;
    const documentLabel = primaryId
      ? `${primaryId.identifierType}: ${primaryId.identifierNumber}`
      : 'Sin documento';

    const buffer = await this.blankRecordPdfService.generatePdfBuffer({
      clinicName: clinicNameRow?.value || 'Centro Médico Cusco',
      patientFullName: formatPersonName(patient),
      specialtyName: patient.appointments[0]?.specialty?.name ?? 'Consulta Externa',
      documentLabel,
      biologicalSex: patient.biologicalSex,
    });

    return {
      buffer,
      filename: `HC-Blanco-${patient.medicalRecordNumber}.pdf`,
    };
  }

  async generatePatientBlankPrescriptionPdf(
    patientId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, deletedAt: null },
      include: {
        identifiers: {
          where: { deletedAt: null },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          take: 1,
        },
        appointments: {
          where: { deletedAt: null },
          orderBy: { startsAt: 'desc' },
          take: 1,
          include: {
            specialty: { select: { name: true } },
            doctor: {
              include: {
                user: { select: { firstName: true, lastName: true, secondLastName: true } },
              },
            },
          },
        },
      },
    });
    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    const clinicNameRow = await this.prisma.systemMetadata.findUnique({
      where: { key: 'clinic_name' },
      select: { value: true },
    });
    const primaryId = patient.identifiers[0] ?? null;
    const documentLabel = primaryId
      ? `${primaryId.identifierType}: ${primaryId.identifierNumber}`
      : 'Sin documento';
    const birth = patient.birthDate ? new Date(patient.birthDate) : null;
    const ageYears = birth
      ? Math.max(0, Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000)))
      : null;
    const latestAppt = patient.appointments[0];
    const docFullName = latestAppt?.doctor?.user ? formatPersonName(latestAppt.doctor.user) : null;
    const docLicense = latestAppt?.doctor
      ? `${latestAppt.doctor.professionalLicenseType} ${latestAppt.doctor.cmpNumber}${latestAppt.doctor.rneNumber ? ` · RNE ${latestAppt.doctor.rneNumber}` : ''}`
      : null;

    const issueDateLabel = new Date().toLocaleDateString('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const buffer = await this.blankRecordPdfService.generateBlankPrescriptionPdfBuffer({
      clinicName: clinicNameRow?.value || 'Centro Médico Cusco',
      patientFullName: formatPersonName(patient),
      medicalRecordNumber: patient.medicalRecordNumber,
      documentLabel,
      ageLabel: ageYears !== null ? `${ageYears} años` : '—',
      biologicalSex: patient.biologicalSex,
      specialtyName: latestAppt?.specialty?.name ?? 'Consulta Externa',
      doctorFullName: docFullName,
      doctorLicenseLabel: docLicense,
      issueDateLabel,
    });

    return {
      buffer,
      filename: `Receta-Blanco-${patient.medicalRecordNumber}.pdf`,
    };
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

  private isDoctorOnlyScope(actor?: AuthenticatedPrincipal): boolean {
    if (!actor) return false;
    return (
      !actor.roles.includes('ADMIN') &&
      !actor.roles.includes('RECEPCION') &&
      !actor.roles.includes('AUXILIAR') &&
      actor.roles.includes('MEDICO')
    );
  }

  async listAppointments(query: QueryAppointmentsDto, actor?: AuthenticatedPrincipal) {
    const doctorOnly = this.isDoctorOnlyScope(actor);
    if (doctorOnly && !actor?.doctorId) {
      return {
        items: [],
        summary: this.summarizeByStatus([]),
        availableStatuses: AGENDA_APPOINTMENT_STATUSES,
      };
    }

    const effectiveDoctorId = doctorOnly ? actor!.doctorId! : query.doctorId;

    const where: Prisma.AppointmentWhereInput = {
      deletedAt: null,
      ...(effectiveDoctorId ? { doctorId: effectiveDoctorId } : {}),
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

  async getDailyAppointments(query: QueryDailyAppointmentsDto, actor?: AuthenticatedPrincipal) {
    const date = query.date ?? getTodayLimaDateStr();
    const result = await this.listAppointments(
      {
        date,
        doctorId: query.doctorId,
        specialtyId: query.specialtyId,
        status: query.status,
      },
      actor,
    );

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

  async getWeeklyAppointments(query: QueryWeeklyAppointmentsDto, actor?: AuthenticatedPrincipal) {
    const anchor = query.weekStart ?? getTodayLimaDateStr();
    const weekStart = getMondayOfIsoWeek(anchor);
    const weekEnd = addDaysToIsoDate(weekStart, 6);

    const [result, holidays] = await Promise.all([
      this.listAppointments(
        {
          dateFrom: weekStart,
          dateTo: weekEnd,
          doctorId: query.doctorId,
          specialtyId: query.specialtyId,
          status: query.status,
        },
        actor,
      ),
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

  async getAppointmentsByDoctor(
    doctorId: string,
    query: QueryAppointmentsDto,
    actor?: AuthenticatedPrincipal,
  ) {
    if (this.isDoctorOnlyScope(actor) && actor?.doctorId !== doctorId) {
      throw new ForbiddenException({
        error: 'DOCTOR_APPOINTMENT_SCOPE_DENIED',
        message: 'Solo puede consultar las citas asignadas a su propio perfil médico.',
      });
    }
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, deletedAt: null },
      select: { id: true },
    });
    if (!doctor) {
      throw new NotFoundException('Médico no encontrado');
    }
    return this.listAppointments({ ...query, doctorId }, actor);
  }

  async getAppointmentsBySpecialty(
    specialtyId: string,
    query: QueryAppointmentsDto,
    actor?: AuthenticatedPrincipal,
  ) {
    const specialty = await this.prisma.specialty.findFirst({
      where: { id: specialtyId, deletedAt: null },
      select: { id: true },
    });
    if (!specialty) {
      throw new NotFoundException('Especialidad no encontrada');
    }
    return this.listAppointments({ ...query, specialtyId }, actor);
  }

  async getAppointmentById(id: string, actor?: AuthenticatedPrincipal) {
    const row = await this.prisma.appointment.findFirst({
      where: { id, deletedAt: null },
      include: APPOINTMENT_DETAIL_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Cita no encontrada');
    }
    if (this.isDoctorOnlyScope(actor) && row.doctorId !== actor?.doctorId) {
      throw new ForbiddenException({
        error: 'DOCTOR_APPOINTMENT_SCOPE_DENIED',
        message: 'Solo puede consultar las citas asignadas a su propio perfil médico.',
      });
    }
    return this.serializeAppointmentDetail(row);
  }

  async getWhatsappReminder(id: string, actor?: AuthenticatedPrincipal) {
    const detail = await this.getAppointmentById(id, actor);
    return {
      appointmentId: detail.id,
      appointmentCode: detail.appointmentCode,
      appointmentStatus: detail.status,
      ...detail.whatsappReminder,
    };
  }

  // ==================== WAITING QUEUE MANAGEMENT ====================

  async listWaitingQueue(query: QueryWaitingQueueDto, actor?: AuthenticatedPrincipal) {
    const dateStr = query.date ?? getTodayLimaDateStr();
    const queueDate = parseIsoCalendarDate(dateStr);
    const doctorOnly = this.isDoctorOnlyScope(actor);

    if (doctorOnly && !actor?.doctorId) {
      return {
        date: dateStr,
        summary: { total: 0, waiting: 0, inAttention: 0, completed: 0 },
        items: [],
      };
    }

    const effectiveDoctorId = doctorOnly ? actor!.doctorId! : query.doctorId;

    const rows = await this.prisma.waitingQueueEntry.findMany({
      where: {
        queueDate,
        ...(query.consultingRoomId ? { consultingRoomId: query.consultingRoomId } : {}),
        appointment: {
          deletedAt: null,
          ...(effectiveDoctorId ? { doctorId: effectiveDoctorId } : {}),
          ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
        },
      },
      include: {
        consultingRoom: { select: { id: true, code: true, name: true, floor: true } },
        appointment: {
          include: {
            ...APPOINTMENT_INCLUDE,
            vitalSigns: {
              orderBy: { recordedAt: 'desc' },
              take: 1,
            },
          },
        },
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
      const vs = entry.appointment.vitalSigns[0] ?? null;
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
        triageVitals: vs
          ? {
              weightKg: vs.weightKg !== null ? Number(vs.weightKg) : null,
              heightCm: vs.heightCm !== null ? Number(vs.heightCm) : null,
              bmi: vs.bmi !== null ? Number(vs.bmi) : null,
              temperatureCelsius:
                vs.temperatureCelsius !== null ? Number(vs.temperatureCelsius) : null,
              systolicBpMmhg: vs.systolicBpMmhg,
              diastolicBpMmhg: vs.diastolicBpMmhg,
              heartRateBpm: vs.heartRateBpm,
              respiratoryRateRpm: vs.respiratoryRateRpm,
              oxygenSaturationPct:
                vs.oxygenSaturationPct !== null ? Number(vs.oxygenSaturationPct) : null,
              notes: vs.notes,
              recordedAt: vs.recordedAt.toISOString(),
            }
          : null,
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

  async completeTriage(
    id: string,
    dto: CompleteTriageDto,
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

    const heightMeters = dto.heightCm / 100;
    const bmi =
      heightMeters > 0 ? Math.round((dto.weightKg / (heightMeters * heightMeters)) * 100) / 100 : null;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.vitalSign.create({
        data: {
          patientId: existing.appointment.patientId,
          appointmentId: existing.appointmentId,
          weightKg: new Prisma.Decimal(dto.weightKg.toFixed(2)),
          heightCm: new Prisma.Decimal(dto.heightCm.toFixed(2)),
          bmi: bmi !== null ? new Prisma.Decimal(bmi.toFixed(2)) : null,
          temperatureCelsius: new Prisma.Decimal(dto.temperatureCelsius.toFixed(2)),
          systolicBpMmhg: dto.systolicBpMmhg ?? null,
          diastolicBpMmhg: dto.diastolicBpMmhg ?? null,
          heartRateBpm: dto.heartRateBpm ?? null,
          respiratoryRateRpm: dto.respiratoryRateRpm ?? null,
          oxygenSaturationPct:
            dto.oxygenSaturationPct !== undefined
              ? new Prisma.Decimal(dto.oxygenSaturationPct.toFixed(2))
              : null,
          notes: dto.notes?.trim() || null,
          recordedAt: now,
          recordedByUserId: actor.userId,
        },
      });

      await tx.waitingQueueEntry.update({
        where: { id },
        data: {
          status: WaitingQueueStatus.CALLED,
          calledAt: now,
          updatedByUserId: actor.userId,
        },
      });

      if (
        existing.appointment.status === AppointmentStatus.CHECKED_IN ||
        existing.appointment.status === AppointmentStatus.SCHEDULED ||
        existing.appointment.status === AppointmentStatus.CONFIRMED
      ) {
        await tx.appointment.update({
          where: { id: existing.appointmentId },
          data: {
            status: AppointmentStatus.IN_TRIAGE,
            version: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });

        await tx.appointmentStatusHistory.create({
          data: {
            appointmentId: existing.appointmentId,
            previousStatus: existing.appointment.status,
            newStatus: AppointmentStatus.IN_TRIAGE,
            reason: `Triaje completado (Peso ${dto.weightKg}kg, Talla ${dto.heightCm}cm, Temp ${dto.temperatureCelsius}°C)`,
            changedByUserId: actor.userId,
          },
        });
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'TRIAGE_COMPLETED',
      entityName: 'waiting_queue',
      entityId: existing.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        appointmentId: existing.appointmentId,
        weightKg: dto.weightKg,
        heightCm: dto.heightCm,
        bmi,
        temperatureCelsius: dto.temperatureCelsius,
      },
    });

    return this.getAppointmentById(existing.appointmentId);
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

    // Impedir saltarse el triaje sin signos vitales mínimos registrados
    if (
      (dto.action === 'CALL' || dto.action === 'START_CONSULTATION') &&
      !actor.roles.includes('ADMIN')
    ) {
      const hasTriageVitals = await this.prisma.vitalSign.findFirst({
        where: {
          appointmentId: existing.appointmentId,
          weightKg: { not: null },
          heightCm: { not: null },
          temperatureCelsius: { not: null },
        },
        select: { id: true },
      });
      if (!hasTriageVitals) {
        throw new ConflictException({
          error: 'TRIAGE_VITALS_REQUIRED',
          message:
            'Debe registrar los signos vitales mínimos de triaje (Peso, Talla y Temperatura) antes de pasar al paciente al médico.',
        });
      }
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

      if (dto.consultingRoomId !== undefined || dto.action === 'CALL') {
        const shouldMarkTriaged =
          dto.action === 'CALL' &&
          (existing.appointment.status === AppointmentStatus.CHECKED_IN ||
            existing.appointment.status === AppointmentStatus.SCHEDULED ||
            existing.appointment.status === AppointmentStatus.CONFIRMED);

        await tx.appointment.update({
          where: { id: existing.appointmentId },
          data: {
            ...(dto.consultingRoomId !== undefined
              ? { consultingRoomId: dto.consultingRoomId }
              : {}),
            ...(shouldMarkTriaged ? { status: AppointmentStatus.IN_TRIAGE } : {}),
            version: { increment: 1 },
            updatedByUserId: actor.userId,
          },
        });

        if (shouldMarkTriaged) {
          await tx.appointmentStatusHistory.create({
            data: {
              appointmentId: existing.appointmentId,
              previousStatus: existing.appointment.status,
              newStatus: AppointmentStatus.IN_TRIAGE,
              reason: dto.reason?.trim() || 'Triaje completado — paciente listo para consultorio médico',
              changedByUserId: actor.userId,
            },
          });
        }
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
