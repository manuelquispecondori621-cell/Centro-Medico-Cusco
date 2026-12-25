import { z } from 'zod';
import { SYSTEM_TIMEZONE } from '@clinica/shared';

const postgresUrlSchema = z
  .string()
  .min(1, 'DATABASE_URL es obligatorio')
  .refine(
    (value) => value.startsWith('postgresql://') || value.startsWith('postgres://'),
    'DATABASE_URL debe usar el protocolo PostgreSQL (postgresql:// o postgres://). SQLite está prohibido.',
  )
  .refine(
    (value) => !value.toLowerCase().includes('sqlite') && !value.toLowerCase().startsWith('file:'),
    'SQLite no está permitido en esta arquitectura.',
  );

const booleanStringSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => (typeof value === 'boolean' ? value : value === 'true'));

export const apiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  TZ: z.string().min(1).default(SYSTEM_TIMEZONE),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z
    .string()
    .min(1)
    .default('http://localhost:3000,http://127.0.0.1:3000')
    .transform((raw) =>
      raw
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),
  DATABASE_URL: postgresUrlSchema,
  MINIO_ENDPOINT: z.string().min(1).default('127.0.0.1'),
  MINIO_API_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
  MINIO_USE_SSL: booleanStringSchema.default(false),
  MINIO_ROOT_USER: z.string().min(3, 'MINIO_ROOT_USER debe tener al menos 3 caracteres'),
  MINIO_ROOT_PASSWORD: z.string().min(8, 'MINIO_ROOT_PASSWORD debe tener al menos 8 caracteres'),
  MINIO_BUCKET_DOCUMENTS: z.string().min(3).default('clinica-documents-private'),
  MINIO_BUCKET_ATTACHMENTS: z.string().min(3).default('clinica-attachments-private'),
  MINIO_BUCKET_BACKUPS: z.string().min(3).default('clinica-backups-private'),
  MAX_UPLOAD_FILE_SIZE_MB: z.coerce.number().int().min(1).max(100).default(15),
  SESSION_COOKIE_NAME: z.string().min(3).default('clinica_sid'),
  CSRF_COOKIE_NAME: z.string().min(3).default('clinica_csrf'),
  SESSION_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(480),
  COOKIE_SECURE: z.enum(['auto', 'true', 'false']).default('auto'),
  MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  LOCKOUT_DURATION_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  RECOVERY_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(15),
  THROTTLE_TTL_MS: z.coerce.number().int().min(1000).default(60000),
  THROTTLE_LIMIT: z.coerce.number().int().min(5).default(100),
  AUTH_THROTTLE_LIMIT: z.coerce.number().int().min(3).default(10),
  SWAGGER_ENABLED: booleanStringSchema.default(true),

  // Fase 1: Consulta DNI (RENIEC) y RUC (SUNAT)
  IDENTITY_LOOKUP_ENABLED: booleanStringSchema.default(true),
  IDENTITY_LOOKUP_PROVIDER: z
    .enum(['apisnetpe', 'decolecta', 'factiliza', 'apisperu', 'migo', 'custom'])
    .default('apisnetpe'),
  IDENTITY_LOOKUP_API_TOKEN: z.string().optional().default(''),
  IDENTITY_LOOKUP_DNI_URL: z.string().optional().default(''),
  IDENTITY_LOOKUP_RUC_URL: z.string().optional().default(''),
  IDENTITY_LOOKUP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(6000),

  // Fase 2: Facturación Electrónica (SUNAT Directo S/ 0/mes con Greenter o PSE externo)
  ELECTRONIC_BILLING_ENABLED: booleanStringSchema.default(false),
  ELECTRONIC_BILLING_PROVIDER: z
    .enum(['greenter', 'promedicon', 'custom_sunat'])
    .default('greenter'),
  ELECTRONIC_BILLING_ENV: z.enum(['prueba', 'produccion']).default('prueba'),
  ELECTRONIC_BILLING_SEND_NOTA_VENTA: booleanStringSchema.default(false),
  // Proveedor Opción A (S/ 0/mes): Contenedor Greenter local + Certificado Digital SUNAT (CDT)
  GREENTER_API_BASE_URL: z.string().optional().default('http://sunat-greenter:8000/api'),
  GREENTER_API_TOKEN: z.string().optional().default(''),
  GREENTER_EMITTER_RUC: z.string().optional().default(''),
  GREENTER_EMITTER_RAZON_SOCIAL: z.string().optional().default(''),
  GREENTER_EMITTER_DIRECCION: z.string().optional().default(''),
  GREENTER_EMITTER_UBIGEO: z.string().optional().default('080101'),
  // Proveedor alternativo (PSE comercial promedicon.cash / Facturalaya)
  PROMEDICON_API_BASE_URL: z
    .string()
    .optional()
    .default('https://promedicon.cash/facturacionv9/api'),
  PROMEDICON_API_TOKEN: z.string().optional().default(''),
  PROMEDICON_BRANCH_ID: z.coerce.number().int().min(1).default(70),
  PROMEDICON_SELLER_USER_ID: z.coerce.number().int().min(1).default(1),
  ELECTRONIC_BILLING_TIMEOUT_MS: z.coerce.number().int().min(2000).max(60000).default(15000),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const webEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z
    .string()
    .url('NEXT_PUBLIC_API_URL debe ser una URL válida')
    .default('http://localhost:4000/api/v1'),
  INTERNAL_API_URL: z
    .string()
    .url('INTERNAL_API_URL debe ser una URL válida')
    .default('http://127.0.0.1:4000/api/v1'),
});

export type WebEnv = z.infer<typeof webEnvSchema>;
