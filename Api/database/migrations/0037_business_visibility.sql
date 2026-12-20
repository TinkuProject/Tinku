-- Reputation is computed on read: edits, moderation and ownership changes
-- affect discovery immediately, without a job or a stored client score.
CREATE INDEX IF NOT EXISTS idx_reviews_business_visible
  ON reviews (entity_id) INCLUDE (user_id, rating)
  WHERE entity_type = 'business' AND status = 'visible';

CREATE OR REPLACE VIEW public_business_reviews AS
SELECT r.*
FROM reviews r
JOIN businesses b ON b.id = r.entity_id
WHERE r.entity_type = 'business'
  AND r.status = 'visible'
  AND r.user_id IS DISTINCT FROM b.owner_id;

CREATE OR REPLACE VIEW public_business_discovery AS
SELECT b.*,
       COALESCE(r.review_count, 0)::integer AS review_count,
       r.rating_average,
       -- Five neutral (3-star) observations temper small review samples.
       (COALESCE(r.rating_sum, 0) + 15.0)
         / (COALESCE(r.review_count, 0) + 5) AS visibility_score
FROM businesses b
LEFT JOIN (
  SELECT entity_id, COUNT(*) AS review_count,
         SUM(rating) AS rating_sum, AVG(rating) AS rating_average
  FROM public_business_reviews
  GROUP BY entity_id
) r ON r.entity_id = b.id
WHERE b.status = 'active' AND b.validated = true;

-- Preserve read access when the migration owner differs from the API role.
DO $$
DECLARE target record;
BEGIN
  FOR target IN
    SELECT DISTINCT grantee, table_name
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN ('businesses', 'reviews')
      AND privilege_type = 'SELECT' AND grantee <> 'PUBLIC'
  LOOP
    EXECUTE format('GRANT SELECT ON %I TO %I',
      CASE target.table_name WHEN 'businesses'
        THEN 'public_business_discovery' ELSE 'public_business_reviews' END,
      target.grantee);
  END LOOP;
END $$;
