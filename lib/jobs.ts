import type { Job } from './site';

export function companyCount(jobs: Job[]): number {
  return new Set(jobs.map((j) => j.company)).size;
}

/**
 * A role is expired once its explicit expiresAt or closedAt date has passed.
 * Dates are only ever set from real data (a source-provided expiry or a live
 * verification that the posting closed), never invented, so most records
 * carry none and stay active by default.
 */
export function isExpired(job: Job, now: Date = new Date()): boolean {
  const dates = [job.expiresAt, job.closedAt].filter(Boolean) as string[];
  return dates.some((d) => {
    const t = new Date(d).getTime();
    return !Number.isNaN(t) && t < now.getTime();
  });
}
