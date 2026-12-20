// Post-build: replace 'unsafe-inline' in script-src with sha256 hashes of every
// inline <script> body in the exported HTML. Keeps the third-party hosts.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const outDir = 'out';
const files = readdirSync(outDir).filter((f) => f.endsWith('.html'));
const hashes = new Set();
const inline = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
for (const file of files) {
  const html = readFileSync(`${outDir}/${file}`, 'utf-8');
  for (const m of html.matchAll(inline)) {
    const [, attrs, body] = m;
    if (attrs.includes('src=') || attrs.includes('application/ld+json') || attrs.includes('importmap')) continue;
    if (!body.trim()) continue;
    hashes.add("'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
  }
}
const hp = `${outDir}/_headers`;
let text = readFileSync(hp, 'utf-8');
const lines = text.split('\n');
for (let i = 0; i < lines.length; i++) {
  if (!lines[i].trimStart().startsWith('Content-Security-Policy:')) continue;
  lines[i] = lines[i].replace(/(script-src[^;]*?)'unsafe-inline'\s*/, '$1');
  lines[i] = lines[i].replace(/(script-src[^;]*);/, `$1 ${[...hashes].join(' ')};`);
  break;
}
writeFileSync(hp, lines.join('\n'));
console.log(`CSP: ${hashes.size} inline-script hashes across ${files.length} pages; unsafe-inline dropped from script-src`);
