-- ============================================================================
-- Migración 6: Tipos explícitos de órdenes auxiliares (LABORATORIO, ECOGRAFIA,
-- RADIOGRAFIA, OTROS), informes/observaciones, vínculo directo de resultados a
-- atención (consultation_id) y trazabilidad de autorización clínica.
-- ============================================================================

ALTER TABLE "ancillary_orders"
  ADD COLUMN "ancillary_type" VARCHAR(30) NOT NULL DEFAULT 'LABORATORIO',
  ADD COLUMN "requested_study_name" VARCHAR(250),
  ADD COLUMN "observations" TEXT;

ALTER TABLE "ancillary_orders"
  ADD CONSTRAINT "ancillary_orders_type_chk"
  CHECK ("ancillary_type" IN ('LABORATORIO', 'ECOGRAFIA', 'RADIOGRAFIA', 'OTROS'));

CREATE INDEX "ancillary_orders_ancillary_type_status_idx"
  ON "ancillary_orders"("ancillary_type", "status");

ALTER TABLE "ancillary_results"
  ADD COLUMN "consultation_id" UUID,
  ADD COLUMN "report_title" VARCHAR(200),
  ADD COLUMN "report_content" TEXT,
  ADD COLUMN "observations" TEXT,
  ADD COLUMN "authorized_by_user_id" UUID,
  ADD COLUMN "authorized_at" TIMESTAMPTZ(6);

ALTER TABLE "ancillary_results"
  ADD CONSTRAINT "ancillary_results_consultation_id_fkey"
  FOREIGN KEY ("consultation_id") REFERENCES "consultations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ancillary_results"
  ADD CONSTRAINT "ancillary_results_authorized_by_user_id_fkey"
  FOREIGN KEY ("authorized_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ancillary_results_consultation_id_idx"
  ON "ancillary_results"("consultation_id");

CREATE INDEX "ancillary_results_patient_id_status_idx"
  ON "ancillary_results"("patient_id", "status");
