-- Ordinary partner upgrades must not take the global administrator lock after
-- locking their wallet/user: only changes involving a master need this guard.
CREATE OR REPLACE FUNCTION guard_user_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor_role text := current_app_user_role();
BEGIN
  IF TG_OP = 'DELETE' OR (NEW.role IS DISTINCT FROM OLD.role) OR
      (NEW.status IS DISTINCT FROM OLD.status) OR (NEW.email_verified IS DISTINCT FROM OLD.email_verified) THEN
    IF OLD.role = 'master' OR (TG_OP<>'DELETE' AND NEW.role='master') THEN
      PERFORM pg_advisory_xact_lock(hashtext('tinku_user_hierarchy'));
    END IF;
    IF OLD.role = 'master' AND OLD.status = 'active' AND OLD.email_verified=true AND
        (TG_OP='DELETE' OR NEW.role <> 'master' OR NEW.status <> 'active' OR NEW.email_verified<>true) AND
        NOT EXISTS (SELECT 1 FROM users WHERE id<>OLD.id AND role='master' AND status='active' AND email_verified=true) THEN
      RAISE EXCEPTION 'At least one active master is required' USING ERRCODE='23514';
    END IF;
    IF current_app_user_id() IS NOT NULL AND actor_role IS DISTINCT FROM 'master' AND
        (OLD.role IN ('admin','master') OR
         (TG_OP<>'DELETE' AND NEW.role IN ('admin','master'))) THEN
      RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
