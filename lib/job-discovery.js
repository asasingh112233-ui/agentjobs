import { JOBS } from './data';
import { jobTopics, topicsFor } from './job-topics.mjs';

// Open = not closed and not past its posted expiry. The board's client filter
// (public/app.js visible()) hides expired roles by default too, so the static
// pages, the sitemap and the interactive board all tell the same story.
const isExpired = (job) => Boolean(job.expiresAt) && new Date(job.expiresAt) <= new Date();
export const openJobs = JOBS.jobs.filter((job) => job.status !== 'closed' && !isExpired(job));

export function jobPath(job) {
  return '/jobs/' + encodeURIComponent(job.id);
}

// Same title-based fallback the live board uses when a source omits seniority.
export function seniorityOf(job) {
  if (job && job.seniority) return job.seniority;
  const title = String((job && job.title) || '');
  if (!/member of technical staff/i.test(title) && /\b(staff|principal|lead|manager|director|head|vp)\b/i.test(title)) {
    return 'Staff & Lead';
  }
  if (/\b(senior|sr\.?)\b/i.test(title)) return 'Senior';
  return 'Mid / Core';
}

const byRelatedOrder = (a, b) =>
  String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || ''))
  || String(a.title || '').localeCompare(String(b.title || ''))
  || String(a.id).localeCompare(String(b.id));

export function moreAtCompany(job, limit = 4) {
  return openJobs
    .filter((candidate) => candidate.id !== job.id && candidate.company === job.company)
    .sort(byRelatedOrder)
    .slice(0, limit);
}

export function moreWithSeniority(job, limit = 4) {
  const seniority = seniorityOf(job);
  return openJobs
    .filter((candidate) => candidate.id !== job.id && seniorityOf(candidate) === seniority)
    .sort(byRelatedOrder)
    .slice(0, limit);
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
