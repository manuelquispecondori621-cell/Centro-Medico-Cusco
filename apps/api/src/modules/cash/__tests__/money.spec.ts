import { BadRequestException } from '@nestjs/common';
import {
  centsToDecimal,
  centsToMoneyString,
  computeFeeCentsFromBps,
  computeProportionalCents,
  normalizePaymentMethodCode,
  parseMoneyToCents,
  parsePercentageToBps,
  parsePositiveMoneyToCents,
  parseSignedMoneyToCents,
} from '../money.util';

describe('Cash Exact Monetary Arithmetic (BigInt céntimos — zero floats)', () => {
  it('avoids IEEE-754 floating-point drift on 0.10 + 0.20 and 60.00 + 40.00', () => {
    const a = parseMoneyToCents('0.10');
    const b = parseMoneyToCents('0.20');
    expect(a + b).toBe(30n);
    expect(centsToMoneyString(a + b)).toBe('0.30');

    const cash = parsePositiveMoneyToCents('60.00');
    const yape = parsePositiveMoneyToCents('40.00');
    expect(cash + yape).toBe(10000n);
    expect(centsToMoneyString(cash + yape)).toBe('100.00');
    expect(centsToDecimal(cash + yape).toFixed(2)).toBe('100.00');
  });

  it('parses signed cash differences (shortage and overage) accurately', () => {
    expect(parseSignedMoneyToCents('-5.00')).toBe(-500n);
    expect(centsToMoneyString(-500n)).toBe('-5.00');
    expect(parseSignedMoneyToCents('12.5')).toBe(1250n);
    expect(centsToMoneyString(1250n)).toBe('12.50');
  });

  it('rejects negative, malformed, or >2 decimal values', () => {
    expect(() => parseMoneyToCents('-10.00')).toThrow(BadRequestException);
    expect(() => parseMoneyToCents('10.123')).toThrow(BadRequestException);
    expect(() => parsePositiveMoneyToCents('0.00')).toThrow(BadRequestException);
  });

  it('computes doctor fee and proportional refund using exact basis points', () => {
    const bps = parsePercentageToBps('33.33');
    expect(bps).toBe(3333n);
    // 33.33% of S/ 100.00 = S/ 33.33
    expect(computeFeeCentsFromBps(10000n, bps)).toBe(3333n);
    // Proportional refund: 20.00 of 60.00 payment whose fee is 30.00 => 10.00
    expect(computeProportionalCents(2000n, 3000n, 6000n)).toBe(1000n);
  });

  it('normalizes Spanish and canonical payment method codes', () => {
    expect(normalizePaymentMethodCode('efectivo')).toBe('CASH');
    expect(normalizePaymentMethodCode('yape')).toBe('YAPE');
    expect(normalizePaymentMethodCode('plin')).toBe('PLIN');
    expect(normalizePaymentMethodCode('pos')).toBe('CARD_POS');
    expect(normalizePaymentMethodCode('transferencia')).toBe('BANK_TRANSFER');
  });
});
