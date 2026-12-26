import { createHmac } from 'node:crypto';
import { failure, validResponseType, boundedPreviewBody } from './failure.mjs';

export const maxDuration = 300;

function allowed(path, method) {
  if (path === 'api/qa/chat-capabilities') return method === 'GET';
  if (path === 'api/qa/health') return method === 'GET';
  if (['api/qa/source-preview', 'api/qa/source-preview/image'].includes(path)) return method === 'GET';
  if (path === 'api/qa/conversations') return ['GET', 'POST'].includes(method);
  if (path === 'api/qa/archive/conversations' || /^api\/qa\/archive\/conversations\/archive(?::|%3A)[a-zA-Z0-9-]{1,100}$/iu.test(path)) return method === 'GET';
  if (/^api\/qa\/conversations\/[a-zA-Z0-9-]+$/u.test(path)) return ['GET', 'DELETE'].includes(method);
  if (path === 'api/qa/ask') return method === 'POST';
  if (path === 'api/qa/tasks') return ['GET', 'POST'].includes(method);
  if (/^api\/qa\/tasks\/[a-zA-Z0-9-]{1,100}\/events$/u.test(path)) return method === 'GET';
  if (/^api\/qa\/tasks\/[a-zA-Z0-9-]{1,100}$/u.test(path)) return ['GET', 'DELETE'].includes(method);
  if (path === 'api/qa/queue') return ['GET', 'POST'].includes(method);
  if (/^api\/qa\/queue\/[a-f0-9-]{36}\/events$/iu.test(path)) return method === 'GET';
  if (/^api\/qa\/queue\/[a-f0-9-]{36}$/iu.test(path)) return ['GET', 'PATCH', 'DELETE'].includes(method);
  return false;
}

export async function proxy(request, { fetchImpl = fetch } = {}) {
  const incoming = new URL(request.url);
  const path = incoming.searchParams.get('path');
  if (path === null || path.startsWith('/') || path.includes('\\') || path.includes('..') || !allowed(path, request.method)) {
    return failure(request, 404);
  }
  const key = process.env.PREVIEW_ORIGIN_KEY || '';
  const rawOrigin = process.env.PREVIEW_ORIGIN_URL || '';
  if (key.length < 32) return failure(request);
  let origin;
  try { origin = new URL(rawOrigin); }
  catch { return failure(request); }
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    return failure(request);
  }
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== incoming.origin) {
    return failure(request, 403);
  }
  incoming.searchParams.delete('path');
  const target = new URL(`/${path}${incoming.search}`, origin);
  const ip = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || 'unknown';
  const visitor = createHmac('sha256', key).update(ip.split(',').at(-1).trim()).digest('hex');
  const headers = new Headers({
    'X-Preview-Key': key,
    'X-Preview-Visitor': visitor,
    'X-Preview-Origin': incoming.origin,
  });
  for (const name of ['cookie', 'accept', 'content-type', 'origin']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const boundedRead = path === 'api/qa/health' || path.startsWith('api/qa/source-preview');
    const upstream = await fetchImpl(target, {
      method: request.method, headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
      ...(request.body ? { duplex: 'half' } : {}),
      signal: boundedRead ? AbortSignal.any([request.signal, AbortSignal.timeout(6000)]) : request.signal,
      redirect: 'manual',
      cache: 'no-store',
    });
    const contentType = upstream.headers.get('content-type');
    const invalidUpstream = upstream.headers.has('ngrok-error-code') || !validResponseType(path, contentType);
    if (!upstream.ok || invalidUpstream) {
      // Only allowlisted JSON API errors may carry safe task machine semantics.
      const apiJsonError = !invalidUpstream && path.startsWith('api/')
        && (contentType || '').split(';')[0].trim().toLowerCase() === 'application/json';
      await upstream.body?.cancel();
      const response = failure(request, invalidUpstream ? 503 : upstream.status, upstream.headers.get('retry-after'), { apiJsonError });
      if (apiJsonError && upstream.headers.get('x-preview-session') === 'established') {
        response.headers.set('X-Preview-Session', 'established');
        const cookie = upstream.headers.get('set-cookie');
        if (cookie) response.headers.set('Set-Cookie', cookie);
      }
      return response;
    }
    const responseHeaders = new Headers({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
    for (const name of ['content-type', 'content-security-policy', 'set-cookie', 'x-frame-options', 'referrer-policy', 'x-preview-session', 'x-accel-buffering', 'retry-after']) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const body = path.startsWith('api/qa/source-preview')
      ? await boundedPreviewBody(upstream, path.endsWith('/image') ? 512 * 1024 : 4096) : upstream.body;
    return new Response(request.method === 'HEAD' ? null : body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return failure(request);
  }
}

export default { fetch: proxy };
