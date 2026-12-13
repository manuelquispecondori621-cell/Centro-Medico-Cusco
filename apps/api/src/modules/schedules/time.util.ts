import { BadRequestException } from '@nestjs/common';

export interface ParsedTime {
  formatted: string;
  minutes: number;
  utcDate: Date;
}

export function parseTimeString(value: string): ParsedTime {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) {
    throw new BadRequestException(`Hora inválida '${value}'. Use formato HH:mm (00:00 a 23:59)`);
  }

  const hours = Number(match[1]);
  const mins = Number(match[2]);
  const minutes = hours * 60 + mins;
  const formatted = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const utcDate = new Date(`1970-01-01T${formatted}:00.000Z`);

  return { formatted, minutes, utcDate };
}

export function formatUtcTime(date: Date | null | undefined): string | null {
  if (!date) return null;
  const h = String(date.getUTCHours()).padStart(2, '0');
  const m = String(date.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function utcTimeToMinutes(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function minutesToTimeString(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function validateScheduleWindow(params: {
  startTime: string;
  endTime: string;
  breakStartTime?: string | null;
  breakEndTime?: string | null;
  slotDurationMin: number;
}): {
  start: ParsedTime;
  end: ParsedTime;
  breakStart: ParsedTime | null;
  breakEnd: ParsedTime | null;
} {
  const start = parseTimeString(params.startTime);
  const end = parseTimeString(params.endTime);

  if (end.minutes <= start.minutes) {
    throw new BadRequestException('La hora final debe ser mayor que la hora inicial');
  }

  const hasBreakStart = Boolean(params.breakStartTime);
  const hasBreakEnd = Boolean(params.breakEndTime);
  if (hasBreakStart !== hasBreakEnd) {
    throw new BadRequestException(
      'Debe especificar tanto la hora de inicio como la hora de fin del descanso',
    );
  }

  let breakStart: ParsedTime | null = null;
  let breakEnd: ParsedTime | null = null;

  if (params.breakStartTime && params.breakEndTime) {
    breakStart = parseTimeString(params.breakStartTime);
    breakEnd = parseTimeString(params.breakEndTime);

    if (
      breakStart.minutes <= start.minutes ||
      breakEnd.minutes <= breakStart.minutes ||
      breakEnd.minutes >= end.minutes
    ) {
      throw new BadRequestException(
        'El descanso debe ubicarse estrictamente dentro de la jornada (hora_inicio < descanso_inicio < descanso_fin < hora_fin)',
      );
    }

    const morningMinutes = breakStart.minutes - start.minutes;
    const afternoonMinutes = end.minutes - breakEnd.minutes;
    if (morningMinutes < params.slotDurationMin || afternoonMinutes < params.slotDurationMin) {
      throw new BadRequestException(
        `Cada bloque antes y después del descanso debe permitir al menos una cita de ${params.slotDurationMin} minutos`,
      );
    }
  } else if (end.minutes - start.minutes < params.slotDurationMin) {
    throw new BadRequestException(
      `El rango horario debe ser al menos igual a la duración de cita (${params.slotDurationMin} minutos)`,
    );
  }

  return { start, end, breakStart, breakEnd };
}

export function dateRangesOverlap(
  aFrom: Date,
  aTo: Date | null,
  bFrom: Date,
  bTo: Date | null,
): boolean {
  const aEnd = aTo ? aTo.getTime() : Number.POSITIVE_INFINITY;
  const bEnd = bTo ? bTo.getTime() : Number.POSITIVE_INFINITY;
  return aFrom.getTime() <= bEnd && bFrom.getTime() <= aEnd;
}

export function timeRangesOverlap(
  aStartMin: number,
  aEndMin: number,
  bStartMin: number,
  bEndMin: number,
): boolean {
  return aStartMin < bEndMin && bStartMin < aEndMin;
}

export function generateSlotWindows(params: {
  startMin: number;
  endMin: number;
  breakStartMin: number | null;
  breakEndMin: number | null;
  slotDurationMin: number;
}): Array<{ startMin: number; endMin: number }> {
  const segments: Array<[number, number]> =
    params.breakStartMin !== null && params.breakEndMin !== null
      ? [
          [params.startMin, params.breakStartMin],
          [params.breakEndMin, params.endMin],
        ]
      : [[params.startMin, params.endMin]];

  const slots: Array<{ startMin: number; endMin: number }> = [];
  for (const [segStart, segEnd] of segments) {
    let cursor = segStart;
    while (cursor + params.slotDurationMin <= segEnd) {
      slots.push({ startMin: cursor, endMin: cursor + params.slotDurationMin });
      cursor += params.slotDurationMin;
    }
  }
  return slots;
}
