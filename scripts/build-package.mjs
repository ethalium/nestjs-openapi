import { readFileSync, writeFileSync } from 'node:fs';

const manifestPath = new URL('../dist/lib/package.json', import.meta.url);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

manifest.main = './index.js';
manifest.types = './index.d.ts';
manifest.exports = {
  '.': { types: './index.d.ts', default: './index.js' },
  './package.json': './package.json',
  './README.md': './README.md',
  './*.js': './*.js',
  './*.js.map': './*.js.map',
  './*.d.ts': './*.d.ts',
  './*': './*.js',
};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
