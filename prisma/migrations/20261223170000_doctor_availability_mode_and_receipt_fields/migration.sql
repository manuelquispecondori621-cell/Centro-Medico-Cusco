-- CreateEnum
CREATE TYPE "doctor_availability_mode" AS ENUM ('FIXED', 'ON_CALL');

-- CreateEnum
CREATE TYPE "receipt_document_type" AS ENUM ('NOTA_VENTA', 'BOLETA', 'FACTURA');

-- AlterTable
ALTER TABLE "doctors"
ADD COLUMN "availability_mode" "doctor_availability_mode" NOT NULL DEFAULT 'FIXED';

-- AlterTable
ALTER TABLE "payments"
ADD COLUMN "receipt_type" "receipt_document_type" NOT NULL DEFAULT 'NOTA_VENTA',
ADD COLUMN "receipt_series" VARCHAR(10),
ADD COLUMN "receipt_correlative" INTEGER;
