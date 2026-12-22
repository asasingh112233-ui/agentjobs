// Shared posted-salary parsing and market stats. Everything here is a pure
// function of data/jobs.json: no invented figures, no external sources, and
// non-USD pay is excluded, never converted (same rule as the /salaries page).

// Parse a posted annual USD range like "$180K - $240K" from the original
// listing. Returns null when the string is not a clean two-ended USD band.
export function usdRange(job) {
  const match = String((job && job.salary) || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!match) return null;
  const low = Number(match[1].replaceAll(',', '')) * (match[2] ? 1000 : 1);
  const high = Number(match[3].replaceAll(',', '')) * (match[4] ? 1000 : 1);
  if (!Number.isFinite(low) || !Number.isFinite(high) || low > high) return null;
  return { low, high };
}

export function median(values) {
  if (!values || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

// Midpoint of a posted band: the single number we compare across roles.
export function bandMid(range) {
  return Math.round((range.low + range.high) / 2);
}

export function fmtK(n) {
  return '$' + Math.round(n / 1000) + 'K';
}

// Market snapshot over a set of jobs: how many carry a posted USD band and
// where the median band midpoint sits.
export function marketStats(jobs) {
  const mids = (jobs || []).map(usdRange).filter(Boolean).map(bandMid);
  return { count: mids.length, medianMid: mids.length ? median(mids) : null };
}
