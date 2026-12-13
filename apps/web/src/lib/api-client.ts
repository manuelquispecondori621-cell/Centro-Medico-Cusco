import type { LivenessResponse, ReadinessResponse } from '@clinica/shared';
import { getApiBaseUrl } from './env';

export interface ApiClientResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  errorCode?: string;
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function readCsrfTokenFromCookie(): string | null {
  if (inMemoryCsrfToken) {
    return inMemoryCsrfToken;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie.match(/(?:^|;\s*)clinica_csrf=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function apiFetch<T>(
  path: string,
  options: { timeoutMs?: number; init?: RequestInit } = {},
): Promise<ApiClientResult<T>> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const baseUrl = getApiBaseUrl().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const method = (options.init?.method ?? 'GET').toUpperCase();

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  const isFormData = typeof FormData !== 'undefined' && options.init?.body instanceof FormData;
  if (options.init?.body && !isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (MUTATING_METHODS.has(method)) {
    const csrf = readCsrfTokenFromCookie();
    if (csrf) {
      headers['x-csrf-token'] = csrf;
    }
  }

  try {
    const response = await fetch(`${baseUrl}${normalizedPath}`, {
      ...options.init,
      credentials: 'include',
      headers: {
        ...headers,
        ...(options.init?.headers as Record<string, string> | undefined),
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    const headerCsrf = response.headers.get('x-csrf-token');
    if (headerCsrf) {
      inMemoryCsrfToken = headerCsrf;
    }

    const contentType = response.headers.get('content-type') ?? '';
    const payload = contentType.includes('application/json')
      ? ((await response.json()) as unknown)
      : undefined;

    if (!response.ok) {
      const errorObj = (payload as { error?: { message?: string; code?: string } } | undefined)
        ?.error;
      return {
        ok: false,
        status: response.status,
        error: errorObj?.message ?? `HTTP ${response.status}`,
        ...(errorObj?.code ? { errorCode: errorObj.code } : {}),
      };
    }

    return {
      ok: true,
      status: response.status,
      ...(payload !== undefined ? { data: payload as T } : {}),
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'No se pudo establecer comunicación con la API';
    return {
      ok: false,
      status: 0,
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetchBlob(
  path: string,
  options: { timeoutMs?: number } = {},
): Promise<ApiClientResult<Blob>> {
  const timeoutMs = options.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const baseUrl = getApiBaseUrl().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  try {
    const response = await fetch(`${baseUrl}${normalizedPath}`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}`;
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        const payload = (await response.json()) as { error?: { message?: string } };
        if (payload.error?.message) errorMessage = payload.error.message;
      }
      return { ok: false, status: response.status, error: errorMessage };
    }

    const blob = await response.blob();
    return { ok: true, status: response.status, data: blob };
  } catch (error: unknown) {
    return {
      ok: false,
      status: 0,
      error: error instanceof Error ? error.message : 'Error al descargar documento',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function fetchApiLiveness(): Promise<ApiClientResult<LivenessResponse>> {
  return apiFetch<LivenessResponse>('/health/live');
}

export function fetchApiReadiness(): Promise<ApiClientResult<ReadinessResponse>> {
  return apiFetch<ReadinessResponse>('/health/ready');
}
