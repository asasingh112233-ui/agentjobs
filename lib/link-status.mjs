// Truthful apply-link state for trust copy and listing rows.
// Reads data/link_status.json (the last recorded scheduled check per apply
// URL) and derives counts from the open board. Nothing is inferred: a URL
// without a record and a non-200 status both count as unconfirmed (so
// total is always ok + unconfirmed), and a non-200 status is reported as
// recorded, never relabelled as verified or dead.
import linkStatus from '../data/link_status.json';

export function linkStats(openJobs) {
  let ok = 0;
  let unconfirmed = 0;
  let missing = 0;
  let latestOkAt = '';
  for (const job of openJobs) {
    const rec = linkStatus[job.applyUrl];
    if (!rec) { missing++; unconfirmed++; continue; }
    if (String(rec.status) === '200') {
      ok++;
      if (rec.checkedAt && rec.checkedAt > latestOkAt) latestOkAt = rec.checkedAt;
    } else {
      unconfirmed++;
    }
  }
  return { total: openJobs.length, ok, unconfirmed, missing, latestOkAt };
}

export function linkRecord(url) {
  const rec = linkStatus[url];
  if (!rec) return null;
  return { status: String(rec.status), checkedAt: String(rec.checkedAt || '') };
}

/* "Jan 1, 2027" from an ISO timestamp, in UTC (check dates are recorded UTC). */
export function linkCheckDateLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  }).format(d);
}

/* "1 Jan 2027" short form for listing rows. */
export function linkCheckedDay(iso) {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!m) return '';
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return Number(m[3]) + ' ' + names[Number(m[2]) - 1] + ' ' + m[1];
}
