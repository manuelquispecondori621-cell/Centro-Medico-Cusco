import {
  API_PREFIX,
  buildPaginationMeta,
  SYSTEM_CURRENCY,
  SYSTEM_LOCALE,
  SYSTEM_TIMEZONE,
} from '../index';

describe('@clinica/shared system baseline', () => {
  it('exposes Peru regional constants', () => {
    expect(SYSTEM_LOCALE).toBe('es-PE');
    expect(SYSTEM_TIMEZONE).toBe('America/Lima');
    expect(SYSTEM_CURRENCY).toBe('PEN');
    expect(API_PREFIX).toBe('api/v1');
  });

  it('computes pagination metadata safely', () => {
    expect(buildPaginationMeta(2, 20, 45)).toEqual({
      page: 2,
      pageSize: 20,
      totalItems: 45,
      totalPages: 3,
    });

    expect(buildPaginationMeta(1, 10, 0)).toEqual({
      page: 1,
      pageSize: 10,
      totalItems: 0,
      totalPages: 1,
    });
  });
});
