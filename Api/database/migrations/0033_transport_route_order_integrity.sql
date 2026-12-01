WITH ordered_routes AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY transport_line_id, direction
      ORDER BY stop_order, id
    ) - 1 AS normalized_order
  FROM transport_routes
)
UPDATE transport_routes AS route
SET stop_order = ordered.normalized_order
FROM ordered_routes AS ordered
WHERE route.id = ordered.id
  AND route.stop_order IS DISTINCT FROM ordered.normalized_order;

CREATE UNIQUE INDEX IF NOT EXISTS uq_transport_routes_line_direction_order
  ON transport_routes (transport_line_id, direction, stop_order);

UPDATE transport_lines AS line
SET
  status = CASE
    WHEN route_counts.outbound_count >= 2 THEN 'active'::basic_status
    ELSE 'inactive'::basic_status
  END,
  updated_at = CURRENT_TIMESTAMP
FROM (
  SELECT
    line_id,
    COUNT(route.id) FILTER (WHERE route.direction = 'outbound') AS outbound_count
  FROM (
    SELECT id AS line_id
    FROM transport_lines
    WHERE status <> 'archived'
  ) AS managed_lines
  LEFT JOIN transport_routes AS route
    ON route.transport_line_id = managed_lines.line_id
  GROUP BY line_id
) AS route_counts
WHERE line.id = route_counts.line_id
  AND line.status <> 'archived';

CREATE OR REPLACE FUNCTION move_transport_route_point(
  p_route_id bigint,
  p_move text
)
RETURNS SETOF transport_routes
LANGUAGE plpgsql
AS $$
DECLARE
  current_route transport_routes%ROWTYPE;
  adjacent_route transport_routes%ROWTYPE;
  target_order integer;
BEGIN
  IF p_move NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'Invalid route point movement';
  END IF;

  SELECT * INTO current_route
  FROM transport_routes
  WHERE id = p_route_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  target_order := current_route.stop_order + CASE WHEN p_move = 'up' THEN -1 ELSE 1 END;
  IF target_order < 0 THEN
    RETURN QUERY SELECT * FROM transport_routes WHERE id = p_route_id;
    RETURN;
  END IF;

  SELECT * INTO adjacent_route
  FROM transport_routes
  WHERE transport_line_id = current_route.transport_line_id
    AND direction = current_route.direction
    AND stop_order = target_order
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT * FROM transport_routes WHERE id = p_route_id;
    RETURN;
  END IF;

  UPDATE transport_routes SET stop_order = -1 WHERE id = adjacent_route.id;
  UPDATE transport_routes SET stop_order = target_order WHERE id = current_route.id;
  UPDATE transport_routes SET stop_order = current_route.stop_order WHERE id = adjacent_route.id;

  RETURN QUERY SELECT * FROM transport_routes WHERE id = p_route_id;
END;
$$;
