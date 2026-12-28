// Regenerates public/sitemap.xml (and out/sitemap.xml after a build) from the
// live dataset, so lastmod moves whenever a job's verification moves and new
// pages (cities, topics, job pages) appear automatically. Run by the postbuild
// hook. Canonical URL forms: question-shaped pages carry a trailing slash
// (postbuild ships a directory index for each), job pages drop the .html
// (Pages serves the extensionless form directly), legal pages use /privacy and
// /terms, and /404.html is never listed.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { topRegions, matchesRegion } from '../lib/regions.mjs';
import { jobTopics, topicsFor } from '../lib/job-topics.mjs';
import { roleLastmod, latestRoleDate } from '../lib/sitemap-lastmod.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const today = new Date().toISOString().slice(0, 10);
const data = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
const jobs = (data.jobs || []).filter((j) => j.status !== 'closed');
const REGIONS = topRegions(jobs);
const latestAll = latestRoleDate(jobs, today);

// Keep in sync with TOPIC_PAGES in lib/topic-pages.mjs.
const TOPIC_SLUGS = ['evals', 'infrastructure', 'developer-tools', 'agent-systems', 'models', 'voice', 'applied-ai', 'mcp-engineer', 'rag'];
const CITIES = [
  { slug: 'san-francisco', match: /\bsan francisco\b/i },
  { slug: 'new-york', match: /\bnew york\b|\bnyc\b|\bbrooklyn\b|\bmanhattan\b/i },
  { slug: 'london', match: /\blondon\b/i },
];
const GUIDE_SLUGS = [
  'break-into-ai-agent-engineering-without-cs-degree',
  'portfolio-that-gets-replies',
  'what-fde-interviews-test',
  'remote-ai-agent-jobs-that-hire-from-india',
];
const companySlug = (name) => String(name || '').trim().toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// Company slugs derive from the dataset the same way /companies/ pages do:
// lowercase, & -> " and ", non-alphanumerics collapsed to single dashes.
const companyNames = [...new Set(jobs.map((j) => String(j.company || '').trim()).filter(Boolean))];
const COMPANIES = companyNames.map((name) => ({ name, slug: companySlug(name) })).filter((c) => c.slug).sort((a, b) => a.slug.localeCompare(b.slug));

const topicJobs = (slug) => {
  if (slug === 'mcp-engineer') return jobs.filter((j) => (j.tags || []).some((t) => String(t).toLowerCase() === 'mcp'));
  return jobs.filter((j) => topicsFor(j, jobTopics).includes(slug));
};

const urls = [
  { loc: SITE + '/', lastmod: latestAll },
  { loc: SITE + '/jobs/', lastmod: latestAll },
  ...Array.from({ length: Math.max(0, Math.ceil(jobs.length / 100) - 1) }, (_, i) => ({ loc: SITE + '/jobs/page/' + (i + 2), lastmod: latestAll })),
  { loc: SITE + '/jobs/remote/', lastmod: latestRoleDate(jobs.filter((j) => j.workMode === 'Remote'), latestAll) },
  ...TOPIC_SLUGS.map((s) => ({ loc: SITE + '/jobs/' + s + '/', lastmod: latestRoleDate(topicJobs(s), today) })),
  { loc: SITE + '/jobs/200k/', lastmod: latestRoleDate(jobs.filter((j) => j.salary && /(?:[$€£₹]|CA\$|US\$|SGD)\s*\d/.test(j.salary)), latestAll) },
  { loc: SITE + '/companies/', lastmod: latestAll },
  ...COMPANIES.map((c) => ({ loc: SITE + '/companies/' + c.slug + '/', lastmod: latestRoleDate(jobs.filter((j) => companySlug(j.company) === c.slug), today) })),
  { loc: SITE + '/regions/', lastmod: latestAll },
  ...REGIONS.map((r) => ({ loc: SITE + '/regions/' + r.slug + '/', lastmod: latestRoleDate(jobs.filter((j) => matchesRegion(r, j)), today) })),
  { loc: SITE + '/how-we-verify/', lastmod: today },
  { loc: SITE + '/guides/', lastmod: today },
  ...GUIDE_SLUGS.map((s) => ({ loc: SITE + '/guides/' + s + '/', lastmod: today })),
  { loc: SITE + '/new', lastmod: today },
  { loc: SITE + '/walkin/', lastmod: today },
  ...CITIES.map((c) => ({ loc: SITE + '/jobs/' + c.slug + '/', lastmod: latestRoleDate(jobs.filter((j) => c.match.test(String(j.location || ''))), today) })),
  ...['saved', 'post', 'weekly', 'api', 'mcp', 'resume-checker', 'job-alerts', 'salaries', 'about', 'contact'].map((page) => ({ loc: SITE + '/' + page, lastmod: today })),
  { loc: SITE + '/privacy', lastmod: today },
  { loc: SITE + '/terms', lastmod: today },
  // Role pages always carry their own verified/updated date (or no lastmod),
  // never the global build date.
  ...jobs.map((j) => ({ loc: SITE + '/jobs/' + j.id, lastmod: roleLastmod(j) })),
];

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map((u) => '  <url><loc>' + u.loc + '</loc>' + (u.lastmod ? '<lastmod>' + u.lastmod + '</lastmod>' : '') + '</url>').join('\n')
  + '\n</urlset>\n';

writeFileSync('public/sitemap.xml', xml);
if (existsSync('out')) writeFileSync('out/sitemap.xml', xml);
console.log('sitemap regenerated:', urls.length, 'urls');

// Build marker used by the post-deploy IndexNow workflow to wait until the
// exact commit it is pinging about is live on production.
if (existsSync('out')) {
  let sha = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '';
  if (!sha) {
    try { sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch {}
  }
  writeFileSync('out/build-info.json', JSON.stringify({ commit: sha, builtAt: new Date().toISOString(), sitemapUrls: urls.length }) + '\n');
  mkdirSync('out', { recursive: true });
}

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
