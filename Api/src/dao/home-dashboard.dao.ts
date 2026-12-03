import { query } from "../config/database.config";
import { UserRole } from "../constants/enums.constants";

export type PartnerHomeSummary = {
  total_sales: number;
  active_sales: number;
  delivered_sales: number;
  active_publications: number;
  sold_out_publications: number;
  pending_tasks: number;
};

export type WarehouseHomeSummary = {
  owned: number;
  pending_receptions: number;
  incoming_shipments: number;
  pending_deliveries: number;
};

export type AdminHomeSummary = {
  generated_at: string;
  general: {
    users: number; partners: number; active_businesses: number;
    active_events: number; active_transport_lines: number;
    active_places: number; categories: number; active_charging_points: number;
  };
  pending: {
    businesses: number; events: number; warehouses: number; claims: number;
    payments: number; updates: number; total: number; oldest_payment_days: number;
  };
  economy: {
    revenue_bob: number; revenue_last_30_days: number; revenue_previous_30_days: number;
    tinkus_sold: number; weighted_bob_per_tinku: number;
    approved_payments: number; pending_payments: number; rejected_payments: number;
    active_packages: number; active_plans: number;
  };
  quality: {
    places_without_images: number; businesses_without_contact: number;
    expired_active_events: number;
  };
  trend: Array<{ date: string; users: number; businesses: number; events: number; revenue_bob: number }>;
};

export class HomeDashboardDAO {
  async getPartnerSummary(
    userId: string,
    role: UserRole
  ): Promise<{
    partner: PartnerHomeSummary;
    warehouse: WarehouseHomeSummary;
  }> {
    const result = await query<PartnerHomeSummary & WarehouseHomeSummary>(
      `SELECT
         (
           SELECT COUNT(DISTINCT mo.id)
           FROM marketplace_orders mo
           JOIN marketplace_order_items moi ON moi.order_id = mo.id
           JOIN businesses b ON b.id = moi.business_id
           WHERE b.owner_id = $1
             AND mo.status <> 'cancelled'
         )::int AS total_sales,
         (
           SELECT COUNT(DISTINCT mo.id)
           FROM marketplace_orders mo
           JOIN marketplace_order_items moi ON moi.order_id = mo.id
           JOIN businesses b ON b.id = moi.business_id
           WHERE b.owner_id = $1
             AND mo.status IN ('paid', 'preparing', 'ready_for_pickup', 'in_delivery')
         )::int AS active_sales,
         (
           SELECT COUNT(DISTINCT mo.id)
           FROM marketplace_orders mo
           JOIN marketplace_order_items moi ON moi.order_id = mo.id
           JOIN businesses b ON b.id = moi.business_id
           WHERE b.owner_id = $1
             AND mo.status = 'delivered'
         )::int AS delivered_sales,
         (
           SELECT COUNT(*)
           FROM product_publications pp
           JOIN businesses b ON b.id = pp.business_id
           WHERE b.owner_id = $1
             AND pp.status = 'active'
         )::int AS active_publications,
         (
           SELECT COUNT(*)
           FROM product_publications pp
           JOIN businesses b ON b.id = pp.business_id
           WHERE b.owner_id = $1
             AND pp.status = 'sold_out'
         )::int AS sold_out_publications,
         (
           (SELECT COUNT(*) FROM businesses WHERE owner_id = $1 AND (status = 'pending' OR validated = false))
           + (SELECT COUNT(*) FROM events WHERE creator_id = $1 AND status = 'pending')
           + (SELECT COUNT(*) FROM warehouses WHERE owner_id = $1 AND status = 'pending')
           + (SELECT COUNT(*) FROM entity_updates WHERE creator_id = $1 AND status = 'pending')
           + (
               SELECT COUNT(*)
               FROM warehouse_stock_requests wsr
               JOIN businesses b ON b.id = wsr.business_id
               WHERE b.owner_id = $1 AND wsr.status = 'approved'
             )
         )::int AS pending_tasks,
         (
           SELECT COUNT(*) FROM warehouses WHERE owner_id = $1 AND status <> 'archived'
         )::int AS owned,
         (
           SELECT COUNT(*)
           FROM warehouse_stock_requests wsr
           JOIN warehouses w ON w.id = wsr.warehouse_id
           WHERE w.owner_id = $1 AND wsr.status = 'pending'
         )::int AS pending_receptions,
         (
           SELECT COUNT(*)
           FROM warehouse_stock_requests wsr
           JOIN warehouses w ON w.id = wsr.warehouse_id
           WHERE w.owner_id = $1 AND wsr.status = 'sent'
         )::int AS incoming_shipments,
         (
           SELECT COUNT(*)
           FROM deliveries d
           JOIN warehouses w ON w.id = d.warehouse_id
           WHERE w.owner_id = $1
             AND d.status IN ('pending', 'assigned', 'picked_up')
         )::int AS pending_deliveries`,
      [userId],
      { userId, role }
    );

    const row = result.rows[0];
    return {
      partner: {
        total_sales: row?.total_sales ?? 0,
        active_sales: row?.active_sales ?? 0,
        delivered_sales: row?.delivered_sales ?? 0,
        active_publications: row?.active_publications ?? 0,
        sold_out_publications: row?.sold_out_publications ?? 0,
        pending_tasks: row?.pending_tasks ?? 0,
      },
      warehouse: {
        owned: row?.owned ?? 0,
        pending_receptions: row?.pending_receptions ?? 0,
        incoming_shipments: row?.incoming_shipments ?? 0,
        pending_deliveries: row?.pending_deliveries ?? 0,
      },
    };
  }

  async getAdminSummary(
    userId: string,
    role: UserRole
  ): Promise<AdminHomeSummary> {
    const [summaryResult, trendResult] = await Promise.all([
      query<any>(
      `SELECT
         (SELECT COUNT(*) FROM users)::int AS users,
         (SELECT COUNT(*) FROM users WHERE role = 'partner')::int AS partners,
         (SELECT COUNT(*) FROM businesses WHERE status = 'active' AND validated = true)::int AS active_businesses,
         (SELECT COUNT(*) FROM events WHERE status = 'active')::int AS active_events,
         (SELECT COUNT(*) FROM transport_lines WHERE status = 'active')::int AS active_transport_lines,
         (SELECT COUNT(*) FROM tourist_places WHERE status = 'active')::int AS active_places,
         (SELECT COUNT(*) FROM categories WHERE status <> 'archived')::int AS categories,
         (SELECT COUNT(*) FROM charging_points WHERE status = 'active')::int AS active_charging_points,
         (SELECT COUNT(*) FROM businesses WHERE status = 'pending' OR validated = false)::int AS pending_businesses,
         (SELECT COUNT(*) FROM events WHERE status = 'pending')::int AS pending_events,
         (SELECT COUNT(*) FROM warehouses WHERE status = 'pending' OR validated = false)::int AS pending_warehouses,
         (SELECT COUNT(*) FROM business_claim_requests WHERE status = 'pending')::int AS pending_claims,
         (SELECT COUNT(*) FROM payment_requests WHERE status = 'pending')::int AS pending_payments,
         (SELECT COUNT(*) FROM entity_updates WHERE status = 'pending')::int AS pending_updates,
         COALESCE((SELECT FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - MIN(created_at))) / 86400)::int
                   FROM payment_requests WHERE status = 'pending'), 0) AS oldest_payment_days,
         COALESCE((SELECT SUM(p.amount)::numeric FROM payment_requests pr
                   JOIN payments p ON p.id = pr.payment_id
                   WHERE pr.status = 'approved' AND p.currency = 'BOB'), 0) AS revenue_bob,
         COALESCE((SELECT SUM(p.amount)::numeric FROM payment_requests pr
                   JOIN payments p ON p.id = pr.payment_id
                   WHERE pr.status = 'approved' AND p.currency = 'BOB'
                     AND pr.created_at >= CURRENT_TIMESTAMP - INTERVAL '30 days'), 0) AS revenue_last_30_days,
         COALESCE((SELECT SUM(p.amount)::numeric FROM payment_requests pr
                   JOIN payments p ON p.id = pr.payment_id
                   WHERE pr.status = 'approved' AND p.currency = 'BOB'
                     AND pr.created_at >= CURRENT_TIMESTAMP - INTERVAL '60 days'
                     AND pr.created_at < CURRENT_TIMESTAMP - INTERVAL '30 days'), 0) AS revenue_previous_30_days,
         COALESCE((SELECT SUM(ft.amount)::bigint FROM financial_transactions ft
                   JOIN payments p ON p.id = ft.payment_id
                   WHERE ft.type IN ('purchase', 'reward') AND ft.status = 'approved'
                     AND p.type = 'coin_purchase' AND p.status = 'approved'), 0) AS tinkus_sold,
         (SELECT COUNT(*) FROM payment_requests WHERE status = 'approved')::int AS approved_payments,
         (SELECT COUNT(*) FROM payment_requests WHERE status = 'rejected')::int AS rejected_payments,
         (SELECT COUNT(*) FROM coin_packages WHERE status = 'active')::int AS active_packages,
         (SELECT COUNT(*) FROM subscription_plans WHERE status = 'active')::int AS active_plans,
         (SELECT COUNT(*) FROM tourist_places tp WHERE tp.status = 'active' AND NOT EXISTS (
            SELECT 1 FROM media m WHERE m.entity_type = 'tourist_place' AND m.entity_id = tp.id::text
         ))::int AS places_without_images,
         (SELECT COUNT(*) FROM businesses WHERE status = 'active'
            AND NULLIF(TRIM(COALESCE(phone, '')), '') IS NULL
            AND NULLIF(TRIM(COALESCE(email, '')), '') IS NULL
            AND NULLIF(TRIM(COALESCE(website, '')), '') IS NULL)::int AS businesses_without_contact,
         (SELECT COUNT(*) FROM events WHERE status = 'active' AND end_date < CURRENT_TIMESTAMP)::int AS expired_active_events`,
      [],
      { userId, role }
      ),
      query<any>(
        `SELECT day::date::text AS date,
           (SELECT COUNT(*) FROM users WHERE created_at::date = day::date)::int AS users,
           (SELECT COUNT(*) FROM businesses WHERE created_at::date = day::date)::int AS businesses,
           (SELECT COUNT(*) FROM events WHERE created_at::date = day::date)::int AS events,
           COALESCE((SELECT SUM(p.amount)::numeric FROM payment_requests pr
                     JOIN payments p ON p.id = pr.payment_id
                     WHERE pr.status = 'approved' AND p.currency = 'BOB'
                       AND pr.created_at::date = day::date), 0) AS revenue_bob
         FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') day
         ORDER BY day`,
        [],
        { userId, role }
      ),
    ]);

    const row = summaryResult.rows[0] ?? {};
    const pending = {
      businesses: Number(row.pending_businesses ?? 0), events: Number(row.pending_events ?? 0),
      warehouses: Number(row.pending_warehouses ?? 0), claims: Number(row.pending_claims ?? 0),
      payments: Number(row.pending_payments ?? 0), updates: Number(row.pending_updates ?? 0),
      oldest_payment_days: Number(row.oldest_payment_days ?? 0), total: 0,
    };
    pending.total = pending.businesses + pending.events + pending.warehouses + pending.claims + pending.payments + pending.updates;
    const revenue = Number(row.revenue_bob ?? 0);
    const tinkus = Number(row.tinkus_sold ?? 0);

    return {
      generated_at: new Date().toISOString(),
      general: {
        users: Number(row.users ?? 0), partners: Number(row.partners ?? 0),
        active_businesses: Number(row.active_businesses ?? 0), active_events: Number(row.active_events ?? 0),
        active_transport_lines: Number(row.active_transport_lines ?? 0), active_places: Number(row.active_places ?? 0),
        categories: Number(row.categories ?? 0), active_charging_points: Number(row.active_charging_points ?? 0),
      },
      pending,
      economy: {
        revenue_bob: revenue, revenue_last_30_days: Number(row.revenue_last_30_days ?? 0),
        revenue_previous_30_days: Number(row.revenue_previous_30_days ?? 0), tinkus_sold: tinkus,
        weighted_bob_per_tinku: tinkus > 0 ? revenue / tinkus : 0,
        approved_payments: Number(row.approved_payments ?? 0), pending_payments: pending.payments,
        rejected_payments: Number(row.rejected_payments ?? 0), active_packages: Number(row.active_packages ?? 0),
        active_plans: Number(row.active_plans ?? 0),
      },
      quality: {
        places_without_images: Number(row.places_without_images ?? 0),
        businesses_without_contact: Number(row.businesses_without_contact ?? 0),
        expired_active_events: Number(row.expired_active_events ?? 0),
      },
      trend: trendResult.rows.map((item) => ({
        date: item.date, users: Number(item.users ?? 0), businesses: Number(item.businesses ?? 0),
        events: Number(item.events ?? 0), revenue_bob: Number(item.revenue_bob ?? 0),
      })),
    };
  }
}
