const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const data = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const catalogUrl = data(fs.readFileSync(path.join(root, 'src/generated/guides-catalog.js'), 'utf8'));
const navigationUrl = data(fs.readFileSync(path.join(root, 'src/config/panelNavigation.js'), 'utf8'));
const configUrl = data(fs.readFileSync(path.join(root, 'src/config/guides.js'), 'utf8')
  .replace("'@/generated/guides-catalog'", JSON.stringify(catalogUrl))
  .replace("'./panelNavigation'", JSON.stringify(navigationUrl)));
const modules = Promise.all([import(configUrl), import(data(fs.readFileSync(path.join(root, 'src/services/guideProgressService.js'), 'utf8'))), import(catalogUrl)]);

test('catalog exposes only the guides and steps available to each role', async () => {
  const [config] = await modules;
  assert.deepEqual(config.availableGuides('guest').map(g => g.id), ['first-steps']);
  assert(config.availableGuides('partner').some(g => g.id === 'business'));
  assert(!config.availableGuides('partner').some(g => g.id === 'administration'));
  assert(!config.availableGuides('admin').some(g => ['users', 'economy'].includes(g.id)));
  assert(config.availableGuides('master').some(g => g.id === 'economy'));
  for (const role of ['guest','user','partner','admin','master']) {
    for (const guide of config.availableGuides(role)) {
      const steps = config.stepsForGuide(guide, role);
      assert(steps.length > 0);
      assert(steps.every(step => config.guideRoute(step.screen, role)));
      assert.equal(new Set(steps.map(s => s.id)).size, steps.length);
    }
  }
  assert.equal(config.guideRoute('users', 'admin'), null);
  assert.equal(config.guideRoute('https://example.com', 'master'), null);
});

test('shared catalog has stable ids, positive versions and read-only interactive targets', async () => {
  const [, , { GUIDE_CATALOG }] = await modules;
  assert.equal(new Set(GUIDE_CATALOG.guides.map(g => g.id)).size, GUIDE_CATALOG.guides.length);
  for (const guide of GUIDE_CATALOG.guides) {
    assert(Number.isInteger(guide.version) && guide.version > 0);
    for (const variant of Object.values(guide.platforms)) {
      for (const step of variant.steps) {
        assert(step.title && step.body);
        if (step.interactive) assert.equal(step.target, 'search');
        assert(!('url' in step) && !('script' in step));
      }
    }
  }
});

test('progress separates accounts, guests, roles and guide versions', async () => {
  const [config, storage] = await modules;
  const guide = config.availableGuides('guest')[0];
  storage.saveGuideProgress('account-a:user', guide, { status: 'in_progress', stepId: 'welcome' });
  assert.equal(storage.loadGuideProgress('account-a:user', guide).status, 'in_progress');
  for (const scope of ['guest', 'account-b:user', 'account-a:admin']) assert.equal(storage.loadGuideProgress(scope, guide).status, 'not_started');
  assert.equal(storage.loadGuideProgress('account-a:user', { ...guide, version: guide.version + 1 }).status, 'not_started');
  storage.saveGuideProgress('account-a:user', guide, { status: 'completed', stepId: 'help' });
  assert.equal(storage.loadGuideProgress('account-a:user', guide).status, 'completed');
});

test('welcome is offered once and dismissing it does not complete a guide', async () => {
  const [config, storage] = await modules;
  assert.equal(storage.claimGuideWelcome('welcome-account'), true);
  assert.equal(storage.claimGuideWelcome('welcome-account'), false);
  assert.equal(storage.loadGuideProgress('welcome-account', config.availableGuides('guest')[0]).status, 'not_started');
});

test('storage corruption is ignored and guide content is escaped before HTML rendering', async t => {
  const [config, storage] = await modules;
  const previous = global.window;
  global.window = { localStorage: { getItem: () => 'invalid json', setItem() { throw Error('Blocked'); } } };
  t.after(() => previous === undefined ? delete global.window : global.window = previous);
  assert.equal(storage.loadGuideProgress('corrupt', config.availableGuides('guest')[0]).status, 'not_started');
  assert.doesNotThrow(() => storage.saveGuideProgress('blocked', config.availableGuides('guest')[0], { status: 'in_progress', stepId: 'welcome' }));
  assert.equal(storage.loadGuideProgress('blocked', config.availableGuides('guest')[0]).status, 'in_progress');
  assert.equal(config.escapeGuideText('<img src=x onerror="alert(1)">&'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;');
});

test('navigation protects edited forms and open dialogs, while empty forms and the guide center are allowed', async t => {
  const [config] = await modules;
  const previous = global.document;
  let editable = true, center = false, isForm = true, dirty = false;
  const node = { dataset: { get guideDirty() { return dirty ? 'true' : undefined; } }, matches: () => isForm, closest: () => center ? {} : null, getClientRects: () => [1], querySelectorAll: () => [{ disabled: !editable, readOnly: false, getClientRects: () => [1] }] };
  global.document = { querySelectorAll: () => [node] };
  t.after(() => previous === undefined ? delete global.document : global.document = previous);
  assert.equal(config.hasOpenGuideForm(), false);
  dirty = true; assert.equal(config.hasOpenGuideForm(), true);
  editable = false; assert.equal(config.hasOpenGuideForm(), false);
  editable = true; center = true; assert.equal(config.hasOpenGuideForm(), false);
  center = false; dirty = false; isForm = false; assert.equal(config.hasOpenGuideForm(), true);
});
