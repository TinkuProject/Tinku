ALTER TABLE users ADD COLUMN auth_version integer NOT NULL DEFAULT 0;
CREATE TABLE registrar_accounts (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  manager_id uuid NOT NULL REFERENCES users(id),
  capabilities text[] NOT NULL DEFAULT ARRAY['registration.read_assigned']::text[],
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (capabilities <@ ARRAY['registration.create','registration.read_assigned',
    'registration.edit_assigned','registration.submit','registration.attach_evidence']::text[]),
  CHECK (capabilities @> ARRAY['registration.read_assigned']::text[])
);
CREATE INDEX registrar_accounts_manager_idx ON registrar_accounts(manager_id);

CREATE TABLE business_registrations (
  id bigserial PRIMARY KEY,
  created_by uuid NOT NULL REFERENCES users(id),
  assigned_to uuid NOT NULL REFERENCES registrar_accounts(user_id),
  business_id bigint UNIQUE REFERENCES businesses(id),
  published_snapshot jsonb,
  data jsonb NOT NULL,
  details jsonb NOT NULL DEFAULT '{"hours":[],"socials":[]}'::jsonb,
  photo_ids bigint[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','approved','rejected')),
  version integer NOT NULL DEFAULT 1,
  review_comment varchar(500),
  reviewed_by uuid REFERENCES users(id),
  submitted_at timestamp,
  reviewed_at timestamp,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX business_registrations_assigned_idx ON business_registrations(assigned_to, updated_at DESC);
CREATE INDEX business_registrations_review_idx ON business_registrations(status, updated_at DESC);
CREATE TABLE registration_assets (
  id bigserial PRIMARY KEY,
  registration_id bigint NOT NULL REFERENCES business_registrations(id),
  uploaded_by uuid NOT NULL REFERENCES users(id),
  url text NOT NULL,
  is_evidence boolean NOT NULL DEFAULT false,
  content_hash varchar(64),
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX registration_assets_registration_idx ON registration_assets(registration_id);
CREATE UNIQUE INDEX registration_evidence_hash_idx ON registration_assets(registration_id,content_hash) WHERE is_evidence=true;

INSERT INTO role_permissions(role, permission_id)
SELECT 'registrar'::user_role, id FROM permissions WHERE code='account.access'
ON CONFLICT DO NOTHING;

-- Defense in depth: a real role is required for administrative user mutations.
-- The API supplies actor context only after validating the authenticated user.
CREATE FUNCTION guard_user_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor_role text := current_app_user_role();
BEGIN
  IF TG_OP = 'DELETE' OR (NEW.role IS DISTINCT FROM OLD.role) OR
      (NEW.status IS DISTINCT FROM OLD.status) THEN
    PERFORM pg_advisory_xact_lock(hashtext('tinku_user_hierarchy'));
    IF OLD.role = 'master' AND OLD.status = 'active' AND
        (TG_OP='DELETE' OR NEW.role <> 'master' OR NEW.status <> 'active') AND
        NOT EXISTS (SELECT 1 FROM users WHERE id<>OLD.id AND role='master' AND status='active') THEN
      RAISE EXCEPTION 'At least one active master is required' USING ERRCODE='23514';
    END IF;
    IF current_app_user_id() IS NOT NULL AND actor_role <> 'master' AND
        (OLD.role IN ('admin','master') OR
         (TG_OP<>'DELETE' AND NEW.role IN ('admin','master'))) THEN
      RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER users_hierarchy_guard BEFORE UPDATE OR DELETE ON users
FOR EACH ROW EXECUTE FUNCTION guard_user_hierarchy();
