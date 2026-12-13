import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { NestFactory } from '@nestjs/core';
import { runSeed } from '../../prisma/seed';

const ROOT = resolve(__dirname, '../..');

async function bootstrapE2eApi(): Promise<void> {
  const pg = new PGlite({ extensions: { btree_gist } });
  await pg.exec("SET TIME ZONE 'America/Lima';");

  const migrations = [
    'prisma/migrations/20261213001500_initial_clinical_schema/migration.sql',
    'prisma/migrations/20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql',
    'prisma/migrations/20261213004000_security_session_csrf_recovery_and_audit_outcome/migration.sql',
    'prisma/migrations/20261213010000_patients_whatsapp_doctors_shortcode_breaks_and_holidays/migration.sql',
    'prisma/migrations/20261213020000_medical_consultation_soap_amendments_and_medication_snapshots/migration.sql',
    'prisma/migrations/20261213030000_ancillary_types_reports_and_result_consultation_link/migration.sql',
    'prisma/migrations/20261213040000_cash_obligations_combined_payments_refunds_and_immutability/migration.sql',
  ];
  for (const mig of migrations) {
    await pg.exec(readFileSync(resolve(ROOT, mig), 'utf8'));
  }

  const socketServer = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: 0 });
  await socketServer.start();

  const databaseUrl = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres?schema=public&connection_limit=1`;

  process.env['NODE_ENV'] = 'test';
  process.env['LOG_SILENT'] = 'true';
  process.env['DATABASE_URL'] = databaseUrl;
  process.env['PORT'] = process.env['E2E_API_PORT'] ?? '4000';
  process.env['CORS_ORIGINS'] = 'http://127.0.0.1:3000,http://localhost:3000';
  process.env['SEED_ADMIN_INITIAL_PASSWORD'] =
    process.env['SEED_ADMIN_INITIAL_PASSWORD'] ?? 'ChangeMeOnFirstLogin!2026';
  process.env['THROTTLE_LIMIT'] = '5000';
  process.env['AUTH_THROTTLE_LIMIT'] = '500';
  process.env['SWAGGER_ENABLED'] = 'false';

  const { AppModule } = await import('../../apps/api/dist/app.module');
  const { configureNestApp } = await import('../../apps/api/dist/app.bootstrap');
  const { PrismaService } = await import('../../apps/api/dist/core/database/prisma.service');
  const { MinioStorageService } =
    await import('../../apps/api/dist/core/storage/minio-storage.service');

  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  configureNestApp(app);

  // Ephemeral in-memory private object store for MinIO during local E2E runs without Docker
  const minioObjects = new Map<string, Buffer>();
  const storageService = app.get(MinioStorageService) as Record<string, unknown>;
  storageService['checkHealth'] = async () => ({ status: 'up', latencyMs: 1 });
  storageService['putDocument'] = async (params: {
    objectKey: string;
    buffer: Buffer;
    bucket?: string;
  }) => {
    const bucket = params.bucket ?? 'clinica-documents-private';
    minioObjects.set(`${bucket}/${params.objectKey}`, Buffer.from(params.buffer));
    return { bucket, objectKey: params.objectKey };
  };
  storageService['getDocumentBuffer'] = async (params: { objectKey: string; bucket?: string }) => {
    const bucket = params.bucket ?? 'clinica-documents-private';
    const found = minioObjects.get(`${bucket}/${params.objectKey}`);
    if (!found) throw new Error(`Missing object ${bucket}/${params.objectKey}`);
    return Buffer.from(found);
  };

  await app.init();

  const prisma = app.get(PrismaService);
  process.env['SEED_ADMIN_INITIAL_PASSWORD'] = 'ChangeMeOnFirstLogin!2026';
  await runSeed(prisma);

  const port = Number(process.env['PORT'] ?? 4000);
  await app.listen(port, '127.0.0.1');
  console.log(`[E2E-API] Real PostgreSQL + NestJS listening on http://127.0.0.1:${port}/api/v1`);

  const shutdown = async () => {
    await app.close();
    await socketServer.stop();
    await pg.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrapE2eApi().catch((error: unknown) => {
  console.error('[E2E-API] Fatal startup error:', error);
  process.exit(1);
});
