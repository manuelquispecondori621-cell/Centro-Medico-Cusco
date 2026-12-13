-- ============================================================================
-- Migración 4: WhatsApp y antecedentes familiares en pacientes, código corto y
-- firma en médicos, descansos intrajornada en horarios y feriados de clínica.
-- ============================================================================

ALTER TABLE "patients"
  ADD COLUMN "whatsapp_phone" VARCHAR(30),
  ADD COLUMN "whatsapp_opt_in" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "patient_medical_histories"
  ADD COLUMN "family_relationship" VARCHAR(60);

ALTER TABLE "doctors"
  ADD COLUMN "short_code" VARCHAR(20),
  ADD COLUMN "signature_text" VARCHAR(255);

UPDATE "doctors"
SET "short_code" = 'DOC-' || UPPER(SUBSTRING("id"::text, 1, 8))
WHERE "short_code" IS NULL;

ALTER TABLE "doctors"
  ALTER COLUMN "short_code" SET NOT NULL;

CREATE UNIQUE INDEX "doctors_short_code_key" ON "doctors"("short_code");

ALTER TABLE "doctor_schedules"
  ADD COLUMN "break_start_time" TIME(0),
  ADD COLUMN "break_end_time" TIME(0);

ALTER TABLE "doctor_schedules"
  ADD CONSTRAINT "doctor_schedules_break_range_chk"
  CHECK (
    ("break_start_time" IS NULL AND "break_end_time" IS NULL)
    OR (
      "break_start_time" IS NOT NULL
      AND "break_end_time" IS NOT NULL
      AND "break_start_time" > "start_time"
      AND "break_end_time" > "break_start_time"
      AND "break_end_time" < "end_time"
    )
  );

CREATE TABLE "clinic_holidays" (
    "id" UUID NOT NULL,
    "holiday_date" DATE NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(255),
    "is_national" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID NOT NULL,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "clinic_holidays_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "clinic_holidays_holiday_date_key" ON "clinic_holidays"("holiday_date");
CREATE INDEX "clinic_holidays_is_active_holiday_date_idx" ON "clinic_holidays"("is_active", "holiday_date");

ALTER TABLE "clinic_holidays"
  ADD CONSTRAINT "clinic_holidays_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "clinic_holidays"
  ADD CONSTRAINT "clinic_holidays_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
