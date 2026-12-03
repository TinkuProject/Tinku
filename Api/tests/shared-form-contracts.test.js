const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createBusinessSchema, updateBusinessSchema } = require('../dist/validation/businesses.validation');
const { UPLOAD_POLICY } = require('../dist/generated/media-policy');
const fixtures = require('../../contracts/business/fixtures.json');

// Generated browser files have no imports or browser-only initialization.
const importGenerated = name => import('data:text/javascript;base64,' + Buffer.from(
  fs.readFileSync(path.join(__dirname, '../../Web/src/generated', name), 'utf8')
).toString('base64'));
const browserContract = importGenerated('business-contract.js');

function materialize(value) {
  if (value && typeof value === 'object') {
    if (typeof value.repeat === 'string' && Number.isInteger(value.count)) {
      return (value.prefix || '') + value.repeat.repeat(value.count) + (value.suffix || '');
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, materialize(item)]));
  }
  return value;
}

for (const fixture of fixtures.cases) {
  test(`shared business validation: ${fixture.name}`, async () => {
    const input = { ...structuredClone(fixtures.base), ...materialize(fixture.set || {}) };
    for (const key of fixture.remove || []) delete input[key];
    assert.equal(createBusinessSchema.safeParse(input).success, fixture.valid, 'API acceptance');
    const { businessInputFromForm } = await browserContract;
    if (fixture.valid) {
      const payload = businessInputFromForm(input);
      assert.equal(createBusinessSchema.safeParse(payload).success, true, 'Web payload accepted by API');
    } else {
      assert.throws(() => businessInputFromForm(input), Error, 'Web rejects the same invalid data');
    }
  });
}

test('Web normalizes existing form values without sending administrative fields', async () => {
  const { businessInputFromForm } = await browserContract;
  const payload = businessInputFromForm({ ...fixtures.base, name: '  Example  ', category_id: '1',
    location: { latitude: '-17', longitude: '-66' }, website: ' example.com ',
    nit: '', phone: ' ', email: '', owner_id: 'forged-owner', validated: true, status: 'active' });
  assert.equal(payload.name, 'Example');
  assert.equal(payload.website, 'https://example.com');
  assert.deepEqual(payload.location, fixtures.base.location);
  for (const key of ['nit', 'phone', 'email']) assert.equal(payload[key], null);
  for (const key of ['owner_id', 'validated', 'status']) assert.equal(Object.hasOwn(payload, key), false);
  assert.equal(createBusinessSchema.safeParse(payload).success, true);
});

test('business update remains partial and retains normalized URLs and coordinate limits', () => {
  assert.deepEqual(updateBusinessSchema.parse({ name: 'Updated business' }), { name: 'Updated business' });
  assert.equal(updateBusinessSchema.parse({ website: 'example.com' }).website, 'https://example.com');
  assert.equal(updateBusinessSchema.safeParse({ location: { latitude: 91, longitude: 0 } }).success, false);
  assert.equal(updateBusinessSchema.safeParse({ nit: '1'.repeat(21) }).success, false);
});

test('browser and API use the same upload policy and entity limits', async () => {
  const browser = await importGenerated('media-policy.js');
  assert.deepEqual(browser.UPLOAD_POLICY, UPLOAD_POLICY);
  assert.equal(browser.maxUploadFiles('payment'), 1);
  assert.equal(browser.maxUploadFiles('user'), 1);
  assert.equal(browser.maxUploadFiles('business'), 6);
  assert.equal(UPLOAD_POLICY.image.maxUploadBytes, 5 * 1024 * 1024);
  assert.equal(UPLOAD_POLICY.image.maxOriginalBytes, 20 * 1024 * 1024);
});
