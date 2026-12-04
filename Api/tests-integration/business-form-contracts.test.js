const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

if (!process.env.TEST_DATABASE_URL) {
  test('business form CRUD requires an isolated database', { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const { query, dbPool } = require('../dist/config/database.config');
  const { handleError } = require('../dist/utils/handleError');
  let server, base, category, admin, partner, regular;

  async function user(role) {
    const name = randomUUID();
    const account = (await query(
      'INSERT INTO users(username,email,role,email_verified) VALUES ($1,$2,$3,true) RETURNING id',
      [name, `${name}@tinku.test`, role]
    )).rows[0];
    await query('INSERT INTO wallets(user_id,balance) VALUES ($1,1000000)', [account.id]);
    account.token = jwt.sign({ sub: account.id }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
    return account;
  }

  test.before(async () => {
    admin = await user('admin');
    partner = await user('partner');
    regular = await user('user');
    category = (await query("INSERT INTO categories(name,entity_type,business_type) VALUES ($1,'business','business') RETURNING id", [randomUUID()])).rows[0].id;
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use('/businesses', require('../dist/routes/businesses.routes').default);
    app.use('/explore', require('../dist/routes/explore.routes').default);
    app.use('/marketplace', require('../dist/routes/marketplace.routes').default);
    app.use((err, req, res, _next) => handleError(res, err, req));
    server = await new Promise(resolve => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  test.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await dbPool.end();
  });

  const input = (extra = {}) => ({ category_id: category, name: randomUUID(), description: 'Business form regression',
    business_type: 'business', address: 'Regression address', location: { latitude: -17, longitude: -66 }, ...extra });
  async function request(route, actor, method = 'GET', data, key) {
    const headers = {};
    if (actor) headers.Authorization = `Bearer ${actor.token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${base}/businesses${route}`, { method, headers,
      body: data === undefined ? undefined : JSON.stringify(data) });
    return { status: response.status, data: await response.json() };
  }
  const assertStatus = (result, status) => assert.equal(result.status, status, JSON.stringify(result.data));

  test('guests browse approved businesses and products but cannot purchase or access private lists', async () => {
    const prefix = `Guest ${randomUUID()}`;
    const created = await request('', admin, 'POST', input({ name: prefix }), randomUUID());
    assertStatus(created, 201);
    const pending = await request('', partner, 'POST', input({ name: `${prefix} pending` }), randomUUID());
    assertStatus(pending, 201);
    const id = created.data.id;
    await query('INSERT INTO business_fulfillment_options(business_id,pickup_in_store) VALUES ($1,true)', [id]);
    const product = (await query("INSERT INTO products(business_id,category_id,name,tinku_price,stock) VALUES ($1,$2,$3,10,5) RETURNING id", [id, category, prefix])).rows[0].id;
    const publication = (await query(`INSERT INTO product_publications(product_id,business_id,created_by,published_stock,unit_tinku_price,payment_mode,status)
      VALUES ($1,$2,$3,5,10,'tinkus','active') RETURNING id`, [product, id, admin.id])).rows[0].id;
    const feed = await fetch(`${base}/explore/feed?type=business&q=${encodeURIComponent(prefix)}`);
    assert.equal(feed.status, 200);
    const feedData = await feed.json();
    assert.ok(feedData.businesses.some(item => item.id === id));
    assert.ok(!feedData.businesses.some(item => item.id === pending.data.id));
    const detail = await request(`/${id}/detail`);
    assertStatus(detail, 200);
    assert.ok(detail.data.products.some(item => item.id === product));
    assertStatus(await request(`/${pending.data.id}/detail`), 404);
    assertStatus(await request('/mine'), 401);
    const catalog = await fetch(`${base}/marketplace/publications?q=${encodeURIComponent(prefix)}`);
    assert.equal(catalog.status, 200);
    assert.ok((await catalog.json()).some(item => item.id === publication));
    const before = (await query('SELECT COUNT(*)::int AS total FROM marketplace_orders WHERE pickup_business_id=$1', [id])).rows[0].total;
    const purchase = await fetch(`${base}/marketplace/orders`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_request_id: randomUUID(), payment_method: 'tinkus',
        fulfillment: 'pickup', pickup_business_id: id, items: [{ publication_id: publication, quantity: 1 }] }),
    });
    assert.equal(purchase.status, 401);
    assert.equal((await query('SELECT COUNT(*)::int AS total FROM marketplace_orders WHERE pickup_business_id=$1', [id])).rows[0].total, before);
    assert.equal((await query('SELECT published_stock FROM product_publications WHERE id=$1', [publication])).rows[0].published_stock, 5);
  });

  test('admin JSON create, public reads, partial update and owner delete retain the CRUD contract', async () => {
    const payload = input({ website: 'example.com', nit: null, phone: null, email: null });
    const created = await request('', admin, 'POST', payload, randomUUID());
    assertStatus(created, 201);
    const id = created.data.id;
    assert.equal(created.data.owner_id, admin.id);
    assert.equal(created.data.website, 'https://example.com');
    assert.equal(created.data.status, 'active');
    assert.equal(created.data.validated, true);
    const read = await request(`/${id}`);
    assertStatus(read, 200);
    assert.equal(read.data.name, payload.name);
    for (const route of ['', `/category/${category}`, `/batch?ids=${id}`]) {
      const list = await request(route);
      assertStatus(list, 200);
      assert.ok(list.data.some(item => item.id === id));
    }
    const updated = await request(`/${id}`, admin, 'PUT', { name: 'Updated ' + randomUUID(), website: 'updated.example.com' });
    assertStatus(updated, 200);
    assert.equal(updated.data.website, 'https://updated.example.com');
    assert.equal(updated.data.description, payload.description);
    assert.equal(updated.data.category_id, category);
    assert.deepEqual(updated.data.location, payload.location);
    assertStatus(await request(`/${id}`, admin, 'DELETE'), 200);
    assertStatus(await request(`/${id}`), 404);
    assert.equal((await query('SELECT status FROM businesses WHERE id=$1', [id])).rows[0].status, 'inactive');
  });

  test('partner creation, private pending visibility, moderation and ownership remain enforced', async () => {
    const payload = input();
    const key = randomUUID();
    const created = await request('', partner, 'POST', payload, key);
    assertStatus(created, 201);
    const id = created.data.id;
    assert.equal(created.data.status, 'pending');
    const retry = await request('', partner, 'POST', payload, key);
    assertStatus(retry, 201);
    assert.equal(retry.data.id, id);
    assertStatus(await request(`/${id}`), 404);
    const mine = await request('/mine', partner);
    assertStatus(mine, 200);
    assert.ok(mine.data.some(item => item.id === id));
    assertStatus(await request(`/${id}`, partner, 'PUT', { name: 'Forbidden edit' }), 403);
    assertStatus(await request(`/${id}/validate`, admin, 'PATCH', {}), 200);
    assertStatus(await request(`/${id}`), 200);
    assertStatus(await request(`/${id}`, partner, 'DELETE'), 200);
    assertStatus(await request(`/${id}`), 404);
  });

  test('invalid shared fields reject creates and updates without persisting a partial change', async () => {
    const payload = input();
    for (const invalid of [{ nit: '1'.repeat(21) }, { phone: '1'.repeat(21) },
      { email: 'invalid@' }, { website: 'invalid host' }, { description: '   ' },
      { location: { latitude: 91, longitude: -66 } }]) {
      assertStatus(await request('', admin, 'POST', { ...payload, ...invalid }, randomUUID()), 400);
    }
    assert.equal((await query('SELECT id FROM businesses WHERE name=$1', [payload.name])).rowCount, 0);
    const created = await request('', admin, 'POST', payload, randomUUID());
    assertStatus(created, 201);
    assertStatus(await request(`/${created.data.id}`, admin, 'PUT', { nit: '1'.repeat(21), name: 'Unwanted edit' }), 400);
    assert.equal((await request(`/${created.data.id}`)).data.name, payload.name);
  });

  test('database column boundaries accept the shared maximum lengths', async () => {
    const payload = input({ name: randomUUID() + 'a'.repeat(114), nit: '1'.repeat(20), phone: '1'.repeat(20),
      email: 'a'.repeat(88) + '@example.com', website: 'a'.repeat(139) + '.bo', description: 'a'.repeat(500) });
    const created = await request('', admin, 'POST', payload, randomUUID());
    assertStatus(created, 201);
    for (const field of ['name', 'nit', 'phone', 'email', 'description']) assert.equal(created.data[field], payload[field]);
    assert.equal(created.data.website.length, 150);
    assert.equal(created.data.website, 'https://' + payload.website);
  });

  test('system creation and create permissions keep their existing ownership rules', async () => {
    assertStatus(await request('', null, 'POST', input()), 401);
    assertStatus(await request('', regular, 'POST', input()), 403);
    assertStatus(await request('/system', partner, 'POST', input()), 403);
    const system = await request('/system', admin, 'POST', input(), randomUUID());
    assertStatus(system, 201);
    assert.equal(system.data.owner_id, null);
    assert.equal(system.data.validated, true);
    assertStatus(await request(`/${system.data.id}`), 200);
  });
}
