import styles from '@/components/JobDiscovery.module.css';
import { SITE } from '../../../../../lib/data';
import { jobPath } from '../../../../../lib/job-discovery';
import { CITIES, jobsForCity } from '../../../../../lib/cities';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../../../../../lib/topic-pages';
import { esc, escAttr } from '../../../../../lib/htmlutil';
import { buildJobListLd } from '../../../../../lib/job-ld';
import { linkStats, linkCheckDateLabel } from '../../../../../lib/link-status.mjs';
import { subscribeBarHtml } from '../../../../../lib/subscribe-bar.mjs';
import JobsPerfHints from '../../../../../components/JobsPerfHints';
import { OPEN_SORTED, PAGES, PER_PAGE } from '../../sorted-jobs';

const n = OPEN_SORTED.length;
const stamp = monthStamp();
const cities = CITIES.map((c) => ({ ...c, count: jobsForCity(c, OPEN_SORTED).length }));
const remoteN = OPEN_SORTED.filter((j) => j.workMode === 'Remote').length;
const LINK = linkStats(OPEN_SORTED);
const LINK_DATE = linkCheckDateLabel(LINK.latestOkAt);

function bandTop(salary) {
  const m = String(salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!m) return null;
  const toNum = (x, k) => { const v = parseFloat(String(x).replace(/,/g, '')); return k ? v * 1000 : v; };
  return toNum(m[3], m[4]);
}
const highPayN = OPEN_SORTED.filter((j) => { const t = bandTop(j.salary); return t !== null && t >= 200000; }).length;

const cityLine = cities.map((c) =>
  '<a href="/jobs/' + c.slug + '/">' + esc(c.name) + ' (' + c.count + ')</a>'
).join(' · ');
const topicLine = TOPIC_PAGES.map((t) =>
  '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>'
).join(' · ');

function pageList(page) {
  const shown = OPEN_SORTED.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  return shown.map((job) => {
    const title = '<a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a>';
    const bits = [esc(job.company), esc(job.location)];
    if (job.salary) bits.push(esc(job.salary));
    const companySlug = String(job.company || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return '<li data-v="' + escAttr(job.verifiedAt) + '" data-job-id="' + escAttr(job.id) + '" data-company="' + escAttr(job.company) + '" data-company-slug="' + escAttr(companySlug) + '">' + title + bits.join(' · ') + '</li>';
  }).join('\n');
}

function pager(page) {
  const parts = [];
  if (page > 1) {
    const prevHref = page - 1 === 1 ? '/jobs/' : '/jobs/page/' + (page - 1);
    parts.push('<a href="' + prevHref + '">\u2190 Newer roles</a>');
  }
  parts.push('Page ' + page + ' of ' + PAGES);
  if (page < PAGES) parts.push('<a href="/jobs/page/' + (page + 1) + '">Older roles \u2192</a>');
  return '<p class="nav" id="pager">' + parts.join(' · ') + '</p>';
}

function buildBody(page) {
  const from = (page - 1) * PER_PAGE + 1;
  const to = Math.min(page * PER_PAGE, n);
  return '<p class="eyebrow">AgentJobs · The full ledger</p>\n'
    + '<h1>All ' + n + ' listed AI agent engineering roles</h1>\n'
    + '<p class="meta">Listings link straight to the employer\u2019s original posting. Apply links are re-checked on a schedule: ' + LINK.ok.toLocaleString('en-US') + ' of ' + LINK.total.toLocaleString('en-US') + ' returned HTTP 200 at the latest check' + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '. Snapshot: ' + stamp + '.</p>\n'
    + '<p class="nav">Browse by place: <a href="/jobs/remote/">Remote (' + remoteN + ')</a> · ' + cityLine
    + ' · <a href="/regions/">Regions</a> · <a href="/companies/">Companies</a> · <a href="/jobs/200k/">$200K+ salary bands (' + highPayN + ')</a> · <a href="/jobs/rss.xml">RSS</a></p>\n'
    + '<p class="nav">Browse by topic: ' + topicLine + '</p>\n'
    + '<p class="nav"><a href="/saved">Saved</a> · <a href="/mcp">MCP</a> · <a href="/resume-checker">Resume checker</a> · <a href="/job-alerts">Job alerts</a> · <a href="/salaries">Salaries</a></p>\n'
    + '<p class="meta">Page ' + page + ' of ' + PAGES + ' · roles ' + from + '-' + to + ' of ' + n + ', newest first. Full dataset: <a href="/data/jobs.json">open JSON</a>.</p>\n'
    + subscribeBarHtml()
    + '<ul class="' + styles.list + '">\n' + pageList(page) + '\n</ul>\n'
    + pager(page) + '\n'
    + '<hr />\n'
    + '<p class="nav"><a href="' + SITE + '/">AgentJobs home</a> · <a href="' + SITE + '/post">Post a Role</a> · '
    + '<a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a></p>\n';
}

export function generateStaticParams() {
  const pages = [];
  for (let p = 2; p <= PAGES; p++) pages.push({ page: String(p) });
  return pages;
}

export const dynamicParams = false;

export function generateMetadata({ params }) {
  const page = Number(params.page);
  const from = (page - 1) * PER_PAGE + 1;
  const to = Math.min(page * PER_PAGE, n);
  const title = 'Listed AI agent engineering roles, page ' + page + ' of ' + PAGES + ' (' + stamp + ') | AgentJobs';
  const desc = 'Roles ' + from + '-' + to + ' of ' + n + ' listed AI agent engineering roles on AgentJobs, newest first, direct ATS apply links.';
  const url = SITE + '/jobs/page/' + page;
  return {
    title,
    description: desc,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: 'AgentJobs', title, description: desc, url },
    twitter: { card: 'summary', site: '@AIAgentUseCase', title, description: desc },
  };
}

export default function JobsPage({ params }) {
  const page = Number(params.page);
  const listLd = buildJobListLd(SITE + '/jobs/page/' + page, 'Listed AI agent engineering roles, page ' + page + ' of ' + PAGES, OPEN_SORTED.slice((page - 1) * PER_PAGE, page * PER_PAGE));
  return (
    <main className="aj-jobs-fonts">
      <JobsPerfHints />
      {listLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd).replace(/</g, '\\u003c') }} /> : null}
      <div dangerouslySetInnerHTML={{ __html: buildBody(page) }} />
      <script src="/subscribe.js" defer />
    </main>
  );
}
