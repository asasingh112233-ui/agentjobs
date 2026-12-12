import JobStatic, { generateJobMetadata } from '../../../../components/JobStatic';
import { JOBS } from '../../../../lib/data';

export function generateStaticParams() {
  return JOBS.jobs.map((j) => ({ slug: j.id }));
}

export const generateMetadata = generateJobMetadata;

export default async function Job({ params }) {
  const { slug } = await params;
  return <JobStatic slug={slug} />;
}
