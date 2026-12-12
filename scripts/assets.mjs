import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';

const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  png: 'image/png',
};
const files = readdirSync('dist', { recursive: true })
  .filter(file => statSync('dist/' + file).isFile())
  .sort()
  .map(file => {
    const type = types[file.split('.').pop()];
    if (!type) throw new Error('Unknown asset type for ' + file);
    return ['/' + file, type];
  });
mkdirSync('bin', { recursive: true });
writeFileSync('bin/assets.json', JSON.stringify(files));
