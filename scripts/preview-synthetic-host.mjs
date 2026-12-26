import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { embedUrl } from '../public/host-bridge.mjs';
import { allowedPreviewRoute } from '../preview-gateway.mjs';
import { publicStaticFiles } from '../public-static-files.mjs';
import { createSyntheticTaskProvider } from '../test-support/synthetic-task-provider.mjs';

// The only upstream is this in-memory fixture. No IMA client or private config.
const prefix = process.argv[2] || '/qa-app';
const frameUrl = embedUrl(prefix);
const assets = publicStaticFiles(fileURLToPath(new URL('../dist/', import.meta.url)));
const fixture = createSyntheticTaskProvider();
fixture.listen(0, '127.0.0.1'); await once(fixture, 'listening');
const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = probe.address().port; probe.close(); await once(probe, 'close');
const runtime = mkdtempSync(join(tmpdir(), 'qa-host-synthetic-'));
const bff = spawn(process.execPath, ['dist/server.mjs'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'ignore',
  env: { PATH: process.env.PATH, PORT: String(port), DEMO_RUNTIME_DIR: runtime, DEMO_ASSET_PREFIX: prefix === '/' ? '' : prefix,
    DEMO_COOKIE_NAME: 'qa_synthetic_host', DEMO_COOKIE_SECRET: 'synthetic-cookie-secret', DEMO_DISABLE_ADMIN: '1',
    PROVIDER_A_BASE_URL: `http://127.0.0.1:${fixture.address().port}`, PROVIDER_A_API_TOKEN: 'synthetic-api',
    PROVIDER_A_INTERNAL_SERVICE_TOKEN: 'synthetic-service', PROVIDER_A_KNOWLEDGE_SCOPE_REF: 'a'.repeat(64), DEMO_RELEASE_REVISION: 'synthetic-host-only' },
});
let listening = false;
for (let n = 0; n < 100; n++) {
  try { await fetch(`http://127.0.0.1:${port}/api/qa/health`); listening = true; break; }
  catch { await new Promise(resolve => setTimeout(resolve, 20)); }
}
if (!listening) { bff.kill(); fixture.close(); throw Error('Synthetic BFF did not start'); }
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/host-test.css"><script src="/host-test.js" defer></script></head><body><header><strong>Synthetic host only</strong><button id="new">New</button><button id="history">History</button><button id="more">More</button><button id="preferences">English / dark</button></header><iframe title="QA module" src="${frameUrl}"></iframe></body></html>`;
const host = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://host').pathname;
  if (path === '/ai-qa') { res.setHeader('Content-Type', 'text/html'); return res.end(html); }
  if (path === '/host-test.css') { res.setHeader('Content-Type', 'text/css'); return res.end('body{margin:0;font-family:system-ui}header{height:64px;display:flex;align-items:center;gap:12px;padding:0 16px;box-sizing:border-box}button{padding:8px}iframe{display:block;width:100%;height:calc(100dvh - 64px);border:0}'); }
  if (path === '/host-test.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(readFileSync(new URL('./preview-synthetic-host-ui.js', import.meta.url))); }
  const route = prefix === '/' ? path : path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : '';
  const asset = assets.has(route) && ['GET', 'HEAD'].includes(req.method);
  if (!asset && !allowedPreviewRoute(route, req.method)) { res.writeHead(404); return res.end(); }
  const abort = new AbortController(); res.on('close', () => { if (!res.writableEnded) abort.abort(); });
  try {
    const headers = { host: `127.0.0.1:${port}`, ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}),
      ...(req.headers['if-none-match'] ? { 'if-none-match': req.headers['if-none-match'] } : {}),
      ...(req.headers['content-type'] ? { 'content-type': req.headers['content-type'] } : {}) };
    const upstream = await fetch(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers, signal: abort.signal,
      ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}) });
    for (const name of ['content-type', 'content-security-policy', 'set-cookie', 'cache-control', 'etag']) {
      const value = upstream.headers.get(name); if (value) res.setHeader(name, value);
    }
    res.writeHead(upstream.status); if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res); else res.end();
  } catch { if (!res.headersSent) res.writeHead(502); res.end(); }
});
host.listen(0, '127.0.0.1'); await once(host, 'listening');
console.log(`Synthetic host: http://127.0.0.1:${host.address().port}/ai-qa`);
let closing = false;
const stop = async () => {
  if (closing) return; closing = true;
  host.closeAllConnections(); host.close(); fixture.closeAllConnections(); fixture.close();
  const ended = once(bff, 'exit'); bff.kill('SIGTERM'); await ended;
  rmSync(runtime, { recursive: true, force: true });
};
process.on('SIGINT', () => { void stop(); }); process.on('SIGTERM', () => { void stop(); });
