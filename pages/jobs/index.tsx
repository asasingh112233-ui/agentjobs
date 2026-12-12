import Head from 'next/head';
import type { GetStaticProps } from 'next';
import { companyCount, isExpired } from '@/lib/jobs';
import { INDEX_CSS_EXTRA, JOB_CSS } from '@/lib/jobCss';
import { checkedLabel, OG_IMAGE, SITE, type Job } from '@/lib/site';

type Props = { jobs: Job[]; lastVerifiedAt?: string };

export default function JobsIndex({ jobs, lastVerifiedAt }: Props) {
  const activeJobs = jobs.filter((job) => !isExpired(job));
  const total = activeJobs.length;
  const companies = companyCount(activeJobs);
  const hidden = jobs.length - activeJobs.length;
  const title = `All ${total} verified AI agent engineering roles | AgentJobs`;
  const desc = `Every verified AI agent engineering role on AgentJobs: ${total} roles at ${companies} companies with location, salary and direct apply links.`;
  const canonical = `${SITE}/jobs/`;
  const checked = checkedLabel(lastVerifiedAt);

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={canonical} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={desc} />
        <meta property="og:url" content={canonical} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
        <style dangerouslySetInnerHTML={{ __html: JOB_CSS + INDEX_CSS_EXTRA }} />
        <link rel="stylesheet" href="../agentjobs-v2.css" />
      </Head>

      <main>
      <p className="eyebrow">AgentJobs · The full ledger</p>
      <h1>All {total} verified AI agent engineering roles</h1>
      <p className="meta">
        Every role is verified against its original posting before it goes up. Rotated weekly.
      </p>
      {hidden > 0 && (
        <p className="meta">
          {hidden} older {hidden === 1 ? 'role is' : 'roles are'} closed or expired and hidden from
          this list.
        </p>
      )}
      <ul>
        {activeJobs.map((job) => (
          <li key={job.id}>
            <article className="job-card">
              <div className="card-lead">
                <span className={job.salary ? 'salary-lead' : 'salary-lead muted'}>
                  {job.salary || 'Salary unlisted'}
                </span>
                <span
                  className={
                    job.workMode === 'Remote'
                      ? 'mode-pill'
                      : job.workMode === 'Hybrid'
                        ? 'mode-pill is-hybrid'
                        : 'mode-pill is-onsite'
                  }
                >
                  {job.workMode}
                </span>
              </div>
              <h2 className="card-title">
                <a href={`./${job.id}`}>{job.title}</a>
              </h2>
              <p className="card-sub">
                {job.company} · {job.location}
                {job.seniority ? ` · ${job.seniority}` : ''}
              </p>
              {checked && <p className="card-check">Apply link checked {checked}</p>}
            </article>
          </li>
        ))}
      </ul>
      <hr />
      <p className="nav">
        <a href={`${SITE}/`}>AgentJobs home</a> · <a href={`${SITE}/#/post`}>Post a Role</a> ·{' '}
        <a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a>
      </p>
      </main>
      <script src="/analytics.js" defer />
    </>
  );
}

export const getStaticProps: GetStaticProps<Props> = async () => {
  const { readDataset } = await import('@/lib/server');
  const data = readDataset();
  return { props: { jobs: data.jobs, lastVerifiedAt: data.lastVerifiedAt } };
};
