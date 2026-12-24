-- Precio unitario de venta en PEN para medicamentos importados desde Excel de Botica/Farmacia
ALTER TABLE "medications"
  ADD COLUMN IF NOT EXISTS "unit_price_pen" DECIMAL(12, 2);
