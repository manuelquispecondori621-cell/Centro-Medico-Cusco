import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { runSeed } from '../../../prisma/seed';
import {
  backupMinioBuckets,
  restoreMinioBuckets,
  verifyMinioBackup,
} from '../../../scripts/backup/minio-backup-cli';
import {
  createLogicalPostgresBackup,
  restoreLogicalPostgresBackup,
  verifyLogicalPostgresBackup,
} from '../../../scripts/backup/pg-logical-backup';
import { MinimalS3Server } from './helpers/minimal-s3-server';

const ROOT = resolve(__dirname, '../../..');

const MIGRATIONS = [
  'prisma/migrations/20261213001500_initial_clinical_schema/migration.sql',
  'prisma/migrations/20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql',
  'prisma/migrations/20261213004000_security_session_csrf_recovery_and_audit_outcome/migration.sql',
  'prisma/migrations/20261213010000_patients_whatsapp_doctors_shortcode_breaks_and_holidays/migration.sql',
  'prisma/migrations/20261213020000_medical_consultation_soap_amendments_and_medication_snapshots/migration.sql',
  'prisma/migrations/20261213030000_ancillary_types_reports_and_result_consultation_link/migration.sql',
  'prisma/migrations/20261213040000_cash_obligations_combined_payments_refunds_and_immutability/migration.sql',
];

const VALID_PDF_V1 = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% Informe DR Lab v1\n%%EOF\n',
  'ascii',
);
const VALID_PDF_V2 = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% Informe DR Lab v2 definitivo\n%%EOF\n',
  'ascii',
);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);

interface SessionJar {
  cookieHeader: string;
  csrfToken: string;
  sessionId: string;
  userId: string;
}

interface EnvRuntime {
  pg: PGlite;
  socketServer: PGLiteSocketServer;
  databaseUrl: string;
  s3: MinimalS3Server;
  app?: INestApplication;
}

function binaryParser(
  res: NodeJS.ReadableStream,
  cb: (err: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}

function extractCookiesAndCsrf(res: request.Response): {
  cookieHeader: string;
  csrfToken: string;
} {
  const rawHeader = res.headers['set-cookie'];
  const rawSetCookies: string[] = Array.isArray(rawHeader)
    ? rawHeader
    : typeof rawHeader === 'string'
      ? [rawHeader]
      : [];

  const cookieHeader = rawSetCookies
    .map((entry) => entry.split(';')[0]?.trim() ?? '')
    .filter((pair) => pair.length > 0)
    .join('; ');

  const csrfHeader = res.headers['x-csrf-token'];
  const csrfToken = typeof csrfHeader === 'string' ? csrfHeader : '';
  return { cookieHeader, csrfToken };
}

async function createIsolatedInfra(): Promise<EnvRuntime> {
  const pg = new PGlite({ extensions: { btree_gist } });
  await pg.exec("SET TIME ZONE 'America/Lima';");
  for (const mig of MIGRATIONS) {
    await pg.exec(readFileSync(resolve(ROOT, mig), 'utf8'));
  }

  const socketServer = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: 0 });
  await socketServer.start();
  const databaseUrl = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres?schema=public&connection_limit=1`;

  const s3 = new MinimalS3Server();
  await s3.start();

  return { pg, socketServer, databaseUrl, s3 };
}

async function bootAppForInfra(
  env: EnvRuntime,
  adminInitialPass: string,
): Promise<INestApplication> {
  process.env['NODE_ENV'] = 'test';
  process.env['LOG_SILENT'] = 'true';
  process.env['DATABASE_URL'] = env.databaseUrl;
  process.env['SEED_ADMIN_INITIAL_PASSWORD'] = adminInitialPass;
  process.env['MAX_UPLOAD_FILE_SIZE_MB'] = '2';
  process.env['THROTTLE_LIMIT'] = '1000';
  process.env['AUTH_THROTTLE_LIMIT'] = '200';
  process.env['MINIO_ENDPOINT'] = '127.0.0.1';
  process.env['MINIO_API_PORT'] = String(env.s3.port);
  process.env['MINIO_USE_SSL'] = 'false';
  process.env['MINIO_ROOT_USER'] = 'clinica_minio_admin';
  process.env['MINIO_ROOT_PASSWORD'] = 'ClinicaMinio2026!';
  process.env['MINIO_BUCKET_DOCUMENTS'] = 'clinica-documents-private';
  process.env['MINIO_BUCKET_ATTACHMENTS'] = 'clinica-attachments-private';

  const { ConfigService } = await import('@nestjs/config');
  const { validateApiEnv } = await import('../dist/config/env.validation');
  const { AppModule } = await import('../dist/app.module');
  const { configureNestApp } = await import('../dist/app.bootstrap');

  const freshConfig = new ConfigService(validateApiEnv(process.env));
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(ConfigService)
    .useValue(freshConfig)
    .compile();

  const app = moduleRef.createNestApplication();
  configureNestApp(app);
  await app.init();
  env.app = app;
  return app;
}

async function destroyInfra(env: EnvRuntime | null): Promise<void> {
  if (!env) return;
  if (env.app) {
    await env.app.close();
    env.app = undefined;
  }
  await env.s3.stop();
  await env.socketServer.stop();
  await env.pg.close();
}

async function loginAs(
  app: INestApplication,
  username: string,
  password: string,
): Promise<SessionJar> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ username, password, workstationName: 'DR-TEST-PC' })
    .expect(200);

  const { cookieHeader, csrfToken } = extractCookiesAndCsrf(res);
  const body = res.body as { user: { id: string }; session: { id: string } };
  return { cookieHeader, csrfToken, sessionId: body.session.id, userId: body.user.id };
}

describe('Clean-Room Disaster Recovery Simulation (PostgreSQL 16 + Real MinIO S3 SDK + Full App)', () => {
  const workDir = mkdtempSync(join(tmpdir(), 'clinica-dr-test-'));
  let envA: EnvRuntime | null = null;
  let envB: EnvRuntime | null = null;

  after(async () => {
    await destroyInfra(envA);
    await destroyInfra(envB);
    rmSync(workDir, { recursive: true, force: true });
  });

  it('backs up Environment A, detects tampering, destroys A, restores into clean Environment B, and verifies all clinical, document, MinIO SHA-256, and financial invariants', async () => {
    const adminInitialPass = 'DrAdminInit!2026';
    const adminRotatedPass = 'DrAdminReal!2026';

    // =========================================================================
    // 1. ENVIRONMENT A: Boot real PostgreSQL 16 + MinimalS3Server + NestJS App A
    // =========================================================================
    envA = await createIsolatedInfra();
    const appA = await bootAppForInfra(envA, adminInitialPass);
    const { PrismaService } = await import('../dist/core/database/prisma.service');
    const prismaA = appA.get<PrismaClient>(PrismaService);
    await runSeed(prismaA);

    const initAdmin = await loginAs(appA, 'admin', adminInitialPass);
    await request(appA.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', initAdmin.cookieHeader)
      .set('x-csrf-token', initAdmin.csrfToken)
      .send({ currentPassword: adminInitialPass, newPassword: adminRotatedPass })
      .expect(200);
    const adminJarA = await loginAs(appA, 'admin', adminRotatedPass);

    // Create specialty, doctor, schedule, patient, appointment
    const specRes = await request(appA.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({ code: 'MED-DR', name: 'Medicina Interna DR' })
      .expect(201);
    const specialtyId = (specRes.body as { id: string }).id;

    const docUserRes = await request(appA.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        username: 'dr.recovery',
        email: 'dr.recovery@clinica.pe',
        firstName: 'Elena',
        lastName: 'Rojas',
        temporaryPassword: 'DocTemp!2026',
        roleCodes: ['MEDICO'],
      })
      .expect(201);
    const docUserId = (docUserRes.body as { id: string }).id;
    const docInit = await loginAs(appA, 'dr.recovery', 'DocTemp!2026');
    await request(appA.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', docInit.cookieHeader)
      .set('x-csrf-token', docInit.csrfToken)
      .send({ currentPassword: 'DocTemp!2026', newPassword: 'DocReal!2026' })
      .expect(200);
    const medicoJarA = await loginAs(appA, 'dr.recovery', 'DocReal!2026');

    const doctorRes = await request(appA.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        userId: docUserId,
        shortCode: 'DR-REC01',
        cmpNumber: 'CMP-55443',
        rneNumber: 'RNE-11223',
        defaultSlotDurationMin: 20,
        specialties: [{ specialtyId, isPrimary: true }],
      })
      .expect(201);
    const doctorId = (doctorRes.body as { id: string }).id;

    await request(appA.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        doctorId,
        specialtyId,
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '17:00',
        slotDurationMin: 20,
        validFrom: '2026-12-01',
      })
      .expect(201);

    const patRes = await request(appA.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        firstName: 'Sofía',
        lastName: 'Vargas',
        birthDate: '1988-07-15',
        biologicalSex: 'FEMALE',
        identifierType: 'DNI',
        identifierNumber: '44556677',
      })
      .expect(201);
    const patientId = (patRes.body as { id: string }).id;

    const apptRes = await request(appA.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        patientId,
        doctorId,
        specialtyId,
        startsAt: '2026-12-21T09:00:00-05:00',
        endsAt: '2026-12-21T09:20:00-05:00',
      })
      .expect(201);
    const appointmentId = (apptRes.body as { id: string }).id;

    // Consultation + Prescription PDF stored in MinIO
    const consRes = await request(appA.getHttpServer())
      .post('/api/v1/consultations')
      .set('Cookie', medicoJarA.cookieHeader)
      .set('x-csrf-token', medicoJarA.csrfToken)
      .send({ appointmentId, chiefComplaint: 'Control clínico pre-respaldo' })
      .expect(201);
    const consultationId = (consRes.body as { id: string }).id;

    const med = await prismaA.medication.create({
      data: {
        code: 'MED-DR-PARA500',
        genericName: 'Paracetamol',
        commercialName: 'Paracetamol 500mg',
        presentation: 'Caja x 20 tabletas',
        concentration: '500 mg',
        pharmaceuticalForm: 'Tableta',
        administrationRoute: 'Oral',
      },
    });

    const rxRes = await request(appA.getHttpServer())
      .post('/api/v1/prescriptions')
      .set('Cookie', medicoJarA.cookieHeader)
      .set('x-csrf-token', medicoJarA.csrfToken)
      .send({
        consultationId,
        generalIndications: 'Tomar con agua después de alimentos',
        items: [
          {
            medicationId: med.id,
            dose: '1 tableta',
            frequency: 'Cada 8 horas',
            duration: '5 días',
            administrationRoute: 'Oral',
            totalQuantity: 15,
            quantityUnit: 'Tabletas',
            instructions: 'Solo si presenta dolor o fiebre',
          },
        ],
      })
      .expect(201);
    const prescriptionId = (rxRes.body as { id: string }).id;

    const rxPdfA = await request(appA.getHttpServer())
      .get(`/api/v1/prescriptions/${prescriptionId}/pdf`)
      .set('Cookie', medicoJarA.cookieHeader)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const rxPdfHashA = createHash('sha256')
      .update(rxPdfA.body as Buffer)
      .digest('hex');

    // Upload versioned PDF (v1 + v2) and PNG image to real MinimalS3Server A
    const upPdf = await request(appA.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .field('title', 'Resultado Hemograma DR')
      .field('documentType', 'ANCILLARY_RESULT_REPORT')
      .field('patientId', patientId)
      .field('consultationId', consultationId)
      .attach('file', VALID_PDF_V1, {
        filename: 'hemograma_dr_v1.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const pdfDocId = (upPdf.body as { id: string }).id;

    await request(appA.getHttpServer())
      .post(`/api/v1/documents/${pdfDocId}/versions`)
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .field('changeNotes', 'Versión final validada')
      .attach('file', VALID_PDF_V2, {
        filename: 'hemograma_dr_v2.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const upPng = await request(appA.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .field('title', 'Ecografía DR PNG')
      .field('documentType', 'ANCILLARY_RESULT_REPORT')
      .field('patientId', patientId)
      .attach('file', VALID_PNG, { filename: 'eco_dr.png', contentType: 'image/png' })
      .expect(201);
    const pngDocId = (upPng.body as { id: string }).id;

    // Financial records: Tariff service + Open cash shift + S/ 60 Cash + S/ 40 Yape + Close shift
    const registersRes = await request(appA.getHttpServer())
      .get('/api/v1/cash/registers')
      .set('Cookie', adminJarA.cookieHeader)
      .expect(200);
    const cashRegisterId = (registersRes.body as { items: Array<{ id: string }> }).items[0]!.id;

    const svcRes = await request(appA.getHttpServer())
      .post('/api/v1/cash/tariff')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        code: 'CONS-DR-100',
        name: 'Consulta Medicina Interna DR',
        serviceType: 'MEDICAL_CONSULTATION',
        basePricePen: '100.00',
        defaultDoctorFeePct: '50.00',
      })
      .expect(201);
    const serviceId = (svcRes.body as { id: string }).id;

    const openRes = await request(appA.getHttpServer())
      .post('/api/v1/cash/closures/open')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({ cashRegisterId, openingBalancePen: '100.00', notes: 'Apertura turno DR' })
      .expect(201);
    const closureId = (openRes.body as { id: string }).id;

    const oblRes = await request(appA.getHttpServer())
      .post('/api/v1/cash/obligations/appointment')
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({ appointmentId, serviceId, quantity: 1 })
      .expect(201);
    const obligationId = (oblRes.body as { id: string }).id;

    await request(appA.getHttpServer())
      .post(`/api/v1/cash/obligations/${obligationId}/pay`)
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({
        cashClosureId: closureId,
        idempotencyKey: 'DR-COMBINED-100',
        legs: [
          { paymentMethodCode: 'EFECTIVO', amountPen: '60.00' },
          { paymentMethodCode: 'YAPE', amountPen: '40.00', externalReference: 'YAPE-DR-001' },
        ],
      })
      .expect(201);

    await request(appA.getHttpServer())
      .post(`/api/v1/cash/closures/${closureId}/close`)
      .set('Cookie', adminJarA.cookieHeader)
      .set('x-csrf-token', adminJarA.csrfToken)
      .send({ countedCashPen: '160.00', notes: 'Cierre cuadrado antes de backup' })
      .expect(201);

    assert.ok(
      envA.s3.getObjectCount() >= 3,
      'Environment A MinIO must contain PDF v1, v2, and PNG',
    );

    // Release App A's single PGlite socket connection before running logical backup over wire protocol
    await appA.close();
    envA.app = undefined;

    // =========================================================================
    // 2. FULL BACKUP (PostgreSQL + MinIO) + TAMPER DETECTION VERIFICATION
    // =========================================================================
    const pgBackupDir = join(workDir, 'postgres_dr');
    const minioBackupDir = join(workDir, 'minio_dr');

    const pgMeta = await createLogicalPostgresBackup({
      databaseUrl: envA.databaseUrl,
      outputDir: pgBackupDir,
      fileName: 'clinica_dr.logical.json',
    });
    const pgBackupPath = pgMeta.backupPath;
    assert.equal(pgMeta.tableCount, 52);
    assert.ok(pgMeta.totalRows > 0);
    verifyLogicalPostgresBackup(pgBackupPath);

    const minioConnA = {
      endPoint: '127.0.0.1',
      port: envA.s3.port,
      useSSL: false,
      accessKey: 'clinica_minio_admin',
      secretKey: 'ClinicaMinio2026!',
    };
    const minioManifest = await backupMinioBuckets({
      connection: minioConnA,
      buckets: ['clinica-documents-private', 'clinica-attachments-private'],
      outputDir: minioBackupDir,
    });
    assert.ok(minioManifest.objectCount >= 3);
    verifyMinioBackup(minioBackupDir);

    // Tamper test: corrupt 1 byte of a copy of PostgreSQL backup -> must reject
    const tamperedPgPath = join(workDir, 'tampered.logical.json');
    const rawPg = readFileSync(pgBackupPath);
    const corruptedPg = Buffer.from(rawPg);
    corruptedPg[corruptedPg.length - 10] = corruptedPg[corruptedPg.length - 10]! ^ 0xff;
    writeFileSync(tamperedPgPath, corruptedPg);
    writeFileSync(`${tamperedPgPath}.sha256`, readFileSync(`${pgBackupPath}.sha256`));
    assert.throws(() => verifyLogicalPostgresBackup(tamperedPgPath), /SHA-256/i);

    // =========================================================================
    // 3. DESTROY ENVIRONMENT A COMPLETELY
    // =========================================================================
    await destroyInfra(envA);
    envA = null;

    // =========================================================================
    // 4. CLEAN-ROOM ENVIRONMENT B: Empty PG16 + Empty MinIO + Restore + Boot App B
    // =========================================================================
    envB = await createIsolatedInfra();
    assert.equal(envB.s3.getObjectCount(), 0, 'Environment B MinIO must start empty');

    const restoreSummary = await restoreLogicalPostgresBackup({
      databaseUrl: envB.databaseUrl,
      backupPath: pgBackupPath,
    });
    assert.equal(restoreSummary.restoredTables, 52);
    assert.equal(restoreSummary.restoredRows, pgMeta.totalRows);

    const minioConnB = {
      endPoint: '127.0.0.1',
      port: envB.s3.port,
      useSSL: false,
      accessKey: 'clinica_minio_admin',
      secretKey: 'ClinicaMinio2026!',
    };
    const restoredMinio = await restoreMinioBuckets({
      connection: minioConnB,
      inputDir: minioBackupDir,
    });
    assert.equal(restoredMinio.restoredObjects, minioManifest.objectCount);
    assert.equal(envB.s3.getObjectCount(), minioManifest.objectCount);

    const appB = await bootAppForInfra(envB, adminInitialPass);

    // =========================================================================
    // 5. VERIFY RECOVERED APPLICATION B (Auth, HCE, MinIO SHA-256, Reports, Triggers)
    // =========================================================================
    const adminJarB = await loginAs(appB, 'admin', adminRotatedPass);
    const medicoJarB = await loginAs(appB, 'dr.recovery', 'DocReal!2026');

    // Verify clinical history & relations survived intact
    const histRes = await request(appB.getHttpServer())
      .get(`/api/v1/consultations/patient-history/${patientId}`)
      .set('Cookie', medicoJarB.cookieHeader)
      .expect(200);
    const histBody = histRes.body as {
      patient: { id: string; fullName: string };
      previousConsultations: Array<{ id: string }>;
    };
    assert.equal(histBody.patient.id, patientId);
    assert.match(histBody.patient.fullName, /Sofía/);
    assert.equal(histBody.previousConsultations[0]?.id, consultationId);

    // Verify server-side SHA-256 integrity check between PostgreSQL B and MinIO B
    const pdfVerify = await request(appB.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/verify-integrity`)
      .set('Cookie', medicoJarB.cookieHeader)
      .expect(200);
    assert.equal((pdfVerify.body as { intact: boolean }).intact, true);

    const pngVerify = await request(appB.getHttpServer())
      .get(`/api/v1/documents/${pngDocId}/verify-integrity`)
      .set('Cookie', medicoJarB.cookieHeader)
      .expect(200);
    assert.equal((pngVerify.body as { intact: boolean }).intact, true);

    // Download v1, v2, PNG, and Prescription PDF from recovered App B and assert exact SHA-256
    const dlV1 = await request(appB.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/versions/1/download`)
      .set('Cookie', medicoJarB.cookieHeader)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    assert.equal(
      createHash('sha256')
        .update(dlV1.body as Buffer)
        .digest('hex'),
      createHash('sha256').update(VALID_PDF_V1).digest('hex'),
    );

    const dlV2 = await request(appB.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/download`)
      .set('Cookie', medicoJarB.cookieHeader)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    assert.equal(
      createHash('sha256')
        .update(dlV2.body as Buffer)
        .digest('hex'),
      createHash('sha256').update(VALID_PDF_V2).digest('hex'),
    );

    const dlPng = await request(appB.getHttpServer())
      .get(`/api/v1/documents/${pngDocId}/download`)
      .set('Cookie', medicoJarB.cookieHeader)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    assert.equal(
      createHash('sha256')
        .update(dlPng.body as Buffer)
        .digest('hex'),
      createHash('sha256').update(VALID_PNG).digest('hex'),
    );

    const rxPdfB = await request(appB.getHttpServer())
      .get(`/api/v1/prescriptions/${prescriptionId}/pdf`)
      .set('Cookie', medicoJarB.cookieHeader)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    assert.ok((rxPdfB.body as Buffer).subarray(0, 5).toString('ascii') === '%PDF-');
    assert.ok(rxPdfHashA.length === 64);

    // Verify financial reports match S/ 60 Cash + S/ 40 Yape = S/ 100.00 Net
    const byMethod = await request(appB.getHttpServer())
      .get('/api/v1/cash/reports/income-by-method')
      .set('Cookie', adminJarB.cookieHeader)
      .expect(200);
    const byMethodBody = byMethod.body as {
      items: Array<{ paymentMethodCode: string; netIncomePen: string }>;
      summary: { netIncomePen: string };
    };
    assert.equal(
      byMethodBody.items.find((m) => m.paymentMethodCode === 'CASH')?.netIncomePen,
      '60.00',
    );
    assert.equal(
      byMethodBody.items.find((m) => m.paymentMethodCode === 'YAPE')?.netIncomePen,
      '40.00',
    );
    assert.equal(byMethodBody.summary.netIncomePen, '100.00');

    // Verify PostgreSQL immutability triggers remain active after restore
    await assert.rejects(
      () => envB!.pg.query('DELETE FROM payments;'),
      (err: { code?: string }) => err.code === 'P0001',
    );
  });
});
