import { BadRequestException } from '@nestjs/common';

export interface CalculatedAge {
  years: number;
  months: number;
  days: number;
  label: string;
  detailedLabel: string;
}

const LIMA_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function parseIsoCalendarDate(dateStr: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new BadRequestException('La fecha debe tener el formato YYYY-MM-DD');
  }
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) {
    throw new BadRequestException(`Fecha calendario inválida: ${dateStr}`);
  }
  return parsed;
}

export function getTodayLimaDateParts(referenceDate = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const formatted = LIMA_DATE_FORMATTER.format(referenceDate); // YYYY-MM-DD
  const [yStr, mStr, dStr] = formatted.split('-');
  return {
    year: Number(yStr),
    month: Number(mStr),
    day: Number(dStr),
  };
}

export function calculateAgeInLima(birthDate: Date, referenceDate = new Date()): CalculatedAge {
  const birthYear = birthDate.getUTCFullYear();
  const birthMonth = birthDate.getUTCMonth() + 1;
  const birthDay = birthDate.getUTCDate();

  const today = getTodayLimaDateParts(referenceDate);

  let years = today.year - birthYear;
  let months = today.month - birthMonth;
  let days = today.day - birthDay;

  if (days < 0) {
    const prevMonthLastDay = new Date(Date.UTC(today.year, today.month - 1, 0)).getUTCDate();
    days += prevMonthLastDay;
    months -= 1;
  }

  if (months < 0) {
    months += 12;
    years -= 1;
  }

  if (years < 0) {
    throw new BadRequestException('La fecha de nacimiento no puede ser futura');
  }

  let label: string;
  if (years >= 2) {
    label = `${years} años`;
  } else if (years === 1) {
    label = months > 0 ? `1 año, ${months} mes${months === 1 ? '' : 'es'}` : '1 año';
  } else if (months > 0) {
    label = `${months} mes${months === 1 ? '' : 'es'}, ${days} día${days === 1 ? '' : 's'}`;
  } else {
    label = `${days} día${days === 1 ? '' : 's'}`;
  }

  const detailedLabel = `${years} año${years === 1 ? '' : 's'}, ${months} mes${months === 1 ? '' : 'es'}, ${days} día${days === 1 ? '' : 's'}`;

  return { years, months, days, label, detailedLabel };
}
