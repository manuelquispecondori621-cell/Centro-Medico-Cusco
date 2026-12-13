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

describe('Real PostgreSQL Clinical Master Modules: Pacientes, Médicos, Especialidades y Horarios (Integration)', () => {
  let pg: PGlite;
  let socketServer: PGLiteSocketServer;
  let prisma: PrismaClient;
  let app: INestApplication;

  const adminInitialPass = 'AdminInitial!2026';
  const adminRotatedPass = 'AdminRotated!2026';
  const recepcionTempPass = 'RecepcionTemp!2026';
  const recepcionRealPass = 'RecepcionReal!2026';
  const medicoTempPass = 'MedicoTemp!2026';
  const medicoRealPass = 'MedicoReal!2026';
  const auxiliarTempPass = 'AuxiliarTemp!2026';
  const auxiliarRealPass = 'AuxiliarReal!2026';

  let adminJar: SessionJar;
  let recepcionJar: SessionJar;
  let medicoJar: SessionJar;
  let auxiliarJar: SessionJar;

  let cardiologyId: string;
  let pediatricsId: string;
  let room101Id: string;
  let room102Id: string;
  let doctor1Id: string;
  let doctor2Id: string;
  let patientDniId: string;
  let patientCeId: string;
  let schedule1Id: string;

  async function loginAs(username: string, password: string): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password, workstationName: 'CLINICAL-TEST-PC' })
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

  before(async () => {
    pg = new PGlite({ extensions: { btree_gist } });
    await pg.exec("SET TIME ZONE 'America/Lima';");
    await pg.exec(
      readFileSync(
        resolve(ROOT, 'prisma/migrations/20261213001500_initial_clinical_schema/migration.sql'),
        'utf8',
      ),
    );
    await pg.exec(
      readFileSync(
        resolve(
          ROOT,
          'prisma/migrations/20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql',
        ),
        'utf8',
      ),
    );
    await pg.exec(
      readFileSync(
        resolve(
          ROOT,
          'prisma/migrations/20261213004000_security_session_csrf_recovery_and_audit_outcome/migration.sql',
        ),
        'utf8',
      ),
    );
    await pg.exec(
      readFileSync(
        resolve(
          ROOT,
          'prisma/migrations/20261213010000_patients_whatsapp_doctors_shortcode_breaks_and_holidays/migration.sql',
        ),
        'utf8',
      ),
    );
    await pg.exec(
      readFileSync(
        resolve(
          ROOT,
          'prisma/migrations/20261213020000_medical_consultation_soap_amendments_and_medication_snapshots/migration.sql',
        ),
        'utf8',
      ),
    );
    await pg.exec(
      readFileSync(
        resolve(
          ROOT,
          'prisma/migrations/20261213030000_ancillary_types_reports_and_result_consultation_link/migration.sql',
        ),
        'utf8',
      ),
    );
    await pg.exec(
      readFileSync(
        resolve(
          ROOT,
          'prisma/migrations/20261213040000_cash_obligations_combined_payments_refunds_and_immutability/migration.sql',
        ),
        'utf8',
      ),
    );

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
      .useValue({ checkHealth: async () => ({ status: 'up', latencyMs: 1 }) })
      .compile();

    app = moduleRef.createNestApplication();
    configureNestApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    await runSeed(prisma);

    // Bootstrap ADMIN + RECEPCION + MEDICO + AUXILIAR accounts with real sessions
    const initialAdmin = await loginAs('admin', adminInitialPass);
    adminJar = await changeOwnPassword(initialAdmin, adminInitialPass, adminRotatedPass, 'admin');

    const createUser = async (
      username: string,
      email: string,
      firstName: string,
      lastName: string,
      temporaryPassword: string,
      roleCodes: string[],
    ) => {
      await request(app.getHttpServer())
        .post('/api/v1/users')
        .set('Cookie', adminJar.cookieHeader)
        .set('x-csrf-token', adminJar.csrfToken)
        .send({ username, email, firstName, lastName, temporaryPassword, roleCodes })
        .expect(201);
    };

    await createUser(
      'recep.ana',
      'ana.recepcion@clinica.local',
      'Ana',
      'Torres',
      recepcionTempPass,
      ['RECEPCION'],
    );
    await createUser('med.luis', 'luis.medico@clinica.local', 'Luis', 'Vega', medicoTempPass, [
      'MEDICO',
    ]);
    await createUser('aux.rosa', 'rosa.auxiliar@clinica.local', 'Rosa', 'Diaz', auxiliarTempPass, [
      'AUXILIAR',
    ]);

    recepcionJar = await changeOwnPassword(
      await loginAs('recep.ana', recepcionTempPass),
      recepcionTempPass,
      recepcionRealPass,
      'recep.ana',
    );
    medicoJar = await changeOwnPassword(
      await loginAs('med.luis', medicoTempPass),
      medicoTempPass,
      medicoRealPass,
      'med.luis',
    );
    auxiliarJar = await changeOwnPassword(
      await loginAs('aux.rosa', auxiliarTempPass),
      auxiliarTempPass,
      auxiliarRealPass,
      'aux.rosa',
    );
  });

  after(async () => {
    if (app) await app.close();
    if (socketServer) await socketServer.stop();
    if (pg) await pg.close();
  });

  it('1. Especialidades y Consultorios: CRUD, activar/desactivar, Swagger y control RBAC en backend', async () => {
    // Swagger exposes new endpoints
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    assert.ok(swaggerRes.body.paths['/api/v1/patients']);
    assert.ok(swaggerRes.body.paths['/api/v1/doctors']);
    assert.ok(swaggerRes.body.paths['/api/v1/specialties']);
    assert.ok(swaggerRes.body.paths['/api/v1/schedules']);
    assert.ok(swaggerRes.body.paths['/api/v1/consulting-rooms']);

    // RECEPCION cannot create specialties (requires doctors.manage) -> 403
    await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ code: 'CARDIO', name: 'Cardiología', defaultDurationMin: 20 })
      .expect(403);

    // AUXILIAR cannot create consulting rooms -> 403
    await request(app.getHttpServer())
      .post('/api/v1/consulting-rooms')
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .send({ code: 'CONS-101', name: 'Consultorio 101' })
      .expect(403);

    // ADMIN creates two specialties
    const cardioRes = await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        code: 'CARDIO',
        name: 'Cardiología',
        description: 'Evaluación cardiovascular ambulatoria',
        defaultDurationMin: 30,
      })
      .expect(201);
    cardiologyId = cardioRes.body.id as string;
    assert.equal(cardioRes.body.code, 'CARDIO');
    assert.equal(cardioRes.body.isActive, true);

    const pedsRes = await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'PEDIA', name: 'Pediatría', defaultDurationMin: 20 })
      .expect(201);
    pediatricsId = pedsRes.body.id as string;

    // Edit specialty + deactivate and reactivate
    await request(app.getHttpServer())
      .patch(`/api/v1/specialties/${pediatricsId}`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ description: 'Atención pediátrica ambulatoria' })
      .expect(200);

    const deactRes = await request(app.getHttpServer())
      .patch(`/api/v1/specialties/${pediatricsId}/status`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ isActive: false })
      .expect(200);
    assert.equal(deactRes.body.isActive, false);

    const reactRes = await request(app.getHttpServer())
      .patch(`/api/v1/specialties/${pediatricsId}/status`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ isActive: true })
      .expect(200);
    assert.equal(reactRes.body.isActive, true);

    // Create consulting rooms (RECEPCION has schedules.manage -> allowed)
    const r1 = await request(app.getHttpServer())
      .post('/api/v1/consulting-rooms')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        code: 'CONS-101',
        name: 'Consultorio 101',
        floor: 'Piso 1',
        area: 'Consulta Externa',
      })
      .expect(201);
    room101Id = r1.body.id as string;

    const r2 = await request(app.getHttpServer())
      .post('/api/v1/consulting-rooms')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        code: 'CONS-102',
        name: 'Consultorio 102',
        floor: 'Piso 1',
        area: 'Consulta Externa',
      })
      .expect(201);
    room102Id = r2.body.id as string;

    // AUXILIAR can list specialties (doctors.read)
    const listSpecs = await request(app.getHttpServer())
      .get('/api/v1/specialties')
      .set('Cookie', auxiliarJar.cookieHeader)
      .expect(200);
    assert.equal((listSpecs.body as unknown[]).length, 2);
  });

  it('2. Pacientes: registro con DNI y CE, edad calculada, WhatsApp, contacto, alergias y antecedentes personales/familiares', async () => {
    // Create patient with Peruvian DNI (8 digits)
    const dniRes = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        identifierType: 'DNI',
        identifierNumber: '45871234',
        firstName: 'María Elena',
        lastName: 'Quispe',
        secondLastName: 'Huamán',
        birthDate: '1990-05-14',
        biologicalSex: 'FEMALE',
        phone: '987654321',
        whatsappPhone: '+51987654321',
        whatsappOptIn: true,
        addressLine: 'Av. Arequipa 1250, Lince, Lima',
        emergencyContacts: [
          {
            fullName: 'Jorge Quispe Salas',
            relationship: 'Hermano',
            phone: '991122334',
            isEmergencyContact: true,
          },
        ],
        allergies: [
          {
            allergenType: 'MEDICATION',
            allergenName: 'Penicilina',
            reactionDescription: 'Urticaria severa',
            severity: 'SEVERE',
          },
        ],
        medicalHistories: [
          {
            category: 'PATHOLOGICAL',
            conditionName: 'Asma bronquial leve',
            diagnosedYear: 2012,
          },
          {
            category: 'FAMILY',
            conditionName: 'Diabetes mellitus tipo 2',
            familyRelationship: 'Madre',
          },
        ],
      })
      .expect(201);

    patientDniId = dniRes.body.id as string;
    assert.equal(dniRes.body.primaryIdentifier.identifierType, 'DNI');
    assert.equal(dniRes.body.primaryIdentifier.identifierNumber, '45871234');
    assert.ok(
      typeof dniRes.body.calculatedAge.years === 'number' && dniRes.body.calculatedAge.years >= 30,
    );
    assert.equal(dniRes.body.whatsappPhone, '+51987654321');
    assert.equal(dniRes.body.contacts.length, 1);
    assert.equal(dniRes.body.allergies.length, 1);
    assert.equal(dniRes.body.personalHistories.length, 1);
    assert.equal(dniRes.body.familyHistories.length, 1);
    assert.equal(dniRes.body.familyHistories[0].familyRelationship, 'Madre');

    // Create patient with CE (Carnet de Extranjería)
    const ceRes = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        identifierType: 'CARNET_EXTRANJERIA',
        identifierNumber: '002489123',
        firstName: 'Andrés',
        lastName: 'Morales',
        secondLastName: 'Castillo',
        birthDate: '1985-11-20',
        biologicalSex: 'MALE',
        phone: '944556677',
        addressLine: 'Calle Los Olivos 320, San Isidro, Lima',
      })
      .expect(201);

    patientCeId = ceRes.body.id as string;
    assert.equal(ceRes.body.primaryIdentifier.identifierType, 'CARNET_EXTRANJERIA');
    assert.equal(ceRes.body.primaryIdentifier.identifierNumber, '002489123');

    // Verify persistence directly in PostgreSQL
    const dbCount = await prisma.patient.count();
    assert.equal(dbCount, 2);
  });

  it('3. Pacientes: búsqueda por DNI, CE y nombres/apellidos, edición autorizada, duplicados 409 y validación DNI 400', async () => {
    // Search by DNI
    const byDni = await request(app.getHttpServer())
      .get('/api/v1/patients?identifierType=DNI&identifierNumber=45871234')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal(byDni.body.meta.totalItems, 1);
    assert.equal(byDni.body.items[0].id, patientDniId);

    // Search by CE
    const byCe = await request(app.getHttpServer())
      .get('/api/v1/patients?identifierType=CARNET_EXTRANJERIA&identifierNumber=002489123')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal(byCe.body.meta.totalItems, 1);
    assert.equal(byCe.body.items[0].id, patientCeId);

    // Search by full name / surname
    const byName = await request(app.getHttpServer())
      .get('/api/v1/patients?q=Quispe')
      .set('Cookie', medicoJar.cookieHeader)
      .expect(200);
    assert.equal(byName.body.meta.totalItems, 1);
    assert.equal(byName.body.items[0].id, patientDniId);

    // Duplicate DNI -> 409 DUPLICATE_PATIENT_IDENTIFIER
    const dupDni = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        identifierType: 'DNI',
        identifierNumber: '45871234',
        firstName: 'Otra',
        lastName: 'Persona',
        birthDate: '1992-01-10',
        biologicalSex: 'FEMALE',
      })
      .expect(409);
    assert.equal(dupDni.body.error.code, 'DUPLICATE_PATIENT_IDENTIFIER');

    // Duplicate CE -> 409 DUPLICATE_PATIENT_IDENTIFIER
    const dupCe = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        identifierType: 'CARNET_EXTRANJERIA',
        identifierNumber: '002489123',
        firstName: 'Duplicado',
        lastName: 'CE',
        birthDate: '1991-02-02',
        biologicalSex: 'MALE',
      })
      .expect(409);
    assert.equal(dupCe.body.error.code, 'DUPLICATE_PATIENT_IDENTIFIER');

    // Invalid Peruvian DNI (only 5 digits) -> 400
    await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        identifierType: 'DNI',
        identifierNumber: '12345',
        firstName: 'DNI',
        lastName: 'Invalido',
        birthDate: '1995-03-03',
        biologicalSex: 'MALE',
      })
      .expect(400);

    // Authorized demographic edit by RECEPCION
    const updatedPatient = await request(app.getHttpServer())
      .patch(`/api/v1/patients/${patientDniId}`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ phone: '988000111', addressLine: 'Av. Javier Prado 450, San Isidro' })
      .expect(200);
    assert.equal(updatedPatient.body.phone, '988000111');

    // AUXILIAR cannot edit patient demographics -> 403
    await request(app.getHttpServer())
      .patch(`/api/v1/patients/${patientDniId}`)
      .set('Cookie', auxiliarJar.cookieHeader)
      .set('x-csrf-token', auxiliarJar.csrfToken)
      .send({ phone: '900000000' })
      .expect(403);

    // MEDICO can add clinical allergy and family history
    await request(app.getHttpServer())
      .post(`/api/v1/patients/${patientDniId}/allergies`)
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({
        allergenType: 'FOOD',
        allergenName: 'Mariscos',
        severity: 'MODERATE',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/patients/${patientDniId}/medical-histories`)
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({
        category: 'FAMILY',
        conditionName: 'Hipertensión arterial',
        familyRelationship: 'Padre',
      })
      .expect(201);

    // Deactivate and reactivate patient
    const inactiveRes = await request(app.getHttpServer())
      .patch(`/api/v1/patients/${patientCeId}/status`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ isActive: false })
      .expect(200);
    assert.equal(inactiveRes.body.isActive, false);

    await request(app.getHttpServer())
      .patch(`/api/v1/patients/${patientCeId}/status`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ isActive: true })
      .expect(200);
  });

  it('4. Médicos: creación con código corto único, CMP, RNE, firma, especialidades; código corto NO autentica', async () => {
    // Create Doctor 1 with new user account + shortCode + CMP + RNE + signature + Cardiology
    const d1Res = await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'dr.mendoza',
        temporaryPassword: 'DrMendoza!2026',
        firstName: 'Carlos',
        lastName: 'Mendoza',
        secondLastName: 'Salazar',
        email: 'cmendoza@clinica.local',
        phone: '999888777',
        shortCode: 'DR-MEN01',
        cmpNumber: '054321',
        rneNumber: '021980',
        signatureText: 'Dr. Carlos Mendoza Salazar — CMP 054321 / RNE 021980',
        defaultSlotDurationMin: 30,
        specialties: [{ specialtyId: cardiologyId, isPrimary: true }],
      })
      .expect(201);

    doctor1Id = d1Res.body.id as string;
    assert.equal(d1Res.body.shortCode, 'DR-MEN01');
    assert.equal(d1Res.body.cmpNumber, '054321');
    assert.equal(d1Res.body.rneNumber, '021980');
    assert.equal(d1Res.body.specialties.length, 1);

    // Duplicate shortCode -> 409
    await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'dr.duplicado',
        temporaryPassword: 'DrDuplicado!2026',
        firstName: 'Duplicado',
        lastName: 'Test',
        email: 'dup@clinica.local',
        shortCode: 'DR-MEN01',
        cmpNumber: '099999',
        specialties: [{ specialtyId: cardiologyId, isPrimary: true }],
      })
      .expect(409);

    // Security rule: shortCode NEVER substitutes authentication
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'DR-MEN01', password: 'DrMendoza!2026' })
      .expect(401);

    // Create Doctor 2 (linked to existing MEDICO user med.luis)
    const d2Res = await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        userId: medicoJar.userId,
        shortCode: 'DR-VEG02',
        cmpNumber: '065432',
        signatureText: 'Dr. Luis Vega — CMP 065432',
        defaultSlotDurationMin: 20,
        specialties: [{ specialtyId: pediatricsId, isPrimary: true }],
      })
      .expect(201);
    doctor2Id = d2Res.body.id as string;

    // Relate Doctor 1 & Doctor 2 to Pediatrics via PUT /specialties/:id/doctors
    const relRes = await request(app.getHttpServer())
      .put(`/api/v1/specialties/${pediatricsId}/doctors`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ doctorIds: [doctor1Id, doctor2Id] })
      .expect(200);
    assert.equal(relRes.body.doctors.length, 2);
  });

  it('5. Horarios, descansos, feriados, bloqueos temporales y prevención de conflictos/horarios inválidos', async () => {
    // Invalid schedule: endTime <= startTime -> 400
    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        consultingRoomId: room101Id,
        dayOfWeek: 1,
        startTime: '14:00',
        endTime: '12:00',
        slotDurationMin: 30,
        validFrom: '2026-12-01',
      })
      .expect(400);

    // Invalid schedule: break outside shift -> 400
    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        consultingRoomId: room101Id,
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '14:00',
        breakStartTime: '14:00',
        breakEndTime: '15:00',
        slotDurationMin: 30,
        validFrom: '2026-12-01',
      })
      .expect(400);

    // Contradictory assignment: Doctor 2 does NOT have Cardiology -> 409
    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        doctorId: doctor2Id,
        specialtyId: cardiologyId,
        consultingRoomId: room102Id,
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '12:00',
        slotDurationMin: 20,
        validFrom: '2026-12-01',
      })
      .expect(409);

    // Valid schedule for Doctor 1: Monday 08:00–13:00 with break 10:00–11:00, 30-min slots, Room 101
    const s1Res = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        consultingRoomId: room101Id,
        dayOfWeek: 1, // Monday
        startTime: '08:00',
        endTime: '13:00',
        breakStartTime: '10:00',
        breakEndTime: '11:00',
        slotDurationMin: 30,
        validFrom: '2026-12-01',
        validTo: '2027-12-31',
      })
      .expect(201);
    schedule1Id = s1Res.body.id as string;
    assert.equal(s1Res.body.breakStartTime, '10:00');
    assert.equal(s1Res.body.breakEndTime, '11:00');

    // Contradictory assignment: Doctor 1 overlapping shift on Monday -> 409
    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        specialtyId: pediatricsId,
        consultingRoomId: room102Id,
        dayOfWeek: 1,
        startTime: '12:00',
        endTime: '15:00',
        slotDurationMin: 20,
        validFrom: '2026-12-01',
      })
      .expect(409);

    // Contradictory assignment: Consulting Room 101 already used by Doctor 1 on Monday -> 409
    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        doctorId: doctor2Id,
        specialtyId: pediatricsId,
        consultingRoomId: room101Id,
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '12:00',
        slotDurationMin: 20,
        validFrom: '2026-12-01',
      })
      .expect(409);

    // Cannot deactivate room 101 while active schedule uses it -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/consulting-rooms/${room101Id}/status`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ isActive: false })
      .expect(409);

    // Availability on Monday 2026-12-14: 08:00-10:00 (4 slots) + 11:00-13:00 (4 slots) = 8 slots (skips break 10:00-11:00)
    const availNormal = await request(app.getHttpServer())
      .get(`/api/v1/schedules/availability?doctorId=${doctor1Id}&date=2026-12-14`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal(availNormal.body.isHoliday, false);
    assert.equal(availNormal.body.slots.length, 8);
    assert.ok(!availNormal.body.slots.some((s: { startTime: string }) => s.startTime === '10:00'));

    // Add temporary block on Monday 2026-12-14 from 11:00 to 12:00 Lima (-05:00) -> 6 slots left
    await request(app.getHttpServer())
      .post('/api/v1/schedules/exceptions')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        consultingRoomId: room101Id,
        exceptionType: 'BLOCKED',
        startsAt: '2026-12-14T11:00:00-05:00',
        endsAt: '2026-12-14T12:00:00-05:00',
        reason: 'Junta médica clínica',
      })
      .expect(201);

    const availBlocked = await request(app.getHttpServer())
      .get(`/api/v1/schedules/availability?doctorId=${doctor1Id}&date=2026-12-14`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    const availableSlots = (
      availBlocked.body.slots as Array<{ available: boolean; blockedReason: string | null }>
    ).filter((s) => s.available);
    const blockedSlots = (
      availBlocked.body.slots as Array<{ available: boolean; blockedReason: string | null }>
    ).filter((s) => !s.available);
    assert.equal(availableSlots.length, 6);
    assert.equal(blockedSlots.length, 2);
    assert.ok(blockedSlots[0]?.blockedReason?.includes('BLOCKED'));

    // Add holiday on Monday 2026-12-21 -> 0 available slots
    await request(app.getHttpServer())
      .post('/api/v1/schedules/holidays')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        holidayDate: '2026-12-21',
        name: 'Feriado Institucional de Prueba',
        isNational: true,
      })
      .expect(201);

    const availHoliday = await request(app.getHttpServer())
      .get(`/api/v1/schedules/availability?doctorId=${doctor1Id}&date=2026-12-21`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal(availHoliday.body.isHoliday, true);
    assert.equal(availHoliday.body.slots.length, 0);

    // Verify audit logs were persisted in PostgreSQL for patients, doctors, specialties, schedules
    const auditActions = await prisma.auditLog.findMany({
      where: {
        action: {
          in: [
            'PATIENT_CREATED',
            'PATIENT_UPDATED',
            'DOCTOR_CREATED',
            'SPECIALTY_CREATED',
            'SCHEDULE_CREATED',
            'HOLIDAY_CREATED',
          ],
        },
      },
      select: { action: true },
    });
    const recorded = new Set(auditActions.map((a) => a.action));
    assert.ok(recorded.has('PATIENT_CREATED'));
    assert.ok(recorded.has('PATIENT_UPDATED'));
    assert.ok(recorded.has('DOCTOR_CREATED'));
    assert.ok(recorded.has('SPECIALTY_CREATED'));
    assert.ok(recorded.has('SCHEDULE_CREATED'));
    assert.ok(recorded.has('HOLIDAY_CREATED'));
    assert.ok(schedule1Id.length > 0);
  });
});
