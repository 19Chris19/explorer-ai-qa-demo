import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const registry = 'https://ghcr.io';

export async function checkPublicImage(reference, request = fetch) {
  const match = /^ghcr\.io\/([a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*)@(sha256:[a-f0-9]{64})$/.exec(reference);
  if (!match) throw Error('Expected a GHCR image pinned by sha256 digest');
  const [, repository, digest] = match;

  // Ask GHCR for a pull token without credentials or a Docker config.
  const tokenUrl = new URL('/token', registry);
  tokenUrl.search = new URLSearchParams({ service: 'ghcr.io', scope: `repository:${repository}:pull` });
  const requestOptions = { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(30_000) };
  const tokenResponse = await request(tokenUrl, requestOptions);
  if (!tokenResponse.ok) throw Error(`GHCR refused anonymous pull token (HTTP ${tokenResponse.status})`);
  const { token } = await tokenResponse.json();
  if (typeof token !== 'string' || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) {
    throw Error('GHCR returned no usable anonymous pull token');
  }

  const manifestUrl = new URL(`/v2/${repository}/manifests/${digest}`, registry);
  const response = await request(manifestUrl, {
    ...requestOptions,
    headers: {
      Accept: 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json',
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) throw Error(`GHCR refused anonymous manifest pull (HTTP ${response.status})`);
  const fetchedDigest = 'sha256:' + createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
  if (fetchedDigest !== digest) throw Error('Anonymous GHCR manifest bytes do not match the published digest');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkPublicImage(process.argv[2]).then(() => {
    console.log('Anonymous GHCR manifest pull matched the published digest.');
  }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
