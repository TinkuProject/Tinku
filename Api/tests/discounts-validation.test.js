const test = require('node:test');
const assert = require('node:assert/strict');

const {
  discountCreateSchema,
  discountUpdateSchema,
} = require('../dist/validation/discounts.validation');
const {
  boostCreateSchema,
  boostUpdateSchema,
} = require('../dist/validation/boosts.validation');
const { DiscountsService } = require('../dist/services/discounts.service');

test('discount schemas load with the patched Zod version and validate date ranges', () => {
  const valid = {
    business_id: 1,
    discount_percent: 10,
    start_date: '2026-01-01T00:00:00.000Z',
    end_date: '2026-01-02T00:00:00.000Z',
  };

  assert.equal(discountCreateSchema.safeParse(valid).success, true);
  assert.equal(
    discountCreateSchema.safeParse({
      ...valid,
      end_date: '2025-12-31T00:00:00.000Z',
    }).success,
    false
  );
  assert.deepEqual(discountUpdateSchema.parse({ description: 'Updated' }), {
    description: 'Updated',
  });
  assert.equal(
    discountUpdateSchema.safeParse({
      start_date: valid.end_date,
      end_date: valid.start_date,
    }).success,
    false
  );
});

test('boost schemas load and validate date ranges for create and partial updates', () => {
  const valid = {
    entity_type: 'business',
    entity_id: 1,
    start_date: '2026-01-01T00:00:00.000Z',
    end_date: '2026-01-02T00:00:00.000Z',
  };

  assert.equal(boostCreateSchema.safeParse(valid).success, true);
  assert.equal(
    boostCreateSchema.safeParse({
      ...valid,
      end_date: '2025-12-31T00:00:00.000Z',
    }).success,
    false
  );
  assert.deepEqual(boostUpdateSchema.parse({ status: 'active' }), {
    status: 'active',
  });
  assert.equal(
    boostUpdateSchema.safeParse({
      start_date: valid.end_date,
      end_date: valid.start_date,
    }).success,
    false
  );
});

test('discount partial date updates preserve the current date-range invariant', async () => {
  const current = {
    start_date: new Date('2026-01-01T00:00:00.000Z'),
    end_date: new Date('2026-01-02T00:00:00.000Z'),
  };
  let updated = false;
  const dao = {
    async getById() { return current; },
    async update() { updated = true; return current; },
  };
  const service = new DiscountsService(dao);

  await assert.rejects(
    service.update(1, { start_date: '2026-01-03T00:00:00.000Z' }),
    /start_date must be before end_date/
  );
  assert.equal(updated, false);

  await service.update(1, { start_date: '2026-01-01T12:00:00.000Z' });
  assert.equal(updated, true);
});
