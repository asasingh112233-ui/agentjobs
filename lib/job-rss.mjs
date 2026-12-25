// Shared item builder for the RSS feeds (/jobs/rss.xml and /rss.xml).
// Each item carries a clean one-line summary: role, company, location and a
// direct apply link. No long description text, no line breaks.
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
