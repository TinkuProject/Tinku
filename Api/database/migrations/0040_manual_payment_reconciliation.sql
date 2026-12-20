ALTER TABLE payments ADD COLUMN bank_code varchar(40), ADD COLUMN bank_reference varchar(80);
CREATE UNIQUE INDEX uniq_approved_bank_reference ON payments(bank_code, bank_reference)
  WHERE status = 'approved' AND bank_code IS NOT NULL AND bank_reference IS NOT NULL;

CREATE OR REPLACE FUNCTION guard_manual_payment_reconciliation()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.status = 'approved' AND ROW(NEW.proof_sha256, NEW.bank_code, NEW.bank_reference)
    IS DISTINCT FROM ROW(OLD.proof_sha256, OLD.bank_code, OLD.bank_reference) THEN
    RAISE EXCEPTION 'Approved payment evidence cannot be changed' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'approved' AND OLD.status <> 'approved' AND NEW.method <> 'gateway'
    AND NEW.proof_sha256 IS NOT NULL AND (NEW.bank_code IS NULL OR NEW.bank_reference IS NULL) THEN
    RAISE EXCEPTION 'Bank and transfer reference are required for approval' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_manual_payment_reconciliation BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION guard_manual_payment_reconciliation();
