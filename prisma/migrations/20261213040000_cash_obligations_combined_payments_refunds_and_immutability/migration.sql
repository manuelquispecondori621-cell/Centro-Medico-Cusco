-- Migration 7: Cash obligations (appointment + direct sale), combined/partial payments,
-- idempotency, justified voids/refunds, and PostgreSQL immutability triggers.

-- 1. Extend appointment_services to act as unified financial obligations (citas y ventas directas)
ALTER TABLE appointment_services
  ALTER COLUMN appointment_id DROP NOT NULL,
  ADD COLUMN obligation_code VARCHAR(40),
  ADD COLUMN origin_type VARCHAR(20) NOT NULL DEFAULT 'APPOINTMENT',
  ADD COLUMN patient_id UUID,
  ADD COLUMN performing_doctor_id UUID,
  ADD COLUMN ancillary_order_id UUID,
  ADD COLUMN discount_reason VARCHAR(255),
  ADD COLUMN paid_amount_pen NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN obligation_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN notes VARCHAR(500),
  ADD COLUMN cancelled_reason VARCHAR(255),
  ADD COLUMN cancelled_at TIMESTAMPTZ(6),
  ADD COLUMN cancelled_by_user_id UUID;

ALTER TABLE appointment_services
  ADD CONSTRAINT appointment_services_patient_id_fkey
    FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT appointment_services_performing_doctor_id_fkey
    FOREIGN KEY (performing_doctor_id) REFERENCES doctors(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT appointment_services_ancillary_order_id_fkey
    FOREIGN KEY (ancillary_order_id) REFERENCES ancillary_orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT appointment_services_cancelled_by_user_id_fkey
    FOREIGN KEY (cancelled_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE appointment_services
  ADD CONSTRAINT appointment_services_origin_type_chk
    CHECK (origin_type IN ('APPOINTMENT', 'DIRECT_SALE', 'ANCILLARY')),
  ADD CONSTRAINT appointment_services_obligation_status_chk
    CHECK (obligation_status IN ('PENDING', 'PARTIAL', 'PAID', 'CANCELLED')),
  ADD CONSTRAINT appointment_services_paid_amount_chk
    CHECK (paid_amount_pen >= 0 AND paid_amount_pen <= subtotal_pen);

CREATE UNIQUE INDEX appointment_services_obligation_code_key
  ON appointment_services(obligation_code);
CREATE INDEX appointment_services_patient_id_obligation_status_idx
  ON appointment_services(patient_id, obligation_status);
CREATE INDEX appointment_services_performing_doctor_id_created_at_idx
  ON appointment_services(performing_doctor_id, created_at);
CREATE INDEX appointment_services_origin_type_obligation_status_idx
  ON appointment_services(origin_type, obligation_status);

-- 2. Extend payments with combined-payment grouping, idempotency, and refund audit fields
ALTER TABLE payments
  ADD COLUMN payment_group_code VARCHAR(40),
  ADD COLUMN idempotency_key VARCHAR(120),
  ADD COLUMN refunded_amount_pen NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN notes VARCHAR(500),
  ADD COLUMN refunded_at TIMESTAMPTZ(6),
  ADD COLUMN refund_reason VARCHAR(255),
  ADD COLUMN refunded_by_user_id UUID;

ALTER TABLE payments
  ADD CONSTRAINT payments_refunded_by_user_id_fkey
    FOREIGN KEY (refunded_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE payments
  ADD CONSTRAINT payments_refunded_amount_chk
    CHECK (refunded_amount_pen >= 0 AND refunded_amount_pen <= total_amount_pen);

CREATE UNIQUE INDEX payments_idempotency_key_key
  ON payments(idempotency_key);
CREATE INDEX payments_payment_group_code_idx
  ON payments(payment_group_code);

-- 3. Extend payment_allocations with refunded tracking (preserves exact Decimal ledger)
ALTER TABLE payment_allocations
  ADD COLUMN refunded_amount_pen NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN refunded_doctor_fee_pen NUMERIC(12, 2) NOT NULL DEFAULT 0;

ALTER TABLE payment_allocations
  ADD CONSTRAINT payment_allocations_refund_chk
    CHECK (
      refunded_amount_pen >= 0
      AND refunded_amount_pen <= allocated_amount_pen
      AND refunded_doctor_fee_pen >= 0
      AND refunded_doctor_fee_pen <= doctor_fee_amount_pen
    );

-- 4. Extend cash_movements with explicit direction (INFLOW / OUTFLOW)
ALTER TABLE cash_movements
  ADD COLUMN direction VARCHAR(10) NOT NULL DEFAULT 'INFLOW';

ALTER TABLE cash_movements
  ADD CONSTRAINT cash_movements_direction_chk
    CHECK (direction IN ('INFLOW', 'OUTFLOW'));

-- 5. PostgreSQL Financial Immutability Triggers
--    - Never delete financial records (payments, cash_movements, cash_closures).
--    - Never insert/update cash_movements belonging to a CLOSED/RECONCILED shift.
--    - Never mutate closed cash_closures financial totals.
CREATE OR REPLACE FUNCTION prevent_financial_record_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Los registros financieros cerrados o emitidos no pueden eliminarse (%). Use anulación o devolución.', TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_payments_delete
  BEFORE DELETE ON payments
  FOR EACH ROW
  EXECUTE FUNCTION prevent_financial_record_delete();

CREATE TRIGGER trg_prevent_cash_movements_delete
  BEFORE DELETE ON cash_movements
  FOR EACH ROW
  EXECUTE FUNCTION prevent_financial_record_delete();

CREATE TRIGGER trg_prevent_cash_closures_delete
  BEFORE DELETE ON cash_closures
  FOR EACH ROW
  EXECUTE FUNCTION prevent_financial_record_delete();

CREATE OR REPLACE FUNCTION prevent_closed_shift_movement_mutation()
RETURNS TRIGGER AS $$
DECLARE
  v_status cash_closure_status;
BEGIN
  SELECT status INTO v_status FROM cash_closures WHERE id = NEW.cash_closure_id;
  IF v_status IS NOT NULL AND v_status <> 'OPEN' THEN
    RAISE EXCEPTION 'No se permiten movimientos ni cambios sobre un cierre de caja cerrado (%).', NEW.cash_closure_id
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_closed_shift_movement_mutation
  BEFORE INSERT OR UPDATE ON cash_movements
  FOR EACH ROW
  EXECUTE FUNCTION prevent_closed_shift_movement_mutation();

CREATE OR REPLACE FUNCTION prevent_closed_closure_financial_tamper()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status <> 'OPEN' THEN
    IF NEW.opening_balance_pen <> OLD.opening_balance_pen
       OR NEW.expected_cash_pen <> OLD.expected_cash_pen
       OR NEW.total_non_cash_pen <> OLD.total_non_cash_pen
       OR COALESCE(NEW.counted_cash_pen, -1) <> COALESCE(OLD.counted_cash_pen, -1)
       OR COALESCE(NEW.difference_pen, -999999999) <> COALESCE(OLD.difference_pen, -999999999)
       OR NEW.status = 'OPEN' THEN
      RAISE EXCEPTION 'No se pueden alterar los montos ni reabrir un cierre de caja cerrado (%).', OLD.id
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_closed_closure_financial_tamper
  BEFORE UPDATE ON cash_closures
  FOR EACH ROW
  EXECUTE FUNCTION prevent_closed_closure_financial_tamper();
