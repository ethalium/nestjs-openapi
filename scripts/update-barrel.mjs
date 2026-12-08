import { readFileSync, writeFileSync } from 'node:fs';

const index = new URL('../lib/index.ts', import.meta.url);
const source = readFileSync(index, 'utf8');
const withExtensions = source.replace(
  /(from '\.\/[^']+?)(?:\.js)?';/g,
  "$1.js';",
);
writeFileSync(index, withExtensions);
