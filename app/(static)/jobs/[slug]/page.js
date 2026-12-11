import JobStatic, { generateJobMetadata } from '../../../../components/JobStatic';
import { JOBS } from '../../../../lib/data';

export function generateStaticParams() {
  return JOBS.jobs.map((j) => ({ slug: j.id }));
}

export const generateMetadata = generateJobMetadata;

export default function Job({ params }) {
  return <JobStatic slug={params.slug} />;
}
