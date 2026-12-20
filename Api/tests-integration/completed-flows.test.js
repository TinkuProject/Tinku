const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');

if (!process.env.TEST_DATABASE_URL) {
  test('completed flows require an isolated database', { skip: true }, () => {});
} else {
  assert.match(new URL(process.env.TEST_DATABASE_URL).pathname, /^\/tinku_security_test_[a-f0-9]+$/);
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const { query, dbPool } = require('../dist/config/database.config');
  const { PgDbClient } = require('../dist/config/pg-supabase-client');
  const { BusinessesDAO } = require('../dist/dao/businesses.dao');
  const { EventsDAO } = require('../dist/dao/events.dao');
  const { BoostsDAO } = require('../dist/dao/boosts.dao');
  const { ReviewsDAO } = require('../dist/dao/reviews.dao');
  const { ReviewsService } = require('../dist/services/reviews.service');
  const { MarketplaceDAO } = require('../dist/dao/marketplace.dao');
  const { PaymentRequestDAO } = require('../dist/dao/payment-requests.dao');
  const { PaymentRequestService } = require('../dist/services/payment-requests.service');
  const { PaymentsDAO } = require('../dist/dao/payments.dao');
  const { MediaDAO } = require('../dist/dao/media.dao');
  const { PaymentsController } = require('../dist/controllers/payments.controller');
  const db = new PgDbClient();
  test.after(() => dbPool.end());
  async function user(role = 'user') {
    const name = randomUUID();
    const row = (await query('INSERT INTO users(username,email,role,email_verified) VALUES ($1,$2,$3,true) RETURNING *', [name, `${name}@tinku.test`, role])).rows[0];
    await query('INSERT INTO wallets(user_id,balance) VALUES ($1,0)', [row.id]);
    return row;
  }
  async function fixture() {
    const owner = await user('partner');
    const buyer = await user();
    const admin = await user('admin');
    const category = (await query("INSERT INTO categories(name,entity_type,business_type) VALUES ($1,'business','business') RETURNING id", [randomUUID()])).rows[0].id;
    const business = (await query(`INSERT INTO businesses(category_id,owner_id,name,business_type,address,location,validated,status)
      VALUES ($1,$2,$3,'business','Test address',ST_GeogFromText('POINT(-66 -17)'),true,'active') RETURNING *`, [category, owner.id, randomUUID()])).rows[0];
    return { owner, buyer, admin, category, business };
  }
  async function manual(f, type, target, amount = 10, proofHash = null) {
    const payment = (await query(`INSERT INTO payments(user_id,method,type,amount,currency,proof_sha256)
      VALUES ($1,'qr',$2,$3,'BOB',$4) RETURNING *`, [f.buyer.id, type, amount, proofHash])).rows[0];
    const request = (await query(`INSERT INTO payment_requests(user_id,payment_id,type,target_id)
      VALUES ($1,$2,$3,$4) RETURNING *`, [f.buyer.id, payment.id, type, target])).rows[0];
    await query("INSERT INTO media(entity_type,entity_id,url,type) VALUES ('payment',$1,$2,'image')", [String(payment.id), `https://storage.googleapis.com/test/payment/${payment.id}/proof.webp`]);
    return { payment, request };
  }
  function approval(f) {
    const adminDb = new PgDbClient({ userId: f.admin.id, role: 'admin' });
    return new PaymentRequestService(new PaymentRequestDAO(db), new PaymentsDAO(db), new MediaDAO(db), adminDb,
      { createSafely: async () => {}, broadcastToAdmins: async () => [] });
  }

  test('public proximity and active boosts reject unapproved or suspended businesses', async () => {
    const f = await fixture();
    await query(`INSERT INTO boosts(entity_type,entity_id,start_date,end_date,status)
      VALUES ('business',$1,NOW()-interval '1 minute',NOW()+interval '1 day','active')`, [f.business.id]);
    assert.ok((await new BoostsDAO(db).findActive()).some(b => b.entity_id === f.business.id));
    await query('UPDATE businesses SET validated=false WHERE id=$1', [f.business.id]);
    assert.ok(!(await new BoostsDAO(db).findActive()).some(b => b.entity_id === f.business.id));
    const nearby = await query('SELECT * FROM get_nearby_entities(-17::double precision,-66::double precision,100)');
    assert.ok(!nearby.rows.some(b => b.entity_type === 'business' && b.entity_id === f.business.id));
  });

  test('reputation excludes owner ratings; reports require moderation before changing visibility', async () => {
    const f = await fixture();
    const service = new ReviewsService(new ReviewsDAO(db));
    await assert.rejects(service.create(f.owner.id, { entity_type: 'business', entity_id: f.business.id, rating: 5 }), e => e.statusCode === 403);
    const review = await service.create(f.buyer.id, { entity_type: 'business', entity_id: f.business.id, rating: 5 });
    const score = async () => (await query('SELECT visibility_score FROM public_business_discovery WHERE id=$1', [f.business.id])).rows[0].visibility_score;
    assert.ok(await score() > 3);
    await service.report(review.id, f.owner, 'Contenido que requiere una revision');
    assert.ok(await score() > 3);
    assert.ok((await service.moderationQueue(f.admin)).some(r => r.id === review.id));
    await assert.rejects(service.moderate(review.id, f.owner, 'hidden', 'Intento sin permisos'), e => e.statusCode === 403);
    await service.moderate(review.id, f.admin, 'hidden', 'Comentario fuera de las normas');
    assert.equal(await score(), 3);
    await service.moderate(review.id, f.admin, 'visible', 'Revision completada sin infraccion');
    assert.ok(await score() > 3);
    assert.equal((await query("SELECT COUNT(*)::int AS count FROM audit_logs WHERE action='review_moderated' AND entity_id=$1", [review.id])).rows[0].count, 2);
  });

  test('reputation ordering applies before category pagination', async () => {
    const f = await fixture();
    const other = (await query(`INSERT INTO businesses(category_id,name,business_type,address,location,validated,status)
      VALUES ($1,$2,'business','Other address',ST_GeogFromText('POINT(-66 -17)'),true,'active') RETURNING id`, [f.category, randomUUID()])).rows[0].id;
    await query("INSERT INTO reviews(user_id,entity_type,entity_id,rating) VALUES ($1,'business',$2,5)", [f.buyer.id, f.business.id]);
    const dao = new BusinessesDAO(db);
    assert.deepEqual((await dao.findActiveValidated(1, 0, { categoryId: f.category })).map(b => b.id), [f.business.id]);
    assert.deepEqual((await dao.findActiveValidated(1, 1, { categoryId: f.category })).map(b => b.id), [other]);
  });

  test('finished events appear only in requested history and remain readable', async () => {
    const f = await fixture();
    const category = (await query("INSERT INTO categories(name,entity_type) VALUES ($1,'event') RETURNING id", [randomUUID()])).rows[0].id;
    const id = (await query(`INSERT INTO events(creator_id,category_id,name,start_date,end_date,address,location,status)
      VALUES ($1,$2,$3,NOW()+interval '1 hour',NOW()+interval '2 hours','Test address',ST_GeogFromText('POINT(-66 -17)'),'finished') RETURNING id`, [f.owner.id, category, randomUUID()])).rows[0].id;
    const events = new EventsDAO(db);
    assert.equal((await events.findAll(10, 0, true, { categoryId: category })).length, 0);
    assert.equal((await events.findAll(10, 0, true, { categoryId: category, includePast: true }))[0].id, id);
    assert.equal(await events.countAll(true, { categoryId: category, includePast: true }), 1);
    assert.equal((await events.findPublicById({ id })).id, id);
  });

  test('statistics use calendar days and fill gaps with zero', async () => {
    const f = await fixture();
    await query(`INSERT INTO business_view_daily(business_id,day,views_count)
      VALUES ($1,CURRENT_DATE,2),($1,CURRENT_DATE-100,999)`, [f.business.id]);
    const stats = await new MarketplaceDAO().getBusinessViewStats(f.business.id, 7);
    assert.equal(stats.daily.length, 7);
    assert.equal(stats.daily.reduce((sum, day) => sum + Number(day.views_count), 0), 2);
  });

  test('subscription renewals queue periods without losing paid time', async () => {
    const f = await fixture();
    const plan = (await query("INSERT INTO subscription_plans(name,price,duration_months,included_tinku) VALUES ($1,10,1,0) RETURNING id", [randomUUID()])).rows[0].id;
    const one = await manual(f, 'subscription', plan);
    await approval(f).approve(f.admin.id, { requestId: one.request.id });
    const two = await manual(f, 'subscription', plan);
    await approval(f).approve(f.admin.id, { requestId: two.request.id });
    const periods = (await query("SELECT * FROM user_subscriptions WHERE user_id=$1 ORDER BY start_date", [f.buyer.id])).rows;
    assert.equal(periods.length, 2);
    assert.equal(periods[1].start_date.getTime(), periods[0].end_date.getTime());
    await assert.rejects(query("INSERT INTO user_subscriptions(user_id,plan_id,start_date,end_date,status) VALUES ($1,$2,NOW(),NOW()+interval '1 day','active')", [f.buyer.id, plan]), e => e.code === '23P01');
  });

  test('duplicate receipts and bank references cannot credit a second payment', async () => {
    const f = await fixture();
    const pack = (await query('INSERT INTO coin_packages(name,tinkus_amount,cash_amount) VALUES ($1,10,10) RETURNING id', [randomUUID()])).rows[0].id;
    const hash = randomBytes(32).toString('hex');
    const one = await manual(f, 'coin_purchase', pack, 10, hash);
    await assert.rejects(manual(f, 'coin_purchase', pack, 10, hash), e => e.code === '23505');
    await assert.rejects(approval(f).approve(f.admin.id, { requestId: one.request.id }), e => e.statusCode === 400);
    const bank = randomUUID();
    await approval(f).approve(f.admin.id, { requestId: one.request.id, bank_code: bank, bank_reference: 'REF-123456' });
    const two = await manual(f, 'coin_purchase', pack, 10, randomBytes(32).toString('hex'));
    await assert.rejects(approval(f).approve(f.admin.id, { requestId: two.request.id, bank_code: bank, bank_reference: 'REF123456' }), e => e.code === '23505');
    assert.equal((await query('SELECT balance FROM wallets WHERE user_id=$1', [f.buyer.id])).rows[0].balance, 10);
    assert.equal((await query('SELECT status FROM payments WHERE id=$1', [two.payment.id])).rows[0].status, 'pending');
  });

  test('attempt recovery returns only the authenticated account payment', async () => {
    const f = await fixture();
    const key = randomUUID();
    const payment = (await query("INSERT INTO payments(user_id,method,type,amount,stripe_client_request_id) VALUES ($1,'gateway','coin_purchase',10,$2) RETURNING id", [f.buyer.id, key])).rows[0].id;
    const controller = new PaymentsController();
    async function recover(actor) {
      let code = 200; let data;
      await controller.recoverAttempt({ params: { key }, user: actor }, { setHeader() {}, status(value) { code = value; return this; }, send() {}, json(value) { data = value; } });
      return { code, data };
    }
    assert.equal((await recover(f.buyer)).data.id, payment);
    assert.equal((await recover(f.owner)).code, 204);
  });
}
