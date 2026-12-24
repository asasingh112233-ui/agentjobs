// One-time / repeatable backfill for job.verificationHistory.
//
// Walks every committed version of data/jobs.json (oldest to newest), collects
// the real verifiedAt date each role id carried in each commit, and stores the
// five newest distinct dates on the role, newest first. The current checked-in
// dataset is also folded in so a date not yet committed is never dropped.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const jobsPath = join(root, 'data', 'jobs.json');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LIMIT = 5;

function day(value) {
  if (typeof value !== 'string') return '';
  const d = value.slice(0, 10);
  return DATE_RE.test(d) ? d : '';
}

function git(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

const history = new Map();
function add(id, value) {
  if (typeof id !== 'string' || !id) return;
  const d = day(value);
  if (!d) return;
  let set = history.get(id);
  if (!set) history.set(id, (set = new Set()));
  set.add(d);
}

const shas = git(['log', '--format=%H', '--', 'data/jobs.json']).trim().split('\n').filter(Boolean);
for (const sha of shas) {
  let doc;
  try {
    doc = JSON.parse(git(['show', `${sha}:data/jobs.json`]));
  } catch {
    continue;
  }
  for (const job of doc.jobs || []) {
    add(job.id, job.verifiedAt);
    for (const d of job.verificationHistory || []) add(job.id, d);
  }
}

const doc = JSON.parse(readFileSync(jobsPath, 'utf8'));
let filled = 0;
let changed = 0;
for (const job of doc.jobs || []) {
  add(job.id, job.verifiedAt);
  for (const d of job.verificationHistory || []) add(job.id, d);
  const dates = [...(history.get(job.id) || [])].sort().reverse().slice(0, LIMIT);
  if (!dates.length) continue;
  filled += 1;
  const before = JSON.stringify(job.verificationHistory || []);
  const after = JSON.stringify(dates);
  if (before !== after) changed += 1;
  job.verificationHistory = dates;
}

writeFileSync(jobsPath, JSON.stringify(doc));
console.log(`verification history: ${filled} roles covered, ${changed} updated from ${shas.length} dataset commits`);
