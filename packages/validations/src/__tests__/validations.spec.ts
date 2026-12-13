import { apiEnvSchema, paginationQuerySchema, uuidParamSchema, webEnvSchema } from '../index';

describe('@clinica/validations', () => {
  it('accepts valid PostgreSQL environment configuration', () => {
    const parsed = apiEnvSchema.safeParse({
      DATABASE_URL: 'postgresql://clinica_app:secret123@127.0.0.1:5432/clinica_db?schema=public',
      MINIO_ROOT_USER: 'clinica_admin',
      MINIO_ROOT_PASSWORD: 'strong_password_123',
      CORS_ORIGINS: 'http://localhost:3000, http://192.168.1.20:3000',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.CORS_ORIGINS).toEqual([
        'http://localhost:3000',
        'http://192.168.1.20:3000',
      ]);
      expect(parsed.data.TZ).toBe('America/Lima');
    }
  });

  it('rejects SQLite URLs strictly', () => {
    const parsed = apiEnvSchema.safeParse({
      DATABASE_URL: 'file:./dev.db',
      MINIO_ROOT_USER: 'clinica_admin',
      MINIO_ROOT_PASSWORD: 'strong_password_123',
    });

    expect(parsed.success).toBe(false);
  });

  it('validates pagination bounds and UUIDs', () => {
    expect(paginationQuerySchema.parse({ page: '2', pageSize: '50' })).toEqual({
      page: 2,
      pageSize: 50,
    });
    expect(paginationQuerySchema.safeParse({ page: 1, pageSize: 500 }).success).toBe(false);
    expect(uuidParamSchema.safeParse({ id: '550e8400-e29b-41d4-a716-446655440000' }).success).toBe(
      true,
    );
    expect(uuidParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
  });

  it('validates web environment URLs', () => {
    const parsed = webEnvSchema.safeParse({
      NEXT_PUBLIC_API_URL: 'http://192.168.1.10:4000/api/v1',
      INTERNAL_API_URL: 'http://127.0.0.1:4000/api/v1',
    });

    expect(parsed.success).toBe(true);
  });
});
