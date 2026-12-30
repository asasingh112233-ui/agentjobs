import { SITE } from '../../../../lib/data';
import { openJobs, jobPath } from '../../../../lib/job-discovery';
import { isRemoteListedJob, remoteVerifiedJobs, freshestCheckAt } from '../../../../lib/remote-csv.mjs';
import linkStatus from '../../../../data/link_status.json';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../../../../lib/topic-pages';
import { esc, escAttr } from '../../../../lib/htmlutil';
import styles from '../../../../components/JobDiscovery.module.css';

const stamp = monthStamp();
// Canonical remote set via the board's existing remote helper (with the
// explicit-non-remote guard), so this page and the shareable CSV
// (/remote-ai-jobs.csv) are built from one definition.
const jobs = openJobs.filter(isRemoteListedJob);
const n = jobs.length;
const verified = remoteVerifiedJobs(openJobs, linkStatus);
const verifiedN = verified.length;
const csvCheckedThrough = freshestCheckAt(verified);

export const metadata = {
  title: 'Remote AI & engineering jobs | Free spreadsheet | AgentJobs',
  description: 'Browse remote AI and engineering jobs and download a free CSV of roles whose apply links returned HTTP 200 at the last automated check. No signup.',
  alternates: {
    canonical: SITE + '/jobs/remote/',
    types: { 'application/rss+xml': SITE + '/rss.xml' },
  },
};

const list = jobs.map((job) =>
  '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a>'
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
          + '<p class="meta">' + n + ' listed role' + (n === 1 ? '' : 's') + ' hiring remotely in ' + stamp
          + '. Check each employer\u2019s location requirements before applying.</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/jobs/200k/">$200K+ roles</a> \u00b7 <a href="/salaries/">Posted salary ranges</a> \u00b7 <a href="/rss.xml">Follow latest jobs by RSS</a></p>\n'
          + '<p class="nav"><a href="/remote-ai-jobs.csv" download>Download the free remote-jobs CSV</a> \u00b7 ' + verifiedN + ' of ' + n + ' remote roles, no signup.</p>\n'
          + '<p class="meta">CSV rows include only remote roles whose apply link returned a success (HTTP 200) at the last automated link check; each row records that status and date (link-checked through ' + csvCheckedThrough + '). Links can change, so always apply from the employer\u2019s own page.</p>\n'
          + (n > 0 ? '<ul class="' + styles.list + '">\n' + list + '\n</ul>\n' : '<p>No remote openings are listed right now.</p>\n')
          + '<hr />\n'
          + '<p class="nav">More by topic: ' + topicLinks + '</p>\n'
      }} />
    </main>
  );
}
