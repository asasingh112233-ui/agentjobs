// Pings IndexNow (api.indexnow.org) with the URLs that changed between two
// commits, after the new deploy is live. Run by .github/workflows/indexnow.yml
// after Cloudflare Pages serves the commit. No paid service or account is
// needed: IndexNow only requires the key file at the site root.
//
// Usage:
//   node scripts/ping-indexnow.mjs --since HEAD^ --head HEAD [--dry-run] [--all]
//   node scripts/ping-indexnow.mjs --since <sha> --head <sha> --url https://agent-jobs.pages.dev/jobs/x
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const SITE = 'https://agent-jobs.pages.dev';
const HOST = 'agent-jobs.pages.dev';
const KEY = '6e2a6e53444fcbc3ba6f7217e6218519';
const KEY_PATH = 'public/' + KEY + '.txt';
const ENDPOINT = 'https://api.indexnow.org/indexnow';

function arg(name, fallback = '') {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const dryRun = process.argv.includes('--dry-run');
const all = process.argv.includes('--all');
const since = arg('--since', 'HEAD^');
const head = arg('--head', 'HEAD');
const extraUrls = [];
for (let i = 0; i < process.argv.length; i++) if (process.argv[i] === '--url' && process.argv[i + 1]) extraUrls.push(process.argv[i + 1]);

function git(args, allowFail = false) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (allowFail) return '';
    throw e;
  }
}

if (!existsSync(KEY_PATH) || readFileSync(KEY_PATH, 'utf8').trim() !== KEY) {
  console.error('IndexNow key file missing or mismatched: ' + KEY_PATH);
  process.exit(1);
}

const urls = new Set();
const add = (u) => { if (u && u.startsWith(SITE + '/')) urls.add(u); };
const fromLoc = (loc) => SITE + '/' + String(loc || '').replace(/^\/+/, '');

function parseSitemap(xml) {
  const map = new Map();
  for (const m of String(xml || '').matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]*)<\/lastmod>)?/g)) {
    map.set(m[1], (m[2] || '').slice(0, 10));
  }
  return map;
}

function currentSitemap() {
  for (const f of ['out/sitemap.xml', 'public/sitemap.xml']) if (existsSync(f)) return readFileSync(f, 'utf8');
  return '';
}

const cur = parseSitemap(currentSitemap());
const prev = parseSitemap(git(['show', since + ':public/sitemap.xml'], true));

if (all) {
  for (const loc of cur.keys()) add(loc);
} else {
  // 1) Anything whose sitemap entry is new, removed, or has a newer lastmod.
  for (const [loc, lastmod] of cur) if (!prev.has(loc) || prev.get(loc) !== lastmod) add(loc);
  for (const loc of prev.keys()) if (!cur.has(loc)) add(loc);
}

// 2) Template/code changes that alter rendered pages without changing the
//    sitemap (e.g. a new JSON-LD field on every role page).
const diff = git(['diff', '--name-status', '-M', since + '..' + head], true);
const changed = [];
for (const line of diff.split('\n')) {
  if (!line.trim()) continue;
  const parts = line.split('\t');
  const status = parts[0];
  if (status.startsWith('R') || status.startsWith('C')) { if (parts[1]) changed.push(parts[1]); if (parts[2]) changed.push(parts[2]); }
  else if (parts[1]) changed.push(parts[1]);
}
const changedSet = new Set(changed);
const allJobUrls = [...cur.keys()].filter((u) => /^https:\/\/agent-jobs\.pages\.dev\/jobs\/[^/]+$/.test(u) && !['remote', '200k'].includes(u.split('/').pop()) && !/^https:\/\/agent-jobs\.pages\.dev\/jobs\/(evals|infrastructure|developer-tools|agent-systems|models|voice|applied-ai|mcp-engineer|san-francisco|new-york|london)$/.test(u));
const allTopicUrls = [...cur.keys()].filter((u) => /^https:\/\/agent-jobs\.pages\.dev\/jobs\/(evals|infrastructure|developer-tools|agent-systems|models|voice|applied-ai|mcp-engineer|rag)\/$/.test(u));
const allCompanyUrls = [...cur.keys()].filter((u) => /\/companies\/[^/]+\/$/.test(u));
const allRegionUrls = [...cur.keys()].filter((u) => /\/regions\/[^/]+\/$/.test(u));
const allGuideUrls = [...cur.keys()].filter((u) => /\/guides\/[^/]+\/$/.test(u));

if (changedSet.has('public/app.js') || changedSet.has('app/(home)/page.js') || changedSet.has('app/home.css') || changedSet.has('app/v2.css')) {
  add(SITE + '/');
  add(SITE + '/jobs/');
}
if (changedSet.has('components/JobStatic.js') || changedSet.has('lib/job-ld.mjs') || changedSet.has('lib/salary-stats.mjs') || changedSet.has('lib/htmlutil.js') || changedSet.has('components/JobStatic.jsx')) {
  for (const u of allJobUrls) add(u);
  for (const u of allTopicUrls) add(u);
  for (const u of allCompanyUrls) add(u);
}
if (changedSet.has('components/TopicStatic.js') || changedSet.has('lib/topic-pages.mjs') || changedSet.has('lib/job-topics.mjs')) {
  for (const u of allTopicUrls) add(u);
}
for (const f of changed) {
  const exactTopic = f.match(/^app\/\(static\)\/jobs\/([^/\[]+)\/page\.js$/);
  if (exactTopic && exactTopic[1] !== '[slug]') add(SITE + '/jobs/' + exactTopic[1] + '/');
  const exactGuide = f.match(/^app\/\(static\)\/guides\/([^/\[]+)\/page\.js$/);
  if (exactGuide && exactGuide[1] !== '[slug]') add(SITE + '/guides/' + exactGuide[1] + '/');
  const exactTop = f.match(/^app\/\([^)]+\)\/([^/\[]+)\/page\.js$/);
  if (exactTop && !['jobs', 'companies', 'regions', 'guides'].includes(exactTop[1])) add(SITE + '/' + exactTop[1]);
  if (f.startsWith('components/') || f.startsWith('lib/')) {
    if (f.includes('Topic')) for (const u of allTopicUrls) add(u);
    if (f.includes('Company')) for (const u of allCompanyUrls) add(u);
    if (f.includes('Region')) for (const u of allRegionUrls) add(u);
  }
}
if (changedSet.has('data/jobs.json') || changedSet.has('data/companies.json')) {
  // Fallback for when the committed sitemap was stale: still notify the board.
  add(SITE + '/');
  add(SITE + '/jobs/');
}
for (const u of extraUrls) add(u.startsWith('http') ? u : fromLoc(u));

const list = [...urls].filter((u) => u.startsWith(SITE + '/')).slice(0, 10000);
if (!list.length) {
  console.log('IndexNow: no changed URLs between ' + since + ' and ' + head);
  process.exit(0);
}
const payload = {
  host: HOST,
  key: KEY,
  keyLocation: SITE + '/' + KEY + '.txt',
  urlList: list,
};
if (dryRun) {
  console.log('IndexNow dry run (' + since + '..' + head + '): ' + list.length + ' URL(s)');
  for (const u of list.slice(0, 30)) console.log('  ' + u);
  if (list.length > 30) console.log('  ... ' + (list.length - 30) + ' more');
  process.exit(0);
}
let res;
for (let attempt = 1; attempt <= 3; attempt++) {
  res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, attempt * 3000)); continue; }
  break;
}
const text = await res.text().catch(() => '');
if (res.status === 200 || res.status === 202) {
  console.log('IndexNow: submitted ' + list.length + ' URL(s), HTTP ' + res.status);
} else {
  console.error('IndexNow: failed HTTP ' + res.status + ' ' + text.slice(0, 300));
  process.exit(1);
}
