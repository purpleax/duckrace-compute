import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const base = new URL(process.argv[2] || 'http://127.0.0.1:7676');
const files = JSON.parse(readFileSync('bin/assets.json', 'utf8'));
for (const [path, type] of [...files, ['/', 'text/html; charset=utf-8']]) {
  const response = await fetch(new URL(path, base));
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get('content-type'), type, path);
  assert.match(response.headers.get('cache-control'), path.startsWith('/assets/') ? /immutable/ : /no-cache/);
  const expected = readFileSync('dist' + (path === '/' ? '/index.html' : path));
  assert.ok(expected.equals(Buffer.from(await response.arrayBuffer())), path);
}
for (const [path, method, status] of [['/', 'HEAD', 200], ['/', 'POST', 405], ['/missing', 'GET', 404]]) {
  const response = await fetch(new URL(path, base), { method });
  assert.equal(response.status, status, method + ' ' + path);
  assert.equal(await response.text(), '');
}
console.log('Verified homepage, ' + files.length + ' files, HEAD, POST and missing paths.');
