const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

if (!process.env.TEST_DATABASE_URL) {
  test('fixed CRUD contracts require TEST_DATABASE_URL', { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const { dbPool, query } = require('../dist/config/database.config');
  const { PaymentActivityDAO } = require('../dist/dao/payment-activity.dao');
  const { EventTicketsDAO } = require('../dist/dao/event-tickets.dao');
  const { PgDbClient } = require('../dist/config/pg-supabase-client');
  const { ReviewsDAO } = require('../dist/dao/reviews.dao');

  test.after(() => dbPool.end());

  test('payment activity query handles empty user history and coin package schema', async () => {
    const result = await new PaymentActivityDAO().findMineActivityPage(randomUUID(), 10, 0);
    assert.deepEqual(result.rows, []);
    assert.equal(result.total, 0);
  });

  test('event ticket check-in returns a root status from the real PostgreSQL RPC', async () => {
    const id = randomUUID();
    await query(
      "INSERT INTO users (id, username, email, role, email_verified) VALUES ($1,$2,$3,'master',true)",
      [id, `checkin-${id}`, `${id}@tinku.test`]
    );
    try {
      const result = await new EventTicketsDAO(
        new PgDbClient({ userId: id, role: 'master' })
      ).checkIn({ token: 'unknown-ticket-token', event_id: 1, scanner_id: id });
      assert.equal(result.status, 'invalid');
      assert.equal(result.reason, 'ticket_not_found');
    } finally {
      await query('DELETE FROM users WHERE id=$1', [id]);
    }
  });

  test('product review notification lookups use the business owner relation', async () => {
    const reviews = new ReviewsDAO({});
    assert.equal(await reviews.getNotificationTargetForEntity('product', -1), null);
    assert.equal(await reviews.getNotificationTargetForReview(-1), null);
  });
}
