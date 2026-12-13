import { apiEnvSchema, type ApiEnv } from '@clinica/validations';

const TEST_ENV_DEFAULTS: Record<string, string> = {
  NODE_ENV: 'test',
  TZ: 'America/Lima',
  API_HOST: '127.0.0.1',
  API_PORT: '4000',
  CORS_ORIGINS: 'http://localhost:3000',
  DATABASE_URL:
    'postgresql://clinica_app:test_password_local@127.0.0.1:5432/clinica_db?schema=public',
  MINIO_ENDPOINT: '127.0.0.1',
  MINIO_API_PORT: '9000',
  MINIO_USE_SSL: 'false',
  MINIO_ROOT_USER: 'clinica_test_minio',
  MINIO_ROOT_PASSWORD: 'test_minio_password_123',
  MINIO_BUCKET_DOCUMENTS: 'clinica-documents-private',
  MINIO_BUCKET_ATTACHMENTS: 'clinica-attachments-private',
  MINIO_BUCKET_BACKUPS: 'clinica-backups-private',
};

export function validateApiEnv(rawConfig: Record<string, unknown>): ApiEnv {
  const isTestEnv = rawConfig['NODE_ENV'] === 'test' || process.env['NODE_ENV'] === 'test';
  const merged = isTestEnv ? { ...TEST_ENV_DEFAULTS, ...rawConfig } : rawConfig;

  const parsed = apiEnvSchema.safeParse(merged);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API environment configuration: ${formatted}`);
  }

  return parsed.data;
}
