// Shareable remote-jobs CSV (/remote-ai-jobs.csv) helpers.
//
// Evidence rule mirrors the board's strict link verification (see
// scripts/ingest_incremental.py): an apply link counts as verified only when
// its LAST recorded check in data/link_status.json returned a STRICT HTTP
// 200 success (the exact status the verification pipeline records; other
// 2xx codes are not claimed as evidence). 403/404/429, timeouts,
// redirects, closed roles and URLs with no record at all are UNKNOWN or
// failed evidence and are excluded from the verified download. The CSV never
// claims more than that: each row carries the exact recorded check status
// and check date, and the /jobs/remote/ page discloses what that means.
//
// Pure functions only (no data-file imports) so tests can drive them with
// synthetic datasets.

import { isRemoteJob, SITE } from './job-alert-matcher.mjs';

export { isRemoteJob };

// Remote mode for this tracker: the board's existing isRemoteJob helper,
// with one guard so an explicitly non-remote work mode is never re-read as
// remote just because the location string starts with "Remote".
export function isRemoteListedJob(job) {
  if (!isRemoteJob(job)) return false;
  const mode = String(job.workMode || '').trim().toLowerCase();
  if (mode && !mode.includes('remote')) return false;
  return true;
}


// Open-filter, restating lib/job-discovery.js isOpenJob (that module imports
// the JSON dataset at module scope, which plain node cannot evaluate). Pinned
// equal by tests/remote-csv.test.mjs.
export function isOpenJob(job) {
  return job.status !== 'closed'
    && !(Boolean(job.expiresAt) && new Date(job.expiresAt) <= new Date());
}

// STRICT evidence: only an actual numeric HTTP 200 counts as a verified
// check. A string "200", " 200 ", a 202, or any other shape is never the
// verification pipeline's recorded success and is never claimed as evidence.
export function isVerifiedLinkStatus(status) {
  return typeof status === 'number' && status === 200;
}

// A check date counts as evidence only when it is a strict UTC ISO timestamp
// (YYYY-MM-DDTHH:mm:ssZ, optional millisecond fraction), parses cleanly and
// round-trips to the same instant canonically. Offsets (+00:00), locale
// formats, bare epoch numbers, whitespace, a lowercase "z" and impossible
// calendar dates (Feb 30, month 13) are all rejected.
const ISO_Z_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function isValidCheckedAt(value) {
  if (typeof value !== 'string' || !ISO_Z_RE.test(value)) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  const [base, frac] = value.replace(/Z$/, '').split('.');
  return d.toISOString() === base + '.' + (frac || '').padEnd(3, '0') + 'Z';
}

// Canonical remote set for the CSV: the board's existing remote helper
// (lib/job-alert-matcher.mjs), so the CSV and /jobs/remote/ agree by
// construction instead of re-deriving "remote" twice.
export function remoteVerifiedJobs(jobs, linkStatus = {}) {
  const out = [];
  for (const job of jobs) {
    if (!isOpenJob(job) || !isRemoteListedJob(job)) continue;
    const record = linkStatus[job.applyUrl];
    if (!record || !isVerifiedLinkStatus(record.status)
        || !isValidCheckedAt(record.checkedAt)) continue;
    const checkedAt = record.checkedAt;
    out.push({
      job,
      linkStatus: String(record.status).trim(),
      linkCheckedAt: checkedAt,
    });
  }
  // Deterministic order: newest discovery first, then id.
  out.sort((a, b) =>
    String(b.job.firstSeenAt || '').localeCompare(String(a.job.firstSeenAt || ''))
    || String(a.job.id || '').localeCompare(String(b.job.id || '')));
  return out;
}

// Freshest recorded link-check date across the included rows, as YYYY-MM-DD.
export function freshestCheckAt(rows) {
  let max = '';
  for (const row of rows) {
    const day = String(row.linkCheckedAt || '').slice(0, 10);
    if (day > max) max = day;
  }
  return max;
}

// RFC 4180 quoting plus the standard spreadsheet formula-injection defense
// (OWASP CSV injection): a cell that a spreadsheet app would evaluate as a
// formula gets a leading apostrophe. Quoting itself never invents content.
export function csvCell(value) {
  let s = value == null ? '' : String(value);
  // A trigger character is neutralized even when it first appears after
  // leading whitespace, so no cell ever begins a spreadsheet formula.
  const head = s.replace(/^[\s\u00a0\u0000-\u001f]+/, '');
  if (/^[=+\-@\t\r]/.test(s) || /^[=+\-@]/.test(head)) s = "'" + s;
  if (/["\r\n,]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const CSV_HEADER = [
  'Title', 'Company', 'Location', 'Work mode', 'Salary', 'Employment type',
  'Apply URL', 'Source', 'Source URL', 'First seen',
  'Link check status', 'Link checked at', 'Job page',
];

export function buildRemoteJobsCsv(jobs, linkStatus = {}, opts = {}) {
  const site = String(opts.site || SITE).replace(/\/$/, '');
  const rows = remoteVerifiedJobs(jobs, linkStatus);
  const lines = [CSV_HEADER.map(csvCell).join(',')];
  for (const { job, linkStatus: status, linkCheckedAt } of rows) {
    lines.push([
      job.title, job.company, job.location, job.workMode, job.salary,
      job.employmentType, job.applyUrl, job.sourceName, job.sourceUrl,
      job.firstSeenAt, status, linkCheckedAt,
      site + '/jobs/' + encodeURIComponent(job.id),
    ].map(csvCell).join(','));
  }
  return {
    csv: '\ufeff' + lines.join('\r\n') + '\r\n',
    rows,
    freshest: freshestCheckAt(rows),
  };
}
