import { BadRequestException } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';

/**
 * Estados de negocio de recepción y agenda clínica (estrictamente desacoplados del estado de pago).
 */
export const AGENDA_APPOINTMENT_STATUSES = [
  'PROGRAMADA',
  'EN_ESPERA',
  'EN_CONSULTA',
  'ATENDIDA',
  'CANCELADA',
  'NO_ASISTIO',
] as const;

export type AgendaAppointmentStatus = (typeof AGENDA_APPOINTMENT_STATUSES)[number];

const DB_TO_AGENDA_STATUS: Record<AppointmentStatus, AgendaAppointmentStatus> = {
  [AppointmentStatus.SCHEDULED]: 'PROGRAMADA',
  [AppointmentStatus.CONFIRMED]: 'PROGRAMADA',
  [AppointmentStatus.CHECKED_IN]: 'EN_ESPERA',
  [AppointmentStatus.IN_TRIAGE]: 'EN_ESPERA',
  [AppointmentStatus.IN_CONSULTATION]: 'EN_CONSULTA',
  [AppointmentStatus.COMPLETED]: 'ATENDIDA',
  [AppointmentStatus.CANCELLED]: 'CANCELADA',
  [AppointmentStatus.NO_SHOW]: 'NO_ASISTIO',
  [AppointmentStatus.RESCHEDULED]: 'CANCELADA',
};

const INPUT_TO_DB_STATUS: Record<string, AppointmentStatus> = {
  PROGRAMADA: AppointmentStatus.SCHEDULED,
  SCHEDULED: AppointmentStatus.SCHEDULED,
  CONFIRMED: AppointmentStatus.SCHEDULED,
  EN_ESPERA: AppointmentStatus.CHECKED_IN,
  CHECKED_IN: AppointmentStatus.CHECKED_IN,
  IN_TRIAGE: AppointmentStatus.CHECKED_IN,
  EN_CONSULTA: AppointmentStatus.IN_CONSULTATION,
  IN_CONSULTATION: AppointmentStatus.IN_CONSULTATION,
  ATENDIDA: AppointmentStatus.COMPLETED,
  COMPLETED: AppointmentStatus.COMPLETED,
  CANCELADA: AppointmentStatus.CANCELLED,
  CANCELLED: AppointmentStatus.CANCELLED,
  NO_ASISTIO: AppointmentStatus.NO_SHOW,
  NO_SHOW: AppointmentStatus.NO_SHOW,
};

const ALLOWED_TRANSITIONS: Record<AgendaAppointmentStatus, ReadonlySet<AgendaAppointmentStatus>> = {
  PROGRAMADA: new Set<AgendaAppointmentStatus>(['EN_ESPERA', 'CANCELADA', 'NO_ASISTIO']),
  EN_ESPERA: new Set<AgendaAppointmentStatus>(['EN_CONSULTA', 'CANCELADA', 'NO_ASISTIO']),
  EN_CONSULTA: new Set<AgendaAppointmentStatus>(['ATENDIDA']),
  ATENDIDA: new Set<AgendaAppointmentStatus>([]),
  CANCELADA: new Set<AgendaAppointmentStatus>([]),
  NO_ASISTIO: new Set<AgendaAppointmentStatus>([]),
};

export const SLOT_RELEASING_DB_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.CANCELLED,
  AppointmentStatus.NO_SHOW,
  AppointmentStatus.RESCHEDULED,
];

export function toAgendaStatus(dbStatus: AppointmentStatus): AgendaAppointmentStatus {
  return DB_TO_AGENDA_STATUS[dbStatus];
}

export function parseStatusInputToDb(rawStatus: string): AppointmentStatus {
  const normalized = rawStatus.trim().toUpperCase();
  const mapped = INPUT_TO_DB_STATUS[normalized];
  if (!mapped) {
    throw new BadRequestException(
      `Estado de cita inválido '${rawStatus}'. Valores permitidos: ${AGENDA_APPOINTMENT_STATUSES.join(', ')}`,
    );
  }
  return mapped;
}

export function dbStatusesForFilter(rawStatus: string): AppointmentStatus[] {
  const mapped = parseStatusInputToDb(rawStatus);
  switch (mapped) {
    case AppointmentStatus.SCHEDULED:
      return [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED];
    case AppointmentStatus.CHECKED_IN:
      return [AppointmentStatus.CHECKED_IN, AppointmentStatus.IN_TRIAGE];
    default:
      return [mapped];
  }
}

export function canTransitionAgendaStatus(
  fromDbStatus: AppointmentStatus,
  toDbStatus: AppointmentStatus,
): boolean {
  const fromAgenda = toAgendaStatus(fromDbStatus);
  const toAgenda = toAgendaStatus(toDbStatus);
  if (fromAgenda === toAgenda) {
    return false;
  }
  return ALLOWED_TRANSITIONS[fromAgenda].has(toAgenda);
}

export function getAllowedNextAgendaStatuses(
  fromDbStatus: AppointmentStatus,
): AgendaAppointmentStatus[] {
  return Array.from(ALLOWED_TRANSITIONS[toAgendaStatus(fromDbStatus)]);
}
