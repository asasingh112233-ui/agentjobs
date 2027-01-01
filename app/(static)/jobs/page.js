import styles from '@/components/JobDiscovery.module.css';
import { SITE } from '../../../lib/data';
import { openJobs, jobPath } from '../../../lib/job-discovery';
import { OPEN_SORTED, PAGES, PER_PAGE } from './sorted-jobs';
import { CITIES, jobsForCity } from '../../../lib/cities';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../../../lib/topic-pages';
import { esc, escAttr } from '../../../lib/htmlutil';
import { buildJobListLd } from '../../../lib/job-ld';
import { linkStats, linkCheckDateLabel } from '../../../lib/link-status.mjs';
import { subscribeBarHtml } from '../../../lib/subscribe-bar.mjs';
import JobsPerfHints from '../../../components/JobsPerfHints';

const n = openJobs.length;
const stamp = monthStamp();
const cities = CITIES.map((c) => ({ ...c, count: jobsForCity(c, openJobs).length }));
const remoteN = openJobs.filter((j) => j.workMode === 'Remote').length;
const LINK = linkStats(openJobs);
const LINK_DATE = linkCheckDateLabel(LINK.latestOkAt);

// Same top-of-band parse the salaries page uses: the upper end of the posted
// band reaching $200K or more.
function bandTop(salary) {
  const m = String(salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!m) return null;
  const toNum = (x, k) => { const v = parseFloat(String(x).replace(/,/g, '')); return k ? v * 1000 : v; };
  return toNum(m[3], m[4]);
}
const highPayN = openJobs.filter((j) => { const t = bandTop(j.salary); return t !== null && t >= 200000; }).length;

const TITLE = 'All ' + n + ' listed open roles (' + stamp + ') | AgentJobs';
const DESC = 'Every listed AI agent engineering role on AgentJobs: ' + n + ' roles in ' + stamp
  + ' with location, salary and direct apply links; links are re-checked on a schedule.';
const CARD = SITE + '/og/cards/jobs.png';

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/jobs/' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/jobs/',
    images: [{ url: CARD, width: 1200, height: 630, alt: 'Listed AI agent engineering roles on AgentJobs' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

const shown = OPEN_SORTED.slice(0, PER_PAGE);
const list = shown.map((job) => {
  const title = '<a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a>';
  const bits = [esc(job.company), esc(job.location)];
  if (job.salary) bits.push(esc(job.salary));
  const companySlug = String(job.company || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return '<li data-v="' + escAttr(job.verifiedAt) + '" data-job-id="' + escAttr(job.id) + '" data-company="' + escAttr(job.company) + '" data-company-slug="' + escAttr(companySlug) + '">' + title + bits.join(' \u00b7 ') + '</li>';
}).join('\n');

const TODAY = new Date().toISOString().slice(0, 10);
const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
const freshCounts = [7, 14, 30].map((d) => shown.filter((j) => j.verifiedAt >= daysAgo(d)).length);

const cityLine = cities.map((c) =>
  '<a href="/jobs/' + c.slug + '/">' + esc(c.name) + ' (' + c.count + ')</a>'
).join(' \u00b7 ');
const topicLine = TOPIC_PAGES.map((t) =>
  '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>'
).join(' \u00b7 ');

const BODY =
  '<p class="eyebrow">AgentJobs \u00b7 The full ledger</p>\n'
  + '<h1>All ' + n + ' listed AI agent engineering roles</h1>\n'
  + '<p class="meta">Listings link straight to the employer\u2019s original posting. Apply links are re-checked on a schedule: ' + LINK.ok.toLocaleString('en-US') + ' of ' + LINK.total.toLocaleString('en-US') + ' returned HTTP 200 at the latest check' + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '. Snapshot: ' + stamp + '.</p>\n'
  + '<p class="nav">Browse by place: <a href="/jobs/remote/">Remote (' + remoteN + ')</a> \u00b7 ' + cityLine
  + ' \u00b7 <a href="/regions/">Regions</a> \u00b7 <a href="/companies/">Companies</a> \u00b7 <a href="/jobs/200k/">$200K+ salary bands (' + highPayN + ')</a> \u00b7 <a href="/jobs/rss.xml">RSS</a></p>\n'
  + '<p class="nav">Browse by topic: ' + topicLine + '</p>\n'
  + '<p class="nav"><a href="/saved">Saved</a> \u00b7 <a href="/mcp">MCP</a> \u00b7 <a href="/resume-checker">Resume checker</a> \u00b7 <a href="/job-alerts">Job alerts</a> \u00b7 <a href="/salaries">Salaries</a></p>\n'
  + '<p class="nav" id="freshbar" aria-label="Filter listed roles by how recently they were verified">Verified within: '
  + '<a href="#7d" data-days="7">' + freshCounts[0] + ' in 7 days</a> \u00b7 '
  + '<a href="#14d" data-days="14">' + freshCounts[1] + ' in 14 days</a> \u00b7 '
  + '<a href="#30d" data-days="30">' + freshCounts[2] + ' in 30 days</a> \u00b7 '
  + '<a href="#" data-days="0">All newest</a> <span id="freshcount" class="meta"></span></p>\n'
+ '<p class="meta">Page 1 of ' + PAGES + ' \u00b7 roles 1-' + shown.length + ' of ' + n + ' roles, newest first. Full dataset: <a href="/data/jobs.json">open JSON</a>.</p>\n'
  + subscribeBarHtml()
  + '<ul class="' + styles.list + '">\n' + list + '\n</ul>\n'
  + '<p class="nav" id="pager"><a href="/jobs/page/2">Older roles \u2192</a> \u00b7 Page 1 of ' + PAGES + '</p>\n'
  + '<hr />\n'
  + '<p class="nav"><a href="' + SITE + '/">AgentJobs home</a> \u00b7 <a href="' + SITE + '/post">Post a Role</a> \u00b7 '
  + '<a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a></p>\n';

export default function JobsIndex() {
  const listLd = buildJobListLd(SITE + '/jobs/', 'All open roles on AgentJobs', openJobs);
  return (
    <main className="aj-jobs-fonts">
      <JobsPerfHints />
      {listLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd).replace(/</g, '\\u003c') }} /> : null}
      <div dangerouslySetInnerHTML={{ __html: BODY }} />
      <script src="/freshness.js" defer />
      <script src="/subscribe.js" defer />
    </main>
  );
}