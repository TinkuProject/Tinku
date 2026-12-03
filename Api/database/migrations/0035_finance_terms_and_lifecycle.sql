-- Prices and benefits are captured together. Existing payments remain explicitly
-- unbound until their conditions can be validated; historical purchases are not
-- reconstructed from today's catalogue.
ALTER TABLE payments ADD COLUMN commercial_snapshot jsonb NULL;

-- Release requests left pending by the former local-only cancellation path.
-- Keep the existing reviewer and comment; do not invent an administrative review.
UPDATE payment_requests pr SET status = 'rejected', updated_at = NOW(),
  comment = COALESCE(pr.comment, 'Pago cerrado antes de la normalización financiera')
FROM payments p WHERE p.id = pr.payment_id AND pr.status = 'pending'
  AND p.status IN ('cancelled', 'expired', 'failed', 'rejected');

CREATE OR REPLACE FUNCTION finance_quote(p_type payment_type, p_target_id bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_price numeric;
  v_currency text := 'BOB';
  v_label text;
  v_tinkus integer;
  v_months integer;
BEGIN
  IF p_type = 'coin_purchase' THEN
    SELECT cash_amount, name, tinkus_amount INTO v_price, v_label, v_tinkus
      FROM coin_packages WHERE id = p_target_id AND status = 'active';
  ELSIF p_type = 'subscription' THEN
    SELECT price, currency, name, included_tinku, duration_months
      INTO v_price, v_currency, v_label, v_tinkus, v_months
      FROM subscription_plans WHERE id = p_target_id AND status = 'active';
  ELSIF p_type = 'partner_upgrade' AND p_target_id IS NULL THEN
    SELECT cash_amount, name INTO v_price, v_label
      FROM coin_packages WHERE lower(btrim(name)) = 'partner_upgrade' AND status = 'active';
    SELECT value::integer INTO v_tinkus FROM system_config WHERE key = 'upgrade_to_partner';
  ELSE
    RAISE EXCEPTION 'Unsupported request type';
  END IF;
  IF v_price IS NULL OR v_price <= 0 OR v_tinkus IS NULL OR v_tinkus < 0
     OR upper(v_currency) <> 'BOB' OR (p_type = 'subscription' AND COALESCE(v_months, 0) < 1) THEN
    RAISE EXCEPTION 'Commercial offer not found or inactive';
  END IF;
  RETURN jsonb_build_object('version', 1, 'type', p_type, 'target_id', p_target_id,
    'label', v_label, 'currency', 'BOB', 'amount_minor', round(v_price * 100)::bigint,
    'tinkus', v_tinkus, 'duration_months', v_months, 'captured_at', CURRENT_TIMESTAMP,
    'source', 'catalogue');
END;
$$;

CREATE OR REPLACE FUNCTION finance_validate_terms(p_terms jsonb, p_payment payments)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF jsonb_typeof(p_terms) IS DISTINCT FROM 'object'
     OR (p_terms->>'version')::int IS DISTINCT FROM 1
     OR p_terms->>'type' IS DISTINCT FROM p_payment.type::text
     OR p_terms->>'currency' IS DISTINCT FROM p_payment.currency
     OR (p_terms->>'amount_minor')::bigint IS DISTINCT FROM round(p_payment.amount * 100)::bigint
     OR COALESCE((p_terms->>'amount_minor')::bigint, 0) <= 0
     OR COALESCE((p_terms->>'tinkus')::int, -1) < 0
     OR (p_payment.type = 'subscription' AND COALESCE((p_terms->>'duration_months')::int, 0) < 1)
     OR (p_payment.type IN ('coin_purchase', 'subscription') AND (p_terms->>'target_id') IS NULL)
     OR (p_payment.type = 'partner_upgrade' AND (p_terms->>'target_id') IS NOT NULL)
     OR (p_payment.amount_minor IS NOT NULL AND p_payment.amount_minor <> (p_terms->>'amount_minor')::bigint)
     OR (p_payment.currency_minor_unit IS NOT NULL AND p_payment.currency_minor_unit <> 2) THEN
    RAISE EXCEPTION 'Payment conditions do not match the commercial offer';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION finance_guard_payment_terms()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.commercial_snapshot IS NOT NULL AND
       (NEW.commercial_snapshot IS DISTINCT FROM OLD.commercial_snapshot
        OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
        OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.currency_minor_unit IS DISTINCT FROM OLD.currency_minor_unit
        OR NEW.type IS DISTINCT FROM OLD.type OR NEW.user_id IS DISTINCT FROM OLD.user_id
        OR NEW.method IS DISTINCT FROM OLD.method OR NEW.gateway_target_id IS DISTINCT FROM OLD.gateway_target_id) THEN
      RAISE EXCEPTION 'Payment commercial conditions are immutable';
    END IF;
    IF OLD.commercial_snapshot IS NULL AND NEW.commercial_snapshot IS NOT NULL AND OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'Payment already processed';
    END IF;
  END IF;
  IF NEW.commercial_snapshot IS NOT NULL THEN
    PERFORM finance_validate_terms(NEW.commercial_snapshot, NEW);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER finance_payment_terms_guard BEFORE INSERT OR UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION finance_guard_payment_terms();

CREATE OR REPLACE FUNCTION finance_bind_payment(p_payment_id bigint, p_type payment_type, p_target_id bigint)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_payment payments; v_terms jsonb;
BEGIN
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF v_payment.status <> 'pending' THEN RAISE EXCEPTION 'Payment already processed'; END IF;
  IF v_payment.type <> p_type THEN RAISE EXCEPTION 'Invalid payment type'; END IF;
  v_terms := v_payment.commercial_snapshot;
  IF v_terms IS NULL THEN
    v_terms := finance_quote(p_type, p_target_id) || jsonb_build_object('source', 'legacy_or_unbound_payment');
  END IF;
  PERFORM finance_validate_terms(v_terms, v_payment);
  IF (v_terms->>'target_id')::bigint IS DISTINCT FROM p_target_id THEN
    RAISE EXCEPTION 'Payment target mismatch';
  END IF;
  IF v_payment.commercial_snapshot IS NULL THEN
    UPDATE payments SET commercial_snapshot = v_terms,
      amount_minor = (v_terms->>'amount_minor')::bigint, currency_minor_unit = 2 WHERE id = p_payment_id;
  END IF;
  RETURN v_terms;
END;
$$;

CREATE OR REPLACE FUNCTION finance_guard_payment_request()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_payment payments;
BEGIN
  SELECT * INTO v_payment FROM payments WHERE id = NEW.payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF v_payment.user_id <> NEW.user_id THEN RAISE EXCEPTION 'Payment does not belong to user'; END IF;
  IF EXISTS (SELECT 1 FROM payment_requests WHERE payment_id = NEW.payment_id) THEN
    RAISE EXCEPTION 'Payment already has a request';
  END IF;
  IF NEW.status <> 'pending' THEN RAISE EXCEPTION 'Invalid status'; END IF;
  PERFORM finance_bind_payment(NEW.payment_id, NEW.type, NEW.target_id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER finance_payment_request_guard BEFORE INSERT ON payment_requests
  FOR EACH ROW EXECUTE FUNCTION finance_guard_payment_request();

CREATE OR REPLACE FUNCTION finance_subscription_end(p_start timestamp, p_months integer)
RETURNS timestamp LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p_start + make_interval(months => p_months);
$$;

-- Internal entry point. Authorization remains in the manual/provider wrappers.
CREATE OR REPLACE FUNCTION finance_apply_entitlements(p_request payment_requests, p_terms jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_tinkus integer := (p_terms->>'tinkus')::integer;
BEGIN
  IF p_request.type = 'partner_upgrade' THEN
    -- A purchase must never demote an administrative account.
    UPDATE users SET role = 'partner', updated_at = NOW()
      WHERE id = p_request.user_id AND role = 'user';
  ELSIF p_request.type = 'subscription' THEN
    INSERT INTO user_subscriptions(user_id, plan_id, start_date, end_date, status)
    VALUES (p_request.user_id, p_request.target_id, NOW(),
      finance_subscription_end(NOW()::timestamp, (p_terms->>'duration_months')::integer), 'active');
  ELSIF p_request.type <> 'coin_purchase' THEN
    RAISE EXCEPTION 'Unsupported request type';
  END IF;
  IF v_tinkus > 0 THEN
    INSERT INTO wallets(user_id, balance) VALUES (p_request.user_id, 0) ON CONFLICT (user_id) DO NOTHING;
    PERFORM apply_transaction(p_request.user_id,
      CASE WHEN p_request.type = 'coin_purchase' THEN 'purchase'::transaction_type ELSE 'reward'::transaction_type END,
      v_tinkus, 'approved',
      CASE p_request.type WHEN 'coin_purchase' THEN 'Compra de monedas'
        WHEN 'subscription' THEN 'Beneficio de suscripción' ELSE 'Cambio a rol socio' END,
      p_request.payment_id, p_request.payment_id);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION finance_apply_entitlements(payment_requests, jsonb) FROM PUBLIC;
ALTER FUNCTION finance_apply_entitlements(payment_requests, jsonb) OWNER TO postgres;

CREATE OR REPLACE FUNCTION finance_approve_request(
  p_request_id bigint, p_actor_id uuid, p_comment text, p_gateway_reference text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_request payment_requests; v_payment payments; v_terms jsonb; v_payment_id bigint;
BEGIN
  SELECT payment_id INTO v_payment_id FROM payment_requests WHERE id = p_request_id;
  SELECT * INTO v_payment FROM payments WHERE id = v_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  SELECT * INTO v_request FROM payment_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF v_request.user_id <> v_payment.user_id OR v_request.type <> v_payment.type THEN
    RAISE EXCEPTION 'Payment target mismatch';
  END IF;
  IF v_payment.method = 'gateway' THEN
    IF p_gateway_reference IS NULL OR v_payment.external_reference IS DISTINCT FROM p_gateway_reference THEN
      RAISE EXCEPTION 'Invalid Stripe payment reference';
    END IF;
  ELSIF p_gateway_reference IS NOT NULL THEN
    RAISE EXCEPTION 'Payment is not a gateway payment';
  END IF;
  IF v_request.status = 'approved' AND v_payment.status = 'approved' THEN RETURN; END IF;
  IF v_request.status <> 'pending' OR v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment already processed';
  END IF;
  IF v_payment.method <> 'gateway' AND NOT EXISTS
    (SELECT 1 FROM media WHERE entity_type = 'payment' AND entity_id = v_payment.id::text) THEN
    RAISE EXCEPTION 'Payment proof is required';
  END IF;
  v_terms := finance_bind_payment(v_payment.id, v_request.type, v_request.target_id);
  PERFORM finance_apply_entitlements(v_request, v_terms);
  UPDATE payment_requests SET status = 'approved', reviewed_by = p_actor_id,
    reviewed_at = NOW(), comment = p_comment, updated_at = NOW() WHERE id = v_request.id;
  UPDATE payments SET status = 'approved', updated_at = NOW() WHERE id = v_payment.id;
  PERFORM write_audit_log(p_actor_id,
    CASE WHEN p_gateway_reference IS NULL THEN 'payment_request_approved' ELSE 'stripe_payment_request_approved' END,
    'payment_request', v_request.id, jsonb_build_object('payment_id', v_payment.id,
      'user_id', v_request.user_id, 'type', v_request.type, 'target_id', v_request.target_id,
      'comment', p_comment, 'commercial_snapshot', v_terms));
END;
$$;
REVOKE ALL ON FUNCTION finance_approve_request(bigint, uuid, text, text) FROM PUBLIC;
ALTER FUNCTION finance_approve_request(bigint, uuid, text, text) OWNER TO postgres;

CREATE OR REPLACE FUNCTION approve_payment_request(p_request_id bigint, p_admin_id uuid, p_comment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_admin_id IS NULL OR current_app_user_id() IS DISTINCT FROM p_admin_id OR NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  PERFORM finance_approve_request(p_request_id, p_admin_id, p_comment);
END;
$$;

CREATE OR REPLACE FUNCTION approve_stripe_payment_request(
  p_request_id bigint, p_payment_intent_id text, p_system_user_id uuid,
  p_comment text DEFAULT 'Pago aprobado automaticamente por Stripe')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_master() OR p_payment_intent_id IS NULL OR NOT EXISTS
    (SELECT 1 FROM users WHERE id = p_system_user_id AND role IN ('admin', 'master') AND status = 'active') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  PERFORM finance_approve_request(p_request_id, p_system_user_id, p_comment, p_payment_intent_id);
END;
$$;

ALTER FUNCTION approve_stripe_payment_request(bigint, text, uuid, text) OWNER TO postgres;

CREATE OR REPLACE FUNCTION finance_close_payment(
  p_payment_id bigint, p_actor_id uuid, p_status payment_status, p_comment text,
  p_gateway_reference text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_payment payments;
BEGIN
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF p_actor_id IS NULL OR (NOT is_master() AND (current_app_user_id() IS DISTINCT FROM p_actor_id OR
    (v_payment.user_id <> p_actor_id AND NOT is_admin()))) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('cancelled', 'expired', 'failed', 'rejected') THEN RAISE EXCEPTION 'Invalid status'; END IF;
  IF p_status = 'rejected' AND NOT is_admin() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF v_payment.method = 'gateway' THEN
    -- An initialization abandoned before persisting a provider reference has
    -- never exposed its client secret. Only the system may expire that row.
    IF NOT is_master() OR (v_payment.external_reference IS NULL AND p_status <> 'expired')
       OR (v_payment.external_reference IS NOT NULL AND
         (p_gateway_reference IS NULL OR v_payment.external_reference IS DISTINCT FROM p_gateway_reference)) THEN
      RAISE EXCEPTION 'Gateway cancellation requires provider confirmation';
    END IF;
  END IF;
  IF v_payment.status <> 'pending' THEN RETURN false; END IF;
  UPDATE payment_requests SET status = 'rejected', reviewed_by = p_actor_id,
    reviewed_at = NOW(), comment = p_comment, updated_at = NOW()
    WHERE payment_id = v_payment.id AND status = 'pending';
  UPDATE payments SET status = p_status, updated_at = NOW() WHERE id = v_payment.id;
  PERFORM write_audit_log(p_actor_id, 'payment_closed', 'payment', v_payment.id,
    jsonb_build_object('status', p_status, 'comment', p_comment));
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION reject_payment_request(p_request_id bigint, p_admin_id uuid, p_comment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_request payment_requests;
BEGIN
  IF p_admin_id IS NULL OR current_app_user_id() IS DISTINCT FROM p_admin_id OR NOT is_admin() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO v_request FROM payment_requests WHERE id = p_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF v_request.status = 'rejected' THEN RETURN; END IF;
  IF v_request.status <> 'pending' THEN RAISE EXCEPTION 'Payment already processed'; END IF;
  IF NOT finance_close_payment(v_request.payment_id, p_admin_id, 'rejected', p_comment) THEN
    RAISE EXCEPTION 'Payment already processed';
  END IF;
END;
$$;
