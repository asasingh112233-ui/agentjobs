// Regenerates public/sitemap.xml (and out/sitemap.xml after a build) from the
// live dataset, so lastmod moves whenever a job's verification moves and new
// pages (cities, job pages) appear automatically. Run by the postbuild hook.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SITE = 'https://agent-jobs.pages.dev';
const today = new Date().toISOString().slice(0, 10);
const data = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
const jobs = (data.jobs || []).filter((j) => j.status !== 'closed');

const CITIES = [
  { slug: 'san-francisco' },
  { slug: 'new-york' },
  { slug: 'london' },
];

const urls = [
  { loc: SITE + '/', lastmod: today },
  { loc: SITE + '/jobs/', lastmod: today },
  { loc: SITE + '/jobs/remote/', lastmod: today },
  ...['mcp', 'resume-checker', 'job-alerts', 'salaries', 'about', 'contact'].map((page) => ({ loc: SITE + '/' + page, lastmod: today })),
  ...CITIES.map((c) => ({ loc: SITE + '/jobs/' + c.slug + '/', lastmod: today })),
  { loc: SITE + '/privacy.html', lastmod: today },
  { loc: SITE + '/terms.html', lastmod: today },
  { loc: SITE + '/404.html', lastmod: today },
  ...jobs.map((j) => ({ loc: SITE + '/jobs/' + j.id + '.html', lastmod: String(j.verifiedAt || '').slice(0, 10) || today })),
];

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map((u) => '  <url><loc>' + u.loc + '</loc><lastmod>' + u.lastmod + '</lastmod></url>').join('\n')
  + '\n</urlset>\n';

writeFileSync('public/sitemap.xml', xml);
if (existsSync('out')) writeFileSync('out/sitemap.xml', xml);
console.log('sitemap regenerated:', urls.length, 'urls');
