const UNIDADES = [
  '',
  'UNO',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
  'VEINTE',
  'VEINTIUNO',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
];

const DECENAS = [
  '',
  '',
  'VEINTE',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
];

const CENTENAS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
];

function convertGroup(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (c > 0) parts.push(CENTENAS[c]!);
  if (rem > 0) {
    if (rem < 30) {
      parts.push(UNIDADES[rem]!);
    } else {
      const d = Math.floor(rem / 10);
      const u = rem % 10;
      parts.push(u > 0 ? `${DECENAS[d]} Y ${UNIDADES[u]}` : DECENAS[d]!);
    }
  }
  return parts.join(' ');
}

export function amountPenToWords(amountRaw: string | number): string {
  const num = typeof amountRaw === 'number' ? amountRaw : Number.parseFloat(amountRaw);
  if (!Number.isFinite(num) || num < 0) return 'SON: CERO Y 00/100 SOLES';

  const integerPart = Math.floor(num);
  const cents = Math.round((num - integerPart) * 100);
  const centsStr = String(cents).padStart(2, '0');

  if (integerPart === 0) {
    return `SON: CERO Y ${centsStr}/100 SOLES`;
  }

  const thousands = Math.floor(integerPart / 1000);
  const remainder = integerPart % 1000;
  const parts: string[] = [];

  if (thousands > 0) {
    parts.push(thousands === 1 ? 'MIL' : `${convertGroup(thousands)} MIL`);
  }
  if (remainder > 0) {
    parts.push(convertGroup(remainder));
  }

  return `SON: ${parts.join(' ')} Y ${centsStr}/100 SOLES`;
}
