import { BadRequestException } from '@nestjs/common';

const LIMA_OFFSET_MINUTES = -5 * 60; // America/Lima is fixed UTC-5 (no DST)
const LIMA_OFFSET_MS = LIMA_OFFSET_MINUTES * 60_000;

export interface LimaDateTimeParts {
  dateStr: string; // YYYY-MM-DD in America/Lima
  timeStr: string; // HH:mm in America/Lima
  minutesOfDay: number; // 0..1439 in America/Lima
  dayOfWeek: number; // 1=Mon..7=Sun in America/Lima
}

export function toLimaParts(date: Date): LimaDateTimeParts {
  const shifted = new Date(date.getTime() + LIMA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const jsDay = shifted.getUTCDay(); // 0=Sun..6=Sat
  const dayOfWeek = jsDay === 0 ? 7 : jsDay;

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
    minutesOfDay: hours * 60 + minutes,
    dayOfWeek,
  };
}

export function getTodayLimaDateStr(now: Date = new Date()): string {
  return toLimaParts(now).dateStr;
}

export function getLimaDayBounds(dateStr: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new BadRequestException(`Fecha inválida '${dateStr}'. Use formato YYYY-MM-DD`);
  }
  const start = new Date(`${dateStr}T00:00:00.000-05:00`);
  const end = new Date(`${dateStr}T23:59:59.999-05:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new BadRequestException(`Fecha inválida '${dateStr}'`);
  }
  return { start, end };
}

export function addDaysToIsoDate(dateStr: string, deltaDays: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) {
    throw new BadRequestException(`Fecha inválida '${dateStr}'`);
  }
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function getMondayOfIsoWeek(dateStr: string): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) {
    throw new BadRequestException(`Fecha inválida '${dateStr}'`);
  }
  const jsDay = base.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  return addDaysToIsoDate(dateStr, offsetToMonday);
}
