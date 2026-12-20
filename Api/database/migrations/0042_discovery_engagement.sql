-- Opening hours are local Bolivian wall-clock times; business/event timestamps
-- elsewhere retain their existing UTC convention.
CREATE OR REPLACE FUNCTION entity_opening_status(p_type text, p_id bigint, p_at timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH local_clock AS (SELECT p_at AT TIME ZONE 'America/La_Paz' AS at),
  hours AS (SELECT * FROM opening_hours WHERE entity_type::text = p_type AND entity_id = p_id),
  slots AS (
    SELECT (c.at::date + day.n + h.start_time::time) AT TIME ZONE 'America/La_Paz' AS starts,
           (c.at::date + day.n + h.end_time::time) AT TIME ZONE 'America/La_Paz' AS ends
    FROM local_clock c CROSS JOIN generate_series(0, 7) day(n)
    JOIN hours h ON h.week_day::text = (ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'])
      [extract(isodow FROM c.at::date + day.n)::int]
    WHERE h.end_time::time > h.start_time::time
  ), current_slot AS (SELECT min(ends) AS ends FROM slots WHERE starts <= p_at AND ends > p_at),
  next_slot AS (SELECT min(starts) AS starts FROM slots WHERE starts > p_at)
  SELECT jsonb_build_object(
    'known', EXISTS(SELECT 1 FROM hours),
    'is_open', CASE WHEN EXISTS(SELECT 1 FROM hours) THEN current_slot.ends IS NOT NULL ELSE NULL END,
    'state', CASE WHEN NOT EXISTS(SELECT 1 FROM hours) THEN 'unknown'
      WHEN current_slot.ends <= p_at + interval '30 minutes' THEN 'closes_soon'
      WHEN current_slot.ends IS NOT NULL THEN 'open' ELSE 'closed' END,
    'closes_at', current_slot.ends, 'next_open_at', next_slot.starts,
    'timezone', 'America/La_Paz', 'computed_at', p_at)
  FROM current_slot CROSS JOIN next_slot;
$$;
CREATE INDEX IF NOT EXISTS idx_opening_hours_entity_day ON opening_hours(entity_type, entity_id, week_day);

CREATE TABLE notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  event_reminders boolean NOT NULL DEFAULT true,
  pickup_reminders boolean NOT NULL DEFAULT true,
  subscription_reminders boolean NOT NULL DEFAULT true
);
-- Kept separately from notifications: deleting the inbox must not resend reminders.
CREATE TABLE notification_reminder_log (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  entity_id bigint NOT NULL,
  due_at timestamp NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, entity_id, due_at)
);
CREATE INDEX idx_reminder_log_user_created ON notification_reminder_log(user_id, created_at);

CREATE TABLE business_engagement_daily (
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT CURRENT_DATE,
  action text NOT NULL CHECK(action IN ('impression','boost_impression','whatsapp','directions','website','marketplace')),
  event_count bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, day, action)
);
CREATE TABLE business_engagement_receipts (
  event_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_engagement_receipts_created ON business_engagement_receipts(created_at);

DO $$ DECLARE target record; BEGIN
  FOR target IN SELECT DISTINCT grantee FROM information_schema.role_table_grants
    WHERE table_schema='public' AND table_name='notifications' AND privilege_type='INSERT' AND grantee <> 'PUBLIC'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON notification_preferences, notification_reminder_log, business_engagement_daily, business_engagement_receipts TO %I', target.grantee);
  END LOOP;
END $$;
