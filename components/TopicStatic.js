import { SITE } from '../lib/data';
import { openJobs, jobPath } from '../lib/job-discovery';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../lib/topic-pages';
import { CITIES, jobsForCity } from '../lib/cities';
import { esc, escAttr } from '../lib/htmlutil';
import { buildJobListLd } from '../lib/job-ld.mjs';
import { linkStats, linkCheckDateLabel } from '../lib/link-status.mjs';

// Board-wide apply-link status, computed once per build from data/link_status.json.
const LINK = linkStats(openJobs);
const LINK_DATE = linkCheckDateLabel(LINK.latestOkAt);

export function generateTopicMetadata(topic) {
  const n = jobsForTopic(topic).length;
  const stamp = monthStamp();
  const title = n + ' ' + topic.label + ' jobs (' + stamp + ') | AgentJobs';
  const LINK = linkStats(openJobs);
  const LINK_DATE = linkCheckDateLabel(LINK.latestOkAt);
  const desc = n + ' listed ' + topic.label.toLowerCase() + ' role' + (n === 1 ? '' : 's')
    + ' hiring in ' + stamp + '. Apply links are re-checked on a schedule. Board-wide, ' + LINK.ok.toLocaleString('en-US') + ' of '
    + LINK.total.toLocaleString('en-US') + ' apply links returned HTTP 200 at the latest check' + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '.';
  const image = SITE + '/og/topics/' + topic.slug + '.png';
  return {
    title,
    description: desc,
    alternates: { canonical: SITE + '/jobs/' + topic.slug + '/' },
    openGraph: {
      type: 'website', title, description: desc, url: SITE + '/jobs/' + topic.slug + '/',
      images: [{ url: image, width: 1200, height: 630, alt: topic.label + ' jobs on AgentJobs' }],
    },
    twitter: { card: 'summary_large_image', title, description: desc, images: [image] },
  };
}

export default function TopicStatic({ topic }) {
  const jobs = jobsForTopic(topic).sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt));
  const n = jobs.length;
  const stamp = monthStamp();
  const list = jobs.map((job) =>
    '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
    + esc(job.company) + ' \u00b7 ' + esc(job.location)
    + (job.salary ? ' \u00b7 ' + esc(job.salary) : '')
    + '</li>'
  ).join('\n');
  const topicLinks = TOPIC_PAGES.filter((t) => t.slug !== topic.slug)
    .map((t) => '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>')
    .join(' \u00b7 ');
  const remoteN = openJobs.filter((j) => j.workMode === 'Remote').length;
  const listLd = buildJobListLd(SITE + '/jobs/' + topic.slug + '/', topic.label + ' jobs on AgentJobs', jobs);
  const cityLinks = CITIES.map((c) => '<a href="/jobs/' + c.slug + '/">' + esc(c.name) + ' (' + jobsForCity(c, openJobs).length + ')</a>')
    .concat(['<a href="/jobs/remote/">Remote (' + remoteN + ')</a>'])
    .join(' \u00b7 ');
  const body =
    '<p class="eyebrow">AgentJobs \u00b7 ' + esc(topic.label) + ' roles</p>\n'
    + '<h1>' + esc(topic.h1 || topic.label + ' jobs') + '</h1>\n'
    + '<p class="meta">' + n + ' listed role' + (n === 1 ? '' : 's') + ' hiring in ' + stamp
    + '. Apply links are re-checked on a schedule. Board-wide, ' + LINK.ok.toLocaleString('en-US') + ' of '
    + LINK.total.toLocaleString('en-US') + ' apply links returned HTTP 200 at the latest check'
    + (LINK_DATE ? ' (' + LINK_DATE + ')' : '') + '. Snapshot: ' + stamp + '.</p>\n'
    + (topic.blurb ? '<p class="meta">' + esc(topic.blurb) + '</p>\n' : '')
    + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/jobs/remote/">Remote jobs</a> \u00b7 <a href="/jobs/200k/">$200K+ roles</a> \u00b7 <a href="/regions/">All regions</a> \u00b7 <a href="/guides/">Guides</a> \u00b7 <a href="/rss.xml">RSS</a></p>\n'
    + '<ul>\n' + list + '\n</ul>\n'
    + '<hr />\n'
    + '<p class="nav">More by topic: ' + topicLinks + '</p>\n'
    + '<p class="nav">By place: ' + cityLinks + '</p>\n';
  return (
    <main>
      {listLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd).replace(/</g, '\\u003c') }} /> : null}
      <div dangerouslySetInnerHTML={{ __html: body }} />
    </main>
  );
}
