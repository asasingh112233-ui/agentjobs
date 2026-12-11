import { JOBS } from '../../../../lib/data';
import { jobPath, relatedJobs } from '../../../../lib/job-discovery';
import styles from '../../../../components/JobDiscovery.module.css';

export default async function JobDiscoveryLayout({ children, params }) {
  const { slug } = await params;
  const role = JOBS.jobs.find((job) => job.id === slug);
  const related = role ? relatedJobs(role) : [];

  return (
    <>
      {children}
      {related.length > 0 && (
        <section aria-labelledby="related-jobs-title">
          <hr />
          <h2 id="related-jobs-title">More jobs like this</h2>
          <ul className={styles.list}>
            {related.map((job) => (
              <li key={job.id}>
                <a href={jobPath(job)}>{job.title}</a>{job.company} · {job.location}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
