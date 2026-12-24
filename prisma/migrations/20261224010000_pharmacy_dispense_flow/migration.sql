-- Flujo Caja -> Farmacia en recetas médicas
ALTER TABLE "prescriptions"
  ADD COLUMN IF NOT EXISTS "pharmacy_payment_status" VARCHAR(25) NOT NULL DEFAULT 'PENDING_PAYMENT',
  ADD COLUMN IF NOT EXISTS "paid_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "dispensed_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "dispensed_by_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "dispensed_notes" VARCHAR(500);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'prescriptions_dispensed_by_user_id_fkey'
  ) THEN
    ALTER TABLE "prescriptions"
      ADD CONSTRAINT "prescriptions_dispensed_by_user_id_fkey"
      FOREIGN KEY ("dispensed_by_user_id") REFERENCES "users"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
