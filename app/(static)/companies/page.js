import { SITE } from '../../../lib/data';
import { companiesAll } from '../../../lib/companies';
import { esc, escAttr } from '../../../lib/htmlutil';

const companies = companiesAll();
const n = companies.length;

const TITLE = 'All ' + n + ' companies hiring AI agent engineers on AgentJobs';
const DESC = n + ' verified employers with live AI agent engineering roles. Every listing on AgentJobs is re-checked against the company\u2019s own job board before it goes up.';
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
  '<li><a href="/companies/' + escAttr(c.slug) + '/">' + esc(c.name) + '</a> \u2014 ' + c.open + ' of ' + c.total
  + ' open' + (c.remote > 0 ? ' \u00b7 ' + c.remote + ' remote' : '') + '</li>'
).join('\n');

export default function CompaniesIndex() {
  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Companies</p>\n'
          + '<h1>Companies hiring AI agent engineers</h1>\n'
          + '<p class="meta">' + n + ' verified employers, each linked to its own live openings page. Counts say how many roles are open right now out of every role we have verified for that company.</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/salaries">Salary data</a> \u00b7 <a href="/how-we-verify/">How we verify</a> \u00b7 <a href="/rss.xml">RSS</a></p>\n'
          + '<ul>\n' + rows + '\n</ul>\n'
          + '<hr />\n'
          + '<p class="nav">Every listing is re-checked against the company\u2019s own job board. See <a href="/how-we-verify/">how we verify</a>.</p>\n'
      }} />
    </main>
  );
}
