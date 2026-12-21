import { query } from '../config/database.config';

export class BusinessAnalyticsDAO {
  async getBusinessForReport(businessId: number) {
    return (await query<{ id: number; name: string; owner_id: string | null }>(
      'SELECT id, name, owner_id FROM businesses WHERE id=$1 FOR SHARE', [businessId],
    )).rows[0];
  }

  async getDaily(businessId: number, days: number) {
    return (await query(`WITH calendar AS (
      SELECT day::date AS day FROM generate_series(
        CURRENT_DATE-($2::integer*2-1), CURRENT_DATE, interval '1 day') AS dates(day)
    ), actions AS (
      SELECT day, jsonb_object_agg(action,event_count) AS counts
      FROM business_engagement_daily WHERE business_id=$1
        AND day BETWEEN CURRENT_DATE-($2::integer*2-1) AND CURRENT_DATE GROUP BY day
    ), orders AS (
      SELECT mo.created_at::date AS day, count(DISTINCT mo.id) AS delivered_orders
      FROM marketplace_orders mo JOIN marketplace_order_items oi ON oi.order_id=mo.id
      WHERE oi.business_id=$1 AND mo.status='delivered'
        AND mo.created_at>=CURRENT_DATE-($2::integer*2-1)
        AND mo.created_at<CURRENT_DATE+1 GROUP BY mo.created_at::date
    ) SELECT to_char(c.day,'YYYY-MM-DD') AS day,
        c.day>=CURRENT_DATE-($2::integer-1) AS current_period,
        COALESCE(a.counts,'{}'::jsonb) AS counts,
        COALESCE(v.views_count,0) AS views,
        COALESCE(o.delivered_orders,0) AS delivered_orders,
        (SELECT started_at FROM business_analytics_tracking WHERE singleton) AS breakdown_since
      FROM calendar c LEFT JOIN actions a ON a.day=c.day
      LEFT JOIN business_view_daily v ON v.business_id=$1 AND v.day=c.day
      LEFT JOIN orders o ON o.day=c.day ORDER BY c.day`, [businessId, days])).rows;
  }
}
