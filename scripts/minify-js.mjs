// Minifies shipped top-level JS bundles in out/ using Next.js's bundled terser.
// Keeps source files in public/*.js readable while shrinking bytes sent to browsers.
// Must run after scripts/postbuild-discovery.mjs patches out/app.js.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { minify } = require('next/dist/compiled/terser');

const outDir = 'out';
const files = readdirSync(outDir).filter((f) => f.endsWith('.js')).sort();
let before = 0;
let after = 0;

for (const file of files) {
  const path = join(outDir, file);
  const source = readFileSync(path, 'utf8');
  const result = await minify(source, {
    compress: true,
    mangle: true,
    format: { comments: 'some' },
  });
  if (!result.code) throw new Error(`terser produced empty output for ${path}`);
  writeFileSync(path, result.code);
  before += Buffer.byteLength(source);
  after += Buffer.byteLength(result.code);
}

console.log(`minified ${files.length} JS files in out/: ${before} -> ${after} B (${(((after - before) / before) * 100).toFixed(1)}%)`);
