import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REQUIRED_KEYS = [
  'NODE_ENV',
  'TZ',
  'LOCALE',
  'CURRENCY',
  'POSTGRES_HOST',
  'POSTGRES_PORT',
  'POSTGRES_DB',
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'DATABASE_URL',
  'MINIO_ENDPOINT',
  'MINIO_API_PORT',
  'MINIO_CONSOLE_PORT',
  'MINIO_USE_SSL',
  'MINIO_ROOT_USER',
  'MINIO_ROOT_PASSWORD',
  'MINIO_BUCKET_DOCUMENTS',
  'MINIO_BUCKET_ATTACHMENTS',
  'MINIO_BUCKET_BACKUPS',
  'API_HOST',
  'API_PORT',
  'CORS_ORIGINS',
  'WEB_PORT',
  'NEXT_PUBLIC_API_URL',
  'INTERNAL_API_URL',
];

const useExample = process.argv.includes('--example');
const targetFile = resolve(process.cwd(), useExample ? '.env.example' : '.env');

if (!existsSync(targetFile)) {
  console.error(`[ERROR] No se encontró el archivo: ${targetFile}`);
  process.exit(1);
}

const content = readFileSync(targetFile, 'utf8');
const envMap = new Map();

for (const rawLine of content.split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) continue;
  const sepIndex = line.indexOf('=');
  if (sepIndex === -1) continue;
  const key = line.slice(0, sepIndex).trim();
  const value = line
    .slice(sepIndex + 1)
    .trim()
    .replace(/^"(.*)"$/, '$1')
    .replace(/^'(.*)'$/, '$1');
  envMap.set(key, value);
}

const errors = [];

for (const key of REQUIRED_KEYS) {
  const val = envMap.get(key);
  if (!val) {
    errors.push(`Variable obligatoria ausente o vacía: ${key}`);
  }
}

const dbUrl = envMap.get('DATABASE_URL') ?? '';
if (dbUrl && !dbUrl.startsWith('postgresql://') && !dbUrl.startsWith('postgres://')) {
  errors.push('DATABASE_URL debe usar protocolo PostgreSQL (postgresql:// o postgres://).');
}
if (dbUrl.toLowerCase().includes('sqlite') || dbUrl.toLowerCase().startsWith('file:')) {
  errors.push('DATABASE_URL no puede apuntar a SQLite.');
}

if (!useExample) {
  for (const [key, val] of envMap.entries()) {
    if (val.includes('CHANGE_ME')) {
      errors.push(`Reemplace el valor de plantilla en ${key} antes de ejecutar en entorno real.`);
    }
  }
}

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`[ERROR] ${err}`);
  }
  process.exit(1);
}

console.log(`[OK] Configuración validada correctamente (${useExample ? '.env.example' : '.env'}).`);
