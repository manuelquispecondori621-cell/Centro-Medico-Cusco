-- ============================================================================
-- Migración SQL Personalizada de PostgreSQL
-- Restricciones avanzadas de Agenda (anti-doble reserva y concurrencia),
-- índices únicos parciales, arco exclusivo de documentos y CHECKs de dominio.
-- ============================================================================

-- 1. Extensión requerida para restricciones de exclusión GiST sobre UUID + tstzrange
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ============================================================================
-- 2. AGENDA: RESTRICCIONES DE EXCLUSIÓN ANTI-DOBLE RESERVA Y CONCURRENCIA
-- ============================================================================

-- Integridad temporal básica en citas
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_time_range_chk"
  CHECK ("ends_at" > "starts_at");

-- Impide doble reserva simultánea del mismo médico en rangos horarios superpuestos.
-- El rango semiabierto '[)' permite citas contiguas (ej. 09:00-09:20 y 09:20-09:40),
-- mientras bloquea atómicamente cualquier solapamiento bajo transacciones concurrentes.
-- Las citas CANCELLED, NO_SHOW, RESCHEDULED o con eliminación lógica liberan el horario.
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlapping_doctor_slot_excl"
  EXCLUDE USING gist (
    "doctor_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE (
    "deleted_at" IS NULL
    AND "status" NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED')
  );

-- Impide doble asignación simultánea del mismo consultorio físico en rangos superpuestos.
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlapping_room_slot_excl"
  EXCLUDE USING gist (
    "consulting_room_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE (
    "consulting_room_id" IS NOT NULL
    AND "deleted_at" IS NULL
    AND "status" NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED')
  );

-- Función de validación transaccional con bloqueo consultivo por médico:
-- Impide agendar o reprogramar una cita sobre una excepción bloqueante activa
-- (BLOCKED, VACATION, MEDICAL_LEAVE), serializando concurrencia por doctor_id.
CREATE OR REPLACE FUNCTION "fn_validate_appointment_schedule_exceptions"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."deleted_at" IS NOT NULL
     OR NEW."status" IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED') THEN
    RETURN NEW;
  END IF;

  -- Serializa verificaciones concurrentes de agenda y excepciones para el mismo médico
  PERFORM pg_advisory_xact_lock(hashtext(NEW."doctor_id"::text));

  IF EXISTS (
    SELECT 1
    FROM "doctor_schedule_exceptions" e
    WHERE e."doctor_id" = NEW."doctor_id"
      AND e."is_active" = true
      AND e."exception_type" IN ('BLOCKED', 'VACATION', 'MEDICAL_LEAVE')
      AND tstzrange(e."starts_at", e."ends_at", '[)') && tstzrange(NEW."starts_at", NEW."ends_at", '[)')
  ) THEN
    RAISE EXCEPTION 'El médico tiene una excepción de agenda bloqueante activa en el rango horario solicitado'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_appointments_check_schedule_exceptions"
  BEFORE INSERT OR UPDATE OF "doctor_id", "starts_at", "ends_at", "status", "deleted_at"
  ON "appointments"
  FOR EACH ROW
  EXECUTE FUNCTION "fn_validate_appointment_schedule_exceptions"();

-- Función complementaria sobre excepciones de horario:
-- Impide crear o activar una excepción bloqueante si ya existen citas activas solapadas,
-- evitando inconsistencias concurrentes entre admisión y gestión de horarios.
CREATE OR REPLACE FUNCTION "fn_validate_exception_existing_appointments"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."is_active" = false
     OR NEW."exception_type" NOT IN ('BLOCKED', 'VACATION', 'MEDICAL_LEAVE') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW."doctor_id"::text));

  IF EXISTS (
    SELECT 1
    FROM "appointments" a
    WHERE a."doctor_id" = NEW."doctor_id"
      AND a."deleted_at" IS NULL
      AND a."status" NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED')
      AND tstzrange(a."starts_at", a."ends_at", '[)') && tstzrange(NEW."starts_at", NEW."ends_at", '[)')
  ) THEN
    RAISE EXCEPTION 'Existen citas activas en el rango horario; reprograme o cancele antes de bloquear la agenda'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_schedule_exceptions_check_appointments"
  BEFORE INSERT OR UPDATE OF "doctor_id", "starts_at", "ends_at", "exception_type", "is_active"
  ON "doctor_schedule_exceptions"
  FOR EACH ROW
  EXECUTE FUNCTION "fn_validate_exception_existing_appointments"();

-- ============================================================================
-- 3. ÍNDICES ÚNICOS PARCIALES E INTEGRIDAD DE ARCO EXCLUSIVO
-- ============================================================================

-- Solo puede existir una sesión/cierre OPEN simultánea por cada caja registradora física
CREATE UNIQUE INDEX "cash_closures_one_open_per_register_idx"
  ON "cash_closures" ("cash_register_id")
  WHERE ("status" = 'OPEN');

-- Solo puede existir un identificador principal activo por paciente
CREATE UNIQUE INDEX "patient_identifiers_one_primary_per_patient_idx"
  ON "patient_identifiers" ("patient_id")
  WHERE ("is_primary" = true AND "deleted_at" IS NULL);

-- Arco exclusivo en document_relations: exactamente una clave foránea destino no nula
-- y consistente con target_type, garantizando integridad referencial fuerte.
ALTER TABLE "document_relations"
  ADD CONSTRAINT "document_relations_exclusive_target_chk"
  CHECK (
    num_nonnulls(
      "patient_id",
      "appointment_id",
      "consultation_id",
      "prescription_id",
      "ancillary_order_id",
      "ancillary_result_id",
      "payment_id"
    ) = 1
    AND (
      ("target_type" = 'PATIENT' AND "patient_id" IS NOT NULL) OR
      ("target_type" = 'APPOINTMENT' AND "appointment_id" IS NOT NULL) OR
      ("target_type" = 'CONSULTATION' AND "consultation_id" IS NOT NULL) OR
      ("target_type" = 'PRESCRIPTION' AND "prescription_id" IS NOT NULL) OR
      ("target_type" = 'ANCILLARY_ORDER' AND "ancillary_order_id" IS NOT NULL) OR
      ("target_type" = 'ANCILLARY_RESULT' AND "ancillary_result_id" IS NOT NULL) OR
      ("target_type" = 'PAYMENT' AND "payment_id" IS NOT NULL)
    )
  );

-- ============================================================================
-- 4. RESTRICCIONES CHECK DE DOMINIO, HORARIOS Y MONEDA PEN
-- ============================================================================

ALTER TABLE "doctor_schedules"
  ADD CONSTRAINT "doctor_schedules_day_of_week_chk" CHECK ("day_of_week" BETWEEN 1 AND 7),
  ADD CONSTRAINT "doctor_schedules_time_range_chk" CHECK ("end_time" > "start_time"),
  ADD CONSTRAINT "doctor_schedules_slot_duration_chk" CHECK ("slot_duration_min" BETWEEN 5 AND 240),
  ADD CONSTRAINT "doctor_schedules_validity_range_chk" CHECK ("valid_to" IS NULL OR "valid_to" >= "valid_from");

ALTER TABLE "doctor_schedule_exceptions"
  ADD CONSTRAINT "doctor_schedule_exceptions_time_range_chk" CHECK ("ends_at" > "starts_at");

ALTER TABLE "vital_signs"
  ADD CONSTRAINT "vital_signs_pain_scale_chk" CHECK ("pain_scale_score" IS NULL OR "pain_scale_score" BETWEEN 0 AND 10);

ALTER TABLE "prescription_items"
  ADD CONSTRAINT "prescription_items_quantity_chk" CHECK ("total_quantity" > 0);

ALTER TABLE "appointment_services"
  ADD CONSTRAINT "appointment_services_quantity_chk" CHECK ("quantity" > 0),
  ADD CONSTRAINT "appointment_services_amounts_chk" CHECK ("unit_price_pen" >= 0 AND "discount_pen" >= 0 AND "subtotal_pen" >= 0),
  ADD CONSTRAINT "appointment_services_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "ancillary_order_items"
  ADD CONSTRAINT "ancillary_order_items_quantity_chk" CHECK ("quantity" > 0);

ALTER TABLE "services_catalog"
  ADD CONSTRAINT "services_catalog_price_chk" CHECK ("base_price_pen" >= 0),
  ADD CONSTRAINT "services_catalog_fee_pct_chk" CHECK ("default_doctor_fee_pct" >= 0 AND "default_doctor_fee_pct" <= 100),
  ADD CONSTRAINT "services_catalog_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "cash_closures"
  ADD CONSTRAINT "cash_closures_amounts_chk" CHECK ("opening_balance_pen" >= 0 AND "expected_cash_pen" >= 0 AND "total_non_cash_pen" >= 0 AND ("counted_cash_pen" IS NULL OR "counted_cash_pen" >= 0)),
  ADD CONSTRAINT "cash_closures_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amounts_chk" CHECK ("subtotal_pen" >= 0 AND "discount_pen" >= 0 AND "tax_pen" >= 0 AND "total_amount_pen" >= 0),
  ADD CONSTRAINT "payments_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "payment_allocations_quantity_chk" CHECK ("quantity" > 0),
  ADD CONSTRAINT "payment_allocations_amounts_chk" CHECK ("allocated_amount_pen" >= 0 AND "doctor_fee_amount_pen" >= 0 AND "doctor_fee_amount_pen" <= "allocated_amount_pen"),
  ADD CONSTRAINT "payment_allocations_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "cash_movements"
  ADD CONSTRAINT "cash_movements_amount_chk" CHECK ("amount_pen" >= 0),
  ADD CONSTRAINT "cash_movements_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "doctor_settlements"
  ADD CONSTRAINT "doctor_settlements_period_chk" CHECK ("period_end" >= "period_start"),
  ADD CONSTRAINT "doctor_settlements_amounts_chk" CHECK ("gross_produced_pen" >= 0 AND "gross_fee_pen" >= 0 AND "retentions_pen" >= 0 AND "net_payable_pen" >= 0),
  ADD CONSTRAINT "doctor_settlements_currency_pen_chk" CHECK ("currency" = 'PEN');

ALTER TABLE "files"
  ADD CONSTRAINT "files_size_version_chk" CHECK ("size_bytes" >= 0 AND "current_version_number" >= 1);

ALTER TABLE "file_versions"
  ADD CONSTRAINT "file_versions_size_version_chk" CHECK ("size_bytes" >= 0 AND "version_number" >= 1);
