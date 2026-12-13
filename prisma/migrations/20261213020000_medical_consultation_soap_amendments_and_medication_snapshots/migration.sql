-- ============================================================================
-- Migración 5: Campos SOAP/evaluación/evolución/versión en consultas,
-- addendas y rectificaciones auditadas con snapshot previo, presentación en
-- catálogo de medicamentos, snapshot inmutable de medicamento en recetas y
-- trigger PostgreSQL contra modificación silenciosa de consultas finalizadas.
-- ============================================================================

ALTER TABLE "consultations"
  ADD COLUMN "assessment" TEXT,
  ADD COLUMN "evolution" TEXT,
  ADD COLUMN "soap_subjective" TEXT,
  ADD COLUMN "soap_objective" TEXT,
  ADD COLUMN "soap_assessment" TEXT,
  ADD COLUMN "soap_plan" TEXT,
  ADD COLUMN "draft_saved_at" TIMESTAMPTZ(6),
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "consultation_notes"
  ADD COLUMN "amendment_kind" VARCHAR(30),
  ADD COLUMN "target_section" VARCHAR(60),
  ADD COLUMN "reason" VARCHAR(500),
  ADD COLUMN "previous_snapshot" JSONB;

ALTER TABLE "consultation_notes"
  ADD CONSTRAINT "consultation_notes_amendment_kind_chk"
  CHECK ("amendment_kind" IS NULL OR "amendment_kind" IN ('ADDENDUM', 'RECTIFICATION'));

ALTER TABLE "medications"
  ADD COLUMN "presentation" VARCHAR(150);

ALTER TABLE "prescription_items"
  ADD COLUMN "medication_code_snapshot" VARCHAR(40),
  ADD COLUMN "medication_name_snapshot" VARCHAR(200),
  ADD COLUMN "commercial_name_snapshot" VARCHAR(200),
  ADD COLUMN "presentation_snapshot" VARCHAR(150),
  ADD COLUMN "concentration_snapshot" VARCHAR(100),
  ADD COLUMN "pharmaceutical_form_snapshot" VARCHAR(100);

-- Impide la modificación silenciosa de campos clínicos firmados una vez que la
-- consulta ha pasado a SIGNED_CLOSED o AMENDED. Solo se permiten transiciones
-- a AMENDED mediante addendas/rectificaciones formales en consultation_notes.
CREATE OR REPLACE FUNCTION "fn_prevent_silent_finalized_consultation_edit"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."status" IN ('SIGNED_CLOSED', 'AMENDED') THEN
    IF NEW."status" = 'IN_PROGRESS'
       OR NEW."appointment_id" IS DISTINCT FROM OLD."appointment_id"
       OR NEW."patient_id" IS DISTINCT FROM OLD."patient_id"
       OR NEW."doctor_id" IS DISTINCT FROM OLD."doctor_id"
       OR NEW."specialty_id" IS DISTINCT FROM OLD."specialty_id"
       OR NEW."chief_complaint" IS DISTINCT FROM OLD."chief_complaint"
       OR NEW."illness_duration" IS DISTINCT FROM OLD."illness_duration"
       OR NEW."anamnesis" IS DISTINCT FROM OLD."anamnesis"
       OR NEW."physical_exam" IS DISTINCT FROM OLD."physical_exam"
       OR NEW."assessment" IS DISTINCT FROM OLD."assessment"
       OR NEW."clinical_plan" IS DISTINCT FROM OLD."clinical_plan"
       OR NEW."evolution" IS DISTINCT FROM OLD."evolution"
       OR NEW."recommendations" IS DISTINCT FROM OLD."recommendations"
       OR NEW."next_control_date" IS DISTINCT FROM OLD."next_control_date"
       OR NEW."soap_subjective" IS DISTINCT FROM OLD."soap_subjective"
       OR NEW."soap_objective" IS DISTINCT FROM OLD."soap_objective"
       OR NEW."soap_assessment" IS DISTINCT FROM OLD."soap_assessment"
       OR NEW."soap_plan" IS DISTINCT FROM OLD."soap_plan"
       OR NEW."signed_at" IS DISTINCT FROM OLD."signed_at"
       OR NEW."signed_by_doctor_id" IS DISTINCT FROM OLD."signed_by_doctor_id" THEN
      RAISE EXCEPTION 'No se permite modificar silenciosamente una consulta finalizada. Utilice addendas o rectificaciones.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_prevent_silent_finalized_consultation_edit"
  BEFORE UPDATE ON "consultations"
  FOR EACH ROW
  EXECUTE FUNCTION "fn_prevent_silent_finalized_consultation_edit"();
