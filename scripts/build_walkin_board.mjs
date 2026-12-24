// Build public/walkin/data/board.json for the walk-in from the nightly ingest
// (data/jobs.json). Deterministic: no network. Counts, medians, new-flags and
// trust dates all derive from one deduplicated canonical world membership:
// each role in exactly one topical world (MCP tag first, then evals,
// infrastructure, agent-systems); Remote is a disclosed location cut; one
// posted midpoint per unique role; US$ posted bands only, never converted.
// This runs inside `npm run build` so every deploy (prod and preview)
// regenerates board.json from the nightly dataset.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SEED_LAST_VERIFIED = '2026-12-10';

const TOPICS = [
  ['evals', /evals?|observability|traces|opentelemetry|answer quality|simulation/i],
  ['infrastructure', /infrastructure|platform|distributed|sandbox|kubernetes|cloud|ci\/cd|devops|gpu/i],
  ['agent-systems', /agents?|agentic|orchestration|context management|memory|harness|tool calling|rag/i],
];
const WORLD_BY_TOPIC = { evals: 'w-evals', infrastructure: 'w-infra', 'agent-systems': 'w-agents' };

const RANGE_RE = /^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i;
const usdRange = (s) => {
  const m = RANGE_RE.exec(String(s || ''));
  if (!m) return null;
  const lo = parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1);
  const hi = parseFloat(m[3].replace(/,/g, '')) * (m[4] ? 1000 : 1);
  if (lo > hi) return null;
  return [lo, hi];
};
const median = (vals) => {
  const v = [...vals].sort((a, b) => a - b);
  const n = v.length;
  if (!n) return null;
  const m = Math.floor(n / 2);
  return n % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
};
const fmtK = (n) => '$' + Math.round(n / 1000) + 'K';

function canonicalWorld(j) {
  const tags = (j.tags || []).map((t) => String(t).toLowerCase());
  if (tags.includes('mcp')) return 'w-mcp';
  const hay = (String(j.title || '') + ' ' + tags.join(' ')).toLowerCase();
  for (const [slug, re] of TOPICS) if (re.test(hay)) return WORLD_BY_TOPIC[slug];
  return 'w-agents';
}

const WORLD_DEFS = [
  { id: 'w-agents', n: 'WORLD 01', label: 'Agent systems', href: 'https://agent-jobs.pages.dev/jobs/agent-systems/' },
  { id: 'w-mcp', n: 'WORLD 02', label: 'MCP · protocol floor', href: 'https://agent-jobs.pages.dev/jobs/mcp-engineer/' },
  { id: 'w-evals', n: 'WORLD 03', label: 'Evals & observability', href: 'https://agent-jobs.pages.dev/jobs/evals/' },
  { id: 'w-infra', n: 'WORLD 04', label: 'Platform & infrastructure', href: 'https://agent-jobs.pages.dev/jobs/infrastructure/' },
  { id: 'w-remote', n: 'WORLD 05', label: 'Remote', href: 'https://agent-jobs.pages.dev/jobs/remote/' },
];

function roleEntry(j) {
  const r = usdRange(j.salary);
  const fs = (j.firstSeenAt || j.verifiedAt || '').slice(0, 10);
  return {
    id: j.id, company: j.company, title: j.title, location: j.location || '',
    salary: j.salary || '', salMid: r ? Math.round((r[0] + r[1]) / 2) : null,
    url: 'https://agent-jobs.pages.dev/jobs/' + j.id,
    sourceUrl: j.sourceUrl || '', applyUrl: j.applyUrl || '',
    verifiedAt: j.verifiedAt || '', firstSeenAt: fs, hand: fs <= SEED_LAST_VERIFIED,
  };
}
const dedupe = (pool) => {
  const seen = new Set(); const out = [];
  for (const r of pool) { if (seen.has(r.id)) continue; seen.add(r.id); out.push(r); }
  return out;
};
const pickTop3 = (pool) => {
  const withpay = pool.filter((j) => j.salMid != null)
    .sort((a, b) => b.salMid - a.salMid || String(a.verifiedAt).localeCompare(String(b.verifiedAt)) || String(a.title).localeCompare(String(b.title)));
  const rest = pool.filter((j) => j.salMid == null)
    .sort((a, b) => String(b.verifiedAt).localeCompare(String(a.verifiedAt)) || String(b.title).localeCompare(String(a.title)));
  return [...withpay, ...rest].slice(0, 3);
};

const data = JSON.parse(readFileSync(path.join(ROOT, 'data', 'jobs.json'), 'utf8'));
const jobs = data.jobs;
const updated = data.updatedAt || '';
const updatedDt = new Date(updated);
const recheckedOn = jobs.map((j) => (j.verifiedAt || '').slice(0, 10)).sort().pop() || '';
const cutoff = new Date(updatedDt.getTime() - 7 * 864e5).toISOString().slice(0, 10);
const hand = jobs.filter((j) => (j.firstSeenAt || j.verifiedAt || '').slice(0, 10) <= SEED_LAST_VERIFIED).length;
const companies = [...new Set(jobs.map((j) => j.company))].sort();
const newWeek = jobs.filter((j) => (j.firstSeenAt || '').slice(0, 10) >= cutoff);

const buckets = new Map();
const seenIds = new Set();
for (const j of jobs) {
  if (seenIds.has(j.id)) continue;
  seenIds.add(j.id);
  const w = canonicalWorld(j);
  if (!buckets.has(w)) buckets.set(w, []);
  buckets.get(w).push(j);
}

const worlds = WORLD_DEFS.map((w) => {
  const raw = w.id === 'w-remote'
    ? jobs.filter((j) => j.workMode === 'Remote')
    : (buckets.get(w.id) || []);
  const pool = dedupe(raw.map(roleEntry));
  const mids = pool.map((j) => usdRange(j.salary)).filter(Boolean);
  const stats = mids.length ? {
    count: mids.length,
    median: median(mids.map(([lo, hi]) => Math.round((lo + hi) / 2))),
    min: Math.min(...mids.map(([lo]) => lo)),
    max: Math.max(...mids.map(([, hi]) => hi)),
  } : null;
  return {
    ...w, count: pool.length, salary: stats,
    median: stats ? stats.median : null,
    rangeLow: stats ? stats.min : null, rangeHigh: stats ? stats.max : null,
    postedBands: stats ? stats.count : 0,
    newCount: pool.filter((j) => j.firstSeenAt >= cutoff).length,
    roles: pickTop3(pool),
  };
});

const CURATED = {
  'w-agents': ['anthropic-staff-research-engineer-multi-agent-scaling', 'openai-software-engineer-cloud-agents', 'harvey-staff-software-engineer-agents'],
  'w-mcp': ['notion-staff-software-engineer-ai-agents', 'replit-staff-software-engineer-agent-platform', 'n8n-staff-platform-engineer-agentic-engineering'],
  'w-evals': ['cartesia-researcher-evals-sf', 'perplexity-mts-answer-quality-evals', 'firecrawl-research-engineer-evals'],
  'w-infra': ['openai-f763c6b3-5167-4a67-b691-4c3fa2c44156', 'openai-8f1b8c6b-b414-4026-a434-6ca32c3b3e0d', 'dropbox-8469714'],
  'w-remote': ['linear-12f8f208-0b9c-4569-bb3d-41c8a197029e', 'deepgram-research-staff-llms-remote', 'livekit-software-engineer-agents'],
};
const byId = new Map(jobs.map((j) => [j.id, j]));
const cards = {}; const missing = [];
for (const [wid, ids] of Object.entries(CURATED)) {
  for (const jid of ids) {
    const j = byId.get(jid);
    if (!j) { missing.push(jid); continue; }
    cards[jid] = { world: wid, ...roleEntry(j), workMode: j.workMode || '', seniority: j.seniority || '' };
  }
}
if (missing.length) console.error('MISSING CURATED JOBS:', missing);

const byCo = new Map();
for (const j of jobs) byCo.set(j.company, (byCo.get(j.company) || 0) + 1);
const hall = [...byCo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, count]) => {
  const pool = dedupe(jobs.filter((j) => j.company === name).map(roleEntry));
  const t3 = pickTop3(pool).map((r) => ({ ...r, verifiedAt: (byId.get(r.id) || {}).verifiedAt || '' }));
  return { name, count, url: 'https://agent-jobs.pages.dev/companies/' + name.toLowerCase().replace(/[^a-z0-9]/g, '') + '/', top3: t3 };
});

const board = {
  updatedAt: updated, recheckedOn,
  stats: { roles: seenIds.size, companies: companies.length, hand },
  newThisWeek: newWeek.length, newCutoff: cutoff,
  worlds, hall, cards,
  salaryNote: 'Medians use one posted midpoint per unique role, US$ posted bands only; non-USD pay excluded, never converted.',
  countNote: 'Each role is counted in exactly one topical world (MCP tag first, then evals, infrastructure, agent-systems), so topical counts do not repeat roles. Remote is a location cut over the whole board and overlaps the topical worlds. Board category pages may use broader listing rules, so their counts can differ.',
};
const out = path.join(ROOT, 'public', 'walkin', 'data');
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'board.json'), JSON.stringify(board, null, 1));

console.log('roles', board.stats.roles, 'companies', board.stats.companies, 'hand', hand);
console.log('updatedAt', updated, 'rechecked', recheckedOn, 'newThisWeek', board.newThisWeek, 'cutoff', cutoff);
for (const w of worlds) {
  const s = w.salary;
  const sal = s ? `median ${fmtK(s.median)} n=${s.count} range ${fmtK(s.min)}-${fmtK(s.max)}` : 'no posted USD bands';
  console.log(`${w.id} ${w.label.padEnd(24)} count=${String(w.count).padEnd(5)} new=${String(w.newCount).padEnd(4)} ${sal}`);
}
console.log('hall:', hall.slice(0, 6).map((h) => `${h.name} ${h.count}`).join(', '));
