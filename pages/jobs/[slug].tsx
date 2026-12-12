import Head from 'next/head';
import type { GetStaticPaths, GetStaticProps } from 'next';
import { JOB_CSS } from '@/lib/jobCss';
import {
  atsLabel,
  checkedLabel,
  FONTS,
  hostLabel,
  metaDescription,
  SITE,
  type Job,
} from '@/lib/site';

type Props = {
  job: Job;
  prevId: string | null;
  nextId: string | null;
  total: number;
  lastVerifiedAt?: string;
};

export default function JobPage({ job, prevId, nextId, total, lastVerifiedAt }: Props) {
  const title = `${job.title} — ${job.company} | AgentJobs`;
  const shareTitle = job.salary
    ? `${job.title} at ${job.company} — ${job.salary}`
    : `${job.title} at ${job.company}`;
  const desc = metaDescription(job.summary);
  const canonical = `${SITE}/jobs/${job.id}`;
  const ogImage = `${SITE}/og/${job.id}.png`;
  const checked = checkedLabel(lastVerifiedAt || job.verifiedAt);

  const placeBits = [job.location];
  if (job.workMode.trim().toLowerCase() !== job.location.trim().toLowerCase()) {
    placeBits.push(job.workMode);
  }
  const metaText = [placeBits.join(' · '), job.employmentType, job.seniority, job.salary]
    .filter(Boolean)
    .join(' · ');

  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: job.summary,
    datePosted: job.verifiedAt.slice(0, 10),
    employmentType: job.employmentType,
    hiringOrganization: { '@type': 'Organization', name: job.company },
    url: canonical,
    directApply: true,
  };
  if (job.salary) ld.description = `${job.summary} Compensation: ${job.salary}.`;
  if (job.workMode.toLowerCase().includes('remote')) ld.jobLocationType = 'TELECOMMUTE';

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={canonical} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={shareTitle} />
        <meta property="og:description" content={desc} />
        <meta property="og:url" content={canonical} />
        <meta property="og:image" content={ogImage} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={shareTitle} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={shareTitle} />
        <meta name="twitter:image" content={ogImage} />
        <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
        <style dangerouslySetInnerHTML={{ __html: JOB_CSS }} />
        <link rel="stylesheet" href="../agentjobs-v2.css" />
      </Head>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }}
      />

      <main>
      <p className="eyebrow">AgentJobs · Verified role</p>
      {job.status === 'closed' && (
        <p className="closed-note">
          The application link for this role stopped responding on our nightly checks, so it is
          flagged as closed{job.closedAt ? ` on ${checkedLabel(job.closedAt)}` : ''} until the next
          data refresh confirms it.
        </p>
      )}
      <h1>{job.title}</h1>
      <p className="meta">
        {job.status === 'closed' && (
          <>
            <span className="closed-flag">Closed</span>
            {' · '}
          </>
        )}
        {job.company} (<a href={job.companyUrl} rel="noopener noreferrer">{hostLabel(job.companyUrl)}</a>) · {metaText}
      </p>
      <p>
        {job.tags.map((t) => (
          <span className="tag" key={t}>{t}</span>
        ))}
      </p>
      <p className="summary">{job.summary}</p>
      <div className="apply-dock">
        <a className="btn" href={job.applyUrl} rel="noopener noreferrer">
          Apply on company site · {atsLabel(job.applyUrl, job.company)}
        </a>
        <p className="apply-trust">No sign-up. Opens the company&apos;s own ATS directly.</p>
      </div>
      <p className="verified">
        {job.publishedAt ? `Posted ${checkedLabel(job.publishedAt)} · ` : ''}
        Apply link checked {checked} ·{' '}
        <a href={job.sourceUrl} rel="noopener noreferrer">Original posting</a>
      </p>
      <hr />
      <p className="nav">
        <a href={`${SITE}/jobs/`}>All {total} roles</a>
        {prevId && <> · <a href={`./${prevId}`}>Previous role</a></>}
        {nextId && <> · <a href={`./${nextId}`}>Next role</a></>}
      </p>
      </main>
      <script src="/analytics.js" defer />
    </>
  );
}

export const getStaticPaths: GetStaticPaths = async () => {
  const { readDataset } = await import('@/lib/server');
  const { jobs } = readDataset();
  return {
    paths: jobs.map((job) => ({ params: { slug: job.id } })),
    fallback: false,
  };
};

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
  const { readDataset } = await import('@/lib/server');
  const data = readDataset();
  const { jobs } = data;
  const i = jobs.findIndex((j) => j.id === params?.slug);
  if (i === -1) return { notFound: true };
  return {
    props: {
      job: jobs[i],
      prevId: i > 0 ? jobs[i - 1].id : null,
      nextId: i < jobs.length - 1 ? jobs[i + 1].id : null,
      total: jobs.length,
      lastVerifiedAt: data.lastVerifiedAt,
    },
  };
};
