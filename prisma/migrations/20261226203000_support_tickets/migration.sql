-- CreateEnum
CREATE TYPE "SupportTicketCategory" AS ENUM ('ERROR_SISTEMA', 'ERROR_COBRO', 'ERROR_CLINICO', 'SUGERENCIA', 'OTRO');

-- CreateEnum
CREATE TYPE "SupportTicketPriority" AS ENUM ('ALTA', 'MEDIA', 'BAJA');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "ticket_code" VARCHAR(30) NOT NULL,
    "reporter_user_id" UUID,
    "reporter_name" VARCHAR(160),
    "reporter_role" VARCHAR(120),
    "category" "SupportTicketCategory" NOT NULL DEFAULT 'ERROR_SISTEMA',
    "priority" "SupportTicketPriority" NOT NULL DEFAULT 'MEDIA',
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "page_url" VARCHAR(500) NOT NULL,
    "user_agent" VARCHAR(400),
    "description" TEXT NOT NULL,
    "screenshot_bucket" VARCHAR(120),
    "screenshot_object_key" VARCHAR(300),
    "screenshot_mime_type" VARCHAR(80),
    "screenshot_original_name" VARCHAR(255),
    "screenshot_size_bytes" INTEGER,
    "admin_notes" TEXT,
    "resolved_by_user_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_code_key" ON "support_tickets"("ticket_code");

-- CreateIndex
CREATE INDEX "support_tickets_status_created_at_idx" ON "support_tickets"("status", "created_at");

-- CreateIndex
CREATE INDEX "support_tickets_reporter_user_id_created_at_idx" ON "support_tickets"("reporter_user_id", "created_at");
