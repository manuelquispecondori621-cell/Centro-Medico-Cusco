-- AlterTable
ALTER TABLE "ancillary_orders" ADD COLUMN     "request_details" JSONB;

-- AlterTable
ALTER TABLE "medications" ADD COLUMN     "atc_code" VARCHAR(10),
ADD COLUMN     "barcode" VARCHAR(40),
ADD COLUMN     "requires_prescription" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "therapeutic_class" VARCHAR(120);

-- AlterTable
ALTER TABLE "prescriptions" ADD COLUMN     "consent_acknowledged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consent_acknowledged_at" TIMESTAMPTZ(6),
ADD COLUMN     "consent_checklist" JSONB,
ADD COLUMN     "consent_given_by" VARCHAR(20),
ADD COLUMN     "consent_notes" VARCHAR(500),
ADD COLUMN     "consent_signer_document" VARCHAR(30),
ADD COLUMN     "consent_signer_name" VARCHAR(200),
ADD COLUMN     "consent_signer_relation" VARCHAR(60),
ADD COLUMN     "consent_text" TEXT;

-- CreateTable
CREATE TABLE "clinical_protocols" (
    "id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "specialty_id" UUID,
    "chief_complaint_text" VARCHAR(300) NOT NULL,
    "keywords" TEXT[],
    "illness_duration" VARCHAR(100),
    "anamnesis" TEXT,
    "physical_exam" TEXT,
    "assessment" TEXT,
    "clinical_plan" TEXT,
    "recommendations" TEXT,
    "warning_signs" TEXT,
    "next_control_days" INTEGER,
    "suggested_diagnoses" JSONB NOT NULL DEFAULT '[]',
    "medication_group_codes" TEXT[],
    "study_panel_codes" TEXT[],
    "study_codes" TEXT[],
    "source" VARCHAR(20) NOT NULL DEFAULT 'SEED',
    "owner_doctor_id" UUID,
    "is_clinically_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "usage_count" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "clinical_protocols_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medication_groups" (
    "id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" VARCHAR(500),
    "indication" VARCHAR(300),
    "population" VARCHAR(20) NOT NULL DEFAULT 'ADULT',
    "keywords" TEXT[],
    "source" VARCHAR(20) NOT NULL DEFAULT 'SEED',
    "owner_doctor_id" UUID,
    "is_clinically_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "medication_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medication_group_items" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "generic_name" VARCHAR(200) NOT NULL,
    "concentration" VARCHAR(100),
    "pharmaceutical_form" VARCHAR(100),
    "medication_id" UUID,
    "dose" VARCHAR(100) NOT NULL,
    "frequency" VARCHAR(100) NOT NULL,
    "duration" VARCHAR(100) NOT NULL,
    "administration_route" VARCHAR(80) NOT NULL DEFAULT 'Oral',
    "total_quantity" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "quantity_unit" VARCHAR(50) NOT NULL DEFAULT 'Tabletas',
    "instructions" TEXT,
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "medication_group_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ancillary_studies" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "ancillary_type" VARCHAR(30) NOT NULL DEFAULT 'LABORATORIO',
    "section" VARCHAR(60) NOT NULL,
    "section_label" VARCHAR(120) NOT NULL,
    "specimen" VARCHAR(120),
    "preparation" VARCHAR(300),
    "requires_fasting" BOOLEAN NOT NULL DEFAULT false,
    "is_common" BOOLEAN NOT NULL DEFAULT false,
    "keywords" TEXT[],
    "sort_order" INTEGER NOT NULL DEFAULT 100,
    "service_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ancillary_studies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ancillary_study_panels" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" VARCHAR(400),
    "ancillary_type" VARCHAR(30) NOT NULL DEFAULT 'LABORATORIO',
    "keywords" TEXT[],
    "sort_order" INTEGER NOT NULL DEFAULT 100,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ancillary_study_panels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ancillary_study_panel_items" (
    "id" UUID NOT NULL,
    "panel_id" UUID NOT NULL,
    "study_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ancillary_study_panel_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ancillary_order_study_lines" (
    "id" UUID NOT NULL,
    "ancillary_order_id" UUID NOT NULL,
    "study_id" UUID,
    "code_snapshot" VARCHAR(50),
    "name_snapshot" VARCHAR(200) NOT NULL,
    "section_snapshot" VARCHAR(120),
    "specimen_snapshot" VARCHAR(120),
    "notes" VARCHAR(255),
    "sort_order" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ancillary_order_study_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clinical_protocols_code_key" ON "clinical_protocols"("code");

-- CreateIndex
CREATE INDEX "clinical_protocols_specialty_id_is_active_idx" ON "clinical_protocols"("specialty_id", "is_active");

-- CreateIndex
CREATE INDEX "clinical_protocols_owner_doctor_id_idx" ON "clinical_protocols"("owner_doctor_id");

-- CreateIndex
CREATE INDEX "clinical_protocols_chief_complaint_text_idx" ON "clinical_protocols"("chief_complaint_text");

-- CreateIndex
CREATE UNIQUE INDEX "medication_groups_code_key" ON "medication_groups"("code");

-- CreateIndex
CREATE INDEX "medication_groups_is_active_deleted_at_idx" ON "medication_groups"("is_active", "deleted_at");

-- CreateIndex
CREATE INDEX "medication_groups_name_idx" ON "medication_groups"("name");

-- CreateIndex
CREATE INDEX "medication_group_items_group_id_sort_order_idx" ON "medication_group_items"("group_id", "sort_order");

-- CreateIndex
CREATE INDEX "medication_group_items_medication_id_idx" ON "medication_group_items"("medication_id");

-- CreateIndex
CREATE UNIQUE INDEX "ancillary_studies_code_key" ON "ancillary_studies"("code");

-- CreateIndex
CREATE INDEX "ancillary_studies_ancillary_type_section_sort_order_idx" ON "ancillary_studies"("ancillary_type", "section", "sort_order");

-- CreateIndex
CREATE INDEX "ancillary_studies_name_idx" ON "ancillary_studies"("name");

-- CreateIndex
CREATE INDEX "ancillary_studies_is_active_deleted_at_idx" ON "ancillary_studies"("is_active", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "ancillary_study_panels_code_key" ON "ancillary_study_panels"("code");

-- CreateIndex
CREATE INDEX "ancillary_study_panels_ancillary_type_is_active_idx" ON "ancillary_study_panels"("ancillary_type", "is_active");

-- CreateIndex
CREATE INDEX "ancillary_study_panel_items_study_id_idx" ON "ancillary_study_panel_items"("study_id");

-- CreateIndex
CREATE UNIQUE INDEX "ancillary_study_panel_items_panel_id_study_id_key" ON "ancillary_study_panel_items"("panel_id", "study_id");

-- CreateIndex
CREATE INDEX "ancillary_order_study_lines_ancillary_order_id_sort_order_idx" ON "ancillary_order_study_lines"("ancillary_order_id", "sort_order");

-- CreateIndex
CREATE INDEX "ancillary_order_study_lines_study_id_idx" ON "ancillary_order_study_lines"("study_id");

-- CreateIndex
CREATE INDEX "medications_therapeutic_class_idx" ON "medications"("therapeutic_class");

-- AddForeignKey
ALTER TABLE "clinical_protocols" ADD CONSTRAINT "clinical_protocols_specialty_id_fkey" FOREIGN KEY ("specialty_id") REFERENCES "specialties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medication_group_items" ADD CONSTRAINT "medication_group_items_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "medication_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medication_group_items" ADD CONSTRAINT "medication_group_items_medication_id_fkey" FOREIGN KEY ("medication_id") REFERENCES "medications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ancillary_studies" ADD CONSTRAINT "ancillary_studies_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services_catalog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ancillary_study_panel_items" ADD CONSTRAINT "ancillary_study_panel_items_panel_id_fkey" FOREIGN KEY ("panel_id") REFERENCES "ancillary_study_panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ancillary_study_panel_items" ADD CONSTRAINT "ancillary_study_panel_items_study_id_fkey" FOREIGN KEY ("study_id") REFERENCES "ancillary_studies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ancillary_order_study_lines" ADD CONSTRAINT "ancillary_order_study_lines_ancillary_order_id_fkey" FOREIGN KEY ("ancillary_order_id") REFERENCES "ancillary_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ancillary_order_study_lines" ADD CONSTRAINT "ancillary_order_study_lines_study_id_fkey" FOREIGN KEY ("study_id") REFERENCES "ancillary_studies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

