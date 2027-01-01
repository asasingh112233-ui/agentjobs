import { SITE } from '../../../lib/data';
import { openJobs } from '../../../lib/job-discovery';
import { topRegions } from '../../../lib/regions.mjs';
import { monthStamp } from '../../../lib/topic-pages';
import { linkStats, linkCheckDateLabel } from '../../../lib/link-status.mjs';
import { esc, escAttr } from '../../../lib/htmlutil';

const regions = topRegions(openJobs);
const stamp = monthStamp();

export const metadata = {
  title: 'Top ' + regions.length + ' hiring regions for AI & engineering jobs (' + stamp + ') | AgentJobs',
  description: 'Listed AI & engineering roles across the top ' + regions.length + ' hiring regions in ' + stamp + ', counted from the live AgentJobs dataset.',
  alternates: { canonical: SITE + '/regions/' },
  openGraph: {
    type: 'website',
    title: 'Top ' + regions.length + ' hiring regions for AI & engineering jobs | AgentJobs',
    url: SITE + '/regions/',
  },
};

const rows = regions.map((r) =>
  '<li><a href="/regions/' + escAttr(r.slug) + '/">' + esc(r.name) + '</a> \u2014 '
  + r.count + ' open role' + (r.count === 1 ? '' : 's')
  + ' across ' + r.companies + ' compan' + (r.companies === 1 ? 'y' : 'ies')
  + (r.remote > 0 ? ' \u00b7 ' + r.remote + ' remote' : '')
  + '</li>'
).join('\n');

export default function RegionsIndex() {
  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Regions</p>\n'
          + '<h1>AI &amp; engineering jobs by region</h1>\n'
          + '<p class="meta">Top ' + regions.length + ' hiring regions in ' + esc(stamp) + ', ranked by listed open role count in our dataset (' + openJobs.length + ' total open roles).</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/jobs/remote/">Remote jobs</a> \u00b7 <a href="/companies/">Companies</a> \u00b7 <a href="/saved">Saved</a> \u00b7 <a href="/jobs/rss.xml">RSS</a></p>\n'
          + '<ul>\n' + rows + '\n</ul>\n'
          + '<hr />\n'
          + '<p class="nav">Apply links are re-checked on a schedule against the employer\u2019s own site; each listing shows its latest check date. See <a href="/how-we-verify/">how we verify</a>.</p>\n',
      }} />
    </main>
  );
}
