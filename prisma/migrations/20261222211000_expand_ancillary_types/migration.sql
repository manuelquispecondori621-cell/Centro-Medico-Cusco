-- Expand allowed ancillary_type modalities for full outpatient clinic support in Peru
ALTER TABLE "ancillary_orders" DROP CONSTRAINT IF EXISTS "ancillary_orders_type_chk";

ALTER TABLE "ancillary_orders"
  ADD CONSTRAINT "ancillary_orders_type_chk"
  CHECK (
    "ancillary_type" IN (
      'LABORATORIO',
      'ECOGRAFIA',
      'RADIOGRAFIA',
      'TOMOGRAFIA',
      'RESONANCIA',
      'CARDIOLOGIA',
      'ENDOSCOPIA',
      'ANATOMIA_PATOLOGICA',
      'PROCEDIMIENTOS',
      'OTROS'
    )
  );
