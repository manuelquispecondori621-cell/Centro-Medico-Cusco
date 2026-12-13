-- ============================================================================
-- Migración 3: Vinculación CSRF por sesión, resultado de auditoría (outcome)
-- y tabla de solicitudes de recuperación local administrada de acceso.
-- ============================================================================

CREATE TYPE "audit_outcome" AS ENUM ('SUCCESS', 'DENIED', 'FAILURE');

CREATE TYPE "recovery_request_status" AS ENUM ('PENDING', 'ISSUED', 'COMPLETED', 'EXPIRED', 'REVOKED');

ALTER TABLE "user_sessions"
  ADD COLUMN "csrf_token_hash" VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE "user_sessions"
  ALTER COLUMN "csrf_token_hash" DROP DEFAULT;

ALTER TABLE "audit_logs"
  ADD COLUMN "outcome" "audit_outcome" NOT NULL DEFAULT 'SUCCESS',
  ADD COLUMN "user_agent" VARCHAR(500);

CREATE INDEX "audit_logs_outcome_occurred_at_idx" ON "audit_logs"("outcome", "occurred_at");

CREATE TABLE "password_recovery_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(255),
    "status" "recovery_request_status" NOT NULL DEFAULT 'PENDING',
    "reason" VARCHAR(255) NOT NULL,
    "requested_ip" VARCHAR(45),
    "workstation_name" VARCHAR(100),
    "issued_by_user_id" UUID,
    "issued_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "password_recovery_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "password_recovery_requests_token_hash_key" ON "password_recovery_requests"("token_hash");
CREATE INDEX "password_recovery_requests_user_id_status_idx" ON "password_recovery_requests"("user_id", "status");
CREATE INDEX "password_recovery_requests_status_created_at_idx" ON "password_recovery_requests"("status", "created_at");

ALTER TABLE "password_recovery_requests"
  ADD CONSTRAINT "password_recovery_requests_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "password_recovery_requests"
  ADD CONSTRAINT "password_recovery_requests_issued_by_user_id_fkey"
  FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
