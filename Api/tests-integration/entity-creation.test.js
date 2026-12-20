const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

if (!process.env.TEST_DATABASE_URL) {
  test('atomic entity creation requires an isolated database', { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const express = require('express');
  const sharp = require('sharp');
  const { dbPool, query, withTransaction } = require('../dist/config/database.config');
  const { PgDbClient } = require('../dist/config/pg-supabase-client');
  const { prepareMediaFiles } = require('../dist/services/entity-creation.service');
  const { StorageService } = require('../dist/services/storage.service');
  const { entityCreateUpload, mediaUpload } = require('../dist/middlewares/entity-create-upload.middleware');
  const { StorageController } = require('../dist/controllers/storage.controller');
  const { handleError } = require('../dist/utils/handleError');
  const { BusinessesController } = require('../dist/controllers/businesses.controller');
  const { EventsController } = require('../dist/controllers/events.controller');
  const controllerTypes = {
    products: ['products.controller', 'ProductsController'],
    discounts: ['discounts.controller', 'DiscountsController'],
    certifications: ['certifications.controller', 'CertificationsController'],
    'tourist-places': ['tourist-places.controller', 'TouristPlacesController'],
    categories: ['categories.controller', 'CategoriesController'],
    'transport-lines': ['transport-lines.controller', 'TransportLinesController'],
    'charging-points': ['charging-points.controller', 'ChargingPointsController'],
    'coin-packages': ['coin-packages.controller', 'CoinPackagesController'],
    'subscription-plans': ['subscription-plans.controller', 'SubscriptionPlansController'],
    reviews: ['reviews.controller', 'ReviewsController'],
    payments: ['payments.controller', 'PaymentsController'],
  };
  let actor, category, eventCategory, placeCategory, vehicleType, businessId, png, server, base;
  const uploaded = [];
  const deleted = [];
  let failOnUpload = 0;
  let uploadCount = 0;

  test.before(async () => {
    actor = (await query("INSERT INTO users(username,email,role,email_verified) VALUES ($1,$2,'partner',true) RETURNING *",
      [randomUUID(), `${randomUUID()}@tinku.test`])).rows[0];
    await query('INSERT INTO wallets(user_id,balance) VALUES ($1,1000000)', [actor.id]);
    category = (await query("INSERT INTO categories(name,entity_type,business_type) VALUES ($1,'business','business') RETURNING id", [randomUUID()])).rows[0].id;
    eventCategory = (await query("INSERT INTO categories(name,entity_type) VALUES ($1,'event') RETURNING id", [randomUUID()])).rows[0].id;
    placeCategory = (await query("INSERT INTO categories(name,entity_type) VALUES ($1,'tourist_place') RETURNING id", [randomUUID()])).rows[0].id;
    vehicleType = (await query("INSERT INTO vehicle_types(name) VALUES ($1) RETURNING id", [randomUUID()])).rows[0].id;
    businessId = (await query(`INSERT INTO businesses(category_id,owner_id,name,business_type,address,location,validated,status)
      VALUES ($1,$2,$3,'business','Fixture address',ST_GeogFromText('POINT(-66 -17)'),true,'active') RETURNING id`,
      [category, actor.id, randomUUID()])).rows[0].id;
    png = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#0077b6' } }).png().toBuffer();
    StorageService.uploadFile = async ({ filePath }) => {
      uploaded.push(filePath);
      uploadCount++;
      if (failOnUpload === uploadCount) throw new Error('Simulated storage failure');
      return StorageService.buildPublicUrl(filePath);
    };
    StorageService.deleteFile = async path => { deleted.push(path); };
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use((req, _res, next) => { req.user = { id: actor.id, role: req.get('x-test-role') || 'partner' }; next(); });
    app.post('/businesses', ...entityCreateUpload, new BusinessesController().createOwned);
    app.post('/events', ...entityCreateUpload, new EventsController().create);
    app.post('/storage/upload', mediaUpload.array('files', 6), StorageController.upload);
    for (const [route, [module, name]] of Object.entries(controllerTypes)) {
      const Controller = require(`../dist/controllers/${module}`)[name];
      app.post(`/${route}`, ...entityCreateUpload, new Controller().create);
    }
    app.use((err, req, res, _next) => handleError(res, err, req));
    server = await new Promise(resolve => { const value = app.listen(0, '127.0.0.1', () => resolve(value)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  test.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await dbPool.end();
  });
  test.beforeEach(() => { uploaded.length = 0; deleted.length = 0; uploadCount = 0; failOnUpload = 0; });

  const location = { latitude: -17, longitude: -66 };
  const businessInput = name => ({ category_id: category, name, business_type: 'business', description: 'Test business', address: 'Atomic address', location });
  const eventInput = name => ({ category_id: eventCategory, name, description: 'Test event', start_date: '2032-01-01T10:00:00Z', end_date: '2032-01-01T12:00:00Z', address: 'Atomic address', location });
  async function post(route, payload, files = [], key = randomUUID(), role = 'partner') {
    const headers = { 'Idempotency-Key': key, 'x-test-role': role };
    let body;
    if (files.length) {
      body = new FormData();
      body.append('data', JSON.stringify(payload));
      for (const file of files) body.append('files', new Blob([file]), 'photo.png');
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(payload);
    }
    const response = await fetch(`${base}/${route}`, { method: 'POST', headers, body });
    return { status: response.status, data: await response.json() };
  }
  const balance = async () => (await query('SELECT balance FROM wallets WHERE user_id=$1', [actor.id])).rows[0].balance;

  test('invalid second file creates no business, media, notification, request key or charge', async () => {
    const name = randomUUID();
    const before = await balance();
    const key = randomUUID();
    const result = await post('businesses', businessInput(name), [png, Buffer.from('corrupt')], key);
    assert.equal(result.status, 400);
    assert.equal((await query('SELECT id FROM businesses WHERE name=$1', [name])).rowCount, 0);
    assert.equal((await query('SELECT * FROM entity_creation_requests WHERE request_key=$1', [key])).rowCount, 0);
    assert.equal(await balance(), before);
    assert.equal(uploaded.length, 0);
  });

  for (const route of ['businesses', 'events']) {
    test(`${route}: failed second upload rolls back creation and charge, then a retry succeeds once`, async () => {
      const name = randomUUID();
      const input = route === 'businesses' ? businessInput(name) : eventInput(name);
      const key = randomUUID();
      const before = await balance();
      const notificationsBefore = (await query('SELECT count(*)::int AS total FROM notifications WHERE user_id=$1', [actor.id])).rows[0].total;
      failOnUpload = 2;
      const failed = await post(route, input, [png, png], key);
      assert.equal(failed.status, 500);
      assert.equal((await query(`SELECT id FROM ${route} WHERE name=$1`, [name])).rowCount, 0);
      assert.equal((await query('SELECT id FROM media WHERE url=ANY($1::text[])', [uploaded.map(path => StorageService.buildPublicUrl(path))])).rowCount, 0);
      assert.equal((await query('SELECT count(*)::int AS total FROM notifications WHERE user_id=$1', [actor.id])).rows[0].total, notificationsBefore);
      assert.equal(await balance(), before);
      assert.deepEqual(deleted, uploaded);
      failOnUpload = 0;
      const results = await Promise.all([post(route, input, [png, png], key), post(route, input, [png, png], key)]);
      assert.deepEqual(results.map(r => r.status), [201, 201]);
      assert.equal(results[0].data.id, results[1].data.id);
      assert.equal((await query(`SELECT id FROM ${route} WHERE name=$1`, [name])).rowCount, 1);
      const purpose = route === 'businesses' ? 'business_creation' : 'event_creation';
      assert.equal((await query('SELECT id FROM financial_transactions WHERE purpose=$1 AND reference_id=$2', [purpose, results[0].data.id])).rowCount, 1);
      assert.equal((await post(route, { ...input, description: 'Changed' }, [png, png], key)).status, 409);
    });
  }

  test('no-image creation works; normalized business duplicates conflict while another address is allowed', async () => {
    const name = randomUUID();
    const input = businessInput(name);
    const results = await Promise.all([post('businesses', input), post('businesses', { ...input, name: ` ${name.toUpperCase()} ` })]);
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
    assert.equal((await post('businesses', { ...input, address: 'Another branch' })).status, 201);
    const event = eventInput(randomUUID());
    assert.equal((await post('events', event)).status, 201);
    assert.equal((await post('events', event)).status, 409);
    assert.equal((await post('events', { ...event, end_date: '2032-01-01T13:00:00Z' })).status, 409);
    assert.equal((await post('events', { ...event,
      start_date: '2032-01-02T10:00:00Z', end_date: '2032-01-02T12:00:00Z' })).status, 201);
  });

  test('multipart larger than 1 MB works and image processing bounds both dimensions', async () => {
    const large = await sharp({ create: { width: 1000, height: 1700, channels: 3, background: '#00aaff' } }).png({ compressionLevel: 0 }).toBuffer();
    assert.ok(large.length > 1024 * 1024);
    assert.ok(large.length <= 5 * 1024 * 1024);
    const files = await prepareMediaFiles([{ buffer: large, size: large.length }]);
    const dimensions = await sharp(files[0].buffer).metadata();
    assert.ok(dimensions.height <= 1600 && dimensions.width <= 1600);
    assert.equal((await post('businesses', businessInput(randomUUID()), [large], randomUUID(), 'admin')).status, 201);
  });

  test('other forms roll back failed uploads and accept successful retries', async t => {
    const reviewTarget = (await query(`INSERT INTO businesses(category_id,name,business_type,address,location,validated,status)
      VALUES ($1,$2,'business','Review fixture',ST_GeogFromText('POINT(-66 -17)'),true,'active') RETURNING id`, [category, randomUUID()])).rows[0].id;
    const inputs = {
      products: { business_id: businessId, category_id: category, name: randomUUID(), tinku_price: 10 },
      discounts: { business_id: businessId, discount_percent: 10, start_date: '2032-01-01T00:00:00Z', end_date: '2032-01-02T00:00:00Z' },
      certifications: { business_id: businessId, name: randomUUID() },
      'tourist-places': { category_id: placeCategory, name: randomUUID(), address: 'Test address', location },
      categories: { name: randomUUID(), entity_type: 'event' },
      'transport-lines': { vehicle_type_id: vehicleType, name: randomUUID() },
      'charging-points': { name: randomUUID(), address: 'Test address', location },
      'coin-packages': { name: randomUUID(), tinkus_amount: 10, cash_amount: 10 },
      'subscription-plans': { name: randomUUID(), price: 10, duration_months: 1, included_tinku: 10 },
      reviews: { entity_type: 'business', entity_id: reviewTarget, rating: 4, comment: 'A good visit' },
    };
    for (const [route, input] of Object.entries(inputs)) {
      await t.test(route, async () => {
        const key = randomUUID();
        failOnUpload = uploadCount + 1;
        assert.equal((await post(route, input, [png], key, 'admin')).status, 500);
        assert.equal((await query('SELECT * FROM entity_creation_requests WHERE request_key=$1', [key])).rowCount, 0);
        failOnUpload = 0;
        const saved = await post(route, input, [png], key, 'admin');
        assert.equal(saved.status, 201, JSON.stringify(saved.data));
        assert.equal((await post(route, input, [png], key, 'admin')).data.id, saved.data.id);
      });
    }
  });

  test('SQL contexts stay isolated in a transaction and caught DAO failures cannot commit', async () => {
    await withTransaction(async () => {
      const contexts = await Promise.all(['partner', 'master'].map(role => query("SELECT current_setting('app.user_role') AS role", [], { userId: actor.id, role })));
      assert.deepEqual(contexts.map(r => r.rows[0].role), ['partner', 'master']);
    });
    const name = randomUUID();
    await assert.rejects(withTransaction(async () => {
      await query("INSERT INTO tags(name) VALUES ($1)", [name]);
      const result = await new PgDbClient().from('missing_atomic_test_table').select('*');
      assert.ok(result.error);
    }));
    assert.equal((await query('SELECT id FROM tags WHERE name=$1', [name])).rowCount, 0);
  });

  test('file limits reject the whole creation instead of silently omitting attachments', async () => {
    const input = businessInput(randomUUID());
    assert.equal((await post('businesses', input, Array(7).fill(png))).status, 400);
    assert.equal((await query('SELECT id FROM businesses WHERE name=$1', [input.name])).rowCount, 0);
    await assert.rejects(prepareMediaFiles([{ buffer: png, size: 5 * 1024 * 1024 + 1 }]), error => error.statusCode === 413);
  });

  test('images over 5 MiB return 413 without creating businesses, events or charges', async () => {
    const oversized = await sharp({ create: { width: 1100, height: 1700, channels: 3, background: '#00aaff' } }).png({ compressionLevel: 0 }).toBuffer();
    assert.ok(oversized.length > 5 * 1024 * 1024);
    const before = await balance();
    for (const route of ['businesses', 'events']) {
      const input = route === 'businesses' ? businessInput(randomUUID()) : eventInput(randomUUID());
      const key = randomUUID();
      assert.equal((await post(route, input, [oversized], key)).status, 413);
      assert.equal((await query(`SELECT id FROM ${route} WHERE name=$1`, [input.name])).rowCount, 0);
      assert.equal((await query('SELECT * FROM entity_creation_requests WHERE request_key=$1', [key])).rowCount, 0);
    }
    assert.equal(await balance(), before);
    assert.equal(uploaded.length, 0);
  });

  test('creation includes business hours and socials; late related-data failure rolls everything back', async () => {
    const result = await post('businesses', { ...businessInput(randomUUID()), creation_details: {
      hours: [{ week_day: 'monday', start_time: '09:00:00', end_time: '18:00:00' }],
      socials: [{ platform: 'instagram', url: 'https://instagram.com/example' }],
    } }, [png]);
    assert.equal(result.status, 201);
    assert.equal((await query("SELECT id FROM opening_hours WHERE entity_type='business' AND entity_id=$1", [result.data.id])).rowCount, 1);
    assert.equal((await query('SELECT id FROM social_links WHERE business_id=$1', [result.data.id])).rowCount, 1);

    const name = randomUUID();
    const before = uploaded.length;
    const invalid = await post('tourist-places', { name, location, category_id: placeCategory,
      creation_details: { tag_ids: [999999999] } }, [png], randomUUID(), 'admin');
    assert.equal(invalid.status, 500);
    assert.equal((await query('SELECT id FROM tourist_places WHERE name=$1', [name])).rowCount, 0);
    assert.deepEqual(deleted, uploaded.slice(before));
  });

  test('failed uploads on an existing entity restore its original primary image', async () => {
    const oldUrl = StorageService.buildPublicUrl(`business/${businessId}/existing.webp`);
    const previous = await query(`INSERT INTO media(entity_type,entity_id,url,type,is_primary)
      VALUES ('business',$1,$2,'image',true) RETURNING id`, [String(businessId), oldUrl]);
    failOnUpload = 2;
    const body = new FormData();
    body.append('entityType', 'business');
    body.append('entityId', String(businessId));
    body.append('files', new Blob([png]), 'one.png');
    body.append('files', new Blob([png]), 'two.png');
    const response = await fetch(`${base}/storage/upload`, { method: 'POST', body });
    assert.equal(response.status, 500);
    const rows = await query("SELECT id,is_primary FROM media WHERE entity_type='business' AND entity_id=$1", [String(businessId)]);
    assert.deepEqual(rows.rows, [{ id: previous.rows[0].id, is_primary: true }]);
    assert.deepEqual(deleted, uploaded);
  });

  test('manual payments, their proof and review request commit together and retries create only one', async t => {
    const pack = (await query("INSERT INTO coin_packages(name,tinkus_amount,cash_amount) VALUES ($1,10,10) RETURNING id", [randomUUID()])).rows[0].id;
    const plan = (await query("INSERT INTO subscription_plans(name,price,included_tinku) VALUES ($1,10,10) RETURNING id", [randomUUID()])).rows[0].id;
    const partnerPrice = Number((await query("SELECT cash_amount FROM coin_packages WHERE name='partner_upgrade'")).rows[0].cash_amount);
    for (const [type, targetId] of [['coin_purchase', pack], ['subscription', plan], ['partner_upgrade', undefined]]) {
      await t.test(type, async () => {
        const receipt = await sharp({ create: { width: 32, height: 32, channels: 3,
          background: type === 'coin_purchase' ? '#0077b6' : type === 'subscription' ? '#118833' : '#cc9922' } }).png().toBuffer();
        const key = randomUUID();
        const input = { method: 'qr', amount: type === 'partner_upgrade' ? partnerPrice : 10,
          type, payment_request: { type, ...(targetId ? { targetId } : {}) } };
        const before = (await query('SELECT id FROM payments WHERE user_id=$1', [actor.id])).rowCount;
        failOnUpload = uploadCount + 1;
        assert.equal((await post('payments', input, [receipt], key)).status, 500);
        assert.equal((await query('SELECT id FROM payments WHERE user_id=$1', [actor.id])).rowCount, before);
        failOnUpload = 0;
        const responses = await Promise.all([post('payments', input, [receipt], key), post('payments', input, [receipt], key)]);
        assert.deepEqual(responses.map(r => r.status), [201, 201]);
        assert.equal(responses[0].data.id, responses[1].data.id);
        const id = responses[0].data.id;
        assert.equal((await query('SELECT id FROM payment_requests WHERE payment_id=$1', [id])).rowCount, 1);
        assert.equal((await query("SELECT id FROM media WHERE entity_type='payment' AND entity_id=$1", [String(id)])).rowCount, 1);
      });
    }
    const before = (await query('SELECT id FROM payments WHERE user_id=$1', [actor.id])).rowCount;
    assert.equal((await post('payments', { method: 'qr', amount: 10, type: 'coin_purchase',
      payment_request: { type: 'coin_purchase', targetId: pack } })).status, 400);
    assert.equal((await query('SELECT id FROM payments WHERE user_id=$1', [actor.id])).rowCount, before);
  });
}
