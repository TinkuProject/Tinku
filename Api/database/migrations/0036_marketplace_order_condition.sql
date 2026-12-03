-- Evidence belongs to a specific order and is retained after pickup/cancellation.
-- Historical orders remain readable without reconstructing an earlier condition.
ALTER TABLE marketplace_orders
  ADD COLUMN condition_photo_url text,
  ADD COLUMN condition_photo_sha256 varchar(64),
  ADD COLUMN condition_photo_uploaded_by uuid REFERENCES users(id),
  ADD COLUMN condition_photo_uploaded_at timestamptz,
  ADD CONSTRAINT marketplace_order_condition_complete CHECK (
    (condition_photo_url IS NULL AND condition_photo_sha256 IS NULL
      AND condition_photo_uploaded_by IS NULL AND condition_photo_uploaded_at IS NULL)
    OR (condition_photo_url IS NOT NULL AND length(condition_photo_url) > 0
      AND condition_photo_sha256 IS NOT NULL AND condition_photo_sha256 ~ '^[a-f0-9]{64}$'
      AND condition_photo_uploaded_by IS NOT NULL AND condition_photo_uploaded_at IS NOT NULL)
  );

CREATE OR REPLACE FUNCTION protect_marketplace_order_condition()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.condition_photo_url IS NOT NULL AND
     ROW(NEW.condition_photo_url, NEW.condition_photo_sha256, NEW.condition_photo_uploaded_by, NEW.condition_photo_uploaded_at)
       IS DISTINCT FROM
     ROW(OLD.condition_photo_url, OLD.condition_photo_sha256, OLD.condition_photo_uploaded_by, OLD.condition_photo_uploaded_at) THEN
    RAISE EXCEPTION 'Marketplace condition photo cannot be changed';
  END IF;
  IF OLD.condition_photo_url IS NULL AND NEW.condition_photo_url IS NOT NULL
     AND OLD.status IN ('delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Marketplace condition photo must precede pickup';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_marketplace_order_condition
  BEFORE UPDATE ON marketplace_orders
  FOR EACH ROW EXECUTE FUNCTION protect_marketplace_order_condition();
