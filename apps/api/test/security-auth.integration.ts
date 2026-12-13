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
import { AuditOutcome, PrismaClient } from '@prisma/client';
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
  rawSetCookies: string[];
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

  return { cookieHeader, csrfToken, rawSetCookies };
}

describe('Real PostgreSQL Backend Security, Auth, RBAC, Resource Policies & Audit (Integration)', () => {
  let pg: PGlite;
  let socketServer: PGLiteSocketServer;
  let prisma: PrismaClient;
  let app: INestApplication;

  const adminInitialPass = 'AdminInitial!2026';
  const adminNewPass = 'AdminRotated!2026';
  const recepcionTempPass = 'RecepcionTemp!2026';
  const recepcionNewPass = 'RecepcionReal!2026';
  const medicoTempPass = 'MedicoTemp!2026';
  const medicoNewPass = 'MedicoReal!2026';
  const medicoRecoveredPass = 'MedicoRecovered!2026';

  let adminJar: SessionJar;
  let recepcionJar: SessionJar;
  let medicoJar: SessionJar;
  let recepcionUserId: string;
  let medicoUserId: string;
  let inactiveUserId: string;

  async function loginAs(username: string, password: string): Promise<SessionJar> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password, workstationName: 'TEST-LAN-PC' })
      .expect(200);

    const { cookieHeader, csrfToken, rawSetCookies } = extractCookiesAndCsrf(res);
    assert.ok(
      rawSetCookies.some((c) => c.startsWith('clinica_sid=') && c.includes('HttpOnly')),
      'clinica_sid cookie must be HttpOnly',
    );
    assert.equal((res.body as Record<string, unknown>)['token'], undefined);
    assert.equal((res.body as Record<string, unknown>)['accessToken'], undefined);
    assert.ok(csrfToken.length >= 16);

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
    process.env['THROTTLE_LIMIT'] = '500';
    process.env['AUTH_THROTTLE_LIMIT'] = '100';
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
  });

  after(async () => {
    if (app) await app.close();
    if (socketServer) await socketServer.stop();
    if (pg) await pg.close();
  });

  it('1. Login correcto, cookie HttpOnly, CSRF obligatorio, cambio de contraseña y Swagger OpenAPI', async () => {
    // Swagger OpenAPI JSON available
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    assert.ok(swaggerRes.body.paths['/api/v1/auth/login']);

    // Login as seeded ADMIN (mustChangePassword = true)
    adminJar = await loginAs('admin', adminInitialPass);

    // Regular route blocked while mustChangePassword = true
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .expect(403);

    // Mutating route WITHOUT x-csrf-token -> 403 INVALID_CSRF_TOKEN
    const csrfFail = await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', adminJar.cookieHeader)
      .send({ currentPassword: adminInitialPass, newPassword: adminNewPass })
      .expect(403);
    assert.equal(csrfFail.body.error.code, 'INVALID_CSRF_TOKEN');

    // Change password WITH valid CSRF token -> 200 OK
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ currentPassword: adminInitialPass, newPassword: adminNewPass })
      .expect(200);

    // /auth/me resolves roles & permissions directly from PostgreSQL
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);
    assert.deepEqual(meRes.body.user.roles, ['ADMIN']);
    assert.equal(meRes.body.user.mustChangePassword, false);
    assert.ok(meRes.body.user.permissions.includes('users.manage'));
    assert.ok(meRes.body.user.permissions.includes('audit.read'));

    // Create RECEPCION, MEDICO, and INACTIVE test users using real API
    const recRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'recepcion.uno',
        email: 'recepcion1@clinica.local',
        temporaryPassword: recepcionTempPass,
        firstName: 'Lucia',
        lastName: 'Vargas',
        roleCodes: ['RECEPCION'],
      })
      .expect(201);
    recepcionUserId = recRes.body.id;

    const medRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'medico.uno',
        email: 'medico1@clinica.local',
        temporaryPassword: medicoTempPass,
        firstName: 'Carlos',
        lastName: 'Mendoza',
        roleCodes: ['MEDICO'],
      })
      .expect(201);
    medicoUserId = medRes.body.id;

    const inactRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        username: 'auxiliar.inactivo',
        email: 'inactivo@clinica.local',
        temporaryPassword: 'AuxiliarPass!2026',
        firstName: 'Rosa',
        lastName: 'Paredes',
        roleCodes: ['AUXILIAR'],
      })
      .expect(201);
    inactiveUserId = inactRes.body.id;

    // Activate RECEPCION & MEDICO by completing their first password change
    recepcionJar = await loginAs('recepcion.uno', recepcionTempPass);
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({ currentPassword: recepcionTempPass, newPassword: recepcionNewPass })
      .expect(200);

    medicoJar = await loginAs('medico.uno', medicoTempPass);
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .send({ currentPassword: medicoTempPass, newPassword: medicoNewPass })
      .expect(200);
  });

  it('2. Login incorrecto rechaza con 401 e incrementa failed_login_attempts en PostgreSQL', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'medico.uno', password: 'WrongPassword!999' })
      .expect(401);

    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');

    const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: medicoUserId } });
    assert.equal(dbUser.failedLoginAttempts, 1);
  });

  it('3. Sesión expirada en PostgreSQL devuelve 401 SESSION_EXPIRED y queda auditada', async () => {
    const tempJar = await loginAs('recepcion.uno', recepcionNewPass);

    await prisma.userSession.update({
      where: { id: tempJar.sessionId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', tempJar.cookieHeader)
      .expect(401);

    assert.equal(expiredRes.body.error.code, 'SESSION_EXPIRED');
  });

  it('4. Usuario inactivo es rechazado al iniciar sesión y sus sesiones activas son revocadas', async () => {
    // Deactivate inactiveUserId via real ADMIN endpoint
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${inactiveUserId}/status`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ status: 'INACTIVE', reason: 'Baja administrativa' })
      .expect(200);

    const loginInactive = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'auxiliar.inactivo', password: 'AuxiliarPass!2026' })
      .expect(403);

    assert.equal(loginInactive.body.error.code, 'USER_INACTIVE');
  });

  it('5. Permiso insuficiente bloquea a RECEPCION/MEDICO en rutas administrativas y registra auditoría DENIED', async () => {
    const createDenied = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Cookie', recepcionJar.cookieHeader)
      .set('x-csrf-token', recepcionJar.csrfToken)
      .send({
        username: 'intruso.test',
        email: 'intruso@clinica.local',
        temporaryPassword: 'IntrusoPass!2026',
        firstName: 'No',
        lastName: 'Permitido',
      })
      .expect(403);

    assert.equal(createDenied.body.error.code, 'INSUFFICIENT_PERMISSIONS');

    const auditDenied = await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Cookie', medicoJar.cookieHeader)
      .expect(403);

    assert.equal(auditDenied.body.error.code, 'INSUFFICIENT_PERMISSIONS');
  });

  it('6. Autorización por recurso impide acceso cruzado a perfiles/sesiones ajenas y auto-bloqueo de ADMIN', async () => {
    // MEDICO CAN read own user profile resource
    const selfProfile = await request(app.getHttpServer())
      .get(`/api/v1/users/${medicoUserId}`)
      .set('Cookie', medicoJar.cookieHeader)
      .expect(200);
    assert.equal(selfProfile.body.username, 'medico.uno');

    // MEDICO CANNOT read another user's profile resource
    const otherProfile = await request(app.getHttpServer())
      .get(`/api/v1/users/${recepcionUserId}`)
      .set('Cookie', medicoJar.cookieHeader)
      .expect(403);
    assert.equal(otherProfile.body.error.code, 'RESOURCE_ACCESS_DENIED');

    // MEDICO CANNOT revoke RECEPCION's active session resource
    const otherSessionRevoke = await request(app.getHttpServer())
      .delete(`/api/v1/auth/sessions/${recepcionJar.sessionId}`)
      .set('Cookie', medicoJar.cookieHeader)
      .set('x-csrf-token', medicoJar.csrfToken)
      .expect(403);
    assert.equal(otherSessionRevoke.body.error.code, 'RESOURCE_ACCESS_DENIED');

    // ADMIN CANNOT deactivate their own active account resource
    const selfDeactivate = await request(app.getHttpServer())
      .patch(`/api/v1/users/${adminJar.userId}/status`)
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({ status: 'INACTIVE', reason: 'Intento auto-bloqueo' })
      .expect(403);
    assert.equal(selfDeactivate.body.error.code, 'SELF_RESOURCE_MUTATION_FORBIDDEN');
  });

  it('7. Recuperación local administrada, cierre de sesión y auditoría sin exposición de secretos', async () => {
    // Step A: User submits local recovery request
    await request(app.getHttpServer())
      .post('/api/v1/auth/recovery/request')
      .send({
        username: 'medico.uno',
        reason: 'Olvido de clave en consultorio',
        workstationName: 'CONS-01',
      })
      .expect(202);

    // Step B: ADMIN issues one-time recovery code (revokes medico's active session)
    const issueRes = await request(app.getHttpServer())
      .post('/api/v1/auth/recovery/admin-issue')
      .set('Cookie', adminJar.cookieHeader)
      .set('x-csrf-token', adminJar.csrfToken)
      .send({
        userId: medicoUserId,
        reason: 'Verificación presencial con DNI',
        expiresInMinutes: 15,
      })
      .expect(201);

    const oneTimeCode = issueRes.body.oneTimeRecoveryCode as string;
    assert.ok(oneTimeCode.length >= 20);

    // Previous medico session is now revoked -> 401
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', medicoJar.cookieHeader)
      .expect(401);

    // Step C: User completes recovery with one-time code
    await request(app.getHttpServer())
      .post('/api/v1/auth/recovery/complete')
      .send({
        username: 'medico.uno',
        recoveryCode: oneTimeCode,
        newPassword: medicoRecoveredPass,
      })
      .expect(200);

    // Reusing the same one-time code fails -> 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/recovery/complete')
      .send({
        username: 'medico.uno',
        recoveryCode: oneTimeCode,
        newPassword: 'AnotherPassword!2026',
      })
      .expect(401);

    // Medico logs in with recovered password and logs out cleanly
    const recoveredJar = await loginAs('medico.uno', medicoRecoveredPass);
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', recoveredJar.cookieHeader)
      .set('x-csrf-token', recoveredJar.csrfToken)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', recoveredJar.cookieHeader)
      .expect(401);

    // Verify audit_logs via API and directly in PostgreSQL
    const auditApiRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?page=1&pageSize=100')
      .set('Cookie', adminJar.cookieHeader)
      .expect(200);

    const actions = new Set<string>(
      (auditApiRes.body.items as Array<{ action: string }>).map((a) => a.action),
    );
    const outcomes = new Set<string>(
      (auditApiRes.body.items as Array<{ outcome: string }>).map((a) => a.outcome),
    );

    for (const expectedAction of [
      'AUTH_LOGIN_SUCCESS',
      'AUTH_LOGIN_FAILED',
      'AUTH_SESSION_EXPIRED',
      'AUTH_LOGIN_INACTIVE',
      'AUTH_CSRF_DENIED',
      'AUTH_PASSWORD_CHANGED',
      'USER_CREATED',
      'USER_STATUS_CHANGED',
      'AUTHORIZATION_PERMISSION_DENIED',
      'RESOURCE_ACCESS_DENIED',
      'AUTH_RECOVERY_ISSUED',
      'AUTH_RECOVERY_COMPLETED',
      'AUTH_LOGOUT',
    ]) {
      assert.ok(actions.has(expectedAction), `Missing expected audit action: ${expectedAction}`);
    }

    assert.ok(outcomes.has(AuditOutcome.SUCCESS));
    assert.ok(outcomes.has(AuditOutcome.DENIED));
    assert.ok(outcomes.has(AuditOutcome.FAILURE));

    // Verify ZERO secrets/passwords/tokens appear anywhere in audit_logs JSON
    const serializedAudit = JSON.stringify(auditApiRes.body.items);
    for (const secret of [
      adminInitialPass,
      adminNewPass,
      recepcionNewPass,
      medicoNewPass,
      medicoRecoveredPass,
      'WrongPassword!999',
      oneTimeCode,
      adminJar.csrfToken,
      '$argon2id$',
    ]) {
      assert.equal(
        serializedAudit.includes(secret),
        false,
        `Audit log leaked sensitive value: ${secret.slice(0, 6)}...`,
      );
    }

    // Verify rate limiting (@nestjs/throttler) returns 429 on repeated recovery/request attempts
    let hitRateLimit = false;
    for (let i = 0; i < 6; i += 1) {
      const rateRes = await request(app.getHttpServer())
        .post('/api/v1/auth/recovery/request')
        .send({ username: 'medico.uno', reason: 'Prueba de rate limiting' });
      if (rateRes.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    assert.equal(hitRateLimit, true, 'Expected 429 Too Many Requests from rate limiter');
  });
});
