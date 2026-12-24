import { JOBS } from './data';
import { jobTopics, topicsFor } from './job-topics.mjs';

// Open = not closed and not past its posted expiry. The board's client filter
// (public/app.js visible()) hides expired roles by default too, so the static
// pages, the sitemap and the interactive board all tell the same story.
export function isOpenJob(job) {
  return job.status !== 'closed' && !(Boolean(job.expiresAt) && new Date(job.expiresAt) <= new Date());
}
export const openJobs = JOBS.jobs.filter(isOpenJob);

export function jobPath(job) {
  return '/jobs/' + encodeURIComponent(job.id);
}

const topicsById = new Map(JOBS.jobs.map((job) => [job.id, topicsFor(job, jobTopics)]));

export function relatedJobs(job) {
  const topics = topicsById.get(job.id);
  return openJobs.filter((candidate) => candidate.id !== job.id)
    .map((candidate) => {
      const sameCompany = candidate.company === job.company;
      const sharedTopics = topicsById.get(candidate.id).filter((topic) => topics.includes(topic)).length;
      const sharedTags = candidate.tags.filter((tag) => job.tags.some((t) => t.toLowerCase() === tag.toLowerCase())).length;
      return { candidate, sameCompany, sharedTopics, sharedTags };
    })
    .filter(({ sameCompany, sharedTopics }) => sameCompany || sharedTopics > 0)
    .sort((a, b) => Number(b.sameCompany) - Number(a.sameCompany) ||
      b.sharedTags - a.sharedTags || b.sharedTopics - a.sharedTopics ||
      b.candidate.verifiedAt.localeCompare(a.candidate.verifiedAt) ||
      a.candidate.id.localeCompare(b.candidate.id))
    .slice(0, 6)
    .map(({ candidate }) => candidate);
}
