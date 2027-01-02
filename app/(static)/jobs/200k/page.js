import { SITE } from '../../../../lib/data';
import { openJobs, jobPath } from '../../../../lib/job-discovery';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../../../../lib/topic-pages';
import { esc, escAttr } from '../../../../lib/htmlutil';
import { linkStats, linkCheckDateLabel } from '../../../../lib/link-status.mjs';

const stamp = monthStamp();

// Same top-of-band parse the salaries page uses: the upper end of the posted
// salary range reaching $200,000 or more.
function bandTop(salary) {
  const m = String(salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!m) return null;
  const toNum = (x, k) => { const v = parseFloat(String(x).replace(/,/g, '')); return k ? v * 1000 : v; };
  return toNum(m[3], m[4]);
}

const LINK = linkStats(openJobs);
const LINK_DATE = linkCheckDateLabel(LINK.latestOkAt);
const jobs = openJobs
  .filter((job) => { const t = bandTop(job.salary); return t !== null && t >= 200000; })
  .sort((a, b) => bandTop(b.salary) - bandTop(a.salary));
const n = jobs.length;

export const metadata = {
  title: n + ' AI agent engineering jobs with $200K+ salary bands (' + stamp + ') | AgentJobs',
  description: n + ' listed AI agent engineering role' + (n === 1 ? '' : 's') + ' in ' + stamp
    + ' whose posted salary band reaches $200,000 or more at the top end. Apply links are re-checked on a schedule. Board-wide, '
    + LINK.ok.toLocaleString('en-US') + ' of ' + LINK.total.toLocaleString('en-US') + ' apply links returned HTTP 200 at the latest check'
    + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '.',
  alternates: { canonical: SITE + '/jobs/200k/' },
  openGraph: { type: 'website', title: n + ' AI agent engineering jobs with $200K+ salary bands (' + stamp + ') | AgentJobs', url: SITE + '/jobs/200k/' },
};

const list = jobs.map((job) =>
  '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
  + esc(job.company) + ' \u00b7 ' + esc(job.location) + ' \u00b7 ' + esc(job.salary)
  + '</li>'
).join('\n');
const topicLinks = TOPIC_PAGES.map((t) => '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>').join(' \u00b7 ');

export default function HighPay() {
  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 High-comp roles</p>\n'
          + '<h1>$200K+ AI agent engineering jobs</h1>\n'
          + '<p class="meta">' + n + ' listed role' + (n === 1 ? '' : 's') + ' in ' + stamp
          + ' where the posted salary band reaches $200,000 or more at the top end. Bands are shown exactly as each employer posts them.</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/jobs/remote/">Remote jobs</a> \u00b7 <a href="/salaries">Full salary data</a> \u00b7 <a href="/regions/">All regions</a> \u00b7 <a href="/rss.xml">RSS</a></p>\n'
          + (n > 0 ? '<ul>\n' + list + '\n</ul>\n' : '<p>No listed roles with a $200K+ band right now.</p>\n')
          + '<hr />\n'
          + '<p class="nav">More by topic: ' + topicLinks + '</p>\n'
      }} />
    </main>
  );
}
