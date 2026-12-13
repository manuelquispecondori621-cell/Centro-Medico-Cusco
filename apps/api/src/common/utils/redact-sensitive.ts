const SENSITIVE_KEY_PATTERN =
  /password|passphrase|secret|token|cookie|authorization|refresh|csrf|hash|credential|recoverycode|onetime/i;

const MAX_STRING_LENGTH = 500;
const MAX_DEPTH = 6;

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (depth > MAX_DEPTH) {
    return '[TRUNCATED_DEPTH]';
  }

  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}...[TRUNCATED]`
      : value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return sanitized;
  }

  return '[UNSUPPORTED_TYPE]';
}
