import { SITE } from '../../../lib/data';
import { esc } from '../../../lib/htmlutil';
import { jobPath, openJobs } from '../../../lib/job-discovery';

export const dynamic = 'force-static';

function rfc822Date(iso) {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
}

export function GET() {
  const newest = [...openJobs]
    .sort((a, b) => String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')) || a.id.localeCompare(b.id))
    .slice(0, 100);

  const lastBuildDate = newest.length ? rfc822Date(newest[0].verifiedAt) : new Date().toUTCString();

  const items = newest
    .map((job) => {
      const url = SITE + jobPath(job);
      const desc = [job.location, job.workMode, job.salary, job.summary].filter(Boolean).join(' · ');
      return `<item>
  <title>${esc(job.title + ' at ' + job.company)}</title>
  <link>${esc(url)}</link>
  <guid isPermaLink="true">${esc(url)}</guid>
  <pubDate>${esc(rfc822Date(job.verifiedAt))}</pubDate>
  <description>${esc(desc)}</description>
</item>`;
    })
    .join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AgentJobs — Verified AI Agent Engineering Jobs</title>
  <link>${SITE}/jobs/</link>
  <atom:link href="${SITE}/jobs/rss.xml" rel="self" type="application/rss+xml" />
  <description>The 100 newest verified openings in AI agent engineering.</description>
  <lastBuildDate>${esc(lastBuildDate)}</lastBuildDate>
${items}
</channel>
</rss>
`, { headers: { 'Content-Type': 'application/rss+xml; charset=UTF-8' } });
}
