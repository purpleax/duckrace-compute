import { KVStore } from 'fastly:kv-store';
import { record, report, validEvent } from './usage.js';
import { includeBytes } from 'fastly:runtime';
import manifest from './bin/assets.json';

// Snapshot all files during compilation. Requests never touch an origin.
const assets = new Map(manifest.map(([path, type]) =>
  [path, { type, body: includeBytes('dist' + path) }]
));

async function serve({ request, client }) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/api/usage' || path === '/api/stats') {
    const write = path === '/api/usage';
    const method = write ? 'POST' : 'GET';
    if (request.method !== method) return new Response(null, { status: 405, headers: { Allow: method } });
    try {
      const store = new KVStore('duckrace_usage');
      if (write) {
        const event = request.headers.get('X-Game-Event');
        if (request.headers.get('Origin') !== url.origin || !validEvent(event)) {
          return new Response(null, { status: 400 });
        }
        await record(store, client, event);
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(await report(store)), { headers: {
        'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60',
        'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff',
      } });
    } catch {
      return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const stats = ['/stats', '/stats/', '/stats.html'].includes(path);
  const asset = assets.get(stats ? '/stats.html' : path === '/' ? '/index.html' : path);
  if (!asset) return new Response(null, { status: 404 });

  return new Response(request.method === 'HEAD' ? null : asset.body, {
    headers: {
      'Content-Type': asset.type,
      'X-Content-Type-Options': 'nosniff',
      ...(stats ? { 'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'" } : {}),
      'Cache-Control': path.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    },
  });
}

addEventListener('fetch', event => event.respondWith(serve(event)));
