// Builds the /weekly top-10 roles edition from scripts/weekly-picks.json and
// the authoritative dataset. Every fact in data/weekly.json is copied from
// data/jobs.json; this script only validates eligibility and adds labels.
//
// Usage:
//   node scripts/build_weekly.mjs           validate picks and write data/weekly.json
//   node scripts/build_weekly.mjs --check   validate and fail if data/weekly.json is stale
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const PICKS_PATH = join(root, 'scripts', 'weekly-picks.json');
const JOBS_PATH = join(root, 'data', 'jobs.json');
const OUT_PATH = join(root, 'data', 'weekly.json');

const DAY_MS = 86400000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const WINDOW_DAYS = 7;
export const PICK_COUNT = 10;
export const MAX_NOTE_LENGTH = 160;

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// A role must read as an engineering/IC AI or agent role. Management, GTM,
// support, design, and internship titles are intentionally out.
const EXCLUDED_TITLE = /\b(account executive|sales|marketing|recruit(?:er|ing)?|sourcer|partner(?:ships?)?|compliance|legal|counsel|program manager|product manager|project manager|customer success|support|designer|writer|editor|analyst|consultant|director|technical account|solutions? architect|advocate|evangelist|enablement|operations|account manager|business development|finance|people|talent|policy|government|audit|risk|attorney|paralegal|coordinator|specialist|strategist|producer|manager|head|intern|internship|graduate|architect|security engineer|data scientist|data engineer|frontend|front-end|mobile|ios|android|site reliability|devops|network|hardware|electrical|mechanical)\b/i;

const FIT_TITLE = /\b(ai|aigc|agent|agents|agentic|llm|llms|mcp|evals?|evaluations?|applied ai|generative ai|genai|inference|reasoning|post[- ]?training|coding agents?|codex|machine learning|ml engineer|ai engineer|ai software|voice ai|speech|rag|retrieval|ai platform|ai infrastructure|ai product|ai systems)\b/i;
const FDE_TITLE = /\bforward deployed (?:software )?engineer\b/i;
const AI_CONTEXT = /\b(ai|aigc|agent|agents|agentic|llm|llms|machine learning|genai|generative ai)\b/i;

export const CRITERIA = [
  'Open now: listed directly by the employer and not closed or expired on the edition date.',
  'Fresh: first seen in the AgentJobs dataset within 7 days and verified within 7 days of the edition date.',
  'High-fit: an AI or agent engineering role — building agents, evals, inference, or applied AI — not sales, marketing, management, or an internship.',
  'Top 10: ten unique roles, editor-ranked for fit and freshness; every title, location, salary, and date is copied from the verified dataset.',
];

function isoDay(value) {
  const day = String(value || '').slice(0, 10);
  return DATE_RE.test(day) ? day : '';
}

function parseDay(iso) {
  if (!DATE_RE.test(iso)) return NaN;
  return Date.parse(iso + 'T00:00:00Z');
}

function shiftDay(iso, days) {
  const t = parseDay(iso);
  if (Number.isNaN(t)) throw new Error('Invalid date: ' + iso);
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10);
}

export function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return MONTHS_LONG[m - 1] + ' ' + d + ', ' + y;
}

export function companySlug(name) {
  return String(name || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isOpenOn(job, edition) {
  if (job.status === 'closed') return false;
  const expires = isoDay(job.expiresAt);
  return !expires || expires >= edition;
}

function inWindow(day, edition) {
  const delta = (parseDay(edition) - parseDay(day)) / DAY_MS;
  return Number.isFinite(delta) && delta >= 0 && delta <= WINDOW_DAYS;
}

export function highFitReason(job) {
  const title = String(job.title || '').trim();
  if (!title) return 'missing title';
  if (EXCLUDED_TITLE.test(title)) return 'not an AI/agent engineering IC role';
  if (FIT_TITLE.test(title)) return '';
  const context = String(job.summary || '') + ' ' + (Array.isArray(job.tags) ? job.tags.join(' ') : '');
  if (FDE_TITLE.test(title) && AI_CONTEXT.test(context)) return '';
  return 'title is not a clear AI/agent engineering role';
}

function validateNote(note, label) {
  if (note === undefined || note === null || note === '') return '';
  if (typeof note !== 'string') throw new Error(label + ': note must be a string');
  const trimmed = note.trim();
  if (/[\r\n]/.test(trimmed)) throw new Error(label + ': note must be one line');
  if (trimmed.length > MAX_NOTE_LENGTH) {
    throw new Error(label + ': note is longer than ' + MAX_NOTE_LENGTH + ' characters');
  }
  return trimmed;
}

export function buildWeeklyData(picksDoc, jobsDoc) {
  const edition = isoDay(picksDoc && picksDoc.edition);
  if (!edition) throw new Error('weekly-picks.json: edition must be YYYY-MM-DD');
  if (new Date(parseDay(edition)).getUTCDay() !== 5) {
    throw new Error('weekly-picks.json: edition must be a Friday (got ' + edition + ')');
  }
  const rawPicks = Array.isArray(picksDoc.picks) ? picksDoc.picks : [];
  if (rawPicks.length !== PICK_COUNT) {
    throw new Error('weekly-picks.json: expected exactly ' + PICK_COUNT + ' picks, got ' + rawPicks.length);
  }
  const jobs = Array.isArray(jobsDoc && jobsDoc.jobs) ? jobsDoc.jobs : [];
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const seen = new Set();
  const windowFrom = shiftDay(edition, -WINDOW_DAYS);
  const picks = rawPicks.map((raw, index) => {
    const entry = typeof raw === 'string' ? { id: raw } : (raw || {});
    const id = String(entry.id || '').trim();
    const label = 'pick #' + (index + 1) + (id ? ' (' + id + ')' : '');
    if (!id) throw new Error(label + ': missing role id');
    if (seen.has(id)) throw new Error(label + ': duplicate role id');
    seen.add(id);
    const job = byId.get(id);
    if (!job) throw new Error(label + ': role not found in data/jobs.json');
    if (!isOpenOn(job, edition)) throw new Error(label + ': role is closed or expired on ' + edition);
    if (!/^https:\/\//.test(String(job.applyUrl || ''))) throw new Error(label + ': applyUrl must be https');
    const verified = isoDay(job.verifiedAt);
    const firstSeen = isoDay(job.firstSeenAt);
    if (!verified || !inWindow(verified, edition)) {
      throw new Error(label + ': verifiedAt ' + (verified || '(missing)') + ' is outside the 7-day window ending ' + edition);
    }
    if (!firstSeen || !inWindow(firstSeen, edition)) {
      throw new Error(label + ': firstSeenAt ' + (firstSeen || '(missing)') + ' is outside the 7-day window ending ' + edition);
    }
    const fitIssue = highFitReason(job);
    if (fitIssue) throw new Error(label + ': ' + fitIssue);
    const note = validateNote(entry.note, label);
    return {
      rank: index + 1,
      id: job.id,
      title: job.title,
      company: job.company,
      companySlug: companySlug(job.company),
      jobPath: '/jobs/' + encodeURIComponent(job.id),
      location: job.location || '',
      workMode: job.workMode || '',
      seniority: job.seniority || '',
      salary: job.salary || '',
      employmentType: job.employmentType || '',
      sourceName: job.sourceName || '',
      verifiedAt: verified,
      firstSeenAt: firstSeen,
      applyUrl: job.applyUrl,
      note,
    };
  });
  const openRoles = jobs.filter((job) => isOpenOn(job, edition));
  return {
    edition,
    editionLabel: longDate(edition),
    weekday: 'Friday',
    window: { from: windowFrom, to: edition, days: WINDOW_DAYS },
    dataset: {
      updatedAt: isoDay(jobsDoc.updatedAt) || edition,
      openRoles: openRoles.length,
      companies: new Set(openRoles.map((job) => job.company)).size,
    },
    criteria: {
      title: 'How the top 10 are chosen',
      windowDays: WINDOW_DAYS,
      rules: CRITERIA,
    },
    picks,
  };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const picksDoc = JSON.parse(readFileSync(PICKS_PATH, 'utf8'));
  const jobsDoc = JSON.parse(readFileSync(JOBS_PATH, 'utf8'));
  const out = buildWeeklyData(picksDoc, jobsDoc);
  const serialized = JSON.stringify(out, null, 2) + '\n';
  if (checkOnly) {
    let existing = '';
    try { existing = readFileSync(OUT_PATH, 'utf8'); } catch {}
    if (existing !== serialized) {
      throw new Error('data/weekly.json is stale; run npm run weekly');
    }
    console.log('weekly: edition ' + out.edition + ' valid; data/weekly.json is up to date (' + out.picks.length + ' picks)');
    return;
  }
  writeFileSync(OUT_PATH, serialized);
  console.log('weekly: built ' + out.edition + ' with ' + out.picks.length + ' picks -> data/weekly.json');
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  try {
    main();
  } catch (err) {
    console.error('weekly: ' + (err && err.message ? err.message : err));
    process.exit(1);
  }
}
