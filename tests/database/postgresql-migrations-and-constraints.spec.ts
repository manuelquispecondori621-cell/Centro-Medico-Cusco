import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const ROOT = resolve(__dirname, '../..');
const INITIAL_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213001500_initial_clinical_schema/migration.sql',
);
const CUSTOM_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql',
);
const SECURITY_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213004000_security_session_csrf_recovery_and_audit_outcome/migration.sql',
);
const CLINICAL_MASTER_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213010000_patients_whatsapp_doctors_shortcode_breaks_and_holidays/migration.sql',
);
const MEDICAL_MODULE_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213020000_medical_consultation_soap_amendments_and_medication_snapshots/migration.sql',
);
const ANCILLARY_MODULE_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213030000_ancillary_types_reports_and_result_consultation_link/migration.sql',
);
const CASH_MODULE_MIGRATION = join(
  ROOT,
  'prisma/migrations/20261213040000_cash_obligations_combined_payments_refunds_and_immutability/migration.sql',
);

const EXPECTED_TABLES = [
  'system_metadata',
  // 1. Seguridad
  'users',
  'roles',
  'permissions',
  'user_roles',
  'role_permissions',
  'user_sessions',
  'audit_logs',
  'password_recovery_requests',
  // 2. Médicos
  'doctors',
  'specialties',
  'doctor_specialties',
  'doctor_schedules',
  'doctor_schedule_exceptions',
  'consulting_rooms',
  'clinic_holidays',
  // 3. Pacientes
  'patients',
  'patient_identifiers',
  'patient_allergies',
  'patient_medical_histories',
  'patient_contacts',
  // 4. Agenda
  'appointments',
  'appointment_status_history',
  'waiting_queue',
  'appointment_services',
  'appointment_reminders',
  // 5. Historia clínica
  'consultations',
  'consultation_notes',
  'vital_signs',
  'cie10_catalog',
  'consultation_diagnoses',
  'clinical_templates',
  // 6. Medicamentos
  'medications',
  'prescriptions',
  'prescription_items',
  'prescription_documents',
  // 7. Auxiliares
  'ancillary_orders',
  'ancillary_order_items',
  'ancillary_order_status_history',
  'ancillary_results',
  'documents',
  // 8. Caja
  'services_catalog',
  'payments',
  'payment_allocations',
  'payment_methods',
  'cash_registers',
  'cash_movements',
  'cash_closures',
  'doctor_settlements',
  // 9. Documentos
  'files',
  'file_versions',
  'document_relations',
];

async function expectPgErrorCode(fn: () => Promise<unknown>, expectedCode: string): Promise<void> {
  try {
    await fn();
    assert.fail(`Expected PostgreSQL error ${expectedCode}, but query succeeded`);
  } catch (error: unknown) {
    const pgError = error as { code?: string; message?: string };
    assert.equal(pgError.code, expectedCode, `Unexpected error: ${pgError.message ?? ''}`);
  }
}

describe('PostgreSQL Real Migrations, Relationships & Anti-Double-Booking Verification', () => {
  let db: PGlite;

  const ids = {
    adminUser: randomUUID(),
    doctorUser1: randomUUID(),
    doctorUser2: randomUUID(),
    doctor1: randomUUID(),
    doctor2: randomUUID(),
    specialty: randomUUID(),
    room1: randomUUID(),
    room2: randomUUID(),
    patient1: randomUUID(),
    patient2: randomUUID(),
    serviceConsult: randomUUID(),
    serviceLab: randomUUID(),
    paymentMethodCash: randomUUID(),
    cashRegister: randomUUID(),
    cashClosure1: randomUUID(),
  };

  before(async () => {
    db = new PGlite({
      extensions: { btree_gist },
    });

    await db.exec("SET TIME ZONE 'America/Lima';");
    await db.exec(readFileSync(INITIAL_MIGRATION, 'utf8'));
    await db.exec(readFileSync(CUSTOM_MIGRATION, 'utf8'));
    await db.exec(readFileSync(SECURITY_MIGRATION, 'utf8'));
    await db.exec(readFileSync(CLINICAL_MASTER_MIGRATION, 'utf8'));
    await db.exec(readFileSync(MEDICAL_MODULE_MIGRATION, 'utf8'));
    await db.exec(readFileSync(ANCILLARY_MODULE_MIGRATION, 'utf8'));
    await db.exec(readFileSync(CASH_MODULE_MIGRATION, 'utf8'));

    // Base synthetic test fixtures ONLY in ephemeral in-memory PostgreSQL test DB
    await db.query(
      `INSERT INTO users (id, username, email, password_hash, first_name, last_name, updated_at)
       VALUES
         ($1, 'test_admin', 'admin@test.local', 'hash', 'Admin', 'Test', NOW()),
         ($2, 'test_doc1', 'doc1@test.local', 'hash', 'Doc', 'Uno', NOW()),
         ($3, 'test_doc2', 'doc2@test.local', 'hash', 'Doc', 'Dos', NOW())`,
      [ids.adminUser, ids.doctorUser1, ids.doctorUser2],
    );

    await db.query(
      `INSERT INTO specialties (id, code, name, created_by_user_id, updated_at)
       VALUES ($1, 'TEST-SPEC', 'Especialidad Test', $2, NOW())`,
      [ids.specialty, ids.adminUser],
    );

    await db.query(
      `INSERT INTO consulting_rooms (id, code, name, created_by_user_id, updated_at)
       VALUES
         ($1, 'CONS-01', 'Consultorio 1', $3, NOW()),
         ($2, 'CONS-02', 'Consultorio 2', $3, NOW())`,
      [ids.room1, ids.room2, ids.adminUser],
    );

    await db.query(
      `INSERT INTO doctors (id, user_id, short_code, cmp_number, created_by_user_id, updated_at)
       VALUES
         ($1, $2, 'DOC-T01', 'TEST-CMP-001', $5, NOW()),
         ($3, $4, 'DOC-T02', 'TEST-CMP-002', $5, NOW())`,
      [ids.doctor1, ids.doctorUser1, ids.doctor2, ids.doctorUser2, ids.adminUser],
    );

    await db.query(
      `INSERT INTO patients (id, medical_record_number, first_name, last_name, birth_date, biological_sex, created_by_user_id, updated_at)
       VALUES
         ($1, 'HC-TEST-001', 'Paciente', 'Uno', '1990-05-10', 'FEMALE', $3, NOW()),
         ($2, 'HC-TEST-002', 'Paciente', 'Dos', '1988-08-20', 'MALE', $3, NOW())`,
      [ids.patient1, ids.patient2, ids.adminUser],
    );

    await db.query(
      `INSERT INTO services_catalog (id, code, name, service_type, specialty_id, base_price_pen, default_doctor_fee_pct, created_by_user_id, updated_at)
       VALUES
         ($1, 'SRV-CONS-01', 'Consulta Test', 'MEDICAL_CONSULTATION', $3, 120.00, 50.00, $4, NOW()),
         ($2, 'SRV-LAB-01', 'Examen Auxiliar Test', 'LABORATORY', NULL, 80.00, 0.00, $4, NOW())`,
      [ids.serviceConsult, ids.serviceLab, ids.specialty, ids.adminUser],
    );

    await db.query(
      `INSERT INTO payment_methods (id, code, name, is_cash_physical, created_by_user_id, updated_at)
       VALUES ($1, 'CASH', 'Efectivo', true, $2, NOW())`,
      [ids.paymentMethodCash, ids.adminUser],
    );

    await db.query(
      `INSERT INTO cash_registers (id, code, name, created_by_user_id, updated_at)
       VALUES ($1, 'CAJA-01', 'Caja Test', $2, NOW())`,
      [ids.cashRegister, ids.adminUser],
    );

    await db.query(
      `INSERT INTO cash_closures (id, closure_number, cash_register_id, opened_by_user_id, status, opening_balance_pen, updated_at)
       VALUES ($1, 'CL-001', $2, $3, 'OPEN', 200.00, NOW())`,
      [ids.cashClosure1, ids.cashRegister, ids.adminUser],
    );
  });

  after(async () => {
    await db.close();
  });

  it('creates all 52 expected tables in PostgreSQL public schema', async () => {
    const result = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const actualTables = new Set(result.rows.map((r) => r.table_name));

    for (const expectedTable of EXPECTED_TABLES) {
      assert.equal(actualTables.has(expectedTable), true, `Missing table: ${expectedTable}`);
    }
    assert.equal(actualTables.size, EXPECTED_TABLES.length);
  });

  it('prevents overlapping doctor appointments, allows adjacent slots, and releases cancelled slots', async () => {
    const appt1 = randomUUID();
    const apptOverlap = randomUUID();
    const apptAdjacent = randomUUID();
    const apptRebook = randomUUID();

    // 09:00 - 09:20 America/Lima
    await db.query(
      `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, consulting_room_id, starts_at, ends_at, created_by_user_id, updated_at)
       VALUES ($1, 'APT-001', $2, $3, $4, $5, '2026-12-15 09:00:00-05', '2026-12-15 09:20:00-05', $6, NOW())`,
      [appt1, ids.patient1, ids.doctor1, ids.specialty, ids.room1, ids.adminUser],
    );

    // 09:10 - 09:30 overlaps with 09:00 - 09:20 -> MUST FAIL with 23P01 (exclusion_violation)
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, consulting_room_id, starts_at, ends_at, created_by_user_id, updated_at)
           VALUES ($1, 'APT-002', $2, $3, $4, $5, '2026-12-15 09:10:00-05', '2026-12-15 09:30:00-05', $6, NOW())`,
          [apptOverlap, ids.patient2, ids.doctor1, ids.specialty, ids.room2, ids.adminUser],
        ),
      '23P01',
    );

    // 09:20 - 09:40 adjacent half-open '[)' -> MUST SUCCEED
    await db.query(
      `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, consulting_room_id, starts_at, ends_at, created_by_user_id, updated_at)
       VALUES ($1, 'APT-003', $2, $3, $4, $5, '2026-12-15 09:20:00-05', '2026-12-15 09:40:00-05', $6, NOW())`,
      [apptAdjacent, ids.patient2, ids.doctor1, ids.specialty, ids.room1, ids.adminUser],
    );

    // Another doctor booking the SAME room during 09:25 - 09:45 -> MUST FAIL with 23P01 (room exclusion)
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, consulting_room_id, starts_at, ends_at, created_by_user_id, updated_at)
           VALUES ($1, 'APT-ROOM-CONFLICT', $2, $3, $4, $5, '2026-12-15 09:25:00-05', '2026-12-15 09:45:00-05', $6, NOW())`,
          [randomUUID(), ids.patient1, ids.doctor2, ids.specialty, ids.room1, ids.adminUser],
        ),
      '23P01',
    );

    // Cancel appt1 -> frees 09:00 - 09:20 slot
    await db.query(
      `UPDATE appointments SET status = 'CANCELLED', cancelled_at = NOW(), cancelled_by_user_id = $2, updated_at = NOW() WHERE id = $1`,
      [appt1, ids.adminUser],
    );

    // Rebooking 09:00 - 09:20 -> MUST SUCCEED
    await db.query(
      `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, consulting_room_id, starts_at, ends_at, created_by_user_id, updated_at)
       VALUES ($1, 'APT-004', $2, $3, $4, $5, '2026-12-15 09:00:00-05', '2026-12-15 09:20:00-05', $6, NOW())`,
      [apptRebook, ids.patient2, ids.doctor1, ids.specialty, ids.room1, ids.adminUser],
    );
  });

  it('enforces schedule exception triggers bidirectionally', async () => {
    const exceptionId = randomUUID();

    // Blocking exception over existing active 09:20-09:40 appointment -> MUST FAIL with P0001
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO doctor_schedule_exceptions (id, doctor_id, exception_type, starts_at, ends_at, reason, created_by_user_id, updated_at)
           VALUES ($1, $2, 'BLOCKED', '2026-12-15 09:15:00-05', '2026-12-15 09:50:00-05', 'Conflicto test', $3, NOW())`,
          [randomUUID(), ids.doctor1, ids.adminUser],
        ),
      'P0001',
    );

    // Create valid blocking exception on free 11:00 - 12:00 window
    await db.query(
      `INSERT INTO doctor_schedule_exceptions (id, doctor_id, exception_type, starts_at, ends_at, reason, created_by_user_id, updated_at)
       VALUES ($1, $2, 'VACATION', '2026-12-15 11:00:00-05', '2026-12-15 12:00:00-05', 'Permiso', $3, NOW())`,
      [exceptionId, ids.doctor1, ids.adminUser],
    );

    // Booking appointment inside 11:00 - 12:00 blocked window -> MUST FAIL with P0001
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, starts_at, ends_at, created_by_user_id, updated_at)
           VALUES ($1, 'APT-EXC-FAIL', $2, $3, $4, '2026-12-15 11:15:00-05', '2026-12-15 11:35:00-05', $5, NOW())`,
          [randomUUID(), ids.patient1, ids.doctor1, ids.specialty, ids.adminUser],
        ),
      'P0001',
    );
  });

  it('enforces end-to-end clinical, document Exclusive Arc, and financial PEN integrity constraints', async () => {
    const apptId = randomUUID();
    const apptServiceId = randomUUID();
    const consultId = randomUUID();
    const orderId = randomUUID();
    const orderItemId = randomUUID();
    const resultId = randomUUID();
    const fileId = randomUUID();
    const docId = randomUUID();
    const paymentId = randomUUID();
    const settlementId = randomUUID();

    await db.query(
      `INSERT INTO appointments (id, appointment_code, patient_id, doctor_id, specialty_id, starts_at, ends_at, created_by_user_id, updated_at)
       VALUES ($1, 'APT-E2E', $2, $3, $4, '2026-12-16 10:00:00-05', '2026-12-16 10:30:00-05', $5, NOW())`,
      [apptId, ids.patient1, ids.doctor2, ids.specialty, ids.adminUser],
    );

    await db.query(
      `INSERT INTO appointment_services (id, appointment_id, service_id, quantity, unit_price_pen, discount_pen, subtotal_pen, created_by_user_id, updated_at)
       VALUES ($1, $2, $3, 1, 120.00, 0.00, 120.00, $4, NOW())`,
      [apptServiceId, apptId, ids.serviceConsult, ids.adminUser],
    );

    await db.query(
      `INSERT INTO consultations (id, consultation_code, appointment_id, patient_id, doctor_id, specialty_id, chief_complaint, created_by_user_id, updated_at)
       VALUES ($1, 'CON-E2E', $2, $3, $4, $5, 'Control ambulatorio', $6, NOW())`,
      [consultId, apptId, ids.patient1, ids.doctor2, ids.specialty, ids.adminUser],
    );

    await db.query(
      `INSERT INTO ancillary_orders (id, order_number, patient_id, consultation_id, ordered_by_doctor_id, category, created_by_user_id, updated_at)
       VALUES ($1, 'ORD-E2E', $2, $3, $4, 'LABORATORY', $5, NOW())`,
      [orderId, ids.patient1, consultId, ids.doctor2, ids.adminUser],
    );

    await db.query(
      `INSERT INTO ancillary_order_items (id, ancillary_order_id, service_id, quantity, updated_at)
       VALUES ($1, $2, $3, 1, NOW())`,
      [orderItemId, orderId, ids.serviceLab],
    );

    await db.query(
      `INSERT INTO ancillary_results (id, result_code, ancillary_order_id, ancillary_order_item_id, patient_id, performed_by_user_id, created_by_user_id, updated_at)
       VALUES ($1, 'RES-E2E', $2, $3, $4, $5, $5, NOW())`,
      [resultId, orderId, orderItemId, ids.patient1, ids.adminUser],
    );

    await db.query(
      `INSERT INTO files (id, storage_bucket, current_object_key, original_filename, mime_type, size_bytes, checksum_sha256, uploaded_by_user_id, updated_at)
       VALUES ($1, 'clinica-documents-private', 'results/res-e2e.pdf', 'res-e2e.pdf', 'application/pdf', 4096, $2, $3, NOW())`,
      [fileId, 'a'.repeat(64), ids.adminUser],
    );

    await db.query(
      `INSERT INTO documents (id, document_code, patient_id, file_id, document_type, title, issued_by_user_id, created_by_user_id, updated_at)
       VALUES ($1, 'DOC-E2E', $2, $3, 'ANCILLARY_RESULT_REPORT', 'Informe Auxiliar', $4, $4, NOW())`,
      [docId, ids.patient1, fileId, ids.adminUser],
    );

    // Valid Exclusive Arc link (exactly 1 target matching target_type)
    await db.query(
      `INSERT INTO document_relations (id, document_id, target_type, ancillary_result_id, created_by_user_id)
       VALUES ($1, $2, 'ANCILLARY_RESULT', $3, $4)`,
      [randomUUID(), docId, resultId, ids.adminUser],
    );

    // Invalid Exclusive Arc link (2 targets set simultaneously) -> MUST FAIL with 23514 (check_violation)
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO document_relations (id, document_id, target_type, patient_id, consultation_id, created_by_user_id)
           VALUES ($1, $2, 'CONSULTATION', $3, $4, $5)`,
          [randomUUID(), docId, ids.patient1, consultId, ids.adminUser],
        ),
      '23514',
    );

    // Opening a second concurrent OPEN cash closure on the same register -> MUST FAIL with 23505 (unique_violation)
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO cash_closures (id, closure_number, cash_register_id, opened_by_user_id, status, opening_balance_pen, updated_at)
           VALUES ($1, 'CL-DUP', $2, $3, 'OPEN', 100.00, NOW())`,
          [randomUUID(), ids.cashRegister, ids.adminUser],
        ),
      '23505',
    );

    // Negative PEN payment -> MUST FAIL with 23514
    await expectPgErrorCode(
      () =>
        db.query(
          `INSERT INTO payments (id, payment_number, patient_id, cash_register_id, cash_closure_id, payment_method_id, subtotal_pen, total_amount_pen, cashier_user_id, updated_at)
           VALUES ($1, 'PAY-NEG', $2, $3, $4, $5, -10.00, -10.00, $6, NOW())`,
          [
            randomUUID(),
            ids.patient1,
            ids.cashRegister,
            ids.cashClosure1,
            ids.paymentMethodCash,
            ids.adminUser,
          ],
        ),
      '23514',
    );

    // Valid PEN payment, allocation & doctor settlement
    await db.query(
      `INSERT INTO payments (id, payment_number, patient_id, cash_register_id, cash_closure_id, payment_method_id, subtotal_pen, total_amount_pen, cashier_user_id, updated_at)
       VALUES ($1, 'PAY-001', $2, $3, $4, $5, 200.00, 200.00, $6, NOW())`,
      [
        paymentId,
        ids.patient1,
        ids.cashRegister,
        ids.cashClosure1,
        ids.paymentMethodCash,
        ids.adminUser,
      ],
    );

    await db.query(
      `INSERT INTO doctor_settlements (id, settlement_number, doctor_id, period_start, period_end, gross_produced_pen, gross_fee_pen, net_payable_pen, created_by_user_id, updated_at)
       VALUES ($1, 'SET-001', $2, '2026-12-01', '2026-12-31', 120.00, 60.00, 60.00, $3, NOW())`,
      [settlementId, ids.doctor2, ids.adminUser],
    );

    await db.query(
      `INSERT INTO payment_allocations (id, payment_id, service_id, appointment_service_id, performing_doctor_id, doctor_settlement_id, quantity, allocated_amount_pen, doctor_fee_amount_pen)
       VALUES ($1, $2, $3, $4, $5, $6, 1, 120.00, 60.00)`,
      [randomUUID(), paymentId, ids.serviceConsult, apptServiceId, ids.doctor2, settlementId],
    );
  });

  it('verifies prisma/seed.ts does not invent CIE-10, medications, patients, or doctors', () => {
    const seedSource = readFileSync(join(ROOT, 'prisma/seed.ts'), 'utf8');
    assert.doesNotMatch(seedSource, /prisma\.cie10Catalog\.(create|upsert)/);
    assert.doesNotMatch(seedSource, /prisma\.medication\.(create|upsert)/);
    assert.doesNotMatch(seedSource, /prisma\.patient\.(create|upsert)/);
    assert.doesNotMatch(seedSource, /prisma\.doctor\.(create|upsert)/);
    assert.doesNotMatch(seedSource, /prisma\.appointment\.(create|upsert)/);
    assert.doesNotMatch(seedSource, /prisma\.consultation\.(create|upsert)/);
  });
});
