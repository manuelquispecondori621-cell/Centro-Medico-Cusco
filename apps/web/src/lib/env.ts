import { webEnvSchema, type WebEnv } from '@clinica/validations';

export function getWebEnv(): WebEnv {
  const parsed = webEnvSchema.safeParse({
    NEXT_PUBLIC_API_URL: process.env['NEXT_PUBLIC_API_URL'],
    INTERNAL_API_URL: process.env['INTERNAL_API_URL'],
  });

  if (!parsed.success) {
    return {
      NEXT_PUBLIC_API_URL: 'http://localhost:4000/api/v1',
      INTERNAL_API_URL: 'http://127.0.0.1:4000/api/v1',
    };
  }

  return parsed.data;
}

export function getApiBaseUrl(): string {
  const env = getWebEnv();
  if (typeof window === 'undefined') {
    return env.INTERNAL_API_URL;
  }

  const explicit = process.env['NEXT_PUBLIC_API_URL']?.trim();
  const host = window.location.hostname;
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';

  if (explicit) {
    // If built with localhost default but opened from a LAN IP or 127.0.0.1, follow browser host
    const pointsToLocalhost = /^https?:\/\/localhost(?::\d+)?\//i.test(explicit);
    if (pointsToLocalhost && host && host !== 'localhost') {
      return `${protocol}//${host}:4000/api/v1`;
    }
    return explicit;
  }

  if (host) {
    return `${protocol}//${host}:4000/api/v1`;
  }
  return env.NEXT_PUBLIC_API_URL;
}
