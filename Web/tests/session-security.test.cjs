const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = file => import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '..', file), 'utf8')).toString('base64'));

test('Web refresh cookie is HttpOnly and login rejects cross-origin requests', async () => {
  const { default: handler } = await load('src/pages/api/backend/[...path].js');
  const originalFetch = global.fetch;
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({ user: { id: 'user' }, session: { access_token: 'access.jwt.value', refresh_token: 'refresh.jwt.secret' } });
  };
  function response() {
    return { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(v) { this.body = v; return this; }, end() {} };
  }
  try {
    const req = { method: 'POST', query: { path: ['auth', 'login'] }, headers: { host: 'tinku.test', origin: 'https://attacker.test', 'x-tinku-web': '1' }, body: {} };
    const rejected = response(); await handler(req, rejected);
    assert.equal(rejected.code, 403); assert.equal(calls, 0);
    const accepted = response(); await handler({ ...req, headers: { ...req.headers, origin: 'https://tinku.test' } }, accepted);
    assert.equal(accepted.code, 200);
    assert.match(accepted.headers['Set-Cookie'], /HttpOnly; SameSite=Lax/);
    assert.match(accepted.headers['Set-Cookie'], /; Secure/);
    assert.equal(accepted.body.session.refresh_token, 'cookie-session');
    assert.ok(!JSON.stringify(accepted.body).includes('refresh.jwt.secret'));
  } finally { global.fetch = originalFetch; process.env.NODE_ENV = oldEnv; }
});

test('browser storage contains markers only while API requests use the memory access token', async () => {
  const globals = { window: global.window, localStorage: global.localStorage, fetch: global.fetch, CustomEvent: global.CustomEvent };
  const values = new Map();
  global.localStorage = { setItem: (k, v) => values.set(k, v), getItem: k => values.get(k) || null, removeItem: k => values.delete(k) };
  global.window = { location: { origin: 'http://localhost:3001' }, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  global.CustomEvent ||= class { constructor(type, detail) { this.type = type; this.detail = detail; } };
  let headers;
  global.fetch = async (url, options) => { headers = options.headers; return Response.json({ ok: true }); };
  const session = await load('src/services/sessionManager.js');
  try {
    session.saveSessionTokens('access.jwt.secret', 'refresh.jwt.secret');
    assert.equal(values.get('token'), 'cookie-session');
    assert.equal(values.get('refresh_token'), 'cookie-session');
    assert.ok(![...values.values()].some(value => value.includes('.jwt.')));
    await session.authenticatedFetch('/businesses');
    assert.equal(headers.get('Authorization'), 'Bearer access.jwt.secret');
    await assert.rejects(session.authenticatedFetch('https://attacker.test/data'), /API configurada/);
  } finally {
    session.clearSession('user-action');
    Object.assign(global, globals);
  }
});
