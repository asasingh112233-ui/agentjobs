// Static-export fixups:
// 1) give /jobs/ a directory index next to the .html pages
// 2) zero-runtime strip: Next.js ships ~466KB of hydration JS that nothing on
//    this site needs (there are no client components - all interactivity is
//    plain /public/*.js). Every framework script and RSC payload is removed
//    from the built HTML and only each page's real scripts are re-inserted.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

for (const dirIndex of ['jobs', 'companies', 'regions', 'how-we-verify', 'guides', 's']) {
  if (existsSync(`out/${dirIndex}.html`)) {
    mkdirSync(`out/${dirIndex}`, { recursive: true });
    copyFileSync(`out/${dirIndex}.html`, `out/${dirIndex}/index.html`);
  }
}

// P3: self-host the posthog-js browser bundle at /vendor/posthog-js.js so the
// enabled analytics path loads from 'self' (no third-party script CDN). The
// file is only referenced by Analytics.js when config/analytics.json enables it.
if (existsSync('node_modules/posthog-js/dist/array.js')) {
  mkdirSync('out/vendor', { recursive: true });
  copyFileSync('node_modules/posthog-js/dist/array.js', 'out/vendor/posthog-js.js');
}

// P5: self-host the job-page webfonts at /fonts/*.woff2 (same-origin, allowed
// by CSP font-src 'self'). Only the two faces referenced by app/job.css are
// copied, so the rest of the site keeps its system-font payload.
if (existsSync('fonts')) {
  mkdirSync('out/fonts', { recursive: true });
  for (const f of ['ibm-plex-sans.woff2', 'newsreader.woff2']) {
    if (existsSync(join('fonts', f))) copyFileSync(join('fonts', f), join('out/fonts', f));
  }
}

if (existsSync('data/link_status.json')) {
  mkdirSync('out/data', { recursive: true });
  writeFileSync('out/data/link_status.json', JSON.stringify(JSON.parse(readFileSync('data/link_status.json', 'utf8'))));
}
// Topic matchers for the homepage client: generated from lib/job-topics.mjs
// (plus the MCP extra matcher) so the client filter agrees with /jobs/<topic>/
// counts from a single source of truth.
if (existsSync('lib/job-topics.mjs')) {
  mkdirSync('out/data', { recursive: true });
  const { jobTopics } = await import('../lib/job-topics.mjs');
  const topicDefs = (jobTopics || []).map(([slug, label, pattern]) => ({ slug, label, type: 're', pattern }));
  // Mirror of topic-catalog EXTRA_TOPICS (its matcher is a function, not
  // serializable): exact tag equality on 'mcp'.
  topicDefs.push({ slug: 'mcp-engineer', label: 'MCP (Model Context Protocol)', type: 'tag', value: 'mcp' });
  writeFileSync('out/data/topics.json', JSON.stringify(topicDefs));
}
if (existsSync('data/jd-index.json')) {
  mkdirSync('out/data', { recursive: true });
  copyFileSync('data/jd-index.json', 'out/data/jd-index.json');
  const jdManifest = JSON.parse(readFileSync('data/jd-index.json', 'utf8'));
  for (const shard of jdManifest.shards || []) {
    if (shard && shard.file) copyFileSync('data/' + shard.file, 'out/data/' + shard.file);
  }
}

// Which page gets which real script once the framework is gone.
const PAGE_SCRIPTS = {
  'index.html': ['/home-v3.js', '/role-fit.js', '/atlas/atlas.mjs'],
  'mcp.html': ['/mcp-guide.js'],
  'telegram.html': ['https://telegram.org/js/telegram-web-app.js', '/telegram-app.js'],
  'job-alerts.html': ['/job-alerts.js'],
  'resume-checker.html': ['/resume-checker.js'],
  'saved.html': ['/shortlist-share.js', '/recently-viewed.js', '/saved.js'],
  's.html': ['/shortlist-share.js', '/s.js'],
  's/index.html': ['/shortlist-share.js', '/s.js'],
  'companies.html': ['/companies.js'],
  'companies/index.html': ['/companies.js'],
};
const JOB_IDS = new Set(JSON.parse(readFileSync('data/jobs.json', 'utf8')).jobs.map((j) => j.id));
const scriptListFor = (rel) => PAGE_SCRIPTS[rel]
  || (rel.startsWith('jobs/') && rel.endsWith('.html') && JOB_IDS.has(rel.slice(5, -5))
    ? ['/recently-viewed.js', '/viewed.js']
    : null);

const walk = (dir, acc = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const htmlFiles = walk('out').filter((f) => f.endsWith('.html'));

for (const file of htmlFiles) {
  const rel = relative('out', file).split('\\').join('/');
  let html = readFileSync(file, 'utf8');

  html = html
    // framework script tags
    .replace(/<script[^>]*\bsrc="\/_next\/[^"]*"[^>]*>\s*<\/script>\s*/g, '')
    // inline bootstrap + RSC hydration payloads
    .replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>\s*/g, (m) =>
      /__next_f|TURBOPACK/.test(m) ? '' : m)
    // preloads pointing at framework chunks or RSC payloads
    .replace(/<link[^>]*rel="(?:preload|modulepreload)"[^>]*href="(?:\/_next\/[^"]*|[^"]*\.txt)"[^>]*\/?>/g, '')
    .replace(/<link[^>]*href="(?:\/_next\/[^"]*|[^"]*\.txt)"[^>]*rel="(?:preload|modulepreload)"[^>]*\/?>/g, '');

  const scripts = scriptListFor(rel);
  if (scripts && scripts.length) {
    const missing = scripts.filter(
      (s) => !new RegExp(`<script[^>]*\\bsrc="${escapeRe(s)}"`).test(html),
    );
    if (missing.length) {
      const tags = missing
        .map((s) => (s.startsWith('http') ? `<script src="${s}"></script>` : s.endsWith('.mjs') ? `<script type="module" src="${s}"></script>` : `<script defer src="${s}"></script>`))
        .join('\n  ');
      html = html.replace('</body>', `  ${tags}\n</body>`);
    }
  }

  writeFileSync(file, html);
}

// Framework JS chunks are gone from every page; keep only the CSS the pages
// still reference so /_next shrinks to stylesheets.
if (existsSync('out/_next')) {
  for (const f of walk('out/_next')) if (!f.endsWith('.css')) rmSync(f);
  const prune = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { prune(p); if (readdirSync(p).length === 0) rmSync(p, { recursive: true }); }
    }
  };
  prune('out/_next');
}

// RSC payload .txt files only served the removed runtime's prefetching.
// Content files (robots.txt, llms.txt) never start with a flight-data chunk.
for (const f of walk('out')) {
  if (!f.endsWith('.txt')) continue;
  const head = readFileSync(f, 'utf8').slice(0, 400);
  if (/^\s*\d+:"?\$?[S\d]/.test(head) || head.includes('$Sreact') || /^\s*\d+:I\[/.test(head)) rmSync(f);
}
if (existsSync('out/_not-found.html')) rmSync('out/_not-found.html');

console.log(`zero-runtime strip: ${htmlFiles.length} pages, framework scripts removed, real scripts re-inserted`);

// Question-shaped pages ship a directory index next to their .html export so
// the canonical /jobs/x/ form (used by the sitemap and canonical tags) serves
// 200 directly instead of costing a redirect hop.
const QUESTION_PAGES = [
  'jobs/remote', 'jobs/san-francisco', 'jobs/new-york', 'jobs/london', 'jobs/200k',
  'jobs/evals', 'jobs/infrastructure', 'jobs/developer-tools', 'jobs/agent-systems',
  'jobs/models', 'jobs/voice', 'jobs/applied-ai', 'jobs/mcp-engineer',
];
for (const page of QUESTION_PAGES) {
  const src = 'out/' + page + '.html';
  if (existsSync(src)) {
    mkdirSync('out/' + page, { recursive: true });
    copyFileSync(src, 'out/' + page + '/index.html');
  }
}
console.log('question-page directory indexes: ' + QUESTION_PAGES.length + ' forms ensured');

// Company, region, and guide pages: every /<group>/<slug>/ gets a directory
// index next to its .html export, and the .html form 308s to the canonical URL.
for (const group of ['companies', 'regions', 'guides']) {
  if (existsSync('out/' + group)) {
    const files = readdirSync('out/' + group).filter((f) => f.endsWith('.html') && f !== 'index.html');
    for (const f of files) {
      const page = group + '/' + f.slice(0, -5);
      mkdirSync('out/' + page, { recursive: true });
      copyFileSync('out/' + page + '.html', 'out/' + page + '/index.html');
    }
    console.log(group + '-page directory indexes: ' + files.length + ' forms ensured');
  }
}

// _redirects: the extensionless job URLs are canonical; each .html form 308s to it.
// Cloudflare Pages caps _redirects at 2,100 rules total (2,000 static + 100
// dynamic). With 2,600+ job pages the .html rules alone would blow past the
// cap and silently drop the tail, so the budget is spent deliberately:
// renames, privacy/terms and the small group rules are kept whole, and the
// job .html rules are capped to the newest roles first (the freshest jobs
// carry the freshest inbound links; an unredirected .html twin is only a
// duplicate-content 200, never a broken page).
const REDIRECT_CAP = 2090;
const JOB_FILES = readdirSync('out/jobs').filter((f) => f.endsWith('.html'));
const verifiedAtById = new Map(JSON.parse(readFileSync('data/jobs.json', 'utf8')).jobs.map((j) => [j.id, j.verifiedAt ?? '']));
const fixedRules = [];
const jobRules = JOB_FILES.map((f) => '/jobs/' + f + ' /jobs/' + f.slice(0, -5) + '  308');
fixedRules.push('/privacy.html /privacy  308', '/terms.html /terms  308');
for (const group of ['companies', 'regions', 'guides']) {
  if (existsSync('out/' + group)) {
    for (const f of readdirSync('out/' + group).filter((f) => f.endsWith('.html') && f !== 'index.html')) {
      fixedRules.push('/' + group + '/' + f + ' /' + group + '/' + f.slice(0, -5) + '  308');
    }
  }
}
// Company renames (Dec 2026): preserve SEO equity on the old slugs.
// Kept at the TOP of the rules list: Pages applies redirects first-match,
// and these paths match no asset.
const COMPANY_RENAMES = [['boschgroup', 'bosch-group'], ['hmgroup', 'hm-group'], ['metgroup', 'met-group']];
for (const [from, to] of COMPANY_RENAMES) {
  if (existsSync('out/companies/' + to + '.html') && !existsSync('out/companies/' + from + '.html')) {
    fixedRules.unshift('/companies/' + from + ' /companies/' + to + '  308');
  }
}
const jobMeta = jobRules.map((line) => {
  const id = line.split(' ')[0].slice(6, -5);
  return { line, id, verifiedAt: verifiedAtById.get(id) ?? '' };
});
// Newest first; id ascending as the tiebreak so the cap cut is deterministic
// even when thousands of roles share one verifiedAt date.
jobMeta.sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt) || a.id.localeCompare(b.id));
const jobBudget = Math.max(0, REDIRECT_CAP - fixedRules.length);
const redirectLines = [...fixedRules, ...jobMeta.slice(0, jobBudget).map((m) => m.line)];
writeFileSync('out/_redirects', redirectLines.join('\n') + '\n');
console.log('redirects: ' + redirectLines.length + ' lines (cap ' + REDIRECT_CAP + '; kept newest ' + Math.min(jobRules.length, jobBudget) + ' of ' + jobRules.length + ' job .html rules)');

// Inline scripts that survive the zero-runtime strip get a CSP hash, so
// script-src never needs 'unsafe-inline'.
const HEADERS_PATH = 'out/_headers';
if (existsSync(HEADERS_PATH)) {
  let headers = readFileSync(HEADERS_PATH, 'utf8');
  const hashes = new Set();
  const htmls = ['out/index.html', ...readdirSync('out/jobs').filter((f) => f.endsWith('.html')).map((f) => 'out/jobs/' + f),
    ...readdirSync('out').filter((f) => f.endsWith('.html') && f !== 'index.html').map((f) => 'out/' + f)];
  for (const file of htmls) {
    if (!existsSync(file)) continue;
    const html = readFileSync(file, 'utf8');
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/type\s*=\s*["']?application\/ld\+json/.test(m[1])) continue;
      hashes.add("'sha256-" + createHash('sha256').update(m[2]).digest('base64') + "'");
    }
  }
  if (hashes.size > 0) {
    headers = headers.replace(/script-src([^;\n]*)/, (seg) => seg.trimEnd() + ' ' + [...hashes].join(' '));
    writeFileSync(HEADERS_PATH, headers);
  }
  console.log('csp: ' + hashes.size + ' inline script hash(es) attached');
}