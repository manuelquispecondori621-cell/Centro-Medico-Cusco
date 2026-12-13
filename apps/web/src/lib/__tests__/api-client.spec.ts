import { apiFetch } from '../api-client';
import { getWebEnv } from '../env';
import { cn } from '../utils';

describe('@clinica/web foundational utilities', () => {
  it('merges Tailwind classes cleanly via cn()', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('returns valid default API URLs when env vars are unset', () => {
    const env = getWebEnv();
    expect(env.NEXT_PUBLIC_API_URL).toMatch(/^https?:\/\//);
    expect(env.INTERNAL_API_URL).toMatch(/^https?:\/\//);
  });

  it('handles unreachable API endpoints gracefully without throwing', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as typeof fetch;

    try {
      const result = await apiFetch('/health/live', { timeoutMs: 500 });
      expect(result.ok).toBe(false);
      expect(result.status).toBe(0);
      expect(result.error).toContain('ECONNREFUSED');
    } finally {
      global.fetch = originalFetch;
    }
  });
});
