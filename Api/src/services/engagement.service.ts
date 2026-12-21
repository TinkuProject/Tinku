import { query, withTransaction } from '../config/database.config';
import { Actor, isPrivileged } from '../helper/role.helper';
import { z } from 'zod';
import { ANALYTICS_POLICY } from '../generated/analytics-policy';

export const engagementSchema = z.object({ events: z.array(z.object({
  event_id: z.uuid(), business_id: z.number().int().positive(),
  action: z.enum(ANALYTICS_POLICY.actions),
  boost_id: z.number().int().positive().optional(),
})).min(1).max(50) });

export async function recordEngagement(input: z.infer<typeof engagementSchema>, actor?: Actor) {
  await withTransaction(async () => {
    await query(`WITH input AS (
      SELECT DISTINCT ON (event_id) * FROM jsonb_to_recordset($1::jsonb)
        AS e(event_id uuid,business_id bigint,action text,boost_id bigint)
    ), eligible AS (
      SELECT e.* FROM input e JOIN businesses b ON b.id=e.business_id
      WHERE b.status='active' AND b.validated=true AND ($2::uuid IS NULL OR b.owner_id IS DISTINCT FROM $2::uuid)
        AND (e.action<>'boost_impression' OR EXISTS (SELECT 1 FROM boosts bo WHERE bo.id=e.boost_id
          AND bo.entity_type='business' AND bo.entity_id=b.id AND bo.status='active'
          AND bo.start_date<=CURRENT_TIMESTAMP AND bo.end_date>CURRENT_TIMESTAMP))
    ), accepted AS (
      INSERT INTO business_engagement_receipts(event_id) SELECT event_id FROM eligible
      ON CONFLICT DO NOTHING RETURNING event_id
    ), recorded AS (INSERT INTO business_engagement_daily(business_id,day,action,event_count)
      SELECT e.business_id,CURRENT_DATE,e.action,count(*) FROM eligible e JOIN accepted a USING(event_id)
      GROUP BY e.business_id,e.action ON CONFLICT(business_id,day,action)
      DO UPDATE SET event_count=business_engagement_daily.event_count+EXCLUDED.event_count
      RETURNING business_id,action
    ) SELECT register_business_view(e.business_id)
      FROM eligible e JOIN accepted a USING(event_id)
      JOIN recorded r ON r.business_id=e.business_id AND r.action=e.action
      WHERE e.action IN ('detail_open','product_open')`,
      [JSON.stringify(input.events), actor?.id ?? null]);
  });
}

export async function engagementSummary(actor: Actor, days = 30) {
  const owner = isPrivileged(actor.role) ? null : actor.id;
  const { rows } = await query(`WITH owned AS (SELECT id FROM businesses WHERE ($1::uuid IS NULL OR owner_id=$1)),
    actions AS (SELECT d.action,sum(d.event_count) AS count FROM business_engagement_daily d
      JOIN owned b ON b.id=d.business_id WHERE d.day>=CURRENT_DATE-($2::integer-1) GROUP BY d.action)
    SELECT COALESCE((SELECT jsonb_object_agg(action,count) FROM actions),'{}'::jsonb) AS actions,
      COALESCE((SELECT sum(v.views_count) FROM business_view_daily v JOIN owned b ON b.id=v.business_id
        WHERE v.day>=CURRENT_DATE-($2::integer-1)),0) AS detail_views,
      (SELECT count(DISTINCT mo.id) FROM marketplace_orders mo JOIN marketplace_order_items oi ON oi.order_id=mo.id
        JOIN owned b ON b.id=oi.business_id WHERE mo.status='delivered'
          AND mo.created_at>=CURRENT_DATE-($2::integer-1)) AS delivered_orders`, [owner,days]);
  return { days, timezone: 'UTC', ...rows[0] };
}
