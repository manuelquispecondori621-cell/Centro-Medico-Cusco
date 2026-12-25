-- Migration: Identity Lookup Cache (RENIEC/SUNAT) & Electronic Billing (SUNAT / Facturalaya)
-- Backwards-compatible with all existing patients and payments records.

-- 1. Enums
CREATE TYPE "document_lookup_type" AS ENUM ('DNI', 'RUC');

CREATE TYPE "billing_mode" AS ENUM ('INTERNAL', 'ELECTRONIC');

CREATE TYPE "external_cpe_status" AS ENUM (
  'NOT_APPLICABLE',
  'PENDING',
  'SENT',
  'ACCEPTED',
  'REJECTED',
  'ERROR',
  'VOIDED'
);

-- 2. Cache table for RENIEC (DNI) and SUNAT (RUC) lookups
CREATE TABLE "document_lookup_cache" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "document_type" "document_lookup_type" NOT NULL,
  "document_number" VARCHAR(20) NOT NULL,
  "raw_payload" JSONB NOT NULL,
  "normalized_payload" JSONB NOT NULL,
  "provider" VARCHAR(60) NOT NULL,
  "fetched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "document_lookup_cache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "document_lookup_cache_document_type_document_number_key"
  ON "document_lookup_cache"("document_type", "document_number");

CREATE INDEX "document_lookup_cache_expires_at_idx"
  ON "document_lookup_cache"("expires_at");

-- 3. Extend payments with payer fiscal fields & electronic billing metadata
ALTER TABLE "payments"
  ADD COLUMN "payer_address" VARCHAR(255),
  ADD COLUMN "payer_email" VARCHAR(150),
  ADD COLUMN "billing_mode" "billing_mode" NOT NULL DEFAULT 'INTERNAL',
  ADD COLUMN "external_provider" VARCHAR(60),
  ADD COLUMN "external_cpe_status" "external_cpe_status" NOT NULL DEFAULT 'NOT_APPLICABLE',
  ADD COLUMN "external_series_number" VARCHAR(30),
  ADD COLUMN "sunat_pdf_url" TEXT,
  ADD COLUMN "sunat_ticket_pdf_url" TEXT,
  ADD COLUMN "sunat_xml_url" TEXT,
  ADD COLUMN "sunat_cdr_url" TEXT,
  ADD COLUMN "minio_pdf_key" TEXT,
  ADD COLUMN "minio_xml_key" TEXT,
  ADD COLUMN "minio_cdr_key" TEXT,
  ADD COLUMN "external_request_json" JSONB,
  ADD COLUMN "external_response_json" JSONB,
  ADD COLUMN "external_error_message" TEXT,
  ADD COLUMN "external_sent_at" TIMESTAMPTZ(6);

CREATE INDEX "payments_external_cpe_status_paid_at_idx"
  ON "payments"("external_cpe_status", "paid_at");
