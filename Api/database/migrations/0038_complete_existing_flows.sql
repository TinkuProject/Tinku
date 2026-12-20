CREATE OR REPLACE FUNCTION public.get_nearby_entities(
  user_lat double precision,
  user_lng double precision,
  radius_meters integer
)
RETURNS TABLE (
  entity_id bigint,
  entity_type text,
  name text,
  latitude double precision,
  longitude double precision,
  distance double precision,
  image_url text
)
LANGUAGE sql
STABLE
AS $$
WITH user_location AS (
  SELECT ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography AS p
)

-- BUSINESS
SELECT
  b.id AS entity_id,
  'business' AS entity_type,
  b.name,
  ST_Y(b.location::geometry) AS latitude,
  ST_X(b.location::geometry) AS longitude,
  ST_Distance(b.location::geography, u.p) AS distance,
  m.url AS image_url
FROM businesses b
CROSS JOIN user_location u
LEFT JOIN LATERAL (
  SELECT md.url
  FROM media md
  WHERE md.entity_type = 'business'
    AND md.entity_id = b.id::text
  ORDER BY md.is_primary DESC, md.id ASC
  LIMIT 1
) m ON TRUE
WHERE b.status = 'active'
  AND b.validated = true
  AND b.location IS NOT NULL
  AND ST_DWithin(b.location::geography, u.p, radius_meters)

UNION ALL

-- TOURIST PLACES
SELECT
  t.id AS entity_id,
  'tourist_place' AS entity_type,
  t.name,
  ST_Y(t.location::geometry) AS latitude,
  ST_X(t.location::geometry) AS longitude,
  ST_Distance(t.location::geography, u.p) AS distance,
  m.url AS image_url
FROM tourist_places t
CROSS JOIN user_location u
LEFT JOIN LATERAL (
  SELECT md.url
  FROM media md
  WHERE md.entity_type = 'tourist_place'
    AND md.entity_id = t.id::text
  ORDER BY md.is_primary DESC, md.id ASC
  LIMIT 1
) m ON TRUE
WHERE t.status = 'active'
  AND t.location IS NOT NULL
  AND ST_DWithin(t.location::geography, u.p, radius_meters)

UNION ALL

-- EVENTS
SELECT
  e.id AS entity_id,
  'event' AS entity_type,
  e.name,
  ST_Y(e.location::geometry) AS latitude,
  ST_X(e.location::geometry) AS longitude,
  ST_Distance(e.location::geography, u.p) AS distance,
  m.url AS image_url
FROM events e
CROSS JOIN user_location u
LEFT JOIN LATERAL (
  SELECT md.url
  FROM media md
  WHERE md.entity_type = 'event'
    AND md.entity_id = e.id::text
  ORDER BY md.is_primary DESC, md.id ASC
  LIMIT 1
) m ON TRUE
WHERE e.status = 'active'
  AND e.end_date >= CURRENT_TIMESTAMP
  AND e.location IS NOT NULL
  AND ST_DWithin(e.location::geography, u.p, radius_meters)

ORDER BY distance ASC;
$$;

CREATE OR REPLACE FUNCTION finance_apply_entitlements(p_request payment_requests, p_terms jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_tinkus integer := (p_terms->>'tinkus')::integer; v_start timestamp; v_open_ended boolean;
BEGIN
  IF p_request.type = 'partner_upgrade' THEN
    -- A purchase must never demote an administrative account.
    UPDATE users SET role = 'partner', updated_at = NOW()
      WHERE id = p_request.user_id AND role = 'user';
  ELSIF p_request.type = 'subscription' THEN
    -- Serialize renewals for this holder, including purchases approved concurrently.
    PERFORM id FROM users WHERE id = p_request.user_id FOR UPDATE;
    SELECT COALESCE(bool_or(end_date IS NULL), false), GREATEST(NOW()::timestamp, MAX(end_date))
      INTO v_open_ended, v_start FROM user_subscriptions
      WHERE user_id = p_request.user_id AND status = 'active'
        AND (end_date IS NULL OR end_date > NOW());
    IF v_open_ended THEN RAISE EXCEPTION 'An open-ended subscription requires administrative review'; END IF;
    INSERT INTO user_subscriptions(user_id, plan_id, start_date, end_date, status)
    VALUES (p_request.user_id, p_request.target_id, v_start,
      finance_subscription_end(v_start, (p_terms->>'duration_months')::integer), 'active');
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

-- Historical subscriptions are preserved; new writes cannot create overlaps.
CREATE OR REPLACE FUNCTION guard_subscription_period()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.end_date IS NOT NULL AND NEW.end_date <= NEW.start_date THEN
    RAISE EXCEPTION 'Subscription end must be after start' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'active' THEN
    PERFORM id FROM users WHERE id = NEW.user_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM user_subscriptions s
      WHERE s.user_id = NEW.user_id AND s.id IS DISTINCT FROM NEW.id AND s.status = 'active'
        AND s.start_date < COALESCE(NEW.end_date, 'infinity'::timestamp)
        AND NEW.start_date < COALESCE(s.end_date, 'infinity'::timestamp)) THEN
      RAISE EXCEPTION 'Subscription periods overlap' USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_subscription_period BEFORE INSERT OR UPDATE OF user_id, start_date, end_date, status
  ON user_subscriptions FOR EACH ROW EXECUTE FUNCTION guard_subscription_period();

ALTER TABLE payments ADD COLUMN proof_sha256 varchar(64) CHECK (proof_sha256 ~ '^[a-f0-9]{64}$');
CREATE UNIQUE INDEX uniq_payment_active_proof ON payments(proof_sha256)
  WHERE proof_sha256 IS NOT NULL AND status IN ('pending', 'approved');
