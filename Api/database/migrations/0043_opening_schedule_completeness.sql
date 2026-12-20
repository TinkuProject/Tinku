-- Absence of a day's intervals cannot distinguish an unreported schedule from
-- a day explicitly closed. Do not label that absence as confirmed closure.
-- Merge overlapping/adjacent intervals so closing warnings describe real gaps.
CREATE OR REPLACE FUNCTION entity_opening_status(p_type text, p_id bigint, p_at timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH local_clock AS (SELECT p_at AT TIME ZONE 'America/La_Paz' AS clock_time),
  hours AS (SELECT * FROM opening_hours WHERE entity_type::text = p_type AND entity_id = p_id),
  today AS (SELECT h.* FROM hours h CROSS JOIN local_clock c WHERE h.week_day::text =
    (ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'])[extract(isodow FROM c.clock_time)::int]),
  slots AS (
    SELECT (c.clock_time::date + day.n + h.start_time::time) AT TIME ZONE 'America/La_Paz' AS starts,
           (c.clock_time::date + day.n + h.end_time::time) AT TIME ZONE 'America/La_Paz' AS ends
    FROM local_clock c CROSS JOIN generate_series(0, 7) day(n)
    JOIN hours h ON h.week_day::text = (ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'])
      [extract(isodow FROM c.clock_time::date + day.n)::int]
    WHERE h.end_time::time > h.start_time::time
  ), ordered AS (SELECT *, max(ends) OVER(ORDER BY starts,ends ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS previous_end FROM slots),
  grouped AS (SELECT *, sum(CASE WHEN previous_end IS NULL OR starts>previous_end THEN 1 ELSE 0 END)
    OVER(ORDER BY starts,ends) AS group_id FROM ordered),
  merged AS (SELECT min(starts) AS starts,max(ends) AS ends FROM grouped GROUP BY group_id),
  current_slot AS (SELECT min(ends) AS ends FROM merged WHERE starts<=p_at AND ends>p_at),
  next_slot AS (SELECT min(starts) AS starts FROM merged WHERE starts>p_at)
  SELECT jsonb_build_object(
    'known', EXISTS(SELECT 1 FROM today),
    'is_open', CASE WHEN EXISTS(SELECT 1 FROM today) THEN current_slot.ends IS NOT NULL ELSE NULL END,
    'state', CASE WHEN NOT EXISTS(SELECT 1 FROM hours) THEN 'unknown'
      WHEN NOT EXISTS(SELECT 1 FROM today) THEN 'unknown_today'
      WHEN current_slot.ends<=p_at+interval '30 minutes' THEN 'closes_soon'
      WHEN current_slot.ends IS NOT NULL THEN 'open' ELSE 'closed' END,
    'closes_at',current_slot.ends,'next_open_at',next_slot.starts,
    'timezone','America/La_Paz','computed_at',p_at)
  FROM current_slot CROSS JOIN next_slot;
$$;
