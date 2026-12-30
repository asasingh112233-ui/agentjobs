// Keyword job alerts, phase 1 matcher + plain-HTML digest renderer.
// Pure functions only: no email provider, no network, no sending. A future
// digest job can load rows from D1 job_alert_searches, call buildDigests(),
// render each digest with renderDigestEmailHtml(), and advance last_digest_at
// only after the send step succeeds.

import { jobTopics } from './job-topics.mjs';

export const SITE = 'https://agent-jobs.pages.dev';

// Specialty slugs offered by the /job-alerts keyword form. The seven taxonomy
// topics reuse the same regex matchers as /jobs/<topic>/ pages; the two
// extras use tag matchers.
export const SPECIALTY_OPTIONS = [
  ...jobTopics.map(([slug, label]) => ({ slug, label })),
  { slug: 'mcp-engineer', label: 'MCP (Model Context Protocol)' },
  { slug: 'rag', label: 'RAG (Retrieval-Augmented Generation)' },
];

const EXTRA_SPECIALTY_MATCHERS = {
  'mcp-engineer': (job) => (job.tags || []).some((t) => String(t).toLowerCase() === 'mcp'),
  rag: (job) => (job.tags || []).some((t) => String(t).toLowerCase() === 'rag'),
};

function terms(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function dateOnly(value) {
  const day = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
}

export function normalizeSearch(row) {
  const r = row && typeof row === 'object' ? row : {};
  return {
    id: r.id ?? null,
    email: String(r.email || '').trim().toLowerCase(),
    keywords: String(r.keywords || '').trim().replace(/\s+/g, ' '),
    remote: r.remote === true || r.remote === 1 || r.remote === '1',
    specialty: String(r.specialty || '').trim(),
    lastDigestAt: r.last_digest_at ?? r.lastDigestAt ?? null,
  };
}

function jobHaystack(job) {
  const j = job && typeof job === 'object' ? job : {};
  return [
    j.title,
    j.company,
    j.location,
    j.workMode,
    j.seniority,
    j.employmentType,
    j.salary,
    j.sourceName,
    j.specialty,
    j.category,
    Array.isArray(j.tags) ? j.tags.join(' ') : j.tags,
    j.summary,
  ].filter(Boolean).join(' ').toLowerCase();
}

function specialtyHaystack(job) {
  const j = job && typeof job === 'object' ? job : {};
  return [
    j.specialty,
    j.category,
    j.title,
    Array.isArray(j.tags) ? j.tags.join(' ') : j.tags,
    j.summary,
  ].filter(Boolean).join(' ').toLowerCase();
}

export function isRemoteJob(job) {
  const j = job && typeof job === 'object' ? job : {};
  return String(j.workMode || '').trim().toLowerCase() === 'remote'
    || /^remote\b/i.test(String(j.location || '').trim());
}

function specialtyMatches(job, specialty) {
  const raw = String(specialty || '').trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();
  const topic = jobTopics.find(([slug, label]) => slug === lower || label.toLowerCase() === lower);
  if (topic) return new RegExp(topic[2], 'i').test([job.title, ...(job.tags || [])].join(' '));
  const extra = SPECIALTY_OPTIONS.find((o) => o.slug === lower || o.label.toLowerCase() === lower);
  if (extra && EXTRA_SPECIALTY_MATCHERS[extra.slug]) return EXTRA_SPECIALTY_MATCHERS[extra.slug](job);
  const specTerms = terms(raw);
  const specHaystack = specialtyHaystack(job);
  return !specTerms.length || specTerms.every((term) => specHaystack.includes(term));
}

export function jobMatchesSearch(job, search) {
  const j = job && typeof job === 'object' ? job : {};
  const s = normalizeSearch(search);
  const wanted = terms(s.keywords);
  if (!wanted.length) return false;
  const haystack = jobHaystack(j);
  if (!wanted.every((term) => haystack.includes(term))) return false;
  if (s.remote && !isRemoteJob(j)) return false;
  if (s.specialty && !specialtyMatches(j, s.specialty)) return false;
  return true;
}

// "New verified jobs since last digest": open roles with a verifiedAt date
// strictly newer than the previous digest date. When there is no previous
// digest yet, `options.since` can supply a starting day; otherwise every
// verified open role is eligible for the first digest.
export function newVerifiedJobs(jobs, { lastDigestAt = null, since = '' } = {}) {
  const list = Array.isArray(jobs) ? jobs : [];
  const cutoff = dateOnly(lastDigestAt) || dateOnly(since);
  return list.filter((job) => {
    if (!job || job.status === 'closed') return false;
    const day = dateOnly(job.verifiedAt);
    if (!day) return false;
    return cutoff ? day > cutoff : true;
  });
}

export function matchSavedSearch(search, jobs, options = {}) {
  const s = normalizeSearch(search);
  const pool = newVerifiedJobs(jobs, {
    lastDigestAt: s.lastDigestAt,
    since: options.since || '',
  });
  return pool
    .filter((job) => jobMatchesSearch(job, s))
    .sort((a, b) => String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')) || String(a.id || '').localeCompare(String(b.id || '')));
}

export function buildDigests(searches, jobs, options = {}) {
  const list = Array.isArray(searches) ? searches : [];
  const digestAt = options.digestAt || options.now || new Date().toISOString();
  return list
    .map((row) => {
      const search = normalizeSearch(row);
      const matched = matchSavedSearch(search, jobs, options);
      return { search, email: search.email, digestAt, jobs: matched };
    })
    .filter((digest) => digest.email && digest.jobs.length > 0);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(value) {
  const raw = String(value || '').trim();
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function searchSummary(search) {
  const s = normalizeSearch(search);
  const bits = ['keywords: ' + s.keywords];
  if (s.remote) bits.push('remote only');
  if (s.specialty) bits.push('specialty: ' + s.specialty);
  return bits.join(' · ');
}

// Plain HTML email template: inline styles only, no remote images, no
// tracking pixels, no scripts. Every user/data field is escaped.
export function renderDigestEmailHtml({ email, search, jobs, site = SITE, unsubscribeUrl = '', digestAt = '' } = {}) {
  const s = normalizeSearch(search || {});
  const matched = Array.isArray(jobs) ? jobs : [];
  const base = safeHttpUrl(site) || SITE;
  const unsub = safeHttpUrl(unsubscribeUrl) || (base.replace(/\/$/, '') + '/job-alerts');
  const rows = matched.map((job) => {
    const j = job && typeof job === 'object' ? job : {};
    const jobUrl = base.replace(/\/$/, '') + '/jobs/' + encodeURIComponent(String(j.id || ''));
    const metaBits = [j.company, j.location, j.workMode, j.salary].filter(Boolean).map(escapeHtml).join(' · ');
    return '<tr><td style="padding:14px 0;border-top:1px solid #e2ddd4">'
      + '<a href="' + escapeHtml(jobUrl) + '" style="color:#10161b;font-size:17px;font-weight:700;text-decoration:underline">' + escapeHtml(j.title || 'Untitled role') + '</a>'
      + '<div style="margin-top:4px;color:#3f4a54;font-size:14px;line-height:1.5">' + metaBits + '</div>'
      + (j.summary ? '<p style="margin:8px 0 0;color:#3f4a54;font-size:14px;line-height:1.55">' + escapeHtml(j.summary) + '</p>' : '')
      + '</td></tr>';
  }).join('');
  const heading = s.keywords ? 'New verified roles for “' + escapeHtml(s.keywords) + '”' : 'New verified roles matching your saved search';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
    + heading
    + '</title></head><body style="margin:0;padding:24px;background:#f4f1ec;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#10161b">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2ddd4;border-radius:16px"><tr><td style="padding:28px">'
    + '<p style="margin:0 0 6px;color:#1d7f88;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">AgentJobs · Keyword alert</p>'
    + '<h1 style="margin:0 0 12px;font-size:26px;line-height:1.2">' + heading + '</h1>'
    + '<p style="margin:0 0 18px;color:#3f4a54;font-size:14px;line-height:1.55">'
    + escapeHtml(String(matched.length)) + ' newly verified ' + (matched.length === 1 ? 'role matches' : 'roles match')
    + ' your saved search (' + escapeHtml(searchSummary(s)) + '). Verified on file by AgentJobs' + (digestAt ? ' through ' + escapeHtml(dateOnly(digestAt) || digestAt) : '') + '.</p>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">' + rows + '</table>'
    + '<p style="margin:22px 0 0;color:#3f4a54;font-size:13px;line-height:1.55">Browse every role at <a href="' + escapeHtml(base + '/jobs/') + '" style="color:#10161b">AgentJobs</a>.</p>'
    + '<p style="margin:14px 0 0;color:#6b7280;font-size:12px;line-height:1.5">You are receiving this because you saved a keyword alert on AgentJobs. <a href="' + escapeHtml(unsub) + '" style="color:#3f4a54">Manage or stop your alerts</a>.</p>'
    + '</td></tr></table></body></html>';
}
