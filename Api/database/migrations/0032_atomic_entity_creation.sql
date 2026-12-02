-- Request keys survive API restarts and serialize concurrent retries.
CREATE TABLE IF NOT EXISTS entity_creation_requests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope text NOT NULL,
  request_key uuid NOT NULL,
  request_hash text NOT NULL,
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scope, request_key)
);

CREATE OR REPLACE FUNCTION normalize_entity_identity(value text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT lower(regexp_replace(btrim(value), '\s+', ' ', 'g'));
$$;

-- Triggers also protect legacy JSON clients and concurrent requests. Existing
-- duplicates are retained for review; migration never deletes business records.
CREATE OR REPLACE FUNCTION guard_duplicate_business() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  identity_name text := normalize_entity_identity(NEW.name);
  identity_address text := normalize_entity_identity(NEW.address);
BEGIN
  IF NEW.status = 'inactive' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF normalize_entity_identity(OLD.name) = identity_name
       AND normalize_entity_identity(OLD.address) = identity_address
       AND OLD.status <> 'inactive' THEN RETURN NEW; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('business:' || identity_name || ':' || identity_address, 0));
  IF EXISTS (
    SELECT 1 FROM businesses b WHERE b.id <> NEW.id AND b.status <> 'inactive'
      AND normalize_entity_identity(b.name) = identity_name
      AND normalize_entity_identity(b.address) = identity_address
  ) THEN RAISE EXCEPTION 'Business already exists at this address'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prevent_duplicate_business ON businesses;
CREATE TRIGGER prevent_duplicate_business BEFORE INSERT OR UPDATE OF name, address, status
ON businesses FOR EACH ROW EXECUTE FUNCTION guard_duplicate_business();
CREATE INDEX IF NOT EXISTS idx_business_identity
ON businesses(normalize_entity_identity(name), normalize_entity_identity(address)) WHERE status <> 'inactive';

CREATE OR REPLACE FUNCTION guard_duplicate_event() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  identity_name text := normalize_entity_identity(NEW.name);
  identity_address text := normalize_entity_identity(NEW.address);
BEGIN
  IF NEW.status = 'cancelled' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF normalize_entity_identity(OLD.name) = identity_name
       AND normalize_entity_identity(OLD.address) = identity_address
       AND OLD.start_date = NEW.start_date AND OLD.end_date = NEW.end_date
       AND OLD.creator_id = NEW.creator_id AND OLD.status <> 'cancelled' THEN RETURN NEW; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('event:' || NEW.creator_id::text || ':' || identity_name || ':' || identity_address, 0));
  IF EXISTS (
    SELECT 1 FROM events e WHERE e.id <> NEW.id AND e.status <> 'cancelled'
      AND e.creator_id = NEW.creator_id AND e.start_date = NEW.start_date AND e.end_date = NEW.end_date
      AND normalize_entity_identity(e.name) = identity_name
      AND normalize_entity_identity(e.address) = identity_address
  ) THEN RAISE EXCEPTION 'Event already exists at this address and time'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prevent_duplicate_event ON events;
CREATE TRIGGER prevent_duplicate_event BEFORE INSERT OR UPDATE OF name, address, start_date, end_date, creator_id, status
ON events FOR EACH ROW EXECUTE FUNCTION guard_duplicate_event();
CREATE INDEX IF NOT EXISTS idx_event_identity
ON events(creator_id, normalize_entity_identity(name), normalize_entity_identity(address), start_date, end_date)
WHERE status <> 'cancelled';
