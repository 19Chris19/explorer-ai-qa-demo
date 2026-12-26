import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launchChrome } from '../test-support/launch-chrome.mjs';

function fakeBrowser(t, behavior) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-browser-launcher-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const tempDirectory = path.join(dir, 'profiles');
  fs.mkdirSync(tempDirectory);
  const executable = path.join(dir, 'browser');
  fs.writeFileSync(executable, `#!/bin/sh
set -eu
for arg do
  case "$arg" in
    --user-data-dir=*) profile=\${arg#*=} ;;
  esac
done
attempts="\${0%/*}/attempts"
attempt=1
if [ -f "$attempts" ]; then
  attempt=2
  { read -r first_pid; read -r first_profile; } < "$attempts"
  if kill -0 "$first_pid" 2>/dev/null || [ -e "$first_profile" ]; then
    printf 'Previous browser was not cleaned up\\n' >&2
    exit 43
  fi
fi
printf '%s\\n' "$$" "$profile" >> "$attempts"
${behavior}
`, { mode: 0o700 });
  return { executable, tempDirectory, startupTimeoutMs: 1250 };
}

function assertCleanedUp({ executable, tempDirectory }, expectedAttempts) {
  const [firstPid, firstProfile, secondPid, secondProfile, ...extra] = fs.readFileSync(
    path.join(path.dirname(executable), 'attempts'), 'utf8',
  ).trim().split('\n');
  assert.equal(extra.length, 0);
  assert.throws(() => process.kill(Number(firstPid), 0), { code: 'ESRCH' });
  if (expectedAttempts === 2) {
    assert.throws(() => process.kill(Number(secondPid), 0), { code: 'ESRCH' });
    assert.notEqual(firstProfile, secondProfile);
  } else {
    assert.equal(secondPid, undefined);
  }
  assert.deepEqual(fs.readdirSync(tempDirectory), []);
}

test('mobile UI launcher retries a startup timeout with a fresh profile', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const options = fakeBrowser(t, `
if [ "$attempt" -eq 2 ]; then
  printf '9222\\n/devtools/browser/synthetic\\n' > "$profile/DevToolsActivePort"
fi
exec sleep 60
`);
  const browser = await launchChrome(options);
  try {
    assert.equal(browser.wsUrl, 'ws://127.0.0.1:9222/devtools/browser/synthetic');
    assert.equal(warn.mock.callCount(), 1);
    assert.match(warn.mock.calls[0].arguments[0], /retrying Chrome/);
  } finally {
    await browser.close();
  }
  assertCleanedUp(options, 2);
});

test('mobile UI launcher stops after two startup timeouts and reports diagnostics', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const options = fakeBrowser(t, `
printf 'synthetic browser attempt %s\\n' "$attempt" >&2
exec sleep 60
`);
  await assert.rejects(launchChrome(options), {
    message: /did not expose its loopback debugging endpoint within 1\.25 seconds: synthetic browser attempt 2/,
  });
  assert.equal(warn.mock.callCount(), 1);
  assertCleanedUp(options, 2);
});

test('mobile UI launcher reports an exited browser immediately without retrying', t => {
  const options = fakeBrowser(t, `
printf 'synthetic_browser_launch_failure\\n' >&2
exit 42
`);
  const result = spawnSync(process.execPath, ['scripts/check-mobile-ui.mjs'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, CHROME_PATH: options.executable, TMPDIR: options.tempDirectory },
    encoding: 'utf8', timeout: 5000,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /exited before ready \(42\)/);
  assert.match(result.stderr, /synthetic_browser_launch_failure/);
  assert.doesNotMatch(result.stderr, /retrying Chrome/);
  assertCleanedUp(options, 1);
});

test('mobile UI launcher reports a missing executable without retrying', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-browser-missing-'));
  t.after(() => fs.rmSync(tempDirectory, { recursive: true, force: true }));
  await assert.rejects(launchChrome({ executable: path.join(tempDirectory, 'missing'), tempDirectory }), {
    message: 'Chrome unavailable (ENOENT); set CHROME_PATH to a Chromium executable',
  });
  assert.equal(warn.mock.callCount(), 0);
  assert.deepEqual(fs.readdirSync(tempDirectory), []);
});
