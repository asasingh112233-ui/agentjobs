// Lastmod helpers for sitemap generation. A role's lastmod is always that
// role's own verification/update date; it never falls back to a global build
// date, so a daily deploy does not claim every role changed.
export function roleLastmod(job) {
  for (const value of [job && job.verifiedAt, job && job.updatedAt, job && job.lastVerifiedAt, job && job.firstSeenAt, job && job.publishedAt]) {
    const day = String(value || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  }
  return '';
}

export function latestRoleDate(jobs, fallback = '') {
  let latest = '';
  for (const job of jobs || []) {
    const day = roleLastmod(job);
    if (day > latest) latest = day;
  }
  return latest || fallback;
}
