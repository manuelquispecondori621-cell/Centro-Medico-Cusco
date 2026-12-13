import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PrismaClient } from '@prisma/client';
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

function todayLima(): string {
  const shifted = new Date(Date.now() - 5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

describe('Real PostgreSQL Cash, Combined/Partial Payments, Refunds, Closures, Immutability & 8 Reports (Integration)', () => {
  let pg: PGlite;
  let socketServer: PGLiteSocketServer;
  let prisma: PrismaClient;
  let app: INestApplication;

  const adminInitialPass = 'AdminInitial!2026';
  const adminRotatedPass = 'AdminRotated!2026';

  let adminJar: SessionJar;
  let recepcionJar: SessionJar;

  let cashRegisterId: string;
  let closure1Id: string;
  let doctorId: string;
  let patientId: string;
  let appointmentId: string;
  let consultServiceId: string;
  let labServiceId: string;

  let appointmentObligationId: string;
  let cashPaymentId: string;
  let yapePaymentId: string;
  let directSaleObligationId: string;
  let transferObligationId: string;
  let transferPaymentId: string;

  async function loginAs(username: string, password: string): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password, workstationName: 'CASH-TEST-PC' })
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
    const tempJar = await loginAs(params.username, params.tempPass);

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', tempJar.cookieHeader)
      .set('x-csrf-token', tempJar.csrfToken)
      .send({ currentPassword: params.tempPass, newPassword: params.realPass })
      .expect(200);

    const realJar = await loginAs(params.username, params.realPass);
    return { userId, jar: realJar };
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

    const { AppModule } = await import('../dist/app.module');
    const { configureNestApp } = await import('../dist/app.bootstrap');
    const { PrismaService } = await import('../dist/core/database/prisma.service');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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

    const recep = await createAndActivateUser({
      username: 'caja.recep',
      email: 'caja.recep@clinica.pe',
      firstName: 'Lucía',
      lastName: 'Paredes',
      tempPass: 'RecepTemp!2026',
      realPass: 'RecepReal!2026',
      roleCodes: ['RECEPCION'],
    });
    recepcionJar = recep.jar;

    const docUser = await createAndActivateUser({
      username: 'dr.cardio',
      email: 'dr.cardio@clinica.pe',
      firstName: 'Carlos',
      lastName: 'Mendoza',
      tempPass: 'DocTemp!2026',
      realPass: 'DocReal!2026',
      roleCodes: ['MEDICO'],
    });

    // Create specialty, doctor, patient, and a scheduled appointment directly via Prisma
    const specialty = await prisma.specialty.create({
      data: {
        code: 'CARD-CASH',
        name: 'Cardiología Caja',
        createdByUserId: adminJar.userId,
      },
    });

    const doctor = await prisma.doctor.create({
      data: {
        userId: docUser.userId,
        shortCode: 'DOC-CASH1',
        cmpNumber: 'CMP-88901',
        createdByUserId: adminJar.userId,
      },
    });
    doctorId = doctor.id;

    const patient = await prisma.patient.create({
      data: {
        medicalRecordNumber: 'HC-CASH-001',
        firstName: 'Mateo',
        lastName: 'Quispe',
        birthDate: new Date('1991-04-12'),
        biologicalSex: 'MALE',
        createdByUserId: adminJar.userId,
      },
    });
    patientId = patient.id;

    const startsAt = new Date();
    const endsAt = new Date(startsAt.getTime() + 20 * 60 * 1000);
    const appointment = await prisma.appointment.create({
      data: {
        appointmentCode: 'CIT-CASH-001',
        patientId: patient.id,
        doctorId: doctor.id,
        specialtyId: specialty.id,
        startsAt,
        endsAt,
        status: 'SCHEDULED',
        createdByUserId: recepcionJar.userId,
      },
    });
    appointmentId = appointment.id;
  });

  after(async () => {
    await app.close();
    await socketServer.stop();
    await pg.close();
  });

  it('lists all 5 seeded payment methods (CASH, YAPE, PLIN, CARD_POS, BANK_TRANSFER) and CAJA-01, and creates tariff services', async () => {
    const methodsRes = await request(app.getHttpServer())
      .get('/api/v1/cash/payment-methods')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);

    const methodCodes = (methodsRes.body as { items: Array<{ code: string }> }).items.map(
      (m) => m.code,
    );
    for (const expected of ['CASH', 'YAPE', 'PLIN', 'CARD_POS', 'BANK_TRANSFER']) {
      assert.ok(methodCodes.includes(expected), `Missing payment method ${expected}`);
    }

    const regRes = await request(app.getHttpServer())
      .get('/api/v1/cash/registers')
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    const registers = (regRes.body as { items: Array<{ id: string; code: string }> }).items;
    const caja01 = registers.find((r) => r.code === 'CAJA-01');
    assert.ok(caja01, 'CAJA-01 must exist');
    cashRegisterId = caja01.id;

    const srv1 = await request(app.getHttpServer())
      .post('/api/v1/cash/tariff')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        code: 'CONS-CARD-100',
        name: 'Consulta Cardiología General',
        serviceType: 'MEDICAL_CONSULTATION',
        basePricePen: '100.00',
        defaultDoctorFeePct: '50.00',
      })
      .expect(201);
    consultServiceId = (srv1.body as { id: string }).id;
    assert.equal((srv1.body as { basePricePen: string }).basePricePen, '100.00');

    const srv2 = await request(app.getHttpServer())
      .post('/api/v1/cash/tariff')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        code: 'LAB-HEMO-80',
        name: 'Hemograma Completo',
        serviceType: 'LABORATORY',
        basePricePen: '80.00',
        defaultDoctorFeePct: '0.00',
      })
      .expect(201);
    labServiceId = (srv2.body as { id: string }).id;
  });

  it('opens CAJA-01 with S/ 200.00 float and prevents double opening', async () => {
    const openRes = await request(app.getHttpServer())
      .post('/api/v1/cash/closures/open')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        cashRegisterId,
        openingBalancePen: '200.00',
        notes: 'Apertura turno mañana',
      })
      .expect(201);

    const body = openRes.body as {
      id: string;
      status: string;
      openingBalancePen: string;
      expectedCashPen: string;
    };
    closure1Id = body.id;
    assert.equal(body.status, 'OPEN');
    assert.equal(body.openingBalancePen, '200.00');
    assert.equal(body.expectedCashPen, '200.00');

    // Second open on same register must fail with 409
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/cash/closures/open')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        cashRegisterId,
        openingBalancePen: '100.00',
      })
      .expect(409);
    assert.match(
      (dupRes.body as { error: { message: string } }).error.message,
      /ya tiene un turno abierto/i,
    );
  });

  it('MANDATORY CASE: S/ 100.00 obligation paid S/ 60.00 Efectivo + S/ 40.00 Yape persists 2 independent payments, is idempotent on retry, and keeps clinical status untouched', async () => {
    const oblRes = await request(app.getHttpServer())
      .post('/api/v1/cash/obligations/appointment')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        appointmentId,
        serviceId: consultServiceId,
        quantity: 1,
      })
      .expect(201);

    const oblBody = oblRes.body as {
      id: string;
      subtotalPen: string;
      pendingAmountPen: string;
      obligationStatus: string;
    };
    appointmentObligationId = oblBody.id;
    assert.equal(oblBody.subtotalPen, '100.00');
    assert.equal(oblBody.pendingAmountPen, '100.00');
    assert.equal(oblBody.obligationStatus, 'PENDING');

    const payPayload = {
      cashClosureId: closure1Id,
      idempotencyKey: 'PAY-MANDATORY-100-001',
      legs: [
        { paymentMethodCode: 'EFECTIVO', amountPen: '60.00' },
        { paymentMethodCode: 'YAPE', amountPen: '40.00', externalReference: 'YAPE-998877' },
      ],
    };

    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/obligations/${appointmentObligationId}/pay`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send(payPayload)
      .expect(201);

    const payBody = payRes.body as {
      idempotentReplay: boolean;
      paymentGroupCode: string | null;
      obligation: {
        obligationStatus: string;
        paidAmountPen: string;
        pendingAmountPen: string;
        allocations: Array<{ payment: { id: string; paymentMethodCode: string } }>;
      };
      payments: Array<{
        id: string;
        paymentNumber: string;
        paymentMethodCode: string;
        totalAmountPen: string;
        allocations: Array<{ obligationId: string; doctorFeeAmountPen: string }>;
      }>;
    };

    assert.equal(payBody.idempotentReplay, false);
    assert.ok(payBody.paymentGroupCode);
    assert.equal(payBody.payments.length, 2, 'Must create 2 independent Payment records');
    assert.notEqual(payBody.payments[0]!.id, payBody.payments[1]!.id);
    assert.notEqual(payBody.payments[0]!.paymentNumber, payBody.payments[1]!.paymentNumber);

    const cashLeg = payBody.payments.find((p) => p.paymentMethodCode === 'CASH');
    const yapeLeg = payBody.payments.find((p) => p.paymentMethodCode === 'YAPE');
    assert.ok(cashLeg && yapeLeg);
    assert.equal(cashLeg.totalAmountPen, '60.00');
    assert.equal(yapeLeg.totalAmountPen, '40.00');
    assert.equal(cashLeg.allocations[0]!.obligationId, appointmentObligationId);
    assert.equal(yapeLeg.allocations[0]!.obligationId, appointmentObligationId);
    assert.equal(cashLeg.allocations[0]!.doctorFeeAmountPen, '30.00');
    assert.equal(yapeLeg.allocations[0]!.doctorFeeAmountPen, '20.00');

    cashPaymentId = cashLeg.id;
    yapePaymentId = yapeLeg.id;

    assert.equal(payBody.obligation.obligationStatus, 'PAID');
    assert.equal(payBody.obligation.paidAmountPen, '100.00');
    assert.equal(payBody.obligation.pendingAmountPen, '0.00');
    assert.equal(payBody.obligation.allocations.length, 2);

    // Retry with same idempotencyKey MUST NOT duplicate payments
    const retryRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/obligations/${appointmentObligationId}/pay`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send(payPayload)
      .expect(201);
    const retryBody = retryRes.body as {
      idempotentReplay: boolean;
      payments: Array<{ id: string }>;
    };
    assert.equal(retryBody.idempotentReplay, true);
    assert.deepEqual(
      retryBody.payments.map((p) => p.id).sort(),
      [cashPaymentId, yapePaymentId].sort(),
    );

    // Verify clinical appointment status is strictly decoupled (still SCHEDULED)
    const dbAppointment = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    assert.equal(dbAppointment?.status, 'SCHEDULED');
  });

  it('handles direct sale with discount, partial payments (Plin + POS), justified void (Transferencia), and partial cash refund', async () => {
    // 1. Direct sale: S/ 80.00 - S/ 10.00 discount = S/ 70.00
    const saleRes = await request(app.getHttpServer())
      .post('/api/v1/cash/obligations/direct-sale')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId,
        serviceId: labServiceId,
        quantity: 1,
        discountPen: '10.00',
        discountReason: 'Convenio laboratorio local',
      })
      .expect(201);
    directSaleObligationId = (saleRes.body as { id: string }).id;
    assert.equal((saleRes.body as { subtotalPen: string }).subtotalPen, '70.00');

    // Partial payment #1: S/ 30.00 Plin
    const p1 = await request(app.getHttpServer())
      .post(`/api/v1/cash/obligations/${directSaleObligationId}/pay`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        cashClosureId: closure1Id,
        legs: [{ paymentMethodCode: 'PLIN', amountPen: '30.00', externalReference: 'PLIN-1122' }],
      })
      .expect(201);
    assert.equal(
      (p1.body as { obligation: { obligationStatus: string; pendingAmountPen: string } }).obligation
        .obligationStatus,
      'PARTIAL',
    );
    assert.equal(
      (p1.body as { obligation: { pendingAmountPen: string } }).obligation.pendingAmountPen,
      '40.00',
    );

    // Partial payment #2: S/ 40.00 POS (requires externalReference)
    const p2 = await request(app.getHttpServer())
      .post(`/api/v1/cash/obligations/${directSaleObligationId}/pay`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        cashClosureId: closure1Id,
        legs: [{ paymentMethodCode: 'POS', amountPen: '40.00', externalReference: 'POS-LOTE-77' }],
      })
      .expect(201);
    assert.equal(
      (p2.body as { obligation: { obligationStatus: string } }).obligation.obligationStatus,
      'PAID',
    );

    // 2. Another direct sale paid by BANK_TRANSFER, then VOIDED with justification
    const sale2 = await request(app.getHttpServer())
      .post('/api/v1/cash/obligations/direct-sale')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        patientId,
        serviceId: labServiceId,
        quantity: 1,
      })
      .expect(201);
    transferObligationId = (sale2.body as { id: string }).id;

    const pTransfer = await request(app.getHttpServer())
      .post(`/api/v1/cash/obligations/${transferObligationId}/pay`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        cashClosureId: closure1Id,
        legs: [
          {
            paymentMethodCode: 'TRANSFERENCIA',
            amountPen: '80.00',
            externalReference: 'BCP-OP-554433',
          },
        ],
      })
      .expect(201);
    transferPaymentId = (pTransfer.body as { payments: Array<{ id: string }> }).payments[0]!.id;

    const voidRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/payments/${transferPaymentId}/void`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ reason: 'Transferencia rechazada por el banco destino' })
      .expect(201);
    assert.equal((voidRes.body as { status: string }).status, 'VOIDED');

    // Obligation reverts to PENDING (S/ 80.00 pending)
    const transferOblAfter = await request(app.getHttpServer())
      .get(`/api/v1/cash/obligations/${transferObligationId}`)
      .set('Cookie', recepcionJar.cookieHeader)
      .expect(200);
    assert.equal(
      (transferOblAfter.body as { obligationStatus: string }).obligationStatus,
      'PENDING',
    );
    assert.equal((transferOblAfter.body as { pendingAmountPen: string }).pendingAmountPen, '80.00');

    // 3. Partial cash refund: S/ 20.00 from the S/ 60.00 Efectivo payment
    const refRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/payments/${cashPaymentId}/refund`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        cashClosureId: closure1Id,
        amountPen: '20.00',
        reason: 'Ajuste parcial autorizado por dirección médica',
      })
      .expect(201);
    const refBody = refRes.body as {
      status: string;
      refundedAmountPen: string;
      netAmountPen: string;
      allocations: Array<{ refundedDoctorFeePen: string }>;
    };
    assert.equal(refBody.status, 'PARTIALLY_REFUNDED');
    assert.equal(refBody.refundedAmountPen, '20.00');
    assert.equal(refBody.netAmountPen, '40.00');
    assert.equal(refBody.allocations[0]!.refundedDoctorFeePen, '10.00');
  });

  it('records manual cash expense, closes shift with -5.00 shortage reconciliation, and enforces PostgreSQL immutability', async () => {
    // Current expectedCash = 200 (open) + 60 (cash payment) - 20 (cash refund) = 240.00
    // Record S/ 15.00 expense -> expectedCash = 225.00
    const movRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/closures/${closure1Id}/movements`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        movementType: 'EXPENSE_OUTFLOW',
        amountPen: '15.00',
        description: 'Compra de insumos de papelería con boleta #001-99',
      })
      .expect(201);
    assert.equal((movRes.body as { expectedCashPen: string }).expectedCashPen, '225.00');

    // Close with countedCashPen = 220.00 -> differencePen = -5.00 (FALTANTE)
    const closeRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/closures/${closure1Id}/close`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        countedCashPen: '220.00',
        notes: 'Faltante de S/ 5.00 en arqueo de turno',
      })
      .expect(201);
    const closeBody = closeRes.body as {
      status: string;
      expectedCashPen: string;
      countedCashPen: string;
      differencePen: string;
      totalNonCashPen: string;
    };
    assert.equal(closeBody.status, 'CLOSED');
    assert.equal(closeBody.expectedCashPen, '225.00');
    assert.equal(closeBody.countedCashPen, '220.00');
    assert.equal(closeBody.differencePen, '-5.00');
    // Non-cash net = 40 (Yape) + 30 (Plin) + 40 (POS) = 110.00 (Transferencia 80 was voided)
    assert.equal(closeBody.totalNonCashPen, '110.00');

    // Service blocks new movements on closed shift
    const closedMovRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/closures/${closure1Id}/movements`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        movementType: 'EXPENSE_OUTFLOW',
        amountPen: '5.00',
        description: 'Intento post-cierre',
      })
      .expect(409);
    assert.match(
      (closedMovRes.body as { error: { message: string } }).error.message,
      /cierre de caja cerrado/i,
    );

    // Service blocks voiding a payment from a closed shift
    const closedVoidRes = await request(app.getHttpServer())
      .post(`/api/v1/cash/payments/${yapePaymentId}/void`)
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ reason: 'Intento de anular pago cerrado' })
      .expect(409);
    assert.match(
      (closedVoidRes.body as { error: { message: string } }).error.message,
      /cierre de caja ya cerrado/i,
    );

    // Direct PostgreSQL DELETE on payments, cash_movements, cash_closures MUST fail with P0001
    await assert.rejects(
      () => pg.query(`DELETE FROM payments WHERE id = $1`, [cashPaymentId]),
      (err: { code?: string }) => err.code === 'P0001',
    );
    await assert.rejects(
      () => pg.query(`DELETE FROM cash_closures WHERE id = $1`, [closure1Id]),
      (err: { code?: string }) => err.code === 'P0001',
    );
  });

  it('verifies all 8 real PostgreSQL reports with date and doctor filters, and completes doctor fee settlement', async () => {
    const today = todayLima();

    // 1. Ingresos por día: Net = 40 (CASH) + 40 (YAPE) + 30 (PLIN) + 40 (POS) = 150.00
    const r1 = await request(app.getHttpServer())
      .get(`/api/v1/cash/reports/daily-income?dateFrom=${today}&dateTo=${today}`)
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    assert.equal((r1.body as { summary: { netIncomePen: string } }).summary.netIncomePen, '150.00');
    assert.equal((r1.body as { summary: { refundedPen: string } }).summary.refundedPen, '20.00');

    // 2. Ingresos por método
    const r2 = await request(app.getHttpServer())
      .get(`/api/v1/cash/reports/income-by-method?dateFrom=${today}&dateTo=${today}`)
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    const byMethod = new Map(
      (r2.body as { items: Array<{ paymentMethodCode: string; netIncomePen: string }> }).items.map(
        (m) => [m.paymentMethodCode, m.netIncomePen],
      ),
    );
    assert.equal(byMethod.get('CASH'), '40.00');
    assert.equal(byMethod.get('YAPE'), '40.00');
    assert.equal(byMethod.get('PLIN'), '30.00');
    assert.equal(byMethod.get('CARD_POS'), '40.00');
    assert.equal(byMethod.get('BANK_TRANSFER'), '0.00');

    // 3. Producción por médico (filtered by doctorId): netProduced = 80.00, doctorFee = 40.00
    const r3 = await request(app.getHttpServer())
      .get(
        `/api/v1/cash/reports/doctor-production?dateFrom=${today}&dateTo=${today}&doctorId=${doctorId}`,
      )
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    const docProd = (
      r3.body as {
        items: Array<{ netProducedPen: string; doctorFeePen: string; unsettledFeePen: string }>;
      }
    ).items[0]!;
    assert.equal(docProd.netProducedPen, '80.00');
    assert.equal(docProd.doctorFeePen, '40.00');
    assert.equal(docProd.unsettledFeePen, '40.00');

    // 4. Servicios más utilizados
    const r4 = await request(app.getHttpServer())
      .get(`/api/v1/cash/reports/top-services?dateFrom=${today}&dateTo=${today}`)
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    const topServices = (r4.body as { items: Array<{ code: string; usageCount: number }> }).items;
    assert.equal(topServices[0]!.code, 'LAB-HEMO-80');
    assert.equal(topServices[0]!.usageCount, 2);

    // 5. Pagos pendientes: S/ 20.00 (appointment partial after refund) + S/ 80.00 (voided transfer) = 100.00
    const r5 = await request(app.getHttpServer())
      .get(`/api/v1/cash/reports/pending-payments?dateFrom=${today}&dateTo=${today}`)
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    assert.equal(
      (r5.body as { summary: { totalPendingPen: string } }).summary.totalPendingPen,
      '100.00',
    );

    // 6. Cierres de caja
    const r6 = await request(app.getHttpServer())
      .get(`/api/v1/cash/reports/cash-closures?dateFrom=${today}&dateTo=${today}`)
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    assert.equal((r6.body as { summary: { closureCount: number } }).summary.closureCount, 1);

    // 7. Diferencias de caja
    const r7 = await request(app.getHttpServer())
      .get(`/api/v1/cash/reports/cash-differences?dateFrom=${today}&dateTo=${today}`)
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    const diffSummary = r7.body as {
      summary: { totalShortagePen: string; netDifferencePen: string };
      items: Array<{ classification: string; differencePen: string }>;
    };
    assert.equal(diffSummary.summary.totalShortagePen, '5.00');
    assert.equal(diffSummary.summary.netDifferencePen, '-5.00');
    assert.equal(diffSummary.items[0]!.classification, 'FALTANTE');

    // 8. Honorarios por liquidar (antes de liquidar = S/ 40.00)
    const r8Before = await request(app.getHttpServer())
      .get(
        `/api/v1/cash/reports/unsettled-fees?dateFrom=${today}&dateTo=${today}&doctorId=${doctorId}`,
      )
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    assert.equal(
      (r8Before.body as { summary: { totalUnsettledFeesPen: string } }).summary
        .totalUnsettledFeesPen,
      '40.00',
    );

    // Liquidación de honorarios médicos (S/ 40.00 - S/ 3.20 retención = S/ 36.80 neto)
    const settleRes = await request(app.getHttpServer())
      .post('/api/v1/cash/settlements')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        doctorId,
        periodStart: today,
        periodEnd: today,
        retentionsPen: '3.20',
        notes: 'Liquidación semanal con retención 8%',
      })
      .expect(201);
    const settlement = settleRes.body as {
      id: string;
      status: string;
      grossProducedPen: string;
      grossFeePen: string;
      retentionsPen: string;
      netPayablePen: string;
    };
    assert.equal(settlement.status, 'DRAFT');
    assert.equal(settlement.grossProducedPen, '80.00');
    assert.equal(settlement.grossFeePen, '40.00');
    assert.equal(settlement.retentionsPen, '3.20');
    assert.equal(settlement.netPayablePen, '36.80');

    await request(app.getHttpServer())
      .patch(`/api/v1/cash/settlements/${settlement.id}/status`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ status: 'PAID', notes: 'Transferencia de honorarios ejecutada' })
      .expect(200);

    // Honorarios por liquidar ahora debe ser 0.00
    const r8After = await request(app.getHttpServer())
      .get(
        `/api/v1/cash/reports/unsettled-fees?dateFrom=${today}&dateTo=${today}&doctorId=${doctorId}`,
      )
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    assert.equal(
      (r8After.body as { summary: { totalUnsettledFeesPen: string } }).summary
        .totalUnsettledFeesPen,
      '0.00',
    );
  });
});
