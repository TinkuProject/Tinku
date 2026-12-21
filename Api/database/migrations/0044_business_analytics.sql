-- Preserve legacy counters and mark when client-side source separation begins.
ALTER TABLE business_engagement_daily
  DROP CONSTRAINT business_engagement_daily_action_check;
ALTER TABLE business_engagement_daily ADD CONSTRAINT business_engagement_daily_action_check
  CHECK (action IN ('impression','boost_impression','detail_open','product_open',
    'whatsapp','directions','website','marketplace'));

CREATE TABLE business_analytics_tracking (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  started_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO business_analytics_tracking(singleton) VALUES (true);
DO $$ DECLARE target record; BEGIN
  FOR target IN SELECT DISTINCT grantee FROM information_schema.role_table_grants
    WHERE table_schema='public' AND table_name='business_engagement_daily'
      AND privilege_type='SELECT' AND grantee <> 'PUBLIC'
  LOOP
    EXECUTE format('GRANT SELECT ON business_analytics_tracking TO %I', target.grantee);
  END LOOP;
END $$;
