const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');

if (!process.env.TEST_DATABASE_URL) {
  test('pickup condition requires an isolated database', { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const express = require('express');
  const sharp = require('sharp');
  const { query, dbPool } = require('../dist/config/database.config');
  const { MarketplaceDAO } = require('../dist/dao/marketplace.dao');
  const { MarketplaceService } = require('../dist/services/marketplace.service');
  const { MarketplaceController } = require('../dist/controllers/marketplace.controller');
  const { StorageService } = require('../dist/services/storage.service');
  const { orderConditionUpload } = require('../dist/middlewares/order-condition-upload.middleware');
  const { handleError } = require('../dist/utils/handleError');
  const dao = new MarketplaceDAO();
  const service = new MarketplaceService(dao);
  let png, otherPng, server, base, uploadFails = false;
  const uploads = [], deleted = [];

  test.before(async () => {
    png = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#0077b6' } }).png().toBuffer();
    otherPng = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#ff0000' } }).png().toBuffer();
    StorageService.uploadFile = async file => {
      uploads.push(file);
      if (uploadFails) throw new Error('Simulated storage outage');
      return StorageService.buildPublicUrl(file.filePath);
    };
    StorageService.deleteFile = async path => { deleted.push(path); };
    StorageService.signedReadUrl = async url => `${url}?signed=private-test`;
    const app = express();
    const controller = new MarketplaceController();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: req.get('x-test-user'), role: req.get('x-test-role') || 'partner' }; next();
    });
    app.patch('/warehouse/:id/ready', ...orderConditionUpload, controller.markWarehouseOrderReady);
    app.patch('/sales/:id/status', ...orderConditionUpload, controller.updateSalesOrderStatus);
    app.patch('/admin/:id/status', ...orderConditionUpload, controller.updateOrderStatus);
    app.use((err, req, res, _next) => handleError(res, err, req));
    server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  test.after(async () => { if (server) await new Promise(resolve => server.close(resolve)); await dbPool.end(); });

  async function user(role = 'partner', balance = 0) {
    const name = randomUUID();
    const actor = (await query('INSERT INTO users(username,email,role,email_verified) VALUES ($1,$2,$3,true) RETURNING id,role', [name, `${name}@tinku.test`, role])).rows[0];
    await query('INSERT INTO wallets(user_id,balance) VALUES ($1,$2)', [actor.id, balance]);
    return actor;
  }
  async function fixture(warehousePickup = true) {
    const buyer = await user('user', 1000), seller = await user(), owner = await user();
    const category = (await query("INSERT INTO categories(name,entity_type) VALUES ($1,'business') RETURNING id", [randomUUID()])).rows[0].id;
    const business = (await query(`INSERT INTO businesses(category_id,owner_id,name,business_type,address,location,validated,status)
      VALUES ($1,$2,$3,'business',$4,ST_GeogFromText('POINT(-66 -17)'),true,'active') RETURNING id`, [category, seller.id, randomUUID(), randomUUID()])).rows[0].id;
    const product = (await query("INSERT INTO products(business_id,category_id,name,tinku_price,stock) VALUES ($1,$2,'Pickup product',10,10) RETURNING id", [business, category])).rows[0].id;
    const publication = (await query(`INSERT INTO product_publications(product_id,business_id,created_by,published_stock,unit_tinku_price,payment_mode,status)
      VALUES ($1,$2,$3,10,10,'tinkus','active') RETURNING id`, [product, business, seller.id])).rows[0].id;
    const warehouse = (await query("INSERT INTO warehouses(owner_id,name,validated,status) VALUES ($1,'Pickup warehouse',true,'active') RETURNING id", [owner.id])).rows[0].id;
    await query('INSERT INTO business_fulfillment_options(business_id,pickup_in_store,warehouse_delivery) VALUES ($1,true,true)', [business]);
    await query("INSERT INTO business_warehouses(business_id,warehouse_id,status) VALUES ($1,$2,'active')", [business, warehouse]);
    await query("INSERT INTO warehouse_inventory(warehouse_id,product_id,quantity,status) VALUES ($1,$2,10,'available')", [warehouse, product]);
    const input = { client_request_id: randomUUID(), items: [{ publication_id: publication, quantity: 1 }], payment_method: 'tinkus',
      fulfillment: warehousePickup ? 'warehouse_delivery' : 'pickup', ...(warehousePickup ? { warehouse_id: warehouse } : { pickup_business_id: business }) };
    const order = await dao.createOrder(buyer.id, input);
    return { buyer, seller, owner, business, product, warehouse, input, order };
  }
  async function patch(path, actor, data = {}, files) {
    const headers = { 'x-test-user': actor.id, 'x-test-role': actor.role };
    let body;
    if (files) {
      body = new FormData(); body.set('data', JSON.stringify(data));
      for (const bytes of files) body.append('files', new Blob([bytes]), 'condition.png');
    } else { headers['content-type'] = 'application/json'; body = JSON.stringify(data); }
    const response = await fetch(`${base}${path}`, { method: 'PATCH', headers, body });
    return { status: response.status, body: await response.json() };
  }
  const ready = f => patch(`/warehouse/${f.order.id}/ready`, f.owner);
  const raw = async f => (await query('SELECT * FROM marketplace_orders WHERE id=$1', [f.order.id])).rows[0];
  const notices = async f => (await query("SELECT * FROM notifications WHERE entity_type='marketplace_order' AND entity_id=$1", [f.order.id])).rows;

  test('warehouse owner receives a unique purchase notice and can make an order ready without a photo', async () => {
    const f = await fixture();
    await dao.createOrder(f.buyer.id, f.input);
    assert.equal((await notices(f)).filter(n => n.user_id === f.owner.id).length, 1);
    assert.equal((await notices(f)).find(n => n.user_id === f.owner.id).route, '/warehouses');
    assert.equal((await service.listWarehouseOrders(f.owner.id, 20, 0))[0].pickup_code, undefined);
    assert.equal((await service.listWarehouseOrders(f.seller.id, 20, 0)).length, 0);
    const result = await ready(f);
    assert.equal(result.status, 200);
    assert.equal(result.body.status, 'ready_for_pickup');
    assert.equal(result.body.pickup_code, undefined);
    const buyerOrder = await service.getOrderById(f.order.id, f.buyer);
    assert.equal(buyerOrder.pickup_code, f.order.pickup_code);
    assert.ok(new Date(buyerOrder.pickup_expires_at) > new Date());
    assert.equal(buyerOrder.condition_photo_url, null);
    assert.equal((await notices(f)).filter(n => n.title === 'Pedido listo para retirar').length, 1);
    const deadline = buyerOrder.pickup_expires_at;
    assert.equal((await ready(f)).status, 200);
    assert.deepEqual((await raw(f)).pickup_expires_at, deadline);
    assert.equal((await notices(f)).filter(n => n.title === 'Pedido listo para retirar').length, 1);
  });

  test('a private condition photo is visible to buyer and warehouse, retained after pickup and settles only once', async () => {
    const f = await fixture();
    const before = uploads.length;
    const result = await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png]);
    assert.equal(result.status, 200);
    assert.equal(uploads.length, before + 1);
    assert.equal(uploads.at(-1).isPublic, false);
    const order = await raw(f);
    assert.equal(order.condition_photo_uploaded_by, f.owner.id);
    assert.ok(order.condition_photo_uploaded_at instanceof Date);
    assert.equal(order.condition_photo_sha256, createHash('sha256').update(uploads.at(-1).buffer).digest('hex'));
    assert.match(result.body.condition_photo_url, /signed=private-test/);
    assert.equal(result.body.pickup_code, undefined);
    assert.match((await service.listMyOrders(f.buyer.id, 20, 0))[0].condition_photo_url, /signed=private-test/);
    assert.match((await service.listSalesOrders(f.seller.id, undefined, 20, 0))[0].condition_photo_url, /signed=private-test/);
    await assert.rejects(service.getOrderById(order.id, f.seller), /Unauthorized/);
    const delivered = await service.validatePickupCode(order.pickup_code, f.owner);
    assert.equal(delivered.status, 'delivered');
    assert.match(delivered.condition_photo_url, /signed=private-test/);
    await assert.rejects(service.validatePickupCode(order.pickup_code, f.owner), /already delivered/);
    assert.equal((await query('SELECT balance FROM wallets WHERE user_id=$1', [f.seller.id])).rows[0].balance, 10);
    assert.equal((await query('SELECT balance FROM wallets WHERE user_id=$1', [f.owner.id])).rows[0].balance, order.warehouse_delivery_fee_tinkus);
    const inventory = (await query('SELECT quantity,reserved_quantity FROM warehouse_inventory WHERE warehouse_id=$1 AND product_id=$2', [f.warehouse, f.product])).rows[0];
    assert.equal(inventory.quantity, 9); assert.equal(inventory.reserved_quantity, 0);
    assert.equal((await patch(`/warehouse/${order.id}/ready`, f.owner, {}, [png])).status, 409);
    assert.equal((await raw(f)).condition_photo_url, order.condition_photo_url);
  });

  test('invalid, non-image, oversized and multiple attachments leave readiness and evidence unchanged', async () => {
    const f = await fixture();
    const before = uploads.length, noticeCount = (await notices(f)).length;
    for (const files of [[Buffer.from('broken')], [Buffer.from('%PDF-1.7\nexample')], [Buffer.alloc(5 * 1024 * 1024 + 1)], [png, png]]) {
      const result = await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, files);
      assert.ok([400, 413].includes(result.status), JSON.stringify(result));
      assert.equal((await raw(f)).status, 'paid');
      assert.equal((await raw(f)).condition_photo_url, null);
    }
    assert.equal(uploads.length, before); assert.equal((await notices(f)).length, noticeCount);
  });

  test('storage failures roll back and clean up; retries create one photo without extending expiration', async () => {
    const f = await fixture();
    const noticeCount = (await notices(f)).length;
    uploadFails = true;
    try { assert.equal((await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png])).status, 500); }
    finally { uploadFails = false; }
    assert.equal((await raw(f)).status, 'paid');
    assert.equal((await raw(f)).condition_photo_url, null);
    assert.equal((await notices(f)).length, noticeCount);
    assert.equal(deleted.at(-1), uploads.at(-1).filePath);
    const results = await Promise.all([0, 1].map(() => patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png])));
    assert.deepEqual(results.map(r => r.status), [200, 200]);
    const recorded = await raw(f), count = uploads.length;
    assert.equal((await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png])).status, 200);
    assert.equal(uploads.length, count);
    assert.deepEqual((await raw(f)).pickup_expires_at, recorded.pickup_expires_at);
    assert.equal((await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [otherPng])).status, 409);
    assert.equal((await notices(f)).filter(n => n.title === 'Pedido listo para retirar').length, 1);
    await assert.rejects(query("UPDATE marketplace_orders SET condition_photo_url='https://example.com/replaced' WHERE id=$1", [f.order.id]), /cannot be changed/);
  });

  test('authorization and closed or expired orders prevent uploading any new photo', async () => {
    const f = await fixture();
    const before = uploads.length;
    for (const actor of [f.buyer, f.seller, await user('admin')]) {
      assert.equal((await patch(`/warehouse/${f.order.id}/ready`, actor, {}, [png])).status, 403);
    }
    assert.equal((await patch(`/sales/${f.order.id}/status`, f.seller, { status: 'ready_for_pickup' }, [png])).status, 403);
    assert.equal((await patch(`/admin/${f.order.id}/status`, f.buyer, { status: 'ready_for_pickup' }, [png])).status, 403);
    await ready(f);
    await query("UPDATE marketplace_orders SET pickup_expires_at=now()-interval '1 second' WHERE id=$1", [f.order.id]);
    assert.equal((await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png])).status, 409);
    const cancelled = await fixture();
    await service.cancelOrder(cancelled.order.id, cancelled.buyer.id);
    assert.equal((await patch(`/warehouse/${cancelled.order.id}/ready`, cancelled.owner, {}, [png])).status, 409);
    const delivered = await fixture();
    await ready(delivered); await service.validatePickupCode(delivered.order.pickup_code, delivered.owner);
    assert.equal((await patch(`/warehouse/${delivered.order.id}/ready`, delivered.owner, {}, [png])).status, 409);
    await assert.rejects(query(`UPDATE marketplace_orders SET condition_photo_url=$2, condition_photo_sha256=$3,
      condition_photo_uploaded_by=$4,condition_photo_uploaded_at=now() WHERE id=$1`,
      [delivered.order.id, StorageService.buildPublicUrl(`marketplace-order/${delivered.order.id}/late.webp`), 'a'.repeat(64), delivered.owner.id]), /must precede pickup/);
    assert.equal(uploads.length, before);
  });

  test('a database failure after upload rolls back the photo, readiness and notification and deletes the object', async () => {
    const f = await fixture();
    const count = (await notices(f)).length;
    // The predicate affects only this fixture while suites share the disposable database.
    const functionName = `test_condition_failure_${f.order.id}`;
    await query(`CREATE FUNCTION ${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_id = ${Number(f.order.id)} AND NEW.title = 'Pedido listo para retirar' THEN
        RAISE EXCEPTION 'Simulated notification insert failure'; END IF; RETURN NEW; END $$`);
    await query(`CREATE TRIGGER ${functionName} BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION ${functionName}()`);
    try {
      assert.equal((await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png])).status, 500);
      assert.equal((await raw(f)).status, 'paid');
      assert.equal((await raw(f)).condition_photo_url, null);
      assert.equal((await notices(f)).length, count);
      assert.equal(deleted.at(-1), uploads.at(-1).filePath);
    } finally {
      await query(`DROP TRIGGER ${functionName} ON notifications`);
      await query(`DROP FUNCTION ${functionName}()`);
    }
    assert.equal((await patch(`/warehouse/${f.order.id}/ready`, f.owner, {}, [png])).status, 200);
  });

  test('store pickup supports optional evidence before collection; preparing must not silently ignore a file', async () => {
    const f = await fixture(false);
    assert.equal((await patch(`/sales/${f.order.id}/status`, f.seller, { status: 'preparing' }, [png])).status, 400);
    assert.equal((await raw(f)).status, 'paid');
    assert.equal((await patch(`/sales/${f.order.id}/status`, f.seller, { status: 'preparing' })).status, 200);
    assert.equal((await patch(`/sales/${f.order.id}/status`, f.seller, { status: 'ready_for_pickup' })).status, 200);
    const deadline = (await raw(f)).pickup_expires_at;
    const result = await patch(`/sales/${f.order.id}/status`, f.seller, { status: 'ready_for_pickup' }, [png]);
    assert.equal(result.status, 200); assert.equal(result.body.pickup_code, undefined);
    assert.deepEqual((await raw(f)).pickup_expires_at, deadline);
    assert.equal((await raw(f)).condition_photo_uploaded_by, f.seller.id);
    const buyer = await service.getOrderById(f.order.id, f.buyer);
    assert.ok(buyer.pickup_code); assert.match(buyer.condition_photo_url, /signed=private-test/);
    await service.validatePickupCode(buyer.pickup_code, f.seller);
    assert.equal((await raw(f)).status, 'delivered');
  });

  test('admin readiness uses the same atomic evidence path and restores a missing legacy pickup code', async () => {
    const f = await fixture(); const admin = await user('admin');
    await query("UPDATE marketplace_orders SET pickup_code=NULL WHERE id=$1", [f.order.id]);
    const result = await patch(`/admin/${f.order.id}/status`, admin, { status: 'ready_for_pickup' }, [png]);
    assert.equal(result.status, 200); assert.equal(result.body.pickup_code, undefined);
    assert.ok((await raw(f)).pickup_code);
    assert.equal((await raw(f)).condition_photo_uploaded_by, admin.id);
  });
}
