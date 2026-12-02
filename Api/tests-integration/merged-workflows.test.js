const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

if (!process.env.TEST_DATABASE_URL) {
  test('merged workflows require an isolated database', { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const { query, dbPool } = require('../dist/config/database.config');
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const sharp = require('sharp');
  const { StorageService } = require('../dist/services/storage.service');
  const { handleError } = require('../dist/utils/handleError');
  let server, base, admin, master, partner, otherPartner, category, business, png;
  let failUpload = false;

  async function user(role) {
    const name = randomUUID();
    const account = (await query(
      'INSERT INTO users(username,email,role,email_verified) VALUES ($1,$2,$3,true) RETURNING *',
      [name, `${name}@tinku.test`, role]
    )).rows[0];
    await query('INSERT INTO wallets(user_id,balance) VALUES ($1,1000000)', [account.id]);
    account.token = jwt.sign({ sub: account.id }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
    return account;
  }

  async function request(path, actor, method = 'GET', data, key) {
    const headers = {};
    if (actor) headers.Authorization = `Bearer ${actor.token}`;
    if (key) headers['Idempotency-Key'] = key;
    let body = data;
    if (data !== undefined && !(data instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(data);
    }
    const response = await fetch(`${base}${path}`, { method, headers, body });
    return { status: response.status, data: await response.json(), headers: response.headers };
  }

  test.before(async () => {
    admin = await user('admin');
    master = await user('master');
    partner = await user('partner');
    otherPartner = await user('partner');
    category = (await query("INSERT INTO categories(name,entity_type) VALUES ($1,'event') RETURNING id", [randomUUID()])).rows[0].id;
    const businessCategory = (await query("INSERT INTO categories(name,entity_type,business_type) VALUES ($1,'business','business') RETURNING id", [randomUUID()])).rows[0].id;
    business = (await query(`INSERT INTO businesses(category_id,name,business_type,address,location,status)
      VALUES ($1,$2,'business','Merge test address',ST_GeogFromText('POINT(-66 -17)'),'active') RETURNING id`,
      [businessCategory, randomUUID()])).rows[0].id;
    png = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#0077b6' } }).png().toBuffer();
    StorageService.uploadFile = async ({ filePath }) => {
      if (failUpload) throw new Error('Simulated storage failure');
      return StorageService.buildPublicUrl(filePath);
    };
    StorageService.deleteFile = async () => {};
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    for (const route of ['subscription-plans', 'events', 'warehouses', 'business-claim-requests', 'payment-requests']) {
      app.use(`/${route}`, require(`../dist/routes/${route}.routes`).default);
    }
    app.use((err, req, res, _next) => handleError(res, err, req));
    server = await new Promise(resolve => { const value = app.listen(0, '127.0.0.1', () => resolve(value)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  test.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await dbPool.end();
  });

  const planInput = () => ({ name: randomUUID(), price: 20, currency: 'BOB', duration_months: 1, included_tinku: 10 });

  test('public plans stay active-only while the authenticated admin list includes all statuses', async () => {
    const ids = [];
    for (const status of ['active', 'inactive', 'archived']) {
      ids.push((await query(`INSERT INTO subscription_plans(name,price,currency,included_tinku,status)
        VALUES ($1,20,'BOB',10,$2) RETURNING id`, [randomUUID(), status])).rows[0].id);
    }
    const publicList = await request('/subscription-plans');
    assert.equal(publicList.status, 200);
    assert.ok(publicList.data.every(plan => plan.status === 'active'));
    assert.ok(publicList.data.some(plan => plan.id === ids[0]));
    assert.equal((await request('/subscription-plans/admin/all')).status, 401);
    assert.equal((await request('/subscription-plans/admin/all', partner)).status, 403);
    for (const actor of [admin, master]) {
      const all = await request('/subscription-plans/admin/all', actor);
      assert.equal(all.status, 200);
      assert.equal(all.headers.get('cache-control'), 'no-store');
      assert.ok(ids.every(id => all.data.some(plan => plan.id === id)));
    }
  });

  test('plan create, deactivate, activate and archive retain their existing behavior', async () => {
    assert.equal((await request('/subscription-plans', partner, 'POST', planInput())).status, 403);
    const created = await request('/subscription-plans', admin, 'POST', planInput());
    assert.equal(created.status, 201);
    const path = `/subscription-plans/${created.data.id}`;
    assert.equal((await request(path, admin, 'PATCH', { status: 'inactive' })).status, 200);
    assert.equal((await request(path, admin, 'PATCH', { status: 'active' })).status, 200);
    assert.equal((await request(`${path}/archive`, admin, 'PATCH')).status, 200);
    assert.equal((await request(path, admin, 'PATCH', { status: 'active' })).status, 409);
    assert.equal((await request(`${path}/archive`, admin, 'PATCH')).status, 409);
  });

  test('the merged plan route accepts multipart atomically and coalesces retries', async () => {
    const input = planInput();
    const key = randomUUID();
    const form = () => {
      const value = new FormData();
      value.append('data', JSON.stringify(input));
      value.append('files', new Blob([png]), 'plan.png');
      return value;
    };
    failUpload = true;
    try {
      assert.equal((await request('/subscription-plans', admin, 'POST', form(), key)).status, 500);
      assert.equal((await query('SELECT id FROM subscription_plans WHERE name=$1', [input.name])).rowCount, 0);
    } finally { failUpload = false; }
    const results = await Promise.all([1, 2].map(() => request('/subscription-plans', admin, 'POST', form(), key)));
    assert.deepEqual(results.map(result => result.status), [201, 201]);
    assert.equal(results[0].data.id, results[1].data.id);
    assert.equal((await query("SELECT id FROM media WHERE entity_type='subscription' AND entity_id=$1", [String(results[0].data.id)])).rowCount, 1);
  });

  async function event() {
    return (await query(`INSERT INTO events(category_id,creator_id,name,start_date,end_date,address,location,status)
      VALUES ($1,$2,$3,'2035-01-01 10:00','2035-01-01 12:00','Merge event address',ST_GeogFromText('POINT(-66 -17)'),'pending') RETURNING id`,
      [category, partner.id, randomUUID()])).rows[0].id;
  }

  test('event review stays protected and moderation validates the creator and rejection reason', async () => {
    const id = await event();
    assert.equal((await request('/events/review')).status, 401);
    assert.equal((await request('/events/review', partner)).status, 403);
    const list = await request('/events/review?status=pending', admin);
    assert.equal(list.status, 200);
    assert.ok(list.data.items.some(item => item.id === id));
    await query("UPDATE users SET status='inactive' WHERE id=$1", [partner.id]);
    try {
      assert.equal((await request(`/events/${id}/approve`, admin, 'PATCH', {})).status, 409);
    } finally { await query("UPDATE users SET status='active' WHERE id=$1", [partner.id]); }
    assert.equal((await request(`/events/${id}/approve`, admin, 'PATCH', {})).status, 200);
    const rejected = await event();
    assert.equal((await request(`/events/${rejected}/reject`, admin, 'PATCH', {})).status, 400);
    assert.equal((await request(`/events/${rejected}/reject`, admin, 'PATCH', { message: 'Falta información' })).status, 200);
    assert.equal((await query('SELECT status FROM events WHERE id=$1', [rejected])).rows[0].status, 'cancelled');
  });

  test('warehouse moderation retains public visibility rules and rejects repeated approval', async () => {
    const id = (await query("INSERT INTO warehouses(owner_id,name,status,validated) VALUES ($1,$2,'pending',false) RETURNING id", [partner.id, randomUUID()])).rows[0].id;
    assert.equal((await request(`/warehouses/${id}`)).status, 404);
    assert.equal((await request(`/warehouses/${id}/reject`, admin, 'PATCH', {})).status, 400);
    assert.equal((await request(`/warehouses/${id}/approve`, admin, 'PATCH', {})).status, 200);
    assert.equal((await request(`/warehouses/${id}`)).status, 200);
    assert.equal((await request(`/warehouses/${id}/approve`, admin, 'PATCH', {})).status, 409);
  });

  test('claim review preserves the claimant comment, review response and winning owner', async () => {
    const claims = (await query(`INSERT INTO business_claim_requests(business_id,user_id,comment)
      VALUES ($1,$2,'Comentario original'),($1,$3,'Otro comentario') RETURNING id,user_id`,
      [business, partner.id, otherPartner.id])).rows;
    assert.equal((await request('/business-claim-requests/review-list', partner)).status, 403);
    const list = await request('/business-claim-requests/review-list', admin);
    assert.equal(list.status, 200);
    assert.ok(list.data.some(claim => claim.id === claims[0].id));
    const reviewed = await request(`/business-claim-requests/${claims[0].id}/review`, admin, 'PATCH', { status: 'approved', comment: 'Documentación aprobada' });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.data.comment, 'Comentario original');
    assert.equal(reviewed.data.review_comment, 'Documentación aprobada');
    const rows = (await query('SELECT id,status,comment,review_comment FROM business_claim_requests WHERE business_id=$1 ORDER BY id', [business])).rows;
    assert.equal(rows[1].status, 'rejected');
    assert.equal(rows[1].comment, 'Otro comentario');
    assert.ok(rows[1].review_comment);
    assert.equal((await query('SELECT owner_id FROM businesses WHERE id=$1', [business])).rows[0].owner_id, partner.id);
    const mine = await request('/business-claim-requests/me', partner);
    assert.equal(mine.status, 200);
    assert.equal(mine.data.find(claim => claim.id === claims[0].id).review_comment, 'Documentación aprobada');
  });

  test('payment review exposes actual payment details and requires a rejection reason', async () => {
    const target = (await query('INSERT INTO coin_packages(name,tinkus_amount,cash_amount) VALUES ($1,10,15) RETURNING id', [randomUUID()])).rows[0].id;
    const payment = (await query("INSERT INTO payments(user_id,method,amount,currency,type,status) VALUES ($1,'qr',15,'BOB','coin_purchase','pending') RETURNING id", [partner.id])).rows[0].id;
    const id = (await query("INSERT INTO payment_requests(user_id,payment_id,type,target_id) VALUES ($1,$2,'coin_purchase',$3) RETURNING id", [partner.id, payment, target])).rows[0].id;
    assert.equal((await request('/payment-requests', partner)).status, 403);
    const list = await request('/payment-requests', admin);
    assert.equal(list.status, 200);
    const row = list.data.find(item => item.id === id);
    assert.equal(row.payment.amount, 15);
    assert.equal(row.payment.method, 'qr');
    assert.equal(row.payment.stripe_client_secret, undefined);
    const filtered = await request('/payment-requests?method=qr', admin);
    assert.equal(filtered.status, 200);
    assert.ok(filtered.data.some(item => item.id === id));
    assert.ok(filtered.data.every(item => item.payment.method === 'qr'));
    const otherMethod = await request('/payment-requests?method=gateway', admin);
    assert.equal(otherMethod.status, 200);
    assert.ok(otherMethod.data.every(item => item.payment.method === 'gateway'));
    assert.equal((await request(`/payment-requests/${id}`, admin)).data.payment.amount, 15);
    const mine = await request('/payment-requests/me', partner);
    assert.equal(mine.status, 200);
    assert.equal(mine.data.find(item => item.id === id).payment.amount, 15);
    assert.equal((await request(`/payment-requests/${id}/reject`, admin, 'PATCH', {})).status, 400);
    assert.equal((await request(`/payment-requests/${id}/reject`, admin, 'PATCH', { comment: 'Comprobante ilegible' })).status, 200);
    assert.equal((await query('SELECT status FROM payment_requests WHERE id=$1', [id])).rows[0].status, 'rejected');
  });
}
