import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { checkPublicImage } from '../scripts/check-public-image.mjs';
import { readBundle } from '../deploy/bundle.mjs';
test('public version images are gated and never drift a latest tag', () => {
  const workflow = readFileSync(new URL('../.github/workflows/images.yml', import.meta.url), 'utf8');
  // Source visibility no longer controls release eligibility. Keep registry
  // package visibility and immutable merged-tag verification independent.
  assert.doesNotMatch(workflow, /IS_PRIVATE/);
  assert.match(workflow, /git merge-base --is-ancestor HEAD origin\/main/);
  assert.match(workflow, /visibility.*!= public/);
  assert.match(workflow, /linux\/amd64,linux\/arm64/);
  assert.match(workflow, /release-manifest\.json/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /image-smoke/);
  assert.match(workflow, /ubuntu-24\.04-arm/);
  assert.match(workflow, /needs: \[publish, smoke\]/);
  assert.doesNotMatch(workflow, /tags:.*latest/);
  for (const line of workflow.split('\n').filter(line => line.includes('uses:'))) assert.match(line, /@[a-f0-9]{40}/);
});
test('public image check fetches the exact manifest digest with only an anonymous pull token', async () => {
  const repository = 'synthetic-owner/synthetic-image';
  const manifest = JSON.stringify({ schemaVersion: 2, manifests: [] });
  const digest = 'sha256:' + createHash('sha256').update(manifest).digest('hex');
  const calls = [];
  await checkPublicImage(`ghcr.io/${repository}@${digest}`, async (url, options) => {
    calls.push(url.pathname);
    assert.equal(url.origin, 'https://ghcr.io');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    if (url.pathname === '/token') {
      assert.equal(new Headers(options.headers).has('authorization'), false);
      assert.equal(url.searchParams.get('service'), 'ghcr.io');
      assert.equal(url.searchParams.get('scope'), `repository:${repository}:pull`);
      return Response.json({ token: 'synthetic-anonymous-pull' });
    }
    const headers = new Headers(options.headers);
    assert.equal(headers.get('authorization'), 'Bearer synthetic-anonymous-pull');
    assert.match(headers.get('accept'), /application\/vnd\.oci\.image\.index\.v1\+json/);
    return new Response(manifest);
  });
  assert.deepEqual(calls, ['/token', `/v2/${repository}/manifests/${digest}`]);
});

test('public image check rejects floating tags, anonymous refusals, and mismatched bytes', async () => {
  const image = 'ghcr.io/synthetic-owner/synthetic-image';
  const pinned = image + '@sha256:' + 'a'.repeat(64);
  await assert.rejects(checkPublicImage(image + ':latest', () => assert.fail('floating tag made a request')), /pinned by sha256/);
  const denyToken = async url => {
    assert.equal(url.pathname, '/token');
    return new Response(null, { status: 401 });
  };
  await assert.rejects(checkPublicImage(pinned, denyToken), /anonymous pull token \(HTTP 401\)/);
  const withManifest = manifestResponse => async url => url.pathname === '/token'
    ? Response.json({ token: 'synthetic-anonymous-pull' }) : manifestResponse;
  await assert.rejects(checkPublicImage(pinned, withManifest(new Response(null, { status: 403 }))), /anonymous manifest pull \(HTTP 403\)/);
  await assert.rejects(checkPublicImage(pinned, withManifest(new Response('different manifest'))), /do not match the published digest/);
});

test('Docker operator wrapper does not depend on host Node and scopes upgrades', () => {
  const wrapper = readFileSync(new URL('../deploy.sh', import.meta.url), 'utf8');
  assert.doesNotMatch(wrapper, /^\s*(?:node|npm|npx) /mu);
  assert.match(wrapper, /--network none/);
  assert.match(wrapper, /--no-recreate/);
  assert.match(wrapper, /--no-deps/);
  assert.match(wrapper, /release-config\.mjs idle/);
  assert.doesNotMatch(wrapper, /down -v|volume rm/);
});

test('default website image and lockfile follow the released package version', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const wrapper = readFileSync(new URL('../deploy.sh', import.meta.url), 'utf8');
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.equal(readBundle().WEBSITE_VERSION, pkg.version);
  assert.ok(wrapper.includes('ghcr.io/19chris19/explorer-ai-qa-demo:v$WEBSITE_VERSION'));
});
