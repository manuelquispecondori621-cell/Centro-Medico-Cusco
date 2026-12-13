import type { AgendaAppointmentStatus, QueuePriorityType } from '@/lib/clinical-api';

export const STATUS_META: Record<
  AgendaAppointmentStatus,
  {
    label: string;
    badgeClass: string;
    cardClass: string;
    dotClass: string;
  }
> = {
  PROGRAMADA: {
    label: 'Programada',
    badgeClass: 'border-[#245B85]/30 bg-[#EAF2F8] text-[#123D67]',
    cardClass: 'border-l-4 border-l-[#245B85] bg-[#EAF2F8]/80 hover:bg-[#EAF2F8]',
    dotClass: 'bg-[#245B85]',
  },
  EN_ESPERA: {
    label: 'En espera',
    badgeClass: 'border-[#D9B96C]/70 bg-[#FAF4E4] text-[#7A5E1C]',
    cardClass: 'border-l-4 border-l-[#D9B96C] bg-[#FAF4E4]/80 hover:bg-[#FAF4E4]',
    dotClass: 'bg-[#D9B96C]',
  },
  EN_CONSULTA: {
    label: 'En consulta',
    badgeClass: 'border-[#239E9C]/40 bg-[#EAF6F6] text-[#116362]',
    cardClass: 'border-l-4 border-l-[#239E9C] bg-[#EAF6F6]/80 hover:bg-[#EAF6F6]',
    dotClass: 'bg-[#239E9C]',
  },
  ATENDIDA: {
    label: 'Atendida',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    cardClass: 'border-l-4 border-l-emerald-600 bg-emerald-50/80 hover:bg-emerald-100/70',
    dotClass: 'bg-emerald-600',
  },
  CANCELADA: {
    label: 'Cancelada',
    badgeClass: 'border-red-200 bg-red-50 text-red-800',
    cardClass: 'border-l-4 border-l-red-500 bg-red-50/70 opacity-85 hover:bg-red-100/60',
    dotClass: 'bg-red-500',
  },
  NO_ASISTIO: {
    label: 'No asistió',
    badgeClass: 'border-[#CFDbe2] bg-[#EDF2F5] text-[#4B5F6F]',
    cardClass: 'border-l-4 border-l-[#647583] bg-[#EDF2F5]/80 opacity-85 hover:bg-[#E2E9ED]',
    dotClass: 'bg-[#647583]',
  },
};

export const ALL_AGENDA_STATUSES: AgendaAppointmentStatus[] = [
  'PROGRAMADA',
  'EN_ESPERA',
  'EN_CONSULTA',
  'ATENDIDA',
  'CANCELADA',
  'NO_ASISTIO',
];

export const PRIORITY_META: Record<QueuePriorityType, { label: string; badgeClass: string }> = {
  URGENT: { label: 'Urgente', badgeClass: 'border-red-300 bg-red-50 text-red-900' },
  PREFERENTIAL: {
    label: 'Preferencial',
    badgeClass: 'border-[#D9B96C] bg-[#FAF4E4] text-[#7A5E1C]',
  },
  NORMAL: { label: 'Normal', badgeClass: 'border-[#E2E9ED] bg-[#F5F7F8] text-[#4B5F6F]' },
};

export const DAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

export function getTodayLimaDate(): string {
  const nowLima = new Date(Date.now() - 5 * 60 * 60_000);
  return nowLima.toISOString().slice(0, 10);
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function getMondayOfWeek(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  const day = d.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  return shiftIsoDate(dateStr, offset);
}

export function formatShortDatePe(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}
