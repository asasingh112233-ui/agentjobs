import { SITE } from '../../../lib/data';
import data from '../../../data/jobs.json';

export const metadata = {
  title: 'Newest verified AI agent engineering roles | AgentJobs',
  description: 'The newest verified AI agent engineering roles on AgentJobs, ordered by verification date. '
    + data.jobs.filter((j) => j.status !== 'closed').length + ' open roles, re-checked nightly.',
  alternates: { canonical: SITE + '/new' },
};

const fmtDate = (v) => {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m[2]) - 1] + ' ' + Number(m[3]) : '';
};

const open = data.jobs.filter((j) => j.status !== 'closed');
const newest = [...open]
  .sort((a, b) => String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')))
  .slice(0, 100);
const newestDate = newest.length ? fmtDate(newest[0].verifiedAt) : '';

export default function New() {
  return (
    <main>
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a> · <a href="/salaries">Salary data</a></p>
      <h1>Newest checked roles</h1>
      <p>
        The 100 most recently checked of {open.length} open roles, newest first
        {newestDate ? ' — latest batch checked ' + newestDate : ''}. Apply links are re-checked on
        a schedule; every role carries its latest check date. For the full searchable board, see{' '}
        <a href="/jobs/">all roles</a>.
      </p>
      <ul>
        {newest.map((job) => (
          <li key={job.id}>
            <a href={'/jobs/' + job.id}>{job.title}</a>
            {' '}· <span translate="no">{job.company}</span>
            {' '}· {job.workMode} · {job.location} · checked {String(job.verifiedAt || '').slice(0, 10)}
          </li>
        ))}
      </ul>
      <p className="nav">
        <a href="/jobs/">Browse all {open.length} roles</a> · <a href="/salaries">Salary data</a> · <a href="/about">About AgentJobs</a>
      </p>
    </main>
  );
}
