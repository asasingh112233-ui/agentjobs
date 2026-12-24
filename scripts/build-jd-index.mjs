// Build a compact, trimmed full-text index of job descriptions for the
// opt-in "Search full job descriptions" toggle on the homepage.
//
// Source cache format: { "<jobId>": { "text": "<html or plain text>", "src": "..." } }
// Usage: node scripts/build-jd-index.mjs [--cache /tmp/jd-cache.json] [--out data/jd-index.json]
//
// The output is bag-of-words only (no raw JD HTML), so it stays small enough
// to fetch lazily only after the visitor switches the toggle on.
import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
function argValue(flag, fallback) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const cachePath = resolve(argValue('--cache', '/tmp/jd-cache.json'));
const outPath = resolve(argValue('--out', 'data/jd-index.json'));
const shardCount = Math.max(1, Number(argValue('--shards', 6)));

if (!existsSync(cachePath)) {
  console.error(`JD cache not found at ${cachePath}. Pass --cache <file>.`);
  process.exit(1);
}

// Keep this in sync with normalizeSearchText() in public/app.js.
function normalizeSearchText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripHtml(raw) {
  return String(raw || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

// Generic English plus recruiting boilerplate. Domain terms (agent, llm, rag,
// evals, mcp, kubernetes, python, ...) are deliberately kept.
const STOP_WORDS = new Set(`
a about above across after again against all also am an and any are aren as at be because been before being below between both but by can cannot could couldn did didn do does doesn doing don down during each few for from further had hadn has hasn have haven having he her here hers herself him himself his how i if in into is isn it its itself just ll m ma me might mightn more most must mustn my myself needn no nor not now o of off on once only or other our ours ourselves out over own re s same shan she should shouldn so some such t than that the their theirs them themselves then there these they this those through to too under until up us use used using ve very was wasn we were weren what when where which while who whom why will with won would wouldn y you your yours yourself yourselves
ability able across benefits bonus candidate candidates company compensation dental employee employer employment equal equity experience full holidays holiday ideal include included includes including insurance job join leave location looking medical minimum offer offers office opportunity paid part people person position positions preferred please qualifications range remote required requirements responsibilities retirement salary seeking strong successful time vision week well work working world years
`.trim().split(/\s+/));

const cache = JSON.parse(readFileSync(cachePath, 'utf8'));
const entries = Object.entries(cache)
  .map(([id, value]) => {
    const text = stripHtml(typeof value === 'string' ? value : value && value.text);
    return [id, text];
  })
  .filter(([id, text]) => id && text.trim().length >= 80)
  .sort(([a], [b]) => a.localeCompare(b));

const vocab = [];
const vocabId = new Map();
const ids = [];
const docs = [];

for (const [id, text] of entries) {
  const toks = normalizeSearchText(text)
    .split(' ')
    .filter((t) => t.length >= 2 && t.length <= 32 && !STOP_WORDS.has(t));
  const numeric = [];
  const seen = new Set();
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (seen.has(tok)) continue;
    seen.add(tok);
    let n = vocabId.get(tok);
    if (n === undefined) {
      n = vocab.length;
      vocabId.set(tok, n);
      vocab.push(tok);
    }
    numeric.push(n);
  }
  if (!numeric.length) continue;
  numeric.sort((a, b) => a - b);
  // Delta-encode sorted vocab ids in base36. The client rebuilds each doc's
  // token set from the shared vocabulary; whole-JSON gzip lands near 1 MB.
  let prev = 0;
  const deltas = numeric.map((n) => {
    const d = n - prev;
    prev = n;
    return d.toString(36);
  });
  ids.push(id);
  docs.push(deltas.join(','));
}

// Keep shards small (a few hundred KB each) so the whole index can be
// committed through payload-limited APIs and fetched in parallel on demand.
const outDir = dirname(outPath);
for (const name of existsSync(outDir) ? readdirSync(outDir) : []) {
  if (/^jd-index-\d+\.json$/.test(name)) unlinkSync(join(outDir, name));
}
const perShard = Math.ceil(ids.length / shardCount);
const shards = [];
let totalShardChars = 0;
for (let s = 0; s < shardCount; s++) {
  const start = s * perShard;
  const sliceIds = ids.slice(start, start + perShard);
  if (!sliceIds.length) continue;
  const sliceDocs = docs.slice(start, start + perShard);
  const file = `jd-index-${s}.json`;
  const shardJson = JSON.stringify({ v: 1, ids: sliceIds, docs: sliceDocs });
  totalShardChars += shardJson.length;
  writeFileSync(join(outDir, file), shardJson);
  shards.push({ file, jobs: sliceIds.length });
}

const manifest = {
  v: 1,
  builtAt: new Date().toISOString(),
  jobs: ids.length,
  vocab: vocab.join(' '),
  shards,
};
const manifestJson = JSON.stringify(manifest);
writeFileSync(outPath, manifestJson);
console.log(`jd-index: ${ids.length} descriptions, ${vocab.length} vocab terms, ${shards.length} shards, ${((manifestJson.length + totalShardChars) / 1e6).toFixed(2)} MB -> ${outPath}`);
