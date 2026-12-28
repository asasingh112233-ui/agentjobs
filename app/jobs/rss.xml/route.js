import { SITE } from '../../../lib/data';
import { openJobs } from '../../../lib/job-discovery';
import { topicsFor, jobTopics } from '../../../lib/job-topics.mjs';
import linkStatus from '../../../data/link_status.json';
import { esc } from '../../../lib/htmlutil';
import {
  makeStatusFor,
  rfc822FromIso,
  rssItemXml,
  selectFeedJobs,
} from '../../../lib/job-rss.mjs';

export const dynamic = 'force-static';

export function GET() {
  // Feed = what's NEW on the board: ordered by job-board discovery date
  // (firstSeenAt), not by the daily re-verification pass, and only roles
  // whose apply/source link shows a plain HTTP 200 in link_status.json.
  // pubDate is the job-board discovery date, never the employer posting date.
  const picked = selectFeedJobs(openJobs, {
    limit: 100,
    statusFor: makeStatusFor(linkStatus),
    relevance: (job) => topicsFor(job, jobTopics).length,
  });
  const lastBuildDate = picked.length ? rfc822FromIso(picked[0].firstSeenAt) : '';

  const items = picked
    .map((job) => rssItemXml(job, { site: SITE, pubDate: rfc822FromIso(job.firstSeenAt) }))
    .join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AgentJobs — AI Agent Engineering Jobs</title>
  <link>${SITE}/jobs/</link>
  <atom:link href="${SITE}/jobs/rss.xml" rel="self" type="application/rss+xml" />
  <description>The 100 newest discoveries on AgentJobs. pubDate is the job-board discovery date, not the employer's posting date.</description>
  ${lastBuildDate ? `<lastBuildDate>${esc(lastBuildDate)}</lastBuildDate>` : ''}
${items}
</channel>
</rss>
`, { headers: { 'Content-Type': 'application/rss+xml; charset=UTF-8' } });
}
