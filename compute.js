import { includeBytes } from 'fastly:runtime';
import manifest from './bin/assets.json';

// Snapshot all files during compilation. Requests never touch an origin.
const assets = new Map(manifest.map(([path, type]) =>
  [path, { type, body: includeBytes('dist' + path) }]
));

function serve(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const path = new URL(request.url).pathname;
  const asset = assets.get(path === '/' ? '/index.html' : path);
  if (!asset) return new Response(null, { status: 404 });

  return new Response(request.method === 'HEAD' ? null : asset.body, {
    headers: {
      'Content-Type': asset.type,
      'Cache-Control': path.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    },
  });
}

addEventListener('fetch', event => event.respondWith(serve(event.request)));
