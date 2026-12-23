import { build } from '../src/bundle.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const { html, bytes, sha256 } = build();
const target = new URL('../index.html', import.meta.url);
if (process.argv[2] !== '--verify') writeFileSync(target, html);
if (readFileSync(target, 'utf8') !== html) throw new Error('Rebuild index.html with npm run build');
console.log('Verified index.html', bytes, 'bytes, SHA-256', sha256);
