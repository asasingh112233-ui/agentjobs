import { openJobs } from '../../../lib/job-discovery';

// The paginated ledger needs one deterministic order everywhere, page 1
// included: newest verified first, then newest first-seen, then id, so two
// builds of the same dataset paginate identically with no repeats or gaps.
export const PER_PAGE = 100;
export const OPEN_SORTED = [...openJobs].sort((a, b) =>
  String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')) ||
  String(b.firstSeenAt || '').localeCompare(String(a.firstSeenAt || '')) ||
  String(a.id || '').localeCompare(String(b.id || '')));
export const PAGES = Math.max(1, Math.ceil(OPEN_SORTED.length / PER_PAGE));
