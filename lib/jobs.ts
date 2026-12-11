import type { Job } from './site';

export function companyCount(jobs: Job[]): number {
  return new Set(jobs.map((j) => j.company)).size;
}
