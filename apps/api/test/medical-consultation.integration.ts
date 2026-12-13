import 'reflect-metadata';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { runSeed } from '../../../prisma/seed';

const ROOT = resolve(__dirname, '../../..');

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

describe('Real PostgreSQL Medical Module: HCE, SOAP, CIE-10, Excel Medications, Prescriptions PDF & Clinical Security (Integration)', () => {
  let pg: PGlite;
  let socketServer: PGLiteSocketServer;
  let prisma: PrismaClient;
  let app: INestApplication;

  const inMemoryStorage = new Map<string, Buffer>();

  const adminInitialPass = 'AdminInitial!2026';
  const adminRotatedPass = 'AdminRotated!2026';

  let adminJar: SessionJar;
  let recepcionJar: SessionJar;
  let auxiliarJar: SessionJar;
  let doctor1Jar: SessionJar;
  let doctor2Jar: SessionJar;

  let cardiologyId: string;
  let room101Id: string;
  let doctor1Id: string;
  let patientId: string;
  let appointmentId: string;
  let cie10I10Id: string;
  let cie10R51Id: string;
  let medicationLosartanId: string;
  let consultationId: string;
  let prescriptionId: string;

  async function loginAs(username: string, password: string): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password, workstationName: 'MED-TEST-PC' })
      .expect(200);

    const { cookieHeader, csrfToken } = extractCookiesAndCsrf(res);
    const body = res.body as {
      user: { id: string };
      session: { id: string };
    };

    return {
      cookieHeader,
      csrfToken,
      sessionId: body.session.id,
      userId: body.user.id,
    };
  }

  async function changeOwnPassword(
    jar: SessionJar,
    currentPassword: string,
    newPassword: string,
    username: string,
  ): Promise<SessionJar> {
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', jar.cookieHeader)
      .set('x-csrf-token', jar.csrfToken)
      .send({ currentPassword, newPassword })
      .expect(200);

    return loginAs(username, newPassword);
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
    const jar = await changeOwnPassword(initJar, params.tempPass, params.realPass, params.username);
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
    process.env['THROTTLE_LIMIT'] = '1000';
    process.env['AUTH_THROTTLE_LIMIT'] = '200';
    process.env['SWAGGER_ENABLED'] = 'true';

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
        checkHealth: async () => ({ status: 'up', latencyMs: 1 }),
        putDocument: async (params: { objectKey: string; buffer: Buffer; bucket?: string }) => {
          const bucket = params.bucket ?? 'clinica-documents-private';
          inMemoryStorage.set(`${bucket}/${params.objectKey}`, Buffer.from(params.buffer));
          return { bucket, objectKey: params.objectKey };
        },
        getDocumentBuffer: async (params: { objectKey: string; bucket?: string }) => {
          const bucket = params.bucket ?? 'clinica-documents-private';
          const buf = inMemoryStorage.get(`${bucket}/${params.objectKey}`);
          if (!buf) throw new Error('Object not found');
          return buf;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureNestApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    await runSeed(prisma);

    const initialAdmin = await loginAs('admin', adminInitialPass);
    adminJar = await changeOwnPassword(initialAdmin, adminInitialPass, adminRotatedPass, 'admin');

    const recep = await createAndActivateUser({
      username: 'recep.med',
      email: 'recep.med@clinica.pe',
      firstName: 'Ana',
      lastName: 'Torres',
      tempPass: 'RecepTemp!2026',
      realPass: 'RecepReal!2026',
      roleCodes: ['RECEPCION'],
    });
    recepcionJar = recep.jar;

    const aux = await createAndActivateUser({
      username: 'aux.med',
      email: 'aux.med@clinica.pe',
      firstName: 'Luis',
      lastName: 'Paredes',
      tempPass: 'AuxTemp!2026',
      realPass: 'AuxReal!2026',
      roleCodes: ['AUXILIAR'],
    });
    auxiliarJar = aux.jar;

    const doc1User = await createAndActivateUser({
      username: 'dr.cardio1',
      email: 'dr.cardio1@clinica.pe',
      firstName: 'Carlos',
      lastName: 'Quispe',
      tempPass: 'Doc1Temp!2026',
      realPass: 'Doc1Real!2026',
      roleCodes: ['MEDICO'],
    });

    const doc2User = await createAndActivateUser({
      username: 'dr.cardio2',
      email: 'dr.cardio2@clinica.pe',
      firstName: 'Elena',
      lastName: 'Salazar',
      tempPass: 'Doc2Temp!2026',
      realPass: 'Doc2Real!2026',
      roleCodes: ['MEDICO'],
    });

    // Create specialty & consulting room
    const specRes = await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'CARDIO', name: 'Cardiología', defaultDurationMin: 20 })
      .expect(201);
    cardiologyId = (specRes.body as { id: string }).id;

    const roomRes = await request(app.getHttpServer())
      .post('/api/v1/consulting-rooms')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'CONS-201', name: 'Consultorio 201', floor: 'Piso 2' })
      .expect(201);
    room101Id = (roomRes.body as { id: string }).id;

    // Create Doctor 1 & Doctor 2 profiles
    const d1Res = await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        userId: doc1User.userId,
        shortCode: 'DR-CQ01',
        cmpNumber: '54321',
        rneNumber: '21980',
        signatureText: 'Dr. Carlos Quispe — CMP 54321 · RNE 21980',
        defaultSlotDurationMin: 20,
        specialties: [{ specialtyId: cardiologyId, isPrimary: true }],
      })
      .expect(201);
    doctor1Id = (d1Res.body as { id: string }).id;

    await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        userId: doc2User.userId,
        shortCode: 'DR-ES02',
        cmpNumber: '65432',
        defaultSlotDurationMin: 20,
        specialties: [{ specialtyId: cardiologyId, isPrimary: true }],
      })
      .expect(201);

    // SessionAuthGuard carga doctorProfile dinámicamente desde PostgreSQL en cada solicitud
    doctor1Jar = doc1User.jar;
    doctor2Jar = doc2User.jar;

    // Monday schedule for Doctor 1 (2026-12-21 is Monday)
    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        consultingRoomId: room101Id,
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '17:00',
        slotDurationMin: 20,
        validFrom: '2026-12-01',
      })
      .expect(201);

    // Create Patient with SEVERE allergy & antecedent
    const patRes = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        firstName: 'María',
        lastName: 'Rojas',
        secondLastName: 'Díaz',
        birthDate: '1988-04-12',
        biologicalSex: 'FEMALE',
        bloodType: 'O_POS',
        phone: '987654321',
        identifierType: 'DNI',
        identifierNumber: '45678901',
        allergies: [
          {
            allergenType: 'MEDICATION',
            allergenName: 'Penicilina',
            reactionDescription: 'Urticaria generalizada y broncoespasmo',
            severity: 'SEVERE',
          },
        ],
        medicalHistories: [
          {
            category: 'PATHOLOGICAL',
            conditionName: 'Hipertensión arterial crónica',
            diagnosedYear: 2021,
          },
          {
            category: 'FAMILY',
            conditionName: 'Diabetes mellitus tipo 2',
            familyRelationship: 'Madre',
          },
        ],
      })
      .expect(201);
    patientId = (patRes.body as { id: string }).id;

    // Create appointment & check-in (EN_ESPERA)
    const apptRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T09:00:00-05:00',
        endsAt: '2026-12-21T09:20:00-05:00',
        reason: 'Control de presión arterial',
      })
      .expect(201);
    appointmentId = (apptRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/v1/appointments/${appointmentId}/check-in`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ priority: 'PREFERENTIAL' })
      .expect(201);
  });

  after(async () => {
    if (app) await app.close();
    if (socketServer) await socketServer.stop();
    if (pg) await pg.close();
  });

  it('1. importa catálogos CIE-10 y Medicamentos desde Excel (.xlsx) y permite búsqueda', async () => {
    const cieWb = new ExcelJS.Workbook();
    const cieSheet = cieWb.addWorksheet('CIE10');
    cieSheet.addRow(['CODIGO', 'DESCRIPCION', 'CAPITULO', 'VERSION']);
    cieSheet.addRow(['I10', 'Hipertensión esencial (primaria)', 'IX', 'MINSA-2026']);
    cieSheet.addRow(['R51', 'Cefalea', 'XVIII', 'MINSA-2026']);
    cieSheet.addRow(['E11.9', 'Diabetes mellitus tipo 2 sin complicaciones', 'IV', 'MINSA-2026']);
    const cieBuf = Buffer.from(await cieWb.xlsx.writeBuffer());

    const cieImportRes = await request(app.getHttpServer())
      .post('/api/v1/clinical-catalogs/cie10/import')
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .attach('file', cieBuf, 'cie10.xlsx')
      .expect(201);
    assert.equal((cieImportRes.body as { imported: number }).imported, 3);

    const cieSearchRes = await request(app.getHttpServer())
      .get('/api/v1/clinical-catalogs/cie10?q=hipertension')
      .set('Cookie', doctor1Jar.cookieHeader)
      .expect(200);
    const cieItems = (cieSearchRes.body as { items: Array<{ id: string; code: string }> }).items;
    assert.equal(cieItems[0]?.code, 'I10');
    cie10I10Id = cieItems[0]!.id;

    const cieR51Res = await request(app.getHttpServer())
      .get('/api/v1/clinical-catalogs/cie10?q=R51')
      .set('Cookie', doctor1Jar.cookieHeader)
      .expect(200);
    cie10R51Id = (cieR51Res.body as { items: Array<{ id: string }> }).items[0]!.id;

    // Excel de Medicamentos
    const medWb = new ExcelJS.Workbook();
    const medSheet = medWb.addWorksheet('Medicamentos');
    medSheet.addRow([
      'CODIGO',
      'MEDICAMENTO',
      'NOMBRE_COMERCIAL',
      'PRESENTACION',
      'CONCENTRACION',
      'FORMA_FARMACEUTICA',
      'VIA',
      'CONTROLADO',
    ]);
    medSheet.addRow([
      'MED-LOS50',
      'Losartán Potásico',
      'Cozaar',
      'Caja x 30 tabletas recubiertas',
      '50 mg',
      'Tableta recubierta',
      'Oral',
      'NO',
    ]);
    const medBuf = Buffer.from(await medWb.xlsx.writeBuffer());

    const medImportRes = await request(app.getHttpServer())
      .post('/api/v1/clinical-catalogs/medications/import')
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .attach('file', medBuf, 'medicamentos.xlsx')
      .expect(201);
    assert.equal((medImportRes.body as { imported: number }).imported, 1);

    const medSearchRes = await request(app.getHttpServer())
      .get('/api/v1/clinical-catalogs/medications?q=Losart')
      .set('Cookie', doctor1Jar.cookieHeader)
      .expect(200);
    const medItems = (medSearchRes.body as { items: Array<{ id: string; presentation: string }> })
      .items;
    assert.equal(medItems.length, 1);
    assert.equal(medItems[0]?.presentation, 'Caja x 30 tabletas recubiertas');
    medicationLosartanId = medItems[0]!.id;
  });

  it('2. comprueba permisos clínicos: RECEPCION y AUXILIAR bloqueados (403) y bandeja médica muestra espera + alergias', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/consultations/workbench?date=2026-12-21')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/consultations/workbench?date=2026-12-21')
      .set('Cookie', auxiliarJar.cookieHeader)
      .expect(403);

    const wbRes = await request(app.getHttpServer())
      .get('/api/v1/consultations/workbench?date=2026-12-21')
      .set('Cookie', doctor1Jar.cookieHeader)
      .expect(200);

    const wb = wbRes.body as {
      summary: { totalToday: number; waitingCount: number };
      waitingAppointments: Array<{
        appointmentId: string;
        patient: { hasSevereAllergy: boolean; activeAllergiesCount: number };
      }>;
    };
    assert.equal(wb.summary.totalToday, 1);
    assert.equal(wb.summary.waitingCount, 1);
    assert.equal(wb.waitingAppointments[0]?.appointmentId, appointmentId);
    assert.equal(wb.waitingAppointments[0]?.patient.hasSevereAllergy, true);
    assert.equal(wb.waitingAppointments[0]?.patient.activeAllergiesCount, 1);
  });

  it('3. crea consulta, bloquea acceso de otro médico no asignado (403) y guarda borrador con SOAP, signos vitales (IMC) y CIE-10', async () => {
    // Médico 2 no puede iniciar consulta de cita asignada a Médico 1
    await request(app.getHttpServer())
      .post('/api/v1/consultations')
      .set('Cookie', doctor2Jar.cookieHeader)
      .set('x-csrf-token', doctor2Jar.csrfToken)
      .send({ appointmentId })
      .expect(403);

    // Médico 1 inicia consulta
    const startRes = await request(app.getHttpServer())
      .post('/api/v1/consultations')
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({ appointmentId, chiefComplaint: 'Control de presión arterial' })
      .expect(201);

    const started = startRes.body as {
      id: string;
      status: string;
      version: number;
      appointment: { status: string };
    };
    assert.equal(started.status, 'IN_PROGRESS');
    assert.equal(started.appointment.status, 'EN_CONSULTA');
    consultationId = started.id;

    // Médico 2 NO puede editar el borrador de Médico 1 (ResourcePolicy -> 403)
    await request(app.getHttpServer())
      .patch(`/api/v1/consultations/${consultationId}/draft`)
      .set('Cookie', doctor2Jar.cookieHeader)
      .set('x-csrf-token', doctor2Jar.csrfToken)
      .send({ anamnesis: 'Intento no autorizado' })
      .expect(403);

    // Médico 1 guarda borrador completo
    const draftRes = await request(app.getHttpServer())
      .patch(`/api/v1/consultations/${consultationId}/draft`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({
        chiefComplaint: 'Control de hipertensión arterial y cefalea occipital',
        illnessDuration: '4 días',
        anamnesis: 'Paciente refiere cefalea matutina leve sin visión borrosa ni dolor torácico.',
        physicalExam: 'Despierta, orientada, ruidos cardíacos rítmicos sin soplos.',
        assessment: 'Hipertensión arterial esencial en control ambulatorio.',
        clinicalPlan: 'Continuar terapia antihipertensiva oral y control en 30 días.',
        evolution: 'Evolución clínica estable sin signos de alarma.',
        soapSubjective: 'Refiere cefalea occipital leve por las mañanas.',
        soapObjective: 'PA 135/85 mmHg, FC 76 lpm, SpO2 98%, IMC calculado.',
        soapAssessment: 'HTA esencial controlada parcialmente.',
        soapPlan: 'Ajuste de horario de Losartán y registro domiciliario de PA.',
        vitalSigns: {
          systolicBpMmhg: 135,
          diastolicBpMmhg: 85,
          heartRateBpm: 76,
          respiratoryRateRpm: 16,
          temperatureCelsius: 36.6,
          oxygenSaturationPct: 98,
          weightKg: 78,
          heightCm: 172,
        },
        diagnoses: [
          { cie10Id: cie10I10Id, diagnosisType: 'DEFINITIVO', isPrimary: true },
          { cie10Id: cie10R51Id, diagnosisType: 'PRESUNTIVO', isPrimary: false },
        ],
        version: started.version,
      })
      .expect(200);

    const draftBody = draftRes.body as {
      latestVitalSign: { bmi: number; systolicBpMmhg: number };
      diagnoses: Array<{ code: string; diagnosisTypeLabel: string }>;
      soap: { subjective: string; plan: string };
    };
    assert.equal(draftBody.latestVitalSign.bmi, 26.37);
    assert.equal(draftBody.latestVitalSign.systolicBpMmhg, 135);
    assert.equal(draftBody.diagnoses.length, 2);
    assert.equal(draftBody.diagnoses[0]?.code, 'I10');
    assert.equal(draftBody.diagnoses[0]?.diagnosisTypeLabel, 'Definitivo');
    assert.equal(draftBody.soap.subjective, 'Refiere cefalea occipital leve por las mañanas.');
  });

  it('4. finaliza consulta sin pérdida de datos, bloquea modificación silenciosa (API + trigger PG) y permite addendas/rectificaciones auditadas', async () => {
    const finRes = await request(app.getHttpServer())
      .post(`/api/v1/consultations/${consultationId}/finalize`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({
        draft: {
          recommendations: 'Dieta hiposódica y control de PA en 30 días.',
          nextControlDate: '2027-01-20',
        },
      })
      .expect(201);

    const finalized = finRes.body as {
      status: string;
      isFinalized: boolean;
      recommendations: string;
      signedByDoctor: { cmpNumber: string };
      appointment: { status: string };
    };
    assert.equal(finalized.status, 'SIGNED_CLOSED');
    assert.equal(finalized.isFinalized, true);
    assert.equal(finalized.recommendations, 'Dieta hiposódica y control de PA en 30 días.');
    assert.equal(finalized.signedByDoctor.cmpNumber, '54321');
    assert.equal(finalized.appointment.status, 'ATENDIDA');

    // Bloqueo de modificación silenciosa en API -> 409
    const editBlockedRes = await request(app.getHttpServer())
      .patch(`/api/v1/consultations/${consultationId}/draft`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({ anamnesis: 'Modificación silenciosa prohibida' })
      .expect(409);
    assert.equal(
      (editBlockedRes.body as { error: { code: string } }).error.code,
      'CONSULTATION_FINALIZED_IMMUTABLE',
    );

    // Bloqueo de modificación silenciosa a nivel motor PostgreSQL (trigger P0001)
    await assert.rejects(
      () =>
        pg.query(`UPDATE consultations SET anamnesis = 'Alterado directo' WHERE id = $1`, [
          consultationId,
        ]),
      /modificar silenciosamente una consulta finalizada/i,
    );

    // Registrar Addenda formal
    const addRes = await request(app.getHttpServer())
      .post(`/api/v1/consultations/${consultationId}/addenda`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({
        reason: 'Resultado de PA domiciliaria entregado al salir',
        content: 'Paciente muestra cuaderno con PA promedio 130/80 mmHg en última semana.',
      })
      .expect(201);
    assert.equal((addRes.body as { status: string }).status, 'AMENDED');

    // Registrar Rectificación formal conservando el original
    const rectRes = await request(app.getHttpServer())
      .post(`/api/v1/consultations/${consultationId}/rectifications`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({
        targetSection: 'ANAMNESIS',
        reason: 'Aclaración temporal referida por familiar',
        rectifiedContent: 'Cefalea matutina de 7 días de evolución (no 4 días).',
      })
      .expect(201);

    const rectBody = rectRes.body as {
      anamnesis: string;
      amendments: Array<{
        amendmentKind: string;
        targetSection: string;
        previousSnapshot: { originalValue: string } | null;
        author: { username: string };
      }>;
    };
    // El texto original firmado en `anamnesis` permanece 100% intacto
    assert.equal(
      rectBody.anamnesis,
      'Paciente refiere cefalea matutina leve sin visión borrosa ni dolor torácico.',
    );
    assert.equal(rectBody.amendments.length, 2);
    assert.equal(rectBody.amendments[1]?.amendmentKind, 'RECTIFICATION');
    assert.equal(rectBody.amendments[1]?.targetSection, 'ANAMNESIS');
    assert.equal(
      rectBody.amendments[1]?.previousSnapshot?.originalValue,
      'Paciente refiere cefalea matutina leve sin visión borrosa ni dolor torácico.',
    );
    assert.equal(rectBody.amendments[1]?.author.username, 'dr.cardio1');
  });

  it('5. emite receta con copia inmutable del medicamento, genera PDF profesional y conserva historial del paciente', async () => {
    // Médico 2 no puede emitir receta en consulta de Médico 1
    await request(app.getHttpServer())
      .post('/api/v1/prescriptions')
      .set('Cookie', doctor2Jar.cookieHeader)
      .set('x-csrf-token', doctor2Jar.csrfToken)
      .send({
        consultationId,
        items: [
          {
            medicationId: medicationLosartanId,
            dose: '1 tableta',
            frequency: 'Cada 24 horas',
            duration: '30 días',
            administrationRoute: 'Oral',
            totalQuantity: 30,
            quantityUnit: 'Tabletas',
          },
        ],
      })
      .expect(403);

    // Médico 1 emite receta
    const rxRes = await request(app.getHttpServer())
      .post('/api/v1/prescriptions')
      .set('Cookie', doctor1Jar.cookieHeader)
      .set('x-csrf-token', doctor1Jar.csrfToken)
      .send({
        consultationId,
        validUntil: '2027-01-20',
        generalIndications: 'Tomar siempre a la misma hora y evitar suspender bruscamente.',
        items: [
          {
            medicationId: medicationLosartanId,
            dose: '1 tableta (50 mg)',
            frequency: 'Cada 24 horas',
            duration: '30 días',
            administrationRoute: 'Oral',
            totalQuantity: 30,
            quantityUnit: 'Tabletas',
            instructions: 'Tomar después del desayuno',
          },
        ],
      })
      .expect(201);

    const rx = rxRes.body as {
      id: string;
      document: { documentId: string } | null;
      items: Array<{ concentrationSnapshot: string; presentationSnapshot: string }>;
    };
    prescriptionId = rx.id;
    assert.ok(rx.document?.documentId);
    assert.equal(rx.items[0]?.concentrationSnapshot, '50 mg');
    assert.equal(rx.items[0]?.presentationSnapshot, 'Caja x 30 tabletas recubiertas');

    // Modificar posteriormente el medicamento en el catálogo: la receta DEBE conservar su snapshot original
    await request(app.getHttpServer())
      .post('/api/v1/clinical-catalogs/medications')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        code: 'MED-LOS50',
        genericName: 'Losartán Potásico Actualizado',
        presentation: 'Frasco x 100 tabletas',
        concentration: '100 mg',
        pharmaceuticalForm: 'Cápsula',
        administrationRoute: 'Oral',
      })
      .expect(201);

    const rxAfterCatalogChange = await request(app.getHttpServer())
      .get(`/api/v1/prescriptions/${prescriptionId}`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .expect(200);
    const rxCheck = rxAfterCatalogChange.body as {
      items: Array<{
        medicationNameSnapshot: string;
        concentrationSnapshot: string;
        presentationSnapshot: string;
      }>;
    };
    assert.equal(rxCheck.items[0]?.medicationNameSnapshot, 'Losartán Potásico');
    assert.equal(rxCheck.items[0]?.concentrationSnapshot, '50 mg');
    assert.equal(rxCheck.items[0]?.presentationSnapshot, 'Caja x 30 tabletas recubiertas');

    // Descargar PDF profesional de la receta (RECEPCION bloqueada, MEDICO autorizado)
    await request(app.getHttpServer())
      .get(`/api/v1/prescriptions/${prescriptionId}/pdf`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(403);

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/prescriptions/${prescriptionId}/pdf`)
      .set('Cookie', doctor1Jar.cookieHeader)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    assert.equal(pdfRes.headers['content-type'], 'application/pdf');
    const pdfBuf = pdfRes.body as Buffer;
    assert.ok(pdfBuf.length > 1500);
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    // Verificar conservación completa del historial clínico (incluso consultable por Médico 2 con consultations.read)
    const histRes = await request(app.getHttpServer())
      .get(`/api/v1/consultations/patient-history/${patientId}`)
      .set('Cookie', doctor2Jar.cookieHeader)
      .expect(200);

    const hist = histRes.body as {
      highlightedAllergies: Array<{ allergenName: string; severity: string }>;
      antecedents: { personal: unknown[]; family: unknown[] };
      previousConsultations: Array<{
        id: string;
        status: string;
        diagnoses: unknown[];
        amendments: unknown[];
        prescriptions: unknown[];
      }>;
    };
    assert.equal(hist.highlightedAllergies[0]?.allergenName, 'Penicilina');
    assert.equal(hist.highlightedAllergies[0]?.severity, 'SEVERE');
    assert.equal(hist.antecedents.personal.length, 1);
    assert.equal(hist.antecedents.family.length, 1);
    assert.equal(hist.previousConsultations.length, 1);
    assert.equal(hist.previousConsultations[0]?.id, consultationId);
    assert.equal(hist.previousConsultations[0]?.status, 'AMENDED');
    assert.equal(hist.previousConsultations[0]?.diagnoses.length, 2);
    assert.equal(hist.previousConsultations[0]?.amendments.length, 2);
    assert.equal(hist.previousConsultations[0]?.prescriptions.length, 1);
  });
});
