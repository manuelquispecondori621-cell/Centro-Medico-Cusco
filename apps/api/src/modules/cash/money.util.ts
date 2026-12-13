import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/**
 * Exact monetary arithmetic in Peruvian Sol (PEN) using BigInt céntimos (1 PEN = 100n céntimos).
 * Strictly forbids IEEE-754 floating-point math (`parseFloat`, `* 100`, etc.) to avoid precision drift.
 */

const UNSIGNED_MONEY_RE = /^\d+(?:\.\d{1,2})?$/;
const SIGNED_MONEY_RE = /^-?\d+(?:\.\d{1,2})?$/;

export type MoneyInput = string | number | Prisma.Decimal;

function normalizeMoneyString(value: MoneyInput): string {
  if (value instanceof Prisma.Decimal) {
    return value.toFixed(2);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new BadRequestException({
        code: 'INVALID_MONEY_AMOUNT',
        message: 'El monto monetario debe ser un número finito válido.',
      });
    }
    return value.toFixed(2);
  }
  return value.trim();
}

/**
 * Parses a non-negative monetary amount into exact integer céntimos (BigInt).
 */
export function parseMoneyToCents(value: MoneyInput, fieldName = 'monto'): bigint {
  const raw = normalizeMoneyString(value);
  if (!UNSIGNED_MONEY_RE.test(raw)) {
    throw new BadRequestException({
      code: 'INVALID_MONEY_AMOUNT',
      message: `El campo ${fieldName} debe ser un monto decimal no negativo con máximo 2 decimales (ej. "100.00").`,
    });
  }
  const [intPart = '0', fracPart = ''] = raw.split('.');
  const paddedFrac = fracPart.padEnd(2, '0');
  return BigInt(intPart) * 100n + BigInt(paddedFrac);
}

/**
 * Parses a positive (> 0.00) monetary amount into exact integer céntimos (BigInt).
 */
export function parsePositiveMoneyToCents(value: MoneyInput, fieldName = 'monto'): bigint {
  const cents = parseMoneyToCents(value, fieldName);
  if (cents <= 0n) {
    throw new BadRequestException({
      code: 'NON_POSITIVE_MONEY_AMOUNT',
      message: `El campo ${fieldName} debe ser mayor a S/ 0.00.`,
    });
  }
  return cents;
}

/**
 * Parses a possibly signed monetary amount (e.g., cash difference) into exact integer céntimos.
 */
export function parseSignedMoneyToCents(value: MoneyInput, fieldName = 'monto'): bigint {
  const raw = normalizeMoneyString(value);
  if (!SIGNED_MONEY_RE.test(raw)) {
    throw new BadRequestException({
      code: 'INVALID_MONEY_AMOUNT',
      message: `El campo ${fieldName} debe ser un monto decimal válido con máximo 2 decimales.`,
    });
  }
  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const paddedFrac = fracPart.padEnd(2, '0');
  const magnitude = BigInt(intPart) * 100n + BigInt(paddedFrac);
  return isNegative ? -magnitude : magnitude;
}

/**
 * Formats exact integer céntimos (BigInt) into canonical string with 2 decimal places (e.g. "100.00", "-5.00").
 */
export function centsToMoneyString(cents: bigint): string {
  const isNegative = cents < 0n;
  const abs = isNegative ? -cents : cents;
  const intPart = abs / 100n;
  const fracPart = (abs % 100n).toString().padStart(2, '0');
  return `${isNegative ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

/**
 * Converts exact integer céntimos (BigInt) into Prisma.Decimal(12, 2).
 */
export function centsToDecimal(cents: bigint): Prisma.Decimal {
  return new Prisma.Decimal(centsToMoneyString(cents));
}

/**
 * Parses a percentage [0.00 .. 100.00] into integer basis points [0n .. 10000n] (1% = 100n bps).
 */
export function parsePercentageToBps(value: MoneyInput, fieldName = 'porcentaje'): bigint {
  const raw = normalizeMoneyString(value);
  if (!UNSIGNED_MONEY_RE.test(raw)) {
    throw new BadRequestException({
      code: 'INVALID_PERCENTAGE',
      message: `El campo ${fieldName} debe estar entre 0.00 y 100.00 con máximo 2 decimales.`,
    });
  }
  const [intPart = '0', fracPart = ''] = raw.split('.');
  const bps = BigInt(intPart) * 100n + BigInt(fracPart.padEnd(2, '0'));
  if (bps < 0n || bps > 10000n) {
    throw new BadRequestException({
      code: 'INVALID_PERCENTAGE',
      message: `El campo ${fieldName} debe estar entre 0.00% y 100.00%.`,
    });
  }
  return bps;
}

/**
 * Computes exact fee in céntimos from a base amount in céntimos and percentage in basis points (0..10000),
 * using half-up integer rounding: (amountCents * bps + 5000n) / 10000n.
 */
export function computeFeeCentsFromBps(amountCents: bigint, bps: bigint): bigint {
  if (amountCents <= 0n || bps <= 0n) {
    return 0n;
  }
  const fee = (amountCents * bps + 5000n) / 10000n;
  return fee > amountCents ? amountCents : fee;
}

/**
 * Computes proportional part in céntimos: (partAmount * totalTarget + denominator/2) / denominator.
 */
export function computeProportionalCents(
  partAmount: bigint,
  totalTarget: bigint,
  denominator: bigint,
): bigint {
  if (partAmount <= 0n || totalTarget <= 0n || denominator <= 0n) {
    return 0n;
  }
  const result = (partAmount * totalTarget + denominator / 2n) / denominator;
  return result > totalTarget ? totalTarget : result;
}

/**
 * Normalizes Spanish or canonical payment method codes to canonical PostgreSQL payment_methods.code.
 */
const PAYMENT_METHOD_ALIASES: Record<string, string> = {
  EFECTIVO: 'CASH',
  CASH: 'CASH',
  YAPE: 'YAPE',
  PLIN: 'PLIN',
  POS: 'CARD_POS',
  TARJETA: 'CARD_POS',
  CARD_POS: 'CARD_POS',
  TRANSFERENCIA: 'BANK_TRANSFER',
  BANK_TRANSFER: 'BANK_TRANSFER',
};

export function normalizePaymentMethodCode(input: string): string {
  const key = input.trim().toUpperCase().replace(/\s+/g, '_');
  return PAYMENT_METHOD_ALIASES[key] ?? key;
}

/**
 * Builds deterministic 32-bit signed integer hash for PostgreSQL pg_advisory_xact_lock(ns, key).
 */
export function hashLockKey(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash | 0;
}
