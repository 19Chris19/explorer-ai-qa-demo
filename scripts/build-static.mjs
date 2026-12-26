import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publicStaticFiles } from '../public-static-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

export function moduleDependencies(root, files) {
  // Node's module parser handles static imports and re-exports without running any app code.
  const parseGraph = `
    import { SourceTextModule } from 'node:vm';
    import { readFileSync } from 'node:fs';
    const files = JSON.parse(readFileSync(0, 'utf8'));
    const origin = 'https://static.invalid';
    const seen = new Set(['/app.js']);
    function visit(path) {
      const module = new SourceTextModule(readFileSync(files[path], 'utf8'));
      for (const specifier of module.dependencySpecifiers) {
        if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
          throw Error('Expected a relative browser module import: ' + specifier);
        }
        const url = new URL(specifier, origin + path);
        const dependency = url.pathname;
        if (url.origin !== origin || url.search || url.hash || !Object.hasOwn(files, dependency)) {
          throw Error('Browser module is missing from the public allowlist: ' + specifier);
        }
        if (seen.has(dependency)) continue;
        seen.add(dependency);
        visit(dependency);
      }
    }
    visit('/app.js');
    process.stdout.write(JSON.stringify([...seen].slice(1)));
  `;
  const input = JSON.stringify(Object.fromEntries([...files].map(([url, [file]]) => [url, join(root, file)])));
  return JSON.parse(execFileSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '--input-type=module', '-e', parseGraph],
    { input, encoding: 'utf8' }));
}

export function addModulePreloads(html, dependencies) {
  const entry = /^[ \t]*<script\b[^>]*\bsrc="\/app\.js"[^>]*>/mu;
  if (!entry.test(html)) throw Error('Missing app.js entry in index.html');
  return html.replace(entry, script => dependencies.map(path => `  <link rel="modulepreload" href="${path}">\n`).join('') + script);
}

export function installPreviewSession(browser) {
  const fetch = browser.fetch.bind(browser);
  let established = false;
  let initial;
  browser.fetch = function send(input, options) {
    const url = new URL(input?.url ?? input, browser.location.href);
    if (established || url.origin !== browser.location.origin || !url.pathname.startsWith('/api/qa/')) return fetch(input, options);

    const request = async () => {
      const response = await fetch(input, options);
      // Hosts before v0.6.4 send no marker, but every route except health issues the visitor cookie.
      if (response.headers.get('X-Preview-Session') === 'established'
        || response.ok && url.pathname !== '/api/qa/health') established = true;
      return response;
    };
    // The browser applies Set-Cookie before fetch resolves. Locks also cover another tab
    // opening the preview before this document has received its first response.
    if (initial) return initial.then(() => send(input, options));
    const result = browser.navigator.locks ? browser.navigator.locks.request('qa-preview-session', request) : request();
    initial = result.then(() => { initial = undefined; }, () => { initial = undefined; });
    return result;
  };
}

export function buildPreview(output, sourceRoot = root) {
  const files = publicStaticFiles(sourceRoot);
  const dependencies = moduleDependencies(sourceRoot, files);
  rmSync(output, { recursive: true, force: true });
  for (const [url, [file]] of files) {
    const target = join(output, url === '/' ? 'index.html' : url);
    mkdirSync(dirname(target), { recursive: true });
    const source = join(sourceRoot, file);
    if (url === '/') {
      const html = addModulePreloads(readFileSync(source, 'utf8'), dependencies)
        .replace(/<a class="admin-link"[^>]*>.*?<\/a>/su, '')
        .replace(/^[ \t]*<script\b/mu, '  <script src="/preview-session.js" defer></script>\n$&');
      writeFileSync(target, html);
    } else {
      copyFileSync(source, target);
    }
  }
  // Published release checks hash app.js, so preview-only setup stays in its own file.
  writeFileSync(join(output, 'preview-session.js'), `(${installPreviewSession.toString()})(globalThis);\n`
    + "if (new URL(location.href).searchParams.get('embed') === '1') document.body.classList.add('qa-embedded');\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildPreview(join(root, 'preview/dist'));
}
