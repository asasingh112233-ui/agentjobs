import { SITE } from '../lib/data';
import { openJobs, jobPath } from '../lib/job-discovery';
import { CITIES, jobsForCity } from '../lib/cities';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../lib/topic-pages';
import { esc, escAttr } from '../lib/htmlutil';
import { linkStats, linkCheckDateLabel } from '../lib/link-status.mjs';

// Board-wide apply-link status, computed once per build from data/link_status.json.
const LINK = linkStats(openJobs);
const LINK_DATE = linkCheckDateLabel(LINK.latestOkAt);

export function generateLocationMetadata(city) {
  const n = jobsForCity(city, openJobs).length;
  const stamp = monthStamp();
  const title = n + ' AI agent engineering jobs in ' + city.name + ' (' + stamp + ') | AgentJobs';
  const desc = n + ' listed AI agent engineering role' + (n === 1 ? '' : 's') + ' hiring in ' + city.name + ' in ' + stamp +
    '. Apply links are re-checked on a schedule. Board-wide, ' + LINK.ok.toLocaleString('en-US') + ' of '
    + LINK.total.toLocaleString('en-US') + ' apply links returned HTTP 200 at the latest check' + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '.';
  return {
    title,
    description: desc,
    alternates: { canonical: SITE + '/jobs/' + city.slug + '/' },
    openGraph: { type: 'website', title, description: desc, url: SITE + '/jobs/' + city.slug + '/' },
  };
}

export default function LocationStatic({ city }) {
  const jobs = jobsForCity(city, openJobs).sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt));
  const stamp = monthStamp();
  const siblings = CITIES.filter((c) => c.slug !== city.slug)
    .map((c) => '<a href="/jobs/' + c.slug + '/">' + esc(c.name) + ' (' + jobsForCity(c, openJobs).length + ')</a>')
    .concat(['<a href="/jobs/remote/">Remote (' + openJobs.filter((j) => j.workMode === 'Remote').length + ')</a>'])
    .join(' \u00b7 ');
  const topicLinks = TOPIC_PAGES.map((t) => '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>').join(' \u00b7 ');
  const list = jobs.map((job) =>
    '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
    + esc(job.company) + ' \u00b7 ' + esc(job.location)
    + (job.salary ? ' \u00b7 ' + esc(job.salary) : '')
    + '</li>'
  ).join('\n');
  const body =
    '<p class="eyebrow">AgentJobs \u00b7 ' + esc(city.name) + ' roles</p>\n'
    + '<h1>AI agent engineering jobs in ' + esc(city.name) + '</h1>\n'
    + '<p class="meta">' + jobs.length + ' listed role' + (jobs.length === 1 ? '' : 's')
    + ' hiring in ' + esc(city.name) + ' in ' + stamp + '. Apply links are re-checked on a schedule. Board-wide, '
    + LINK.ok.toLocaleString('en-US') + ' of ' + LINK.total.toLocaleString('en-US')
    + ' apply links returned HTTP 200 at the latest check' + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '. Snapshot: ' + stamp + '.</p>\n'
    + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 '
    + '<a href="/jobs/remote/">Remote jobs</a> \u00b7 <a href="/jobs/200k/">$200K+ roles</a> \u00b7 <a href="/regions/">All regions</a> \u00b7 <a href="/guides/">Guides</a> \u00b7 <a href="/rss.xml">RSS</a></p>\n'
    + '<ul>\n' + list + '\n</ul>\n'
    + '<hr />\n'
    + '<p class="nav">Also browsing: ' + siblings + '</p>\n'
    + '<p class="nav">More by topic: ' + topicLinks + '</p>\n';
  return (
    <main>
      <div dangerouslySetInnerHTML={{ __html: body }} />
    </main>
  );
}
