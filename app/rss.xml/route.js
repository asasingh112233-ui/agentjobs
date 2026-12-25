import { SITE } from '../../lib/data';
import { openJobs } from '../../lib/job-discovery';
import { rssItemXml } from '../../lib/job-rss.mjs';

export const dynamic = 'force-static';

export function GET() {
  // One-line summary per role: role, company, location and a direct apply link.
  const items = [...openJobs]
    .sort((a, b) => String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')) || a.id.localeCompare(b.id))
    .slice(0, 25)
    .map((job) => rssItemXml(job, { site: SITE }))
    .join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AgentJobs</title>
  <link>${SITE}/jobs/</link>
  <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
  <description>Recently verified openings in AI agent engineering.</description>
  ${items}
</channel>
</rss>
`, { headers: { 'Content-Type': 'application/rss+xml; charset=UTF-8' } });
}
