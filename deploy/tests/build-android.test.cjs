const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const shellPath = value => value.replace(/\\/g, '/').replace(/^([A-Za-z]):\//, (_, drive) => `/${drive.toLowerCase()}/`);
const script = path.resolve(__dirname, '../build-android.sh');

function build(t, mode) {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const fixture = fs.mkdtempSync(path.join(tempRoot, 'tinku-android-test-'));
  t.after(() => {
    const target = fs.realpathSync(fixture);
    assert.equal(path.dirname(target), tempRoot);
    assert.ok(path.basename(target).startsWith('tinku-android-test-'));
    fs.rmSync(target, { recursive: true, force: true });
  });
  const bin = path.join(fixture, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'flutter'), `#!/usr/bin/env bash
set -euo pipefail
attempt=0
if [[ -f "$ATTEMPTS_FILE" ]]; then read -r attempt < "$ATTEMPTS_FILE"; fi
attempt=$((attempt+1))
printf '%s\\n' "$attempt" > "$ATTEMPTS_FILE"
printf '%s\\n' "$@" >> "$ARGUMENTS_FILE"
if [[ "$MOCK_MODE" == success ]] || [[ "$MOCK_MODE" == rate_limit_then_success && "$attempt" == 2 ]]; then exit 0; fi
if [[ "$MOCK_MODE" == internal_retry_compile ]]; then
  echo "> Could not GET 'https://repo.maven.apache.org/example.pom'. Received status code 429 from server"
  echo 'Retrying Gradle Build: #1, wait time: 100ms'
  echo "Error: The method 'missingMethod' is not defined."
  exit 42
fi
if [[ "$MOCK_MODE" == compile ]] || [[ "$MOCK_MODE" == rate_limit_then_compile && "$attempt" == 2 ]]; then
  echo "Error: The method 'missingMethod' is not defined."
  exit 42
fi
status=429
case "$MOCK_MODE" in
  unavailable) status=503 ;;
  missing) status=404 ;;
  forbidden) status=403 ;;
esac
echo "> Could not GET 'https://repo.maven.apache.org/example.pom'. Received status code $status from server"
exit 7
`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'sleep'), '#!/usr/bin/env bash\nprintf \'%s\\n\' "$1" >> "$SLEEPS_FILE"\n', { mode: 0o755 });
  const attempts = path.join(fixture, 'attempts');
  const args = path.join(fixture, 'args');
  const sleeps = path.join(fixture, 'sleeps');
  const defines = path.join(fixture, 'public config.json');
  fs.writeFileSync(defines, '{}');
  const result = spawnSync(bash, ['--noprofile', '--norc', '-c',
    'export PATH="$1:$PATH"; exec bash "$2"', '--', shellPath(bin), shellPath(script)], {
    cwd: fixture, encoding: 'utf8', env: {
      ...process.env,
      MOCK_MODE: mode,
      RUNNER_TEMP: shellPath(fixture),
      ATTEMPTS_FILE: shellPath(attempts),
      ARGUMENTS_FILE: shellPath(args),
      SLEEPS_FILE: shellPath(sleeps),
      ANDROID_BUILD_NUMBER: '123',
      ANDROID_VERSION_NAME: '1.0.1',
      DART_DEFINES: shellPath(defines),
    },
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(fs.readdirSync(fixture).some(name => name.startsWith('tinku-android-build.')), false, 'temporary build log is removed');
  return { ...result,
    attempts: Number(fs.readFileSync(attempts, 'utf8').trim()),
    args: fs.readFileSync(args, 'utf8').trim().split(/\r?\n/),
    delays: fs.existsSync(sleeps) ? fs.readFileSync(sleeps, 'utf8').trim().split(/\r?\n/) : [],
    defines: shellPath(defines),
  };
}

test('successful Android build keeps the existing release arguments without retrying', t => {
  const result = build(t, 'success');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.attempts, 1);
  assert.deepEqual(result.delays, []);
  assert.deepEqual(result.args, ['build', 'apk', '--release', '--build-name=1.0.1', '--build-number=123',
    '--dart-define-from-file=' + result.defines]);
});

test('HTTP 429 waits two minutes before one successful retry', t => {
  const result = build(t, 'rate_limit_then_success');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.attempts, 2);
  assert.deepEqual(result.delays, ['120']);
});

for (const mode of ['rate_limit', 'unavailable']) {
  test(`persistent ${mode} preserves failure after one delayed retry`, t => {
    const result = build(t, mode);
    assert.equal(result.status, 7, result.stderr);
    assert.equal(result.attempts, 2);
    assert.deepEqual(result.delays, ['120']);
    assert.match(result.stderr, /::error::/);
  });
}

for (const mode of ['compile', 'internal_retry_compile', 'missing', 'forbidden']) {
  test(`${mode} failures stop immediately without retrying`, t => {
    const result = build(t, mode);
    assert.equal(result.status, mode.includes('compile') ? 42 : 7, result.stderr);
    assert.equal(result.attempts, 1);
    assert.deepEqual(result.delays, []);
  });
}

test('a compilation error after a transient failure is not retried again', t => {
  const result = build(t, 'rate_limit_then_compile');
  assert.equal(result.status, 42, result.stderr);
  assert.equal(result.attempts, 2);
  assert.deepEqual(result.delays, ['120']);
});
