import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { runSeed } from '../../../prisma/seed';

const ROOT = resolve(__dirname, '../../..');

const VALID_PDF_V1 = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% Informe Lab v1\n%%EOF\n',
  'ascii',
);
const VALID_PDF_V2 = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% Informe Lab v2 corregido\n%%EOF\n',
  'ascii',
);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]);

interface SessionJar {
  cookieHeader: string;
  csrfToken: string;
  sessionId: string;
  userId: string;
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

describe('Real PostgreSQL + MinIO Private Document Storage & Ancillary Lab/Imaging Modules (Integration)', () => {
  let pg: PGlite;
  let socketServer: PGLiteSocketServer;
  let prisma: PrismaClient;
  let app: INestApplication;

  const minioObjects = new Map<string, { bucket: string; objectKey: string; buffer: Buffer }>();

  const adminInitialPass = 'AdminInitial!2026';
  const adminRotatedPass = 'AdminRotated!2026';

  let adminJar: SessionJar;
  let recepcionJar: SessionJar;
  let auxiliarJar: SessionJar;
  let medicoJar: SessionJar;

  let patientId: string;
  let consultationId: string;
  let labOrderId: string;
  let ecoOrderId: string;
  let pdfDocId: string;
  let labResultId: string;

  async function loginAs(username: string, password: string): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password, workstationName: 'AUX-TEST-PC' })
      .expect(200);

    const { cookieHeader, csrfToken } = extractCookiesAndCsrf(res);
    const body = res.body as { user: { id: string }; session: { id: string } };
    return { cookieHeader, csrfToken, sessionId: body.session.id, userId: body.user.id };
  }

  async function createAndActivateUser(params: {
    username: string;
    email: string;
    firstName: string;
    lastName: string;
    tempPass: string;
    realPass: string;
    roleCodes: string[];
  }): Promise<{ userId: string; jar: SessionJar }> {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: params.username,
        email: params.email,
        firstName: params.firstName,
        lastName: params.lastName,
        temporaryPassword: params.tempPass,
        roleCodes: params.roleCodes,
      })
      .expect(201);

    const userId = (createRes.body as { id: string }).id;
    const initJar = await loginAs(params.username, params.tempPass);
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', initJar.cookieHeader)
      .set('x-csrf-token', initJar.csrfToken)
      .send({ currentPassword: params.tempPass, newPassword: params.realPass })
      .expect(200);
    const jar = await loginAs(params.username, params.realPass);
    return { userId, jar };
  }

  before(async () => {
    pg = new PGlite({ extensions: { btree_gist } });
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

    socketServer = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: 0 });
    await socketServer.start();
    const databaseUrl = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres?schema=public&connection_limit=1`;

    process.env['NODE_ENV'] = 'test';
    process.env['LOG_SILENT'] = 'true';
    process.env['DATABASE_URL'] = databaseUrl;
    process.env['SEED_ADMIN_INITIAL_PASSWORD'] = adminInitialPass;
    process.env['MAX_UPLOAD_FILE_SIZE_MB'] = '1';
    process.env['THROTTLE_LIMIT'] = '1000';
    process.env['AUTH_THROTTLE_LIMIT'] = '200';

    const { AppModule } = await import('../dist/app.module');
    const { configureNestApp } = await import('../dist/app.bootstrap');
    const { PrismaService } = await import('../dist/core/database/prisma.service');
    const { MinioStorageService } = await import('../dist/core/storage/minio-storage.service');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MinioStorageService)
      .useValue({
        getDocumentsBucket: () => 'clinica-documents-private',
        getAttachmentsBucket: () => 'clinica-attachments-private',
        checkHealth: async () => ({ status: 'up', latencyMs: 1 }),
        putDocument: async (params: { objectKey: string; buffer: Buffer; bucket?: string }) => {
          const bucket = params.bucket ?? 'clinica-documents-private';
          minioObjects.set(`${bucket}/${params.objectKey}`, {
            bucket,
            objectKey: params.objectKey,
            buffer: Buffer.from(params.buffer),
          });
          return { bucket, objectKey: params.objectKey };
        },
        getDocumentBuffer: async (params: { objectKey: string; bucket?: string }) => {
          const bucket = params.bucket ?? 'clinica-documents-private';
          const entry = minioObjects.get(`${bucket}/${params.objectKey}`);
          if (!entry) throw new Error(`Missing MinIO object ${bucket}/${params.objectKey}`);
          return Buffer.from(entry.buffer);
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureNestApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    await runSeed(prisma);

    const initAdmin = await loginAs('admin', adminInitialPass);
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', initAdmin.cookieHeader)
      .set('x-csrf-token', initAdmin.csrfToken)
      .send({ currentPassword: adminInitialPass, newPassword: adminRotatedPass })
      .expect(200);
    adminJar = await loginAs('admin', adminRotatedPass);

    recepcionJar = (
      await createAndActivateUser({
        username: 'recep.aux',
        email: 'recep.aux@clinica.pe',
        firstName: 'Sofía',
        lastName: 'Ramos',
        tempPass: 'RecepTemp!2026',
        realPass: 'RecepReal!2026',
        roleCodes: ['RECEPCION'],
      })
    ).jar;

    auxiliarJar = (
      await createAndActivateUser({
        username: 'aux.lab',
        email: 'aux.lab@clinica.pe',
        firstName: 'Mateo',
        lastName: 'Flores',
        tempPass: 'AuxTemp!2026',
        realPass: 'AuxReal!2026',
        roleCodes: ['AUXILIAR'],
      })
    ).jar;

    const docUser = await createAndActivateUser({
      username: 'dr.medint',
      email: 'dr.medint@clinica.pe',
      firstName: 'Valeria',
      lastName: 'Campos',
      tempPass: 'DocTemp!2026',
      realPass: 'DocReal!2026',
      roleCodes: ['MEDICO'],
    });
    medicoJar = docUser.jar;

    // Specialty, Doctor, Schedule, Patient, Appointment & Consultation
    const specRes = await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'MEDINT', name: 'Medicina Interna', defaultDurationMin: 20 })
      .expect(201);
    const specialtyId = (specRes.body as { id: string }).id;

    const docRes = await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        userId: docUser.userId,
        shortCode: 'DR-VC01',
        cmpNumber: '77889',
        rneNumber: '33445',
        defaultSlotDurationMin: 20,
        specialties: [{ specialtyId, isPrimary: true }],
      })
      .expect(201);
    const doctorId = (docRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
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

    const patRes = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        firstName: 'Pedro',
        lastName: 'Castillo',
        birthDate: '1980-03-10',
        biologicalSex: 'MALE',
        identifierType: 'DNI',
        identifierNumber: '40112233',
      })
      .expect(201);
    patientId = (patRes.body as { id: string }).id;

    const apptRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId,
        doctorId,
        specialtyId,
        startsAt: '2026-12-21T10:00:00-05:00',
        endsAt: '2026-12-21T10:20:00-05:00',
      })
      .expect(201);
    const appointmentId = (apptRes.body as { id: string }).id;

    const consRes = await request(app.getHttpServer())
      .post('/api/v1/consultations')
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({ appointmentId, chiefComplaint: 'Dolor abdominal y control de laboratorio' })
      .expect(201);
    consultationId = (consRes.body as { id: string }).id;
  });

  after(async () => {
    if (app) await app.close();
    if (socketServer) await socketServer.stop();
    if (pg) await pg.close();
  });

  it('1. sube PDF e imagen válidos a MinIO privado, guarda metadatos/SHA-256 en PostgreSQL y soporta versionado', async () => {
    const expectedV1Hash = createHash('sha256').update(VALID_PDF_V1).digest('hex');

    const upPdf = await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('title', 'Resultado Hemograma PDF')
      .field('documentType', 'ANCILLARY_RESULT_REPORT')
      .field('patientId', patientId)
      .attach('file', VALID_PDF_V1, {
        filename: 'hemograma_pedro.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const pdfBody = upPdf.body as {
      id: string;
      mimeType: string;
      checksumSha256: string;
      currentVersionNumber: number;
      uploadedBy: { username: string };
      downloadPath: string;
    };
    pdfDocId = pdfBody.id;
    assert.equal(pdfBody.mimeType, 'application/pdf');
    assert.equal(pdfBody.checksumSha256, expectedV1Hash);
    assert.equal(pdfBody.currentVersionNumber, 1);
    assert.equal(pdfBody.uploadedBy.username, 'aux.lab');
    assert.ok(pdfBody.downloadPath.startsWith('/api/v1/documents/'));
    // Nunca exponer credenciales o URLs públicas de MinIO
    assert.equal(JSON.stringify(pdfBody).includes('9000'), false);

    // Subir imagen PNG válida
    const upPng = await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('title', 'Imagen Ecografía PNG')
      .field('documentType', 'ANCILLARY_RESULT_REPORT')
      .field('patientId', patientId)
      .attach('file', VALID_PNG, { filename: 'eco_higado.png', contentType: 'image/png' })
      .expect(201);
    assert.equal((upPng.body as { mimeType: string }).mimeType, 'image/png');

    // Subir versión v2 del PDF y comprobar que v1 y v2 coexisten en PostgreSQL y MinIO
    const expectedV2Hash = createHash('sha256').update(VALID_PDF_V2).digest('hex');
    const upV2 = await request(app.getHttpServer())
      .post(`/api/v1/documents/${pdfDocId}/versions`)
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('changeNotes', 'Corrección de valores de referencia')
      .attach('file', VALID_PDF_V2, {
        filename: 'hemograma_pedro_v2.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const v2Body = upV2.body as {
      currentVersionNumber: number;
      checksumSha256: string;
      versions: Array<{ versionNumber: number; checksumSha256: string }>;
    };
    assert.equal(v2Body.currentVersionNumber, 2);
    assert.equal(v2Body.checksumSha256, expectedV2Hash);
    assert.equal(v2Body.versions.length, 2);
    assert.equal(v2Body.versions[0]?.checksumSha256, expectedV1Hash);
    assert.equal(v2Body.versions[1]?.checksumSha256, expectedV2Hash);
  });

  it('2. rechaza formatos no permitidos, magic bytes falsificados y archivos que superan el límite configurable', async () => {
    // Extensión no permitida (.txt)
    await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('title', 'Archivo prohibido')
      .attach('file', Buffer.from('texto plano'), {
        filename: 'notas.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    // Archivo falso renombrado a .pdf (magic bytes inválidos)
    await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('title', 'PDF falsificado')
      .attach('file', Buffer.from('MZ ejecutable disfrazado de PDF'), {
        filename: 'virus.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    // Imagen PNG renombrada a .pdf
    await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('title', 'PNG renombrado a PDF')
      .attach('file', VALID_PNG, { filename: 'mal.pdf', contentType: 'application/pdf' })
      .expect(400);

    // Archivo que excede MAX_UPLOAD_FILE_SIZE_MB = 1 MB
    const oversizedPdf = Buffer.concat([VALID_PDF_V1, Buffer.alloc(1024 * 1024 + 100, 0x20)]);
    await request(app.getHttpServer())
      .post('/api/v1/documents/upload')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .field('title', 'PDF demasiado grande')
      .attach('file', oversizedPdf, { filename: 'grande.pdf', contentType: 'application/pdf' })
      .expect(400);
  });

  it('3. comprueba integridad SHA-256, autoriza descargas permitidas y rechaza descargas sin permiso', async () => {
    // Integridad OK
    const verifyRes = await request(app.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/verify-integrity`)
      .set('Cookie', medicoJar.cookieHeader)
      .expect(200);
    assert.equal((verifyRes.body as { intact: boolean }).intact, true);

    // Sin autenticación -> 401
    await request(app.getHttpServer()).get(`/api/v1/documents/${pdfDocId}/download`).expect(401);

    // RECEPCION (sin permiso clínico/auxiliar) -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/download`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(403);

    // MEDICO autorizado descarga v2 y v1
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/download`)
      .set('Cookie', medicoJar.cookieHeader)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    assert.equal(dlRes.headers['content-type'], 'application/pdf');
    assert.match(String(dlRes.headers['cache-control']), /private.*no-store/);
    assert.deepEqual(dlRes.body, VALID_PDF_V2);

    // Simular corrupción de 1 byte en MinIO -> descarga y verify-integrity detectan 409 FILE_INTEGRITY_MISMATCH
    const docRecord = await prisma.clinicalDocument.findUniqueOrThrow({
      where: { id: pdfDocId },
      include: { file: true },
    });
    const mapKey = `${docRecord.file.storageBucket}/${docRecord.file.currentObjectKey}`;
    const originalStored = minioObjects.get(mapKey)!;
    const corrupted = Buffer.from(originalStored.buffer);
    corrupted[corrupted.length - 1] = corrupted[corrupted.length - 1]! ^ 0xff;
    minioObjects.set(mapKey, { ...originalStored, buffer: corrupted });

    await request(app.getHttpServer())
      .get(`/api/v1/documents/${pdfDocId}/download`)
      .set('Cookie', medicoJar.cookieHeader)
      .expect(409);

    // Restaurar objeto íntegro
    minioObjects.set(mapKey, originalStored);
  });

  it('4. gestiona bandeja de Laboratorio e Imágenes, relaciona varios documentos a una orden y expone resultados autorizados en Historia Clínica', async () => {
    // Médico emite órdenes de LABORATORIO, ECOGRAFIA, RADIOGRAFIA y OTROS
    const labRes = await request(app.getHttpServer())
      .post('/api/v1/ancillary/orders')
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({
        patientId,
        consultationId,
        ancillaryType: 'LABORATORIO',
        requestedStudyName: 'Hemograma completo y perfil hepático',
        priority: 'URGENT',
        clinicalIndication: 'Dolor en hipocondrio derecho',
      })
      .expect(201);
    labOrderId = (labRes.body as { id: string }).id;

    const ecoRes = await request(app.getHttpServer())
      .post('/api/v1/ancillary/orders')
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({
        patientId,
        consultationId,
        ancillaryType: 'ECOGRAFÍA',
        requestedStudyName: 'Ecografía abdominal total',
      })
      .expect(201);
    ecoOrderId = (ecoRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post('/api/v1/ancillary/orders')
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({
        patientId,
        consultationId,
        ancillaryType: 'RADIOGRAFÍA',
        requestedStudyName: 'Radiografía de tórax PA',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/ancillary/orders')
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({
        patientId,
        consultationId,
        ancillaryType: 'OTROS',
        requestedStudyName: 'Electrocardiograma de 12 derivaciones',
      })
      .expect(201);

    // Consultar bandeja filtrada por tipo ECOGRAFIA
    const ecoTray = await request(app.getHttpServer())
      .get('/api/v1/ancillary/orders?ancillaryType=ECOGRAFIA&trayStatus=PENDIENTE')
      .set('Cookie', auxiliarJar.cookieHeader)
      .expect(200);
    assert.equal((ecoTray.body as { items: Array<{ id: string }> }).items.length, 1);
    assert.equal((ecoTray.body as { items: Array<{ id: string }> }).items[0]?.id, ecoOrderId);

    // Auxiliar pasa orden de laboratorio a EN_PROCESO
    await request(app.getHttpServer())
      .patch(`/api/v1/ancillary/orders/${labOrderId}/status`)
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .send({ status: 'EN_PROCESO', notes: 'Muestra sanguínea recolectada' })
      .expect(200);

    // Auxiliar adjunta MÚLTIPLES documentos (1 PDF + 1 JPG + 1 PNG) a la misma orden
    const multiAttachRes = await request(app.getHttpServer())
      .post(`/api/v1/ancillary/orders/${labOrderId}/attachments`)
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .attach('files', VALID_PDF_V1, {
        filename: 'reporte_lab.pdf',
        contentType: 'application/pdf',
      })
      .attach('files', VALID_JPEG, { filename: 'frotis_01.jpg', contentType: 'image/jpeg' })
      .attach('files', VALID_PNG, { filename: 'grafica_02.png', contentType: 'image/png' })
      .expect(201);
    const attachedDocs = multiAttachRes.body as {
      uploadedCount: number;
      documents: Array<{ id: string }>;
    };
    assert.equal(attachedDocs.uploadedCount, 3);

    // Auxiliar registra resultado preliminar vinculado a paciente, atención, orden y los 3 documentos
    const createResultRes = await request(app.getHttpServer())
      .post(`/api/v1/ancillary/orders/${labOrderId}/results`)
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .send({
        consultationId,
        reportTitle: 'Informe de Hemograma y Perfil Hepático',
        reportContent: 'Hemoglobina 14.1 g/dL, TGO 24 U/L, TGP 28 U/L.',
        summaryText: 'Parámetros dentro de límites de referencia.',
        observations: 'Muestra procesada sin incidencias.',
        documentIds: attachedDocs.documents.map((d) => d.id),
      })
      .expect(201);

    const orderWithResult = createResultRes.body as {
      results: Array<{ id: string; status: string; attachments: unknown[] }>;
      attachments: unknown[];
    };
    assert.equal(orderWithResult.attachments.length, 3);
    assert.equal(orderWithResult.results[0]?.status, 'PRELIMINARY');
    assert.equal(orderWithResult.results[0]?.attachments.length, 3);
    labResultId = orderWithResult.results[0]!.id;

    // Mientras es PRELIMINARY, aún no aparece como resultado autorizado en la Historia Clínica
    const histBefore = await request(app.getHttpServer())
      .get(`/api/v1/consultations/patient-history/${patientId}`)
      .set('Cookie', medicoJar.cookieHeader)
      .expect(200);
    assert.equal(
      (histBefore.body as { authorizedAncillaryResults: unknown[] }).authorizedAncillaryResults
        .length,
      0,
    );

    // Médico autoriza/valida el resultado -> FINAL_VALIDATED y orden -> COMPLETADA
    const authRes = await request(app.getHttpServer())
      .post(`/api/v1/ancillary/results/${labResultId}/authorize`)
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({ observations: 'Validado para historia clínica' })
      .expect(201);

    const completedOrder = authRes.body as {
      trayStatus: string;
      statusHistory: Array<{ newTrayStatus: string }>;
      results: Array<{ status: string; isAuthorized: boolean }>;
    };
    assert.equal(completedOrder.trayStatus, 'COMPLETADA');
    assert.equal(completedOrder.results[0]?.isAuthorized, true);
    assert.deepEqual(
      completedOrder.statusHistory.map((h) => h.newTrayStatus),
      ['PENDIENTE', 'EN_PROCESO', 'COMPLETADA'],
    );

    // Protección clínica: no se puede eliminar lógicamente un documento respaldado por un resultado ya autorizado
    await request(app.getHttpServer())
      .delete(`/api/v1/documents/${attachedDocs.documents[0]!.id}`)
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .send({ reason: 'Intento de borrado de documento validado' })
      .expect(409);

    // Médico consulta el resultado autorizado y sus 3 adjuntos directamente desde la Historia Clínica
    const histAfter = await request(app.getHttpServer())
      .get(`/api/v1/consultations/patient-history/${patientId}`)
      .set('Cookie', medicoJar.cookieHeader)
      .expect(200);
    const authorized = (
      histAfter.body as {
        authorizedAncillaryResults: Array<{
          id: string;
          reportTitle: string;
          performedBy: { username: string };
          authorizedBy: { username: string };
          attachments: Array<{ id: string; downloadPath: string }>;
        }>;
      }
    ).authorizedAncillaryResults;
    assert.equal(authorized.length, 1);
    assert.equal(authorized[0]?.id, labResultId);
    assert.equal(authorized[0]?.performedBy.username, 'aux.lab');
    assert.equal(authorized[0]?.authorizedBy.username, 'dr.medint');
    assert.equal(authorized[0]?.attachments.length, 3);

    // Verificación integral de consistencia PostgreSQL <-> MinIO
    const allVersions = await prisma.fileVersion.findMany();
    assert.ok(allVersions.length >= 6); // PDF v1+v2, PNG, + 3 adjuntos de la orden
    for (const ver of allVersions) {
      const obj = minioObjects.get(`${ver.storageBucket}/${ver.storageObjectKey}`);
      assert.ok(obj, `Falta objeto en MinIO para ${ver.storageBucket}/${ver.storageObjectKey}`);
      assert.equal(obj.buffer.length, Number(ver.sizeBytes));
      assert.equal(createHash('sha256').update(obj.buffer).digest('hex'), ver.checksumSha256);
    }
  });
});
