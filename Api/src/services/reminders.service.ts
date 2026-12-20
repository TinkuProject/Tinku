import { query, withTransaction } from '../config/database.config';

export async function enqueueDueReminders() {
  await withTransaction(async () => {
    // Serializes selection/caps across API workers; inserts and push-queue trigger
    // commit together. Inbox deletion never resets the deduplication ledger.
    await query('SELECT pg_advisory_xact_lock(74210, 1)');
    await query(`WITH candidates AS (
      SELECT DISTINCT r.user_id, 'event' AS kind, e.id AS entity_id, e.start_date AS due_at,
        'Tu evento se acerca' AS title, 'Tu reserva para ' || e.name || ' comienza en menos de 24 horas. Revisa tu calendario y tickets.' AS message,
        'event' AS entity_type, '/myCalendar' AS route
      FROM reservations r JOIN events e ON e.id=r.event_id
      WHERE r.status='confirmed' AND e.status='active'
        AND e.start_date > CURRENT_TIMESTAMP + interval '5 minutes' AND e.start_date <= CURRENT_TIMESTAMP + interval '24 hours'
      UNION ALL
      SELECT buyer_id, 'pickup', id, pickup_expires_at, 'Tu retiro está por vencer',
        'El plazo para retirar el pedido #' || id::text || ' vence en menos de dos horas. Consulta su fecha límite.',
        'marketplace_order', '/myMarketplaceOrders'
      FROM marketplace_orders WHERE status='ready_for_pickup'
        AND pickup_expires_at > CURRENT_TIMESTAMP + interval '5 minutes' AND pickup_expires_at <= CURRENT_TIMESTAMP + interval '2 hours'
      UNION ALL
      SELECT s.user_id, 'subscription', s.id, s.end_date, 'Tu suscripción está por finalizar',
        'Tu período de suscripción finaliza en menos de tres días. Puedes revisar tus opciones en el monedero.',
        'user_subscription', '/walletBalance'
      FROM user_subscriptions s WHERE s.status='active' AND s.start_date <= CURRENT_TIMESTAMP
        AND s.end_date > CURRENT_TIMESTAMP AND s.end_date <= CURRENT_TIMESTAMP + interval '3 days'
        AND NOT EXISTS (SELECT 1 FROM user_subscriptions next WHERE next.user_id=s.user_id AND next.id<>s.id
          AND next.status='active' AND next.start_date <= s.end_date AND (next.end_date IS NULL OR next.end_date > s.end_date))
    ), eligible AS (
      SELECT c.*, row_number() OVER (PARTITION BY c.user_id ORDER BY c.due_at,c.kind,c.entity_id) AS position,
        (SELECT count(*) FROM notification_reminder_log l WHERE l.user_id=c.user_id AND l.created_at > now()-interval '24 hours') AS recent
      FROM candidates c JOIN users u ON u.id=c.user_id AND u.status='active' AND u.email_verified=true
      LEFT JOIN notification_preferences pref ON pref.user_id=c.user_id
      WHERE CASE c.kind WHEN 'event' THEN COALESCE(pref.event_reminders,true)
        WHEN 'pickup' THEN COALESCE(pref.pickup_reminders,true) ELSE COALESCE(pref.subscription_reminders,true) END
        AND NOT EXISTS (SELECT 1 FROM notification_reminder_log l WHERE l.user_id=c.user_id AND l.kind=c.kind
          AND l.entity_id=c.entity_id AND l.due_at=c.due_at)
    ), selected AS (SELECT * FROM eligible WHERE position+recent<=5 ORDER BY due_at,user_id LIMIT 200),
    claimed AS (INSERT INTO notification_reminder_log(user_id,kind,entity_id,due_at)
      SELECT user_id,kind,entity_id,due_at FROM selected ON CONFLICT DO NOTHING RETURNING *)
    INSERT INTO notifications(user_id,title,message,type,entity_type,entity_id,route)
      SELECT s.user_id,s.title,s.message,s.kind || '_reminder',s.entity_type,s.entity_id,s.route
      FROM selected s JOIN claimed c USING(user_id,kind,entity_id,due_at)`);
    await query("DELETE FROM business_engagement_receipts WHERE created_at < now()-interval '7 days'");
  });
}

export async function getReminderPreferences(userId: string) {
  const { rows } = await query(`SELECT COALESCE(p.event_reminders,true) AS event_reminders,
    COALESCE(p.pickup_reminders,true) AS pickup_reminders, COALESCE(p.subscription_reminders,true) AS subscription_reminders
    FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE u.id=$1`, [userId]);
  return rows[0];
}

export async function saveReminderPreferences(userId: string, preferences: {
  event_reminders: boolean; pickup_reminders: boolean; subscription_reminders: boolean;
}) {
  const { rows } = await query(`INSERT INTO notification_preferences(user_id,event_reminders,pickup_reminders,subscription_reminders)
    VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET event_reminders=EXCLUDED.event_reminders,
    pickup_reminders=EXCLUDED.pickup_reminders,subscription_reminders=EXCLUDED.subscription_reminders RETURNING
    event_reminders,pickup_reminders,subscription_reminders`,
    [userId,preferences.event_reminders,preferences.pickup_reminders,preferences.subscription_reminders]);
  return rows[0];
}
