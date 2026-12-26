// CI-only headless adapter; local acceptance can reuse runMobileUiChecks with
// the user's existing Ego Lite Page, without launching another browser.
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { launchChrome } from '../test-support/launch-chrome.mjs';
import { startMobileUiFixture } from '../test-support/mobile-ui-fixture.mjs';
import { runMobileUiChecks } from '../test-support/mobile-ui-checks.mjs';
import { startRecoveryUiFixture } from '../test-support/recovery-ui-fixture.mjs';
import { runRecoveryUiChecks } from '../test-support/recovery-ui-checks.mjs';

let browser, fixture, socket, sequence = 0;
const pending = new Map();
try {
  browser = await launchChrome();
  fixture = await startMobileUiFixture();
  socket = new WebSocket(browser.wsUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  socket.addEventListener('message', event => {
    const reply = JSON.parse(event.data), waiter = pending.get(reply.id);
    if (!waiter) return;
    pending.delete(reply.id); clearTimeout(waiter.timer);
    if (reply.error) waiter.reject(Error(reply.error.message)); else waiter.resolve(reply.result);
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method}`)); }, 10000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  await cdp('Page.enable');
  const evaluate = async (fn, argument) => {
    const result = await cdp('Runtime.evaluate', { expression: `(${fn.toString()})(${JSON.stringify(argument) ?? 'undefined'})`, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const page = { cdp, evaluate, goto: async url => {
    await cdp('Page.navigate', { url });
    for (let attempt = 0; attempt < 200; attempt++) {
      if (await evaluate(expected => location.href === expected && (window.mobileFixtureReady === true || window.recoveryFixtureReady === true), url)) return;
      await delay(25);
    }
    throw Error('Local mobile UI fixture did not initialize');
  } };
  const isWebsite = (await readFile(new URL('../package.json', import.meta.url), 'utf8')).includes('explorer-ai-qa-demo');
  const result = await runMobileUiChecks(page, fixture.url, isWebsite ? ['/'] : ['/', '/embed.html']);
  const recovery = [];
  for (const pathname of (isWebsite ? ['/'] : ['/', '/embed.html'])) {
    const recoveryFixture = await startRecoveryUiFixture();
    try { recovery.push(await runRecoveryUiChecks(page, recoveryFixture.url, pathname)); }
    finally { await recoveryFixture.close(); }
  }
  console.log(JSON.stringify({ status: 'passed', nativeTouch: true, layouts: result, recovery, realProviderCalls: 0 }, null, 2));
} finally {
  for (const waiter of pending.values()) { clearTimeout(waiter.timer); waiter.reject(Error('Browser test ended')); }
  try {
    socket?.close();
  } finally {
    try { await browser?.close(); }
    finally { await fixture?.close(); }
  }
}
