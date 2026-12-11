import { SITE } from '../../../../lib/data';
import { jobPath, openJobs } from '../../../../lib/job-discovery';
import styles from '../../../../components/JobDiscovery.module.css';

export const metadata = {
  title: 'Remote AI agent engineering jobs | AgentJobs',
  description: 'Explore remote AI agent engineering roles and check where each employer accepts applicants.',
  alternates: {
    canonical: SITE + '/jobs/remote/',
    types: { 'application/rss+xml': SITE + '/rss.xml' },
  },
};

export default function RemoteJobs() {
  const jobs = openJobs.filter((job) => job.workMode === 'Remote');

  return (
    <main>
      <p className="eyebrow">AgentJobs · Remote roles</p>
      <h1>Remote AI agent engineering jobs</h1>
      <p className="meta">Check each employer’s location requirements before applying.</p>
      <p className="nav"><a href="/jobs/">All jobs</a> · <a href="/rss.xml">Follow latest jobs by RSS</a></p>
      {jobs.length > 0 ? (
        <ul className={styles.list}>
          {jobs.map((job) => (
            <li key={job.id}>
              <a href={jobPath(job)}>{job.title}</a>{job.company} · {' '}
              {job.location.toLowerCase() === 'remote' ? 'Remote, see employer for eligible locations' : job.location}
              {job.salary && ` · ${job.salary}`}
            </li>
          ))}
        </ul>
      ) : <p>No verified remote openings are listed right now.</p>}
    </main>
  );
}
