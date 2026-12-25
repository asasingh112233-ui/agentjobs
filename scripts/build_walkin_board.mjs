// Build public/walkin/data/board.json for the walk-in from the nightly ingest
// (data/jobs.json). Deterministic: no network. World membership, counts,
// medians, new-flags and trust dates all derive from ONE source of truth: the
// same open-job filter and matchers the site's own category pages use
// (lib/job-topics.mjs regexes over title+tags for agent-systems / evals /
// infrastructure, the exact 'mcp' tag for MCP, workMode === 'Remote' for
// Remote), so every world count equals the live canonical page it links to.
// One posted midpoint per unique role; US$ posted bands only, never converted.
// This runs inside `npm run build` so every deploy regenerates board.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobTopics } from '../lib/job-topics.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SEED_LAST_VERIFIED = '2026-12-10';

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

// The canonical rule, imported from the site itself so it cannot drift.
const isOpenJob = (j) => j.status !== 'closed' && !(Boolean(j.expiresAt) && new Date(j.expiresAt) <= new Date());
const topicRe = (slug) => new RegExp(jobTopics.find(([id]) => id === slug)[2], 'i');
const hay = (j) => [j.title, ...(j.tags || [])].join(' ');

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
const open = jobs.filter(isOpenJob);
const updated = data.updatedAt || '';
const updatedDt = new Date(updated);
const recheckedOn = jobs.map((j) => (j.verifiedAt || '').slice(0, 10)).sort().pop() || '';
const cutoff = new Date(updatedDt.getTime() - 7 * 864e5).toISOString().slice(0, 10);
const hand = jobs.filter((j) => (j.firstSeenAt || j.verifiedAt || '').slice(0, 10) <= SEED_LAST_VERIFIED).length;
const companies = [...new Set(jobs.map((j) => j.company))].sort();
const newWeek = jobs.filter((j) => (j.firstSeenAt || '').slice(0, 10) >= cutoff);

const WORLD_DEFS = [
  { id: 'w-agents', n: 'WORLD 01', label: 'Agent systems', href: 'https://agent-jobs.pages.dev/jobs/agent-systems/' },
  { id: 'w-mcp', n: 'WORLD 02', label: 'MCP · protocol floor', href: 'https://agent-jobs.pages.dev/jobs/mcp-engineer/' },
  { id: 'w-evals', n: 'WORLD 03', label: 'Evals & observability', href: 'https://agent-jobs.pages.dev/jobs/evals/' },
  { id: 'w-infra', n: 'WORLD 04', label: 'Platform & infrastructure', href: 'https://agent-jobs.pages.dev/jobs/infrastructure/' },
  { id: 'w-remote', n: 'WORLD 05', label: 'Remote', href: 'https://agent-jobs.pages.dev/jobs/remote/' },
];
const WORLD_SETS = {
  'w-agents': open.filter((j) => topicRe('agent-systems').test(hay(j))),
  'w-mcp': open.filter((j) => (j.tags || []).some((t) => String(t).toLowerCase() === 'mcp')),
  'w-evals': open.filter((j) => topicRe('evals').test(hay(j))),
  'w-infra': open.filter((j) => topicRe('infrastructure').test(hay(j))),
  'w-remote': open.filter((j) => j.workMode === 'Remote'),
};

const worlds = WORLD_DEFS.map((w) => {
  const pool = dedupe(WORLD_SETS[w.id].map(roleEntry));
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
const setIds = new Map(Object.entries(WORLD_SETS).map(([w, set]) => [w, new Set(set.map((j) => j.id))]));
const cards = {}; const missing = []; const foreign = [];
for (const [wid, ids] of Object.entries(CURATED)) {
  for (const jid of ids) {
    const j = byId.get(jid);
    if (!j) { missing.push(jid); continue; }
    if (!setIds.get(wid).has(jid)) { foreign.push(wid + ':' + jid); continue; }
    cards[jid] = { world: wid, ...roleEntry(j), workMode: j.workMode || '', seniority: j.seniority || '' };
  }
}
if (missing.length) console.error('MISSING CURATED JOBS:', missing);
if (foreign.length) console.error('CURATED CARD OUTSIDE ITS CANONICAL WORLD SET:', foreign);

const byCo = new Map();
for (const j of jobs) byCo.set(j.company, (byCo.get(j.company) || 0) + 1);
const hall = [...byCo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, count]) => {
  const pool = dedupe(jobs.filter((j) => j.company === name).map(roleEntry));
  const t3 = pickTop3(pool).map((r) => ({ ...r, verifiedAt: (byId.get(r.id) || {}).verifiedAt || '' }));
  return { name, count, url: 'https://agent-jobs.pages.dev/companies/' + name.toLowerCase().replace(/[^a-z0-9]/g, '') + '/', top3: t3 };
});

const board = {
  updatedAt: updated, recheckedOn,
  stats: { roles: open.length, companies: companies.length, hand },
  newThisWeek: newWeek.length, newCutoff: cutoff,
  worlds, hall, cards,
  salaryNote: 'Medians use one posted midpoint per unique role in that world\'s canonical set, US$ posted bands only; non-USD pay excluded, never converted.',
  countNote: 'World counts and role sets match the live category pages exactly: same open-job filter, same matchers the site itself uses (title+tags regexes for agent systems, evals and infrastructure, the mcp tag for MCP, work mode Remote for Remote). Topical worlds and Remote overlap by design; each count is that page\'s own listing size, unique by job id. Source of truth: the nightly ingest joined by job id.',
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
