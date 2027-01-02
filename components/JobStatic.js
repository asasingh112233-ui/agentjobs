import { existsSync } from 'node:fs';
import { notFound } from 'next/navigation';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { JOBS, SITE } from '../lib/data';
import { esc, escAttr, atsLabel, safeUrl, safeId } from '../lib/htmlutil';
import { cityForLocation } from '../lib/cities';
import { jobTopics, topicsFor } from '../lib/job-topics.mjs';
import { buildJobPostingLd } from '../lib/job-ld.mjs';
import { usdRange, bandMid, fmtK, marketStats } from '../lib/salary-stats.mjs';
import { linkRecord, linkCheckDateLabel } from '../lib/link-status.mjs';
import JobsPerfHints from './JobsPerfHints';

// Market context for job pages that carry a posted band: computed once from the
// same dataset the site renders (open roles only), never invented. A
// same-seniority pool is preferred when it holds at least 30 posted bands.
// Role Fit eligibility: regenerated from data/jobs.json on every build by
// scripts/role-fit-eligible.cjs (engine lives in /public/role-fit.js). Missing
// manifest (fresh clone, npm run dev) degrades gracefully to the general checker.
const ROLE_FIT_ELIGIBLE = (() => {
  try {
    const raw = readFileSync(join(process.cwd(), 'data', 'role-fit-eligible.json'), 'utf8');
    const ids = JSON.parse(raw);
    return Array.isArray(ids) ? new Set(ids) : null;
  } catch (_) { return null; }
})();

const OPEN_JOBS = JOBS.jobs.filter((j) => j.status !== 'closed');
const MARKET_ALL = marketStats(OPEN_JOBS);
const MARKET_LEVELS = Object.fromEntries(
  ['Mid / Core', 'Senior', 'Staff & Lead'].map((lv) => [lv, marketStats(OPEN_JOBS.filter((j) => j.seniority === lv))]),
);
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Verification dates are stored as real YYYY-MM-DD checks. Older jobs without
// history fall back to the current verifiedAt so nothing is invented.
function verificationHistory(job) {
  const dates = new Set();
  for (const value of [...(Array.isArray(job.verificationHistory) ? job.verificationHistory : []), job.verifiedAt]) {
    const day = String(value || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) dates.add(day);
  }
  return [...dates].sort().reverse().slice(0, 5);
}

function formatTrailDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return iso;
  return SHORT_MONTHS[m - 1] + ' ' + d;
}

export async function generateJobMetadata({ params }) {
  const { slug } = await params;
  const job = JOBS.jobs.find((j) => j.id === slug);
  if (!job) return {};
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const metaLinkRec = linkRecord(job.applyUrl);
  const latestCheck = (metaLinkRec && metaLinkRec.checkedAt ? String(metaLinkRec.checkedAt).slice(0, 10) : '')
    || verificationHistory(job)[0] || String(job.verifiedAt || '').slice(0, 10);
  const ym = latestCheck.slice(0, 7);
  const vstamp = /^\d{4}-\d{2}$/.test(ym) ? MONTH_NAMES[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4) : '';
  const title = job.title + ' \u2014 ' + job.company + (vstamp ? ' (checked ' + vstamp + ')' : '') + ' | AgentJobs';
  const roleImage = '/og/jobs/' + job.id + '.png';
  const image = SITE + (existsSync(join(process.cwd(), 'public', roleImage)) ? roleImage : '/og-image.png');
  const desc = job.summary.slice(0, 157).replace(/\s+$/, '');
  return {
    title,
    description: desc,
    alternates: { canonical: SITE + '/jobs/' + job.id },
    openGraph: {
      type: 'website',
      title,
      description: desc,
      url: SITE + '/jobs/' + job.id,
      images: [{ url: image, width: 1200, height: 630, alt: job.title + ' at ' + job.company }],
    },
    twitter: { card: 'summary_large_image', images: [image] },
  };
}

export default function JobStatic({ slug }) {
  const jobs = JOBS.jobs;
  const i = jobs.findIndex((j) => j.id === slug);
  if (i === -1) notFound();
  const job = jobs[i];
  const total = jobs.length;
  const prevId = i > 0 ? safeId(jobs[i - 1].id) : null;
  const nextId = i < total - 1 ? safeId(jobs[i + 1].id) : null;

  const companySlug = String(job.company || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  let nav = '<p class="nav"><a href="' + SITE + '/jobs/">All ' + total + ' roles</a>';
  if (companySlug) nav += ' \u00b7 <a href="/companies/' + escAttr(companySlug) + '/">More roles at ' + esc(job.company) + '</a>';
  if (prevId) nav += ' \u00b7 <a href="./' + prevId + '">Previous role</a>';
  if (nextId) nav += ' \u00b7 <a href="./' + nextId + '">Next role</a>';
  nav += '</p>';

  const city = cityForLocation(job.location);
  const crumbs = '<p class="crumbs"><a href="/">AgentJobs</a> <span class="crumb-sep" aria-hidden="true">\u203a</span> '
    + '<a href="' + SITE + '/jobs/">All roles</a>'
    + (city ? ' <span class="crumb-sep" aria-hidden="true">\u203a</span> <a href="' + SITE + '/jobs/' + city.slug + '/">' + esc(city.name) + '</a>' : '')
    + ' <span class="crumb-sep" aria-hidden="true">\u203a</span> ' + esc(job.title) + '</p>\n';
  const placeBits = [job.location];
  if (job.workMode.trim().toLowerCase() !== job.location.trim().toLowerCase()) placeBits.push(job.workMode);
  const companyUrlSafe = job.companyUrl ? safeUrl(job.companyUrl) : '';
  let companyHost = '';
  if (companyUrlSafe) { try { companyHost = esc(new URL(companyUrlSafe).host); } catch {} }
  let meta = esc(job.company) + (companyHost ? ' (<a href="' + escAttr(companyUrlSafe) + '" rel="noopener noreferrer">' + companyHost + '</a>)' : '') + ' \u00b7 '
    + placeBits.map(esc).join(' \u00b7 ') + ' \u00b7 ' + esc(job.employmentType);
  meta += ' \u00b7 ' + esc(job.seniority);
  if (job.status === 'closed') meta = '<span class="closed-flag">Closed</span> \u00b7 ' + meta;
  if (job.salary) meta += ' \u00b7 ' + esc(job.salary);
  const band = job.salary ? usdRange(job) : null;
  let marketLine = '';
  if (band) {
    const levelStats = job.seniority && MARKET_LEVELS[job.seniority];
    const pool = levelStats && levelStats.count >= 30 ? levelStats : MARKET_ALL;
    if (pool.medianMid != null) {
      const mid = bandMid(band);
      const diffK = Math.round((mid - pool.medianMid) / 1000);
      const relation = diffK === 0 ? 'right at' : Math.abs(diffK) + 'K ' + (diffK > 0 ? 'above' : 'below');
      marketLine = '<p class="meta salary-context">Posted-band midpoint ' + fmtK(mid) + ' sits ' + relation
        + ' the median for the ' + pool.count + ' listed open roles'
        + (pool === MARKET_ALL ? '' : ' at the ' + esc(job.seniority) + ' level')
        + ' with a posted band (median ' + fmtK(pool.medianMid) + ', from our own '
        + '<a href="' + SITE + '/salaries">salary ledger</a>; bands are as posted by employers, USD only).</p>\n';
    }
  }
  const tags = job.tags.map((t) => '<span class="tag">' + esc(t) + '</span>').join('');
  const myTopics = topicsFor(job, jobTopics);
  const topicLinks = myTopics.map((id) => {
    const entry = jobTopics.find(([tid]) => tid === id);
    return '<a href="' + SITE + '/jobs/' + id + '/">' + esc(entry ? entry[1] : id) + '</a>';
  }).join(' \u00b7 ');
  const applyHref = safeUrl(job.applyUrl);
  const sourceHref = safeUrl(job.sourceUrl);
  const history = verificationHistory(job);
  const verifiedDay = String(job.verifiedAt || '').slice(0, 10);
  const linkRec = linkRecord(job.applyUrl);
  const latestDay = (linkRec && linkRec.checkedAt ? String(linkRec.checkedAt).slice(0, 10) : '') || verifiedDay;
  let linkNote = 'Apply link not yet re-checked since listing';
  if (linkRec) {
    const checkedBit = linkRec.checkedAt ? ' (' + linkCheckDateLabel(linkRec.checkedAt) + ')' : '';
    if (String(linkRec.status) === '200') {
      linkNote = 'Apply link returned HTTP 200 at the latest check' + checkedBit;
    } else if (/\d{3}$/.test(String(linkRec.status))) {
      linkNote = 'Latest check returned HTTP ' + esc(linkRec.status) + checkedBit
        + ': unconfirmed, not proof the role is closed';
    } else if (String(linkRec.status) === 'closed') {
      linkNote = 'Latest check found the posting closed at the source' + checkedBit;
    } else if (/timeout/i.test(String(linkRec.status))) {
      linkNote = 'Latest check timed out before returning an HTTP status' + checkedBit
        + ': unconfirmed, not proof the role is closed';
    } else {
      linkNote = 'Latest check did not return an HTTP status' + checkedBit
        + ': unconfirmed, not proof the role is closed';
    }
  }
  const historyTrail = history.length > 1
    ? ' <span class="verified-trail"><span class="verified-trail-label">recent checks</span> '
      + history.map((day) => {
        const label = formatTrailDay(day);
        return esc(label) === day
          ? esc(day)
          : '<time datetime="' + escAttr(day) + '">' + esc(label) + '</time>';
      }).join('<span class="trail-sep" aria-hidden="true"> · </span>')
      + '</span>'
    : '';
  const body = crumbs
    + '<p class="eyebrow">AgentJobs \u00b7 Listed role</p>\n'
    + (job.status === 'closed' ? '<p class="closed-note">The application link for this role stopped responding on our nightly checks, so it is flagged as closed until the next data refresh confirms it.</p>\n' : '')
    + '<h1>' + esc(job.title) + '</h1>\n'
    + '<p class="meta">' + meta + '</p>\n'
    + '<p>' + tags + '</p>\n'
    + marketLine
    + '<p class="summary">' + esc(job.summary) + '</p>\n'
    + (city ? '<p class="nav city-more"><a href="' + SITE + '/jobs/' + city.slug + '/">More AI agent engineering jobs in ' + esc(city.name) + '</a></p>\n' : '')
    + '<p class="nav">More by topic: ' + topicLinks + '</p>\n'
    + (applyHref
      ? '<a class="btn" href="' + escAttr(applyHref) + '" data-apply-slug="' + escAttr(safeId(job.id)) + '" data-apply-company="' + escAttr(job.company) + '" rel="noopener noreferrer">Apply at ' + esc(atsLabel(job.applyUrl, job.company)) + '</a>'
      : '<span class="btn">Apply at ' + esc(atsLabel(job.applyUrl, job.company)) + '</span>') + '\n'
    + (ROLE_FIT_ELIGIBLE && ROLE_FIT_ELIGIBLE.has(String(job.id || ''))
      ? '<p class="nav"><a href="' + SITE + '/resume-checker?role=' + encodeURIComponent(String(job.id || '')) + '">Compare your resume with this role</a></p>\n'
      : '<p class="nav"><a href="' + SITE + '/resume-checker">General resume checker</a></p>\n')
    + '<p class="verified">Latest check ' + esc(latestDay) + (historyTrail ? ' \u00b7' + historyTrail : '')
    + (verifiedDay && verifiedDay !== latestDay ? ' \u00b7 Source verified ' + esc(verifiedDay) : '') + ' \u00b7 '
    + linkNote + ' \u00b7 ' + (sourceHref ? '<a href="' + escAttr(sourceHref) + '" rel="noopener noreferrer">Original posting</a>' : 'Original posting') + '</p>\n'
    + '<hr />\n' + nav;

  const ld = buildJobPostingLd(job, SITE);

  return (
    <main className="aj-jobs-fonts" data-job-id={job.id} data-job-title={job.title} data-job-company={job.company}>
      <JobsPerfHints />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <div dangerouslySetInnerHTML={{ __html: body }} />
    </main>
  );
}