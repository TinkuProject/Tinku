const test = require('node:test');
const assert = require('node:assert/strict');

const {
  businessModerationSchema,
  businessRejectSchema,
} = require('../dist/validation/businesses.validation');
const { EventTicketsDAO } = require('../dist/dao/event-tickets.dao');
const { PaymentsDAO } = require('../dist/dao/payments.dao');
const { OwnershipService } = require('../dist/services/ownership.service');
const eventsRouter = require('../dist/routes/events.routes').default;

test('business approval accepts an empty moderation body while rejection requires a reason', () => {
  assert.deepEqual(businessModerationSchema.parse({}), {});
  assert.deepEqual(businessModerationSchema.parse({ message: '  aprobado  ' }), {
    message: 'aprobado',
  });
  assert.equal(businessRejectSchema.safeParse({}).success, false);
  assert.equal(businessRejectSchema.safeParse({ message: 'Falta documentación' }).success, true);
});

test('event ticket check-in unwraps the PostgreSQL scalar JSON result', async () => {
  const db = {
    rpc: async () => ({
      data: { check_in_event_ticket: { status: 'valid', ticket_id: 'ticket-1' } },
      error: null,
    }),
  };

  const result = await new EventTicketsDAO(db).checkIn({
    token: 'token',
    event_id: 4,
    scanner_id: 'scanner',
  });

  assert.equal(result.status, 'valid');
  assert.equal(result.ticket_id, 'ticket-1');
});

test('event ticket ownership resolves the reservation owner', async () => {
  const calls = [];
  const rows = {
    event_tickets: { reservation_id: 9 },
    reservations: { user_id: 'ticket-owner' },
  };
  const db = {
    from(table) {
      const builder = {
        select(columns) {
          calls.push({ table, columns });
          return builder;
        },
        eq() { return builder; },
        async maybeSingle() { return { data: rows[table], error: null }; },
      };
      return builder;
    },
  };

  await new OwnershipService(db).validate('event_ticket', 12, {
    id: 'ticket-owner',
    role: 'user',
  });
  assert.deepEqual(calls.map(({ table }) => table), ['event_tickets', 'reservations']);
  await assert.rejects(
    new OwnershipService(db).validate('event_ticket', 12, { id: 'another-user', role: 'user' }),
    /Unauthorized/
  );
});

test('payment creation persists and returns its optional description', async () => {
  let inserted;
  const db = {
    from() {
      const builder = {
        insert(value) { inserted = value; return builder; },
        select() { return builder; },
        async single() {
          return {
            data: {
              ...inserted,
              id: 15,
              created_at: '2026-01-01T00:00:00Z',
            },
            error: null,
          };
        },
      };
      return builder;
    },
  };

  const payment = await new PaymentsDAO(db).create({
    user_id: 'user-1',
    method: 'qr',
    amount: 12.5,
    currency: 'BOB',
    type: 'coin_purchase',
    description: 'Compra de Tinkus',
  });

  assert.equal(inserted.description, 'Compra de Tinkus');
  assert.equal(payment.description, 'Compra de Tinkus');
});

test('events router exposes the authenticated update route', () => {
  const route = eventsRouter.stack.find(
    (layer) => layer.route?.path === '/:id' && layer.route.methods.put
  );

  assert.ok(route);
});
