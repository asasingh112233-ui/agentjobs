// Regenerates public/sitemap.xml (and out/sitemap.xml after a build) from the
// live dataset, so lastmod moves whenever a job's verification moves and new
// pages (cities, topics, job pages) appear automatically. Run by the postbuild
// hook. Canonical URL forms: question-shaped pages carry a trailing slash
// (postbuild ships a directory index for each), job pages drop the .html
// (Pages serves the extensionless form directly), legal pages use /privacy and
// /terms, and /404.html is never listed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { roleLastmod } from '../lib/role-lastmod.mjs';
import { topRegions } from '../lib/regions.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const today = new Date().toISOString().slice(0, 10);
const data = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
const jobs = (data.jobs || []).filter((j) => j.status !== 'closed');
const REGIONS = topRegions(jobs);

// Keep in sync with TOPIC_PAGES in lib/topic-pages.mjs.
const TOPIC_SLUGS = ['evals', 'infrastructure', 'developer-tools', 'agent-systems', 'models', 'voice', 'applied-ai', 'mcp-engineer'];
const CITIES = ['san-francisco', 'new-york', 'london'];
const GUIDE_SLUGS = [
  'break-into-ai-agent-engineering-without-cs-degree',
  'portfolio-that-gets-replies',
  'what-fde-interviews-test',
];
// Company slugs derive from the dataset the same way /companies/ pages do:
// lowercase, & -> " and ", non-alphanumerics collapsed to single dashes.
const COMPANIES = [...new Set(jobs.map((j) => String(j.company || '').trim()).filter(Boolean))]
  .map((name) => name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
  .sort((a, b) => a.localeCompare(b));

const urls = [
  { loc: SITE + '/', lastmod: today },
  { loc: SITE + '/jobs/', lastmod: today },
  { loc: SITE + '/jobs/remote/', lastmod: today },
  ...TOPIC_SLUGS.map((s) => ({ loc: SITE + '/jobs/' + s + '/', lastmod: today })),
  { loc: SITE + '/jobs/200k/', lastmod: today },
  { loc: SITE + '/companies/', lastmod: today },
  ...COMPANIES.map((c) => ({ loc: SITE + '/companies/' + c + '/', lastmod: today })),
  { loc: SITE + '/regions/', lastmod: today },
  ...REGIONS.map((r) => ({ loc: SITE + '/regions/' + r.slug + '/', lastmod: today })),
  { loc: SITE + '/how-we-verify/', lastmod: today },
  { loc: SITE + '/guides/', lastmod: today },
  ...GUIDE_SLUGS.map((s) => ({ loc: SITE + '/guides/' + s + '/', lastmod: today })),
  { loc: SITE + '/new', lastmod: today },
  ...CITIES.map((s) => ({ loc: SITE + '/jobs/' + s + '/', lastmod: today })),
  ...['saved', 'api', 'mcp', 'resume-checker', 'job-alerts', 'salaries', 'about', 'contact'].map((page) => ({ loc: SITE + '/' + page, lastmod: today })),
  { loc: SITE + '/privacy', lastmod: today },
  { loc: SITE + '/terms', lastmod: today },
  ...jobs.map((j) => ({ loc: SITE + '/jobs/' + j.id, lastmod: roleLastmod(j) })),
];

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map((u) => '  <url><loc>' + u.loc + '</loc>' + (u.lastmod ? '<lastmod>' + u.lastmod + '</lastmod>' : '') + '</url>').join('\n')
  + '\n</urlset>\n';

writeFileSync('public/sitemap.xml', xml);
if (existsSync('out')) {
  writeFileSync('out/sitemap.xml', xml);
  // Cloudflare Pages sets CF_PAGES_COMMIT_SHA on each build. Publish it so
  // a separate CI job can prove the exact commit is live before notifying.
  let sha = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '';
  if (!sha) {
    try { sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch {}
  }
  if (/^[a-f0-9]{40}$/.test(sha)) writeFileSync('out/deployment-sha.txt', sha + '\n');
}
console.log('sitemap regenerated:', urls.length, 'urls');

// llms.txt: the count line stays derived from the dataset.
const llmsFiles = ['out/llms.txt', 'public/llms.txt'].filter((f) => existsSync(f));
if (llmsFiles.length > 0) {
  const companies = new Set(jobs.map((j) => j.company)).size;
  const remote = jobs.filter((j) => j.workMode === 'Remote').length;
  const line = jobs.length + ' roles across ' + companies + ' companies (' + remote + ' fully remote)';
  let txt = llmsFiles[0] ? readFileSync(llmsFiles[0], 'utf8') : readFileSync('public/llms.txt', 'utf8');
  if (/\d+ roles across \d+ companies \(\d+ fully remote\)/.test(txt)) {
    txt = txt.replace(/\d+ roles across \d+ companies \(\d+ fully remote\)/, line);
  } else {
    const at = txt.indexOf('\n##');
    txt = at > 0 ? txt.slice(0, at) + '\n\n' + line + txt.slice(at) : txt.trimEnd() + '\n\n' + line + '\n';
  }
  for (const f of llmsFiles) writeFileSync(f, txt);
  console.log('llms.txt count line: ' + line);
}