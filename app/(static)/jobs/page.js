import { SITE } from '../../../lib/data';
import { openJobs, jobPath } from '../../../lib/job-discovery';
import { CITIES } from '../../../lib/cities';
import { esc, escAttr } from '../../../lib/htmlutil';

const n = openJobs.length;
const cities = CITIES.map((c) => {
  const count = openJobs.filter((job) =>
    job.status !== 'closed' &&
    c.tokens.some((t) => String(job.location || '').toLowerCase().includes(t))
  ).length;
  return { ...c, count };
});

export const metadata = {
  title: 'All ' + n + ' verified AI agent engineering roles | AgentJobs',
  description: 'Every verified AI agent engineering role on AgentJobs: ' + n + ' roles with location, salary and direct apply links, re-checked nightly.',
  alternates: { canonical: SITE + '/jobs/' },
  openGraph: { type: 'website', title: 'All ' + n + ' verified AI agent engineering roles | AgentJobs', url: SITE + '/jobs/' },
};

const list = openJobs.map((job) => {
  const bits = ['<a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a>', esc(job.company), esc(job.location)];
  if (job.salary) bits.push(esc(job.salary));
  return '<li>' + bits.join(' \u00b7 ') + '</li>';
}).join('\n');

const cityLine = cities.map((c) =>
  '<a href="/jobs/' + c.slug + '/">' + esc(c.name) + ' (' + c.count + ')</a>'
).join(' \u00b7 ');

const BODY =
  '<p class="eyebrow">AgentJobs \u00b7 The full ledger</p>\n'
  + '<h1>All ' + n + ' verified AI agent engineering roles</h1>\n'
  + '<p class="meta">Every role is verified against its original posting before it goes up. Rotated weekly.</p>\n'
  + '<p class="nav">Browse by city: ' + cityLine + ' \u00b7 <a href="/jobs/remote/">Remote jobs</a> \u00b7 <a href="/rss.xml">RSS</a></p>\n'
  + '<p class="nav"><a href="/mcp">MCP</a> \u00b7 <a href="/resume-checker">Resume checker</a> \u00b7 <a href="/job-alerts">Job alerts</a></p>\n'
  + '<ul>\n' + list + '\n</ul>\n'
  + '<hr />\n'
  + '<p class="nav"><a href="' + SITE + '/">AgentJobs home</a> \u00b7 <a href="' + SITE + '/#/post">Post a Role</a> \u00b7 '
  + '<a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a></p>\n';

export default function JobsIndex() {
  return (
    <main>
      <div dangerouslySetInnerHTML={{ __html: BODY }} />
    </main>
  );
}
