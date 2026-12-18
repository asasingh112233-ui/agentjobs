import { SITE } from '../../../../lib/data';
import { openJobs, jobPath } from '../../../../lib/job-discovery';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../../../../lib/topic-pages';
import { esc, escAttr } from '../../../../lib/htmlutil';
import styles from '../../../../components/JobDiscovery.module.css';

const stamp = monthStamp();
const jobs = openJobs.filter((job) => job.workMode === 'Remote');
const n = jobs.length;

export const metadata = {
  title: n + ' remote AI agent engineering jobs (' + stamp + ') | AgentJobs',
  description: n + ' verified remote AI agent engineering role' + (n === 1 ? '' : 's') + ' in ' + stamp
    + '. Check each employer\u2019s location requirements before applying.',
  alternates: {
    canonical: SITE + '/jobs/remote/',
    types: { 'application/rss+xml': SITE + '/rss.xml' },
  },
};

const list = jobs.map((job) =>
  '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
  + esc(job.company) + ' \u00b7 ' + (String(job.location).toLowerCase() === 'remote' ? 'Remote, see employer for eligible locations' : esc(job.location))
  + (job.salary ? ' \u00b7 ' + esc(job.salary) : '')
  + '</li>'
).join('\n');
const topicLinks = TOPIC_PAGES.map((t) => '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>').join(' \u00b7 ');

export default function RemoteJobs() {
  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Remote roles</p>\n'
          + '<h1>Remote AI agent engineering jobs</h1>\n'
          + '<p class="meta">' + n + ' verified role' + (n === 1 ? '' : 's') + ' hiring remotely in ' + stamp
          + '. Check each employer\u2019s location requirements before applying.</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/jobs/200k/">$200K+ roles</a> \u00b7 <a href="/rss.xml">Follow latest jobs by RSS</a></p>\n'
          + (n > 0 ? '<ul class="' + styles.list + '">\n' + list + '\n</ul>\n' : '<p>No verified remote openings are listed right now.</p>\n')
          + '<hr />\n'
          + '<p class="nav">More by topic: ' + topicLinks + '</p>\n'
      }} />
    </main>
  );
}
