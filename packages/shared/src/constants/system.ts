export const SYSTEM_LOCALE = 'es-PE' as const;
export const SYSTEM_TIMEZONE = 'America/Lima' as const;
export const SYSTEM_CURRENCY = 'PEN' as const;
export const API_PREFIX = 'api/v1' as const;
export const REQUEST_ID_HEADER = 'x-request-id' as const;

export const SYSTEM_METADATA = {
  locale: SYSTEM_LOCALE,
  timezone: SYSTEM_TIMEZONE,
  currency: SYSTEM_CURRENCY,
  apiPrefix: API_PREFIX,
} as const;
