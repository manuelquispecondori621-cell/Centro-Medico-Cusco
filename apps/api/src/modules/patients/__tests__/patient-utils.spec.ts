import { BadRequestException } from '@nestjs/common';
import { IdentityDocumentType } from '@prisma/client';
import { calculateAgeInLima, parseIsoCalendarDate } from '../age.util';
import { normalizeAndValidateIdentifier } from '../identifier.util';

describe('Patients utilities (Age in America/Lima & Peruvian DNI/CE validation)', () => {
  it('computes adult and infant ages accurately in America/Lima', () => {
    const ref = new Date('2026-12-13T15:00:00.000Z'); // 2026-12-13 10:00 Lima
    const adult = calculateAgeInLima(parseIsoCalendarDate('1991-07-18'), ref);
    expect(adult.years).toBe(35);
    expect(adult.months).toBe(4);
    expect(adult.label).toBe('35 años');

    const infant = calculateAgeInLima(parseIsoCalendarDate('2026-04-01'), ref);
    expect(infant.years).toBe(0);
    expect(infant.months).toBe(8);
    expect(infant.days).toBe(12);
    expect(infant.label).toBe('8 meses, 12 días');
  });

  it('rejects future birth dates', () => {
    const ref = new Date('2026-12-13T15:00:00.000Z');
    expect(() => calculateAgeInLima(parseIsoCalendarDate('2027-01-01'), ref)).toThrow(
      BadRequestException,
    );
  });

  it('validates Peruvian DNI (8 digits) and Carnet de Extranjería', () => {
    expect(normalizeAndValidateIdentifier(IdentityDocumentType.DNI, ' 45891234 ')).toEqual({
      identifierType: IdentityDocumentType.DNI,
      identifierNumber: '45891234',
      issuingCountry: 'PER',
    });

    expect(() => normalizeAndValidateIdentifier(IdentityDocumentType.DNI, '12345')).toThrow(
      BadRequestException,
    );

    expect(
      normalizeAndValidateIdentifier(IdentityDocumentType.CARNET_EXTRANJERIA, ' ce0012345 '),
    ).toEqual({
      identifierType: IdentityDocumentType.CARNET_EXTRANJERIA,
      identifierNumber: 'CE0012345',
      issuingCountry: 'PER',
    });
  });
});
