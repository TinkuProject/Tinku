CREATE TABLE review_reports (
  id bigserial PRIMARY KEY,
  review_id bigint NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL CHECK (length(reason) BETWEEN 10 AND 500),
  created_at timestamptz NOT NULL DEFAULT NOW(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users(id),
  resolution text,
  UNIQUE(review_id, reporter_id)
);
CREATE INDEX idx_review_reports_pending ON review_reports(review_id) WHERE resolved_at IS NULL;
DO $$
DECLARE target record;
BEGIN
  FOR target IN SELECT DISTINCT grantee FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND table_name = 'reviews' AND grantee <> 'PUBLIC'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON review_reports TO %I', target.grantee);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE review_reports_id_seq TO %I', target.grantee);
  END LOOP;
END $$;
