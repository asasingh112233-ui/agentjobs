import { SITE } from '../../../lib/data';
import { companiesAll, COMPANY_SORTS } from '../../../lib/companies';
import { esc, escAttr } from '../../../lib/htmlutil';

// Default order: most agent roles open first (then most roles verified, then
// name). The index renders in this order without JavaScript; companies.js
// adds the sort switch (Most agent roles open / A–Z).
const companies = companiesAll();
const n = companies.length;
const DEFAULT_LABEL = COMPANY_SORTS[0].label;

const TITLE = 'All ' + n + ' companies hiring AI agent engineers on AgentJobs';
const DESC = n + ' verified employers with live AI agent engineering roles, sorted by most agent roles open. '
  + 'Every listing on AgentJobs is re-checked against the company\u2019s own job board before it goes up.';
const CARD = SITE + '/og/cards/companies.png';

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/companies/' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/companies/',
    images: [{ url: CARD, width: 1200, height: 630, alt: 'Companies hiring AI agent engineers on AgentJobs' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

const rows = companies.map((c) =>
  '<li data-company="' + escAttr(c.slug) + '" data-name="' + escAttr(c.name) + '" data-open="' + c.open + '" data-total="' + c.total + '">'
  + '<a href="/companies/' + escAttr(c.slug) + '/">' + esc(c.name) + '</a> \u2014 ' + c.open + ' of ' + c.total
  + ' open' + (c.remote > 0 ? ' \u00b7 ' + c.remote + ' remote' : '') + '</li>'
).join('\n');

const sortButtons = COMPANY_SORTS.map((s) =>
  '<button type="button" class="sort-opt" data-companies-sort="' + escAttr(s.id) + '" aria-pressed="'
  + (s.id === 'open' ? 'true' : 'false') + '">' + esc(s.label) + '</button>'
).join('\n');

export default function CompaniesIndex() {
  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Companies</p>\n'
          + '<h1>Companies hiring AI agent engineers</h1>\n'
          + '<p class="meta">' + n + ' verified employers, each linked to its own live openings page. Counts say how many roles are open right now out of every role we have verified for that company. Sorted by ' + DEFAULT_LABEL.toLowerCase() + '.</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/salaries">Salary data</a> \u00b7 <a href="/how-we-verify/">How we verify</a> \u00b7 <a href="/rss.xml">RSS</a></p>\n'
          + '<div class="sort-bar" id="companies-sort" role="group" aria-label="Sort companies" hidden>\n'
          + '<span class="sort-bar-label">Sort by</span>\n' + sortButtons + '\n'
          + '<span class="sort-status" id="companies-sort-status" role="status" aria-live="polite">Sorted by ' + DEFAULT_LABEL.toLowerCase() + '</span>\n'
          + '</div>\n'
          + '<ul class="companies-list" id="companies-list">\n' + rows + '\n</ul>\n'
          + '<hr />\n'
          + '<p class="nav">Every listing is re-checked against the company\u2019s own job board. See <a href="/how-we-verify/">how we verify</a>.</p>\n'
          + '<script src="/companies.js" defer></script>\n'
      }} />
    </main>
  );
}
