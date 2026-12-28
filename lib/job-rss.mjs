// Shared item builder for the RSS feeds (/jobs/rss.xml and /rss.xml).
// Each item carries a clean one-line summary: role, company, location and a
// direct apply link. No long description text, no line breaks.
//
// Feed ordering rule (Dec 28, 2026): a feed is a what's-new stream, and
// what's new is a role APPEARING on the board, not the daily re-verification
// pass. Items are ordered by firstSeenAt (job-board discovery date) with
// relevance and company diversity as tie-breaks, and pubDate carries that
// same discovery date. A role re-verified today keeps its original
// discovery date, so the nightly verify sweep never reads as fresh news.
import { esc, safeUrl } from './htmlutil.js';

export const RSS_SITE = 'https://agent-jobs.pages.dev';

const oneLine = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

export function rssSummary(job, site = RSS_SITE) {
  const title = oneLine(job.title);
  const company = oneLine(job.company);
  const role = company ? (title + ' at ' + company) : title;
  const location = oneLine(job.location);
  const apply = safeUrl(job.applyUrl || job.sourceUrl)
    || (site + '/jobs/' + encodeURIComponent(job.id));
  return [role, location, 'Apply: ' + apply].filter(Boolean).join(' \u00b7 ');
}

export function rssItemXml(job, { site = RSS_SITE, pubDate = '' } = {}) {
  const url = site + '/jobs/' + encodeURIComponent(job.id);
  const title = oneLine(job.title) + ' at ' + oneLine(job.company);
  return `<item>
  <title>${esc(title)}</title>
  <link>${esc(url)}</link>
  <guid isPermaLink="true">${esc(url)}</guid>${pubDate ? `\n  <pubDate>${esc(pubDate)}</pubDate>` : ''}
  <description>${esc(rssSummary(job, site))}</description>
</item>`;
}

// RFC822 date from an ISO date/time; '' when the date is unknown or
// unparsable, so callers omit <pubDate> instead of inventing one.
export function rfc822FromIso(iso) {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? '' : d.toUTCString();
}

// Builds a strict live-link gate from a link_status.json-style map
// ({ [url]: { status, checkedAt, failures } }). A role passes only when one
// of its URLs shows a plain HTTP 200: redirects (302), soft blocks
// (403/429), dead statuses (404/timeout) and roles missing from the map all
// fail. Apply URLs are also tried with their #fragment stripped, because
// ATS links carry '#app' while the map keys the canonical posting URL.
export function makeStatusFor(linkStatus) {
  const map = linkStatus || {};
  return function statusFor(job) {
    for (const raw of [job.canonicalUrl, job.applyUrl, job.sourceUrl]) {
      const url = String(raw || '').trim();
      if (!url) continue;
      const variants = new Set([url]);
      try {
        const parsed = new URL(url);
        variants.add(parsed.origin + parsed.pathname + parsed.search);
      } catch (e) {}
      for (const variant of variants) {
        const entry = map[variant];
        if (entry && entry.status === 200) return true;
      }
    }
    return false;
  };
}

// Selects and orders a feed's roles:
//   1. newest job-board discovery first (firstSeenAt, newest first),
//   2. then on-topic relevance (higher first),
//   3. then stable id order, so equal days never shuffle between builds.
// maxPerCompany caps how many items one company can hold, so a single
// hiring spurt (OpenAI-scale) cannot fill the whole feed. Defaults keep a
// 25-item feed to 2 per company and a 100-item feed to 3.
export function selectFeedJobs(jobs, { limit, statusFor, relevance, maxPerCompany } = {}) {
  const cap = maxPerCompany || (limit <= 25 ? 2 : 3);
  const eligible = jobs.filter((job) => !statusFor || statusFor(job));
  eligible.sort((a, b) =>
    String(b.firstSeenAt || '').localeCompare(String(a.firstSeenAt || '')) ||
    (relevance ? relevance(b) - relevance(a) : 0) ||
    String(a.id || '').localeCompare(String(b.id || '')));
  const picked = [];
  const counts = new Map();
  for (const job of eligible) {
    if (picked.length >= limit) break;
    const company = String(job.company || '');
    const seen = counts.get(company) || 0;
    if (seen >= cap) continue;
    counts.set(company, seen + 1);
    picked.push(job);
  }
  return picked;
}
