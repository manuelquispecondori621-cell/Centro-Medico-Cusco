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

describe('Real PostgreSQL Reception, Appointments & Waiting Queue Flow (Integration)', () => {
  let pg: PGlite;
  let socketServer: PGLiteSocketServer;
  let prisma: PrismaClient;
  let app: INestApplication;

  const adminInitialPass = 'AdminInitial!2026';
  const adminRotatedPass = 'AdminRotated!2026';
  const recepcionTempPass = 'RecepcionTemp!2026';
  const recepcionRealPass = 'RecepcionReal!2026';

  let adminJar: SessionJar;
  let recepcionJar: SessionJar;

  let cardiologyId: string;
  let pediatricsId: string;
  let room101Id: string;
  let doctor1Id: string;
  let patientOptInId: string;
  let patientOptOutId: string;

  let primaryAppointmentId: string;
  let primaryAppointmentVersion: number;
  let secondAppointmentId: string;
  let urgentAppointmentId: string;

  async function loginAs(username: string, password: string): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password, workstationName: 'AGENDA-TEST-PC' })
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

    const initialAdmin = await loginAs('admin', adminInitialPass);
    adminJar = await changeOwnPassword(initialAdmin, adminInitialPass, adminRotatedPass, 'admin');

    // Create RECEPCION user
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'recep.agenda',
        email: 'recep.agenda@clinica.pe',
        firstName: 'Lucía',
        lastName: 'Vargas',
        temporaryPassword: recepcionTempPass,
        roleCodes: ['RECEPCION'],
      })
      .expect(201);

    const recInit = await loginAs('recep.agenda', recepcionTempPass);
    recepcionJar = await changeOwnPassword(
      recInit,
      recepcionTempPass,
      recepcionRealPass,
      'recep.agenda',
    );

    // Create doctor user
    const docUserRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'dr.quispe',
        email: 'dr.quispe@clinica.pe',
        firstName: 'Carlos',
        lastName: 'Quispe',
        temporaryPassword: 'DocTemp!2026',
        roleCodes: ['MEDICO'],
      })
      .expect(201);
    const docUserId = (docUserRes.body as { id: string }).id;

    // Create specialties
    const cardRes = await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'CARDIO', name: 'Cardiología', defaultDurationMin: 20 })
      .expect(201);
    cardiologyId = (cardRes.body as { id: string }).id;

    const pedRes = await request(app.getHttpServer())
      .post('/api/v1/specialties')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'PEDIA', name: 'Pediatría', defaultDurationMin: 20 })
      .expect(201);
    pediatricsId = (pedRes.body as { id: string }).id;

    // Create consulting room
    const roomRes = await request(app.getHttpServer())
      .post('/api/v1/consulting-rooms')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ code: 'CONS-101', name: 'Consultorio 101', floor: 'Piso 1' })
      .expect(201);
    room101Id = (roomRes.body as { id: string }).id;

    // Create doctor
    const doctorRes = await request(app.getHttpServer())
      .post('/api/v1/doctors')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        userId: docUserId,
        shortCode: 'DR-CQ01',
        cmpNumber: '54321',
        defaultSlotDurationMin: 20,
        specialties: [{ specialtyId: cardiologyId, isPrimary: true }],
      })
      .expect(201);
    doctor1Id = (doctorRes.body as { id: string }).id;

    // Create Monday schedule (2026-12-21 is Monday): 08:00-17:00 with break 13:00-14:00, 20 min slots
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
        breakStartTime: '13:00',
        breakEndTime: '14:00',
        slotDurationMin: 20,
        validFrom: '2026-12-01',
      })
      .expect(201);

    // Register a holiday on 2026-12-25 and a blocking exception on 2026-12-21 15:00-16:00
    await request(app.getHttpServer())
      .post('/api/v1/schedules/holidays')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ holidayDate: '2026-12-28', name: 'Feriado Institucional' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/schedules/exceptions')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        doctorId: doctor1Id,
        exceptionType: 'BLOCKED',
        startsAt: '2026-12-21T15:00:00-05:00',
        endsAt: '2026-12-21T16:00:00-05:00',
        reason: 'Junta médica extraordinaria',
      })
      .expect(201);

    // Create two patients: one with WhatsApp opt-in, one without
    const p1Res = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        firstName: 'María',
        lastName: 'Rojas',
        secondLastName: 'Díaz',
        birthDate: '1990-05-14',
        biologicalSex: 'FEMALE',
        phone: '987654321',
        whatsappPhone: '987654321',
        whatsappOptIn: true,
        identifierType: 'DNI',
        identifierNumber: '45678901',
      })
      .expect(201);
    patientOptInId = (p1Res.body as { id: string }).id;

    const p2Res = await request(app.getHttpServer())
      .post('/api/v1/patients')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        firstName: 'Jorge',
        lastName: 'Mendoza',
        birthDate: '1984-09-20',
        biologicalSex: 'MALE',
        phone: '912345678',
        whatsappOptIn: false,
        identifierType: 'DNI',
        identifierNumber: '41234567',
      })
      .expect(201);
    patientOptOutId = (p2Res.body as { id: string }).id;
  });

  after(async () => {
    if (app) await app.close();
    if (socketServer) await socketServer.stop();
    if (pg) await pg.close();
  });

  it('1. crea una cita válida, registra auditoría/historial y actualiza disponibilidad real', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptInId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T09:00:00-05:00',
        endsAt: '2026-12-21T09:20:00-05:00',
        appointmentType: 'FIRST_VISIT',
        bookingChannel: 'FRONT_DESK',
        reason: 'Evaluación cardiológica inicial',
      })
      .expect(201);

    const body = res.body as {
      id: string;
      status: string;
      version: number;
      paymentStatusDecoupled: boolean;
      consultingRoom: { id: string } | null;
      createdBy: { username: string };
      statusHistory: Array<{ previousStatus: string | null; newStatus: string }>;
      whatsappReminder: { eligible: boolean; deliveryMode: string; waMeUrl: string | null };
    };

    assert.equal(body.status, 'PROGRAMADA');
    assert.equal(body.paymentStatusDecoupled, true);
    assert.equal(body.consultingRoom?.id, room101Id);
    assert.equal(body.createdBy.username, 'recep.agenda');
    assert.equal(body.statusHistory.length, 1);
    assert.equal(body.statusHistory[0]?.previousStatus, null);
    assert.equal(body.statusHistory[0]?.newStatus, 'PROGRAMADA');
    assert.equal(body.whatsappReminder.eligible, true);
    assert.equal(body.whatsappReminder.deliveryMode, 'MANUAL_WA_ME_LINK');
    assert.ok(body.whatsappReminder.waMeUrl?.startsWith('https://wa.me/51987654321?text='));

    primaryAppointmentId = body.id;
    primaryAppointmentVersion = body.version;

    // Verify real availability now marks 09:00-09:20 as BOOKED
    const availRes = await request(app.getHttpServer())
      .get(`/api/v1/schedules/availability?doctorId=${doctor1Id}&date=2026-12-21`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);

    const avail = availRes.body as {
      slots: Array<{ startTime: string; available: boolean; blockedReason: string | null }>;
    };
    const slot0900 = avail.slots.find((s) => s.startTime === '09:00');
    assert.equal(slot0900?.available, false);
    assert.equal(slot0900?.blockedReason, 'BOOKED');
  });

  it('2. impide reservar un horario ya ocupado (anti-doble reserva)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T09:00:00-05:00',
        endsAt: '2026-12-21T09:20:00-05:00',
      })
      .expect(409);

    assert.equal((res.body as { error: { code: string } }).error.code, 'APPOINTMENT_SLOT_CONFLICT');
  });

  it('3. impide reservar fuera de horario, en descanso, en excepción bloqueante y en feriado', async () => {
    // Fuera de horario (18:00-18:20)
    const outRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T18:00:00-05:00',
        endsAt: '2026-12-21T18:20:00-05:00',
      })
      .expect(409);
    assert.equal(
      (outRes.body as { error: { code: string } }).error.code,
      'OUTSIDE_DOCTOR_SCHEDULE',
    );

    // Durante descanso intrajornada (13:00-13:20)
    const breakRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T13:00:00-05:00',
        endsAt: '2026-12-21T13:20:00-05:00',
      })
      .expect(409);
    assert.equal(
      (breakRes.body as { error: { code: string } }).error.code,
      'OUTSIDE_DOCTOR_SCHEDULE',
    );

    // Durante excepción bloqueante (15:00-15:20)
    const excRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T15:00:00-05:00',
        endsAt: '2026-12-21T15:20:00-05:00',
      })
      .expect(409);
    assert.equal(
      (excRes.body as { error: { code: string } }).error.code,
      'SCHEDULE_EXCEPTION_CONFLICT',
    );

    // En feriado activo (lunes 2026-12-28)
    const holRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-28T09:00:00-05:00',
        endsAt: '2026-12-28T09:20:00-05:00',
      })
      .expect(409);
    assert.equal((holRes.body as { error: { code: string } }).error.code, 'CLINIC_HOLIDAY_BLOCKED');
  });

  it('4. permite modificar/reprogramar cita, valida versión optimista y registra updatedBy', async () => {
    // Reprogramar 09:00 -> 09:20
    const modRes = await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${primaryAppointmentId}`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        startsAt: '2026-12-21T09:20:00-05:00',
        endsAt: '2026-12-21T09:40:00-05:00',
        version: primaryAppointmentVersion,
      })
      .expect(200);

    const modBody = modRes.body as {
      startTime: string;
      version: number;
      updatedBy: { username: string };
      statusHistory: Array<{ reason: string }>;
    };
    assert.equal(modBody.startTime, '09:20');
    assert.equal(modBody.version, primaryAppointmentVersion + 1);
    assert.equal(modBody.updatedBy.username, 'recep.agenda');
    assert.ok(modBody.statusHistory.length >= 2);

    // Concurrencia optimista: enviar versión obsoleta falla con 409
    const staleRes = await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${primaryAppointmentId}`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        reason: 'Intento con versión desactualizada',
        version: primaryAppointmentVersion,
      })
      .expect(409);
    assert.equal(
      (staleRes.body as { error: { code: string } }).error.code,
      'APPOINTMENT_VERSION_CONFLICT',
    );
  });

  it('5. cancela cita exigiendo motivo, guarda historial y libera el horario', async () => {
    // Crear cita a las 10:00 para cancelar
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T10:00:00-05:00',
        endsAt: '2026-12-21T10:20:00-05:00',
      })
      .expect(201);
    const toCancelId = (createRes.body as { id: string }).id;

    // Sin motivo -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/appointments/${toCancelId}/cancel`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ reason: '' })
      .expect(400);

    // Con motivo -> 200 CANCELADA
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/v1/appointments/${toCancelId}/cancel`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ reason: 'Paciente reprogramó por motivos personales' })
      .expect(201);

    const cancelBody = cancelRes.body as {
      status: string;
      cancellationReason: string;
      cancelledBy: { username: string };
      statusHistory: Array<{ newStatus: string }>;
    };
    assert.equal(cancelBody.status, 'CANCELADA');
    assert.equal(cancelBody.cancellationReason, 'Paciente reprogramó por motivos personales');
    assert.equal(cancelBody.cancelledBy.username, 'recep.agenda');
    assert.equal(cancelBody.statusHistory.at(-1)?.newStatus, 'CANCELADA');

    // El horario 10:00-10:20 quedó libre y puede volver a reservarse
    const rebookRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptOutId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T10:00:00-05:00',
        endsAt: '2026-12-21T10:20:00-05:00',
      })
      .expect(201);
    secondAppointmentId = (rebookRes.body as { id: string }).id;

    // Verificar que paciente sin opt-in NO genera enlace wa.me
    const waRes = await request(app.getHttpServer())
      .get(`/api/v1/appointments/${secondAppointmentId}/whatsapp-reminder`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal((waRes.body as { eligible: boolean }).eligible, false);
    assert.equal((waRes.body as { waMeUrl: string | null }).waMeUrl, null);
  });

  it('6. registra llegada, gestiona cola de espera priorizada y valida máquina de estados', async () => {
    // Crear tercera cita a las 10:20 para probar prioridad URGENT en cola
    const thirdRes = await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId: patientOptInId,
        doctorId: doctor1Id,
        specialtyId: cardiologyId,
        startsAt: '2026-12-21T10:20:00-05:00',
        endsAt: '2026-12-21T10:40:00-05:00',
      })
      .expect(201);
    urgentAppointmentId = (thirdRes.body as { id: string }).id;

    // Registrar llegada de la cita 09:20 (NORMAL)
    const checkIn1 = await request(app.getHttpServer())
      .post(`/api/v1/appointments/${primaryAppointmentId}/check-in`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ priority: 'NORMAL', note: 'Llegó a tiempo' })
      .expect(201);
    const ci1Body = checkIn1.body as {
      status: string;
      waitingQueue: { id: string; ticketNumber: string; priority: string };
    };
    assert.equal(ci1Body.status, 'EN_ESPERA');
    assert.equal(ci1Body.waitingQueue.ticketNumber, 'T-001');

    // Registrar llegada de la cita 10:20 (URGENT)
    const checkIn2 = await request(app.getHttpServer())
      .post(`/api/v1/appointments/${urgentAppointmentId}/check-in`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ priority: 'URGENT', note: 'Dolor torácico leve' })
      .expect(201);
    const ci2Body = checkIn2.body as {
      status: string;
      waitingQueue: { id: string; ticketNumber: string; priority: string };
    };
    assert.equal(ci2Body.status, 'EN_ESPERA');
    assert.equal(ci2Body.waitingQueue.ticketNumber, 'T-002');

    // Comprobar cola de espera: URGENT debe ir primero aunque llegó después
    const queueRes = await request(app.getHttpServer())
      .get('/api/v1/waiting-queue?date=2026-12-21')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    const queueBody = queueRes.body as {
      summary: { total: number; waiting: number };
      items: Array<{ id: string; ticketNumber: string; priority: string }>;
    };
    assert.equal(queueBody.summary.total, 2);
    assert.equal(queueBody.summary.waiting, 2);
    assert.equal(queueBody.items[0]?.priority, 'URGENT');
    assert.equal(queueBody.items[0]?.ticketNumber, 'T-002');
    assert.equal(queueBody.items[1]?.ticketNumber, 'T-001');

    // Llamar y pasar a consulta desde cola de espera
    await request(app.getHttpServer())
      .patch(`/api/v1/waiting-queue/${ci2Body.waitingQueue.id}`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ action: 'CALL' })
      .expect(200);

    const startConsult = await request(app.getHttpServer())
      .patch(`/api/v1/waiting-queue/${ci2Body.waitingQueue.id}`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ action: 'START_CONSULTATION' })
      .expect(200);
    assert.equal((startConsult.body as { status: string }).status, 'EN_CONSULTA');

    // Finalizar atención -> ATENDIDA
    const completeRes = await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${urgentAppointmentId}/status`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ status: 'ATENDIDA', reason: 'Consulta cardiológica concluida' })
      .expect(200);
    const completeBody = completeRes.body as {
      status: string;
      statusHistory: Array<{ newStatus: string }>;
      waitingQueue: { status: string };
    };
    assert.equal(completeBody.status, 'ATENDIDA');
    assert.equal(completeBody.waitingQueue.status, 'COMPLETED');
    assert.deepEqual(
      completeBody.statusHistory.map((h) => h.newStatus),
      ['PROGRAMADA', 'EN_ESPERA', 'EN_CONSULTA', 'ATENDIDA'],
    );

    // Transición inválida desde estado terminal ATENDIDA -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${urgentAppointmentId}/status`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ status: 'CANCELADA', reason: 'No debería permitirse' })
      .expect(409);

    // Marcar NO_ASISTIO en secondAppointmentId
    const noShowRes = await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${secondAppointmentId}/status`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ status: 'NO_ASISTIO', reason: 'No se presentó tras 15 min de tolerancia' })
      .expect(200);
    assert.equal((noShowRes.body as { status: string }).status, 'NO_ASISTIO');
  });

  it('7. consulta citas del día, semanal, por médico y por especialidad', async () => {
    const dailyRes = await request(app.getHttpServer())
      .get('/api/v1/appointments/daily?date=2026-12-21')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.ok((dailyRes.body as { summary: { total: number } }).summary.total >= 3);

    const weeklyRes = await request(app.getHttpServer())
      .get('/api/v1/appointments/weekly?weekStart=2026-12-21')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    const weekBody = weeklyRes.body as {
      weekStart: string;
      weekEnd: string;
      days: Array<{ date: string; count: number }>;
    };
    assert.equal(weekBody.weekStart, '2026-12-21');
    assert.equal(weekBody.weekEnd, '2026-12-27');
    assert.equal(weekBody.days.length, 7);
    assert.ok((weekBody.days[0]?.count ?? 0) >= 3);

    const byDocRes = await request(app.getHttpServer())
      .get(`/api/v1/appointments/by-doctor/${doctor1Id}?date=2026-12-21`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.ok((byDocRes.body as { items: unknown[] }).items.length >= 3);

    const bySpecRes = await request(app.getHttpServer())
      .get(`/api/v1/appointments/by-specialty/${cardiologyId}?date=2026-12-21`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.ok((bySpecRes.body as { items: unknown[] }).items.length >= 3);

    const emptySpecRes = await request(app.getHttpServer())
      .get(`/api/v1/appointments/by-specialty/${pediatricsId}?date=2026-12-21`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal((emptySpecRes.body as { items: unknown[] }).items.length, 0);
  });

  it('8. crea dos reservas concurrentes para el mismo médico y horario: exactamente una tiene éxito y la otra recibe 409', async () => {
    const slotPayloadA = {
      patientId: patientOptInId,
      doctorId: doctor1Id,
      specialtyId: cardiologyId,
      startsAt: '2026-12-21T11:00:00-05:00',
      endsAt: '2026-12-21T11:20:00-05:00',
      reason: 'Reserva concurrente A',
    };
    const slotPayloadB = {
      patientId: patientOptOutId,
      doctorId: doctor1Id,
      specialtyId: cardiologyId,
      startsAt: '2026-12-21T11:00:00-05:00',
      endsAt: '2026-12-21T11:20:00-05:00',
      reason: 'Reserva concurrente B',
    };

    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/appointments')
        .set('Cookie', recepcionJar.cookieHeader)
        .set('x-csrf-token', recepcionJar.csrfToken)
        .send(slotPayloadA),
      request(app.getHttpServer())
        .post('/api/v1/appointments')
        .set('Cookie', recepcionJar.cookieHeader)
        .set('x-csrf-token', recepcionJar.csrfToken)
        .send(slotPayloadB),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const activeCount = await prisma.appointment.count({
      where: {
        doctorId: doctor1Id,
        startsAt: new Date('2026-12-21T11:00:00-05:00'),
        deletedAt: null,
        status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
      },
    });
    assert.equal(activeCount, 1);
  });
});
