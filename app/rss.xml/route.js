import { SITE } from '../../lib/data';
import { esc } from '../../lib/htmlutil';
import { jobPath, openJobs } from '../../lib/job-discovery';

export const dynamic = 'force-static';

export function GET() {
  const items = [...openJobs]
    .sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt))
    .slice(0, 25)
    .map((job) => {
      const url = SITE + jobPath(job);
      return `<item>
  <title>${esc(job.title + ' at ' + job.company)}</title>
  <link>${esc(url)}</link>
  <guid isPermaLink="true">${esc(url)}</guid>
  <description>${esc(esc([job.location, job.workMode, job.salary, job.summary].filter(Boolean).join(' · ')))}</description>
</item>`;
    })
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
