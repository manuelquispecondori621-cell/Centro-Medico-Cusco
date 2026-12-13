import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { NestFactory } from '@nestjs/core';
import { MinimalS3Server } from '../../apps/api/test/helpers/minimal-s3-server';
import { runSeed } from '../../prisma/seed';

const ROOT = resolve(__dirname, '../..');

function loadEnvPassword(): string {
  const envPath = resolve(ROOT, '.env');
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf8');
    const match = content.match(/^SEED_ADMIN_INITIAL_PASSWORD=(.+)$/m);
    if (match?.[1]?.trim()) {
      return match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  return 'ClinicaAdmin!2026';
}

async function bootstrapLocalLiveApi(): Promise<void> {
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
  const s3Server = new MinimalS3Server();
  await s3Server.start();

  const databaseUrl = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres?schema=public&connection_limit=1`;
  const initialAdminPassword = process.env['SEED_ADMIN_INITIAL_PASSWORD'] ?? loadEnvPassword();

  process.env['NODE_ENV'] = 'development';
  process.env['DATABASE_URL'] = databaseUrl;
  process.env['API_HOST'] = '0.0.0.0';
  process.env['API_PORT'] = process.env['API_PORT'] ?? '4000';
  process.env['CORS_ORIGINS'] =
    process.env['CORS_ORIGINS'] ??
    'http://localhost:3000,http://127.0.0.1:3000,http://192.168.18.30:3000';
  process.env['COOKIE_SECURE'] = 'false';
  process.env['MINIO_ENDPOINT'] = '127.0.0.1';
  process.env['MINIO_API_PORT'] = String(s3Server.port);
  process.env['MINIO_USE_SSL'] = 'false';
  process.env['MINIO_ROOT_USER'] = 'clinica_minio_admin';
  process.env['MINIO_ROOT_PASSWORD'] = 'ClinicaMinioLocal2026!';
  process.env['MINIO_BUCKET_DOCUMENTS'] = 'clinica-documents-private';
  process.env['MINIO_BUCKET_ATTACHMENTS'] = 'clinica-attachments-private';
  process.env['MINIO_BUCKET_BACKUPS'] = 'clinica-backups-private';
  process.env['SEED_ADMIN_INITIAL_PASSWORD'] = initialAdminPassword;
  process.env['THROTTLE_LIMIT'] = '2000';
  process.env['AUTH_THROTTLE_LIMIT'] = '200';
  process.env['SWAGGER_ENABLED'] = 'true';

  const { AppModule } = await import('../../apps/api/dist/app.module');
  const { configureNestApp } = await import('../../apps/api/dist/app.bootstrap');
  const { PrismaService } = await import('../../apps/api/dist/core/database/prisma.service');

  const app = await NestFactory.create(AppModule, { logger: ['log', 'warn', 'error'] });
  configureNestApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  await runSeed(prisma);

  const port = Number(process.env['API_PORT'] ?? 4000);
  await app.listen(port, '0.0.0.0');
  console.log(
    `[CENTRO-MEDICO-CUSCO] API + PostgreSQL 16 + S3 Privado activos en http://localhost:${port}/api/v1`,
  );

  const shutdown = async () => {
    await app.close();
    await s3Server.stop();
    await socketServer.stop();
    await pg.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrapLocalLiveApi().catch((error: unknown) => {
  console.error('[CENTRO-MEDICO-CUSCO] Fatal startup error:', error);
  process.exit(1);
});
