import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { buildPreview, installPreviewSession, moduleDependencies } from '../scripts/build-static.mjs';
import { publicStaticFiles } from '../public-static-files.mjs';
import { proxy } from '../preview/api/proxy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = JSON.parse(readFileSync(join(root, 'preview/vercel.json'), 'utf8'));
const configHeaders = Object.fromEntries(config.headers.map(rule => [rule.source, rule.headers]));
const temporary = t => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-preview-static-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('preview output contains exactly the public server assets and the full modulepreload set', t => {
  const output = temporary(t);
  writeFileSync(join(output, 'admin.js'), 'stale file');
  buildPreview(output);
  const files = publicStaticFiles(root);
  const names = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name).slice(output.length));
  assert.deepEqual(names.sort(), [...files.keys(), '/preview-session.js'].map(path => path === '/' ? '/index.html' : path).sort());
  for (const path of ['/app.js', '/chat-presentation.js', '/task-stream.mjs']) {
    assert.deepEqual(readFileSync(join(output, path)), readFileSync(join(root, files.get(path)[0])), path);
  }
  for (const path of ['/admin', '/admin.html', '/admin.js', '/internal/provider-a/capacity', '/.env.example']) {
    assert.ok(!names.includes(path), path);
  }
  const html = readFileSync(join(output, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /class="admin-link"/u);
  // Deferred and module scripts run in document order, so the session must come first.
  assert.ok(html.indexOf('src="/preview-session.js" defer') > 0);
  assert.ok(html.indexOf('src="/preview-session.js"') < html.indexOf('src="/app.js"'));
  const app = readFileSync(join(root, 'public/app.js'), 'utf8');
  const expected = [...app.matchAll(/^import .* from '\.\/([^']+)'/gmu)].map(([, file]) => '/' + file);
  assert.ok(expected.length >= 13);
  assert.deepEqual([...html.matchAll(/rel="modulepreload" href="([^"]+)"/gu)].map(match => match[1]),
    moduleDependencies(root, files));
  for (const path of expected) assert.ok(html.includes(`rel="modulepreload" href="${path}"`));
});

test('module graph includes transitive re-exports, skips dynamic imports, and handles cycles', t => {
  const dir = temporary(t);
  mkdirSync(join(dir, 'lib'));
  const modules = {
    '/app.js': "import './lib/first.mjs'; import('./dynamic.mjs');",
    '/lib/first.mjs': "export * from '../second.mjs';",
    '/second.mjs': "import './lib/first.mjs';",
  };
  for (const [path, source] of Object.entries(modules)) writeFileSync(join(dir, path), source);
  const files = new Map(Object.keys(modules).map(path => [path, [path]]));
  assert.deepEqual(moduleDependencies(dir, files), ['/lib/first.mjs', '/second.mjs']);
});

test('Vercel routing sends only public QA API paths to the function and revalidates static files', () => {
  assert.equal(config.outputDirectory, 'dist');
  assert.equal(config.rewrites.length, 1);
  const [rule] = config.rewrites;
  const matcher = new RegExp(`^${rule.source.replace(':path', '')}$`, 'u');
  for (const path of ['/api/qa/health', '/api/qa/chat-capabilities', '/api/qa/archive/conversations/archive%3Asynthetic',
    '/api/qa/tasks/synthetic/events', '/api/qa/source-preview/image']) assert.ok(matcher.test(path), path);
  for (const path of ['/', '/app.js', '/admin', '/admin.js', '/internal/provider-a/capacity', '/api/qa/unknown',
    '/api/qa/tasks/synthetic/admin']) assert.ok(!matcher.test(path), path);
  assert.equal(rule.destination, '/api/proxy?path=api/qa/:path');
  assert.ok(config.headers.some(rule => rule.source === '/((?!api/).*)' &&
    rule.headers.some(header => header.key === 'Cache-Control' && header.value === 'public, max-age=0, must-revalidate')));
  assert.ok(configHeaders['/api/(.*)'].some(header => header.key === 'Cache-Control' && header.value === 'no-store'));
  assert.ok(configHeaders['/(.*)'].some(header => header.key === 'X-Robots-Tag' && header.value.includes('noindex')));
  assert.ok(config.headers.some(rule => rule.missing && rule.headers[0].value.includes("frame-ancestors 'none'")));
  assert.ok(config.headers.some(rule => rule.has && rule.headers[0].value.includes("frame-ancestors 'self'")));
});

test('concurrent first requests in two preview tabs use one browser cookie', async () => {
  let lock = Promise.resolve(), cookie, created = 0;
  const owners = [];
  const locks = {
    request(_name, action) {
      const result = lock.then(action);
      lock = result.catch(() => {});
      return result;
    },
  };
  const tab = () => {
    const browser = {
      location: new URL('https://preview.invalid/'),
      navigator: { locks },
      async fetch() {
        const owner = cookie ?? ++created;
        owners.push(owner);
        await new Promise(resolve => setImmediate(resolve));
        cookie = owner;
        return new Response('{}', { headers: { 'X-Preview-Session': 'established' } });
      },
    };
    installPreviewSession(browser);
    return browser;
  };
  const first = tab(), second = tab();
  await Promise.all([first.fetch('/api/qa/health'), first.fetch('/api/qa/conversations'),
    second.fetch('/api/qa/health'), second.fetch('/api/qa/chat-capabilities')]);
  assert.deepEqual(owners, [1, 1, 1, 1]);
  assert.equal(created, 1);
});

test('an older host without the session marker stops queueing after its first identity response', async () => {
  let active = 0, peak = 0;
  const browser = { location: new URL('https://preview.invalid/'), navigator: {}, async fetch() {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active -= 1;
    return new Response('{}');
  } };
  installPreviewSession(browser);
  await Promise.all([browser.fetch('/api/qa/health'), browser.fetch('/api/qa/conversations')]);
  assert.equal(peak, 1);
  await Promise.all([browser.fetch('/api/qa/health'), browser.fetch('/api/qa/tasks?conversationId=a')]);
  assert.equal(peak, 2);
});

test('built preview loads its UI and shows service unavailable when the tunnel is offline', async t => {
  const output = temporary(t);
  buildPreview(output);
  const dom = new JSDOM(readFileSync(join(output, 'index.html'), 'utf8'), {
    url: 'https://preview.invalid/', pretendToBeVisual: true, runScripts: 'outside-only',
  });
  const { window } = dom;
  window.fetch = () => assert.fail('the app uses the test fetch');
  t.after(() => window.close());
  window.matchMedia = () => ({ matches: true });
  window.Element.prototype.getAnimations = () => [];
  const globals = {
    window, document: window.document, location: window.location, localStorage: window.localStorage,
    sessionStorage: window.sessionStorage, ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
  };
  const saved = Object.fromEntries([...Object.keys(globals), 'ChatModelPicker', 'fetch']
    .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const originalKey = process.env.PREVIEW_ORIGIN_KEY, originalUrl = process.env.PREVIEW_ORIGIN_URL;
  process.env.PREVIEW_ORIGIN_KEY = 'synthetic-preview-key-12345678901234567890';
  process.env.PREVIEW_ORIGIN_URL = 'https://origin.invalid/';
  const api = [];
  const app = join(output, 'app.mjs');
  writeFileSync(app, readFileSync(join(output, 'app.js')));
  try {
    Object.assign(globalThis, globals);
    for (const script of ['preview-session.js', 'chat-controls.js', 'model-picker.js']) window.eval(readFileSync(join(output, script), 'utf8'));
    globalThis.ChatModelPicker = window.ChatModelPicker;
    globalThis.fetch = async path => {
      if (path === '/questions.json') return new Response(readFileSync(join(output, path)));
      api.push(path);
      const url = new URL('/api/proxy', window.location);
      url.searchParams.set('path', path.slice(1));
      return proxy(new Request(url), { fetchImpl: async () => { throw Error('synthetic offline tunnel'); } });
    };
    await import(pathToFileURL(app));
    for (let turn = 0; turn < 100 && window.document.querySelector('#connection')?.textContent !== '暂时连不上问答服务，请稍后再试'; turn++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.ok(api.includes('/api/qa/health'));
    assert.equal(window.document.querySelector('#connection')?.textContent, '暂时连不上问答服务，请稍后再试');
    assert.equal(window.document.querySelector('#sendButton').disabled, true);
    assert.ok(window.document.querySelector('.welcome h2')?.textContent);
  } finally {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
    for (const [key, value] of [['PREVIEW_ORIGIN_KEY', originalKey], ['PREVIEW_ORIGIN_URL', originalUrl]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
