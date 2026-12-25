// Company aggregation for /companies/ pages: every distinct employer with a
// stable, human-readable slug, derived from the same canonical dataset the
// board itself renders, so the counts can never drift from the listings.
import { JOBS } from './data';
import { isOpenJob } from './job-discovery';

// Derive the company trust row from that company's own roles, never from
// hand-maintained counters. Open follows the same predicate as the board;
// latest is the newest real verifiedAt across the company's roles.
export function companyTrust(jobs) {
  const list = Array.isArray(jobs) ? jobs : [];
  let latest = '';
  for (const job of list) {
    const day = String(job.verifiedAt || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day > latest) latest = day;
  }
  const open = list.filter(isOpenJob);
  const remote = open.filter((job) => /remote/i.test(String(job.location || '')) || job.workMode === 'Remote').length;
  return { total: list.length, open: open.length, remote, latest };
}

export function companySlug(name) {
  return String(name || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Sort options for the /companies index. "Most agent roles open" is the
// default; A–Z is the alternative. Unknown modes fall back to the default.
export const COMPANY_SORTS = [
  { id: 'open', label: 'Most agent roles open' },
  { id: 'az', label: 'A\u2013Z' },
];

export function sortCompanies(list, mode = 'open') {
  const copy = [...list];
  if (mode === 'az') {
    copy.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    copy.sort((a, b) => (b.open - a.open) || (b.total - a.total) || a.name.localeCompare(b.name));
  }
  return copy;
}

export function companiesAll() {
  const map = new Map();
  for (const job of JOBS.jobs) {
    const name = String(job.company || '').trim();
    if (!name) continue;
    let c = map.get(name);
    if (!c) {
      c = { name, slug: companySlug(name), total: 0, open: 0, remote: 0, jobs: [], latest: '', locations: new Set() };
      map.set(name, c);
    }
    c.total += 1;
    if (isOpenJob(job)) c.open += 1;
    if (/remote/i.test(String(job.location || '')) || job.workMode === 'Remote') c.remote += 1;
    if (job.verifiedAt && job.verifiedAt > c.latest) c.latest = job.verifiedAt;
    if (job.location) c.locations.add(job.location);
  }
  const list = [...map.values()];
  return sortCompanies(list, 'open');
}

export function companyBySlug(slug) {
  return companiesAll().find((c) => c.slug === slug) || null;
}

export function companyJobs(c) {
  const jobs = JOBS.jobs.filter((job) => job.company === c.name);
  jobs.sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt) || a.title.localeCompare(b.title));
  return jobs;
}
