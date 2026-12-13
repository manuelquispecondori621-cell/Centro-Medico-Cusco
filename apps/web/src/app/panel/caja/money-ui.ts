/**
 * Exact integer céntimos helper for UI display & sum checks (zero floats).
 */
const UNSIGNED_MONEY_RE = /^\d+(?:\.\d{1,2})?$/;

export function tryParseCents(raw: string): bigint | null {
  const trimmed = raw.trim();
  if (!UNSIGNED_MONEY_RE.test(trimmed)) return null;
  const [intPart = '0', fracPart = ''] = trimmed.split('.');
  return BigInt(intPart) * 100n + BigInt(fracPart.padEnd(2, '0'));
}

export function formatCentsPen(cents: bigint): string {
  const neg = cents < 0n;
  const abs = neg ? -cents : cents;
  const intPart = abs / 100n;
  const fracPart = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

export function todayLimaIso(): string {
  const shifted = new Date(Date.now() - 5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}
