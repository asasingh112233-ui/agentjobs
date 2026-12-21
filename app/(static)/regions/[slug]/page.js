import { SITE } from '../../../../lib/data';
import { openJobs, jobPath } from '../../../../lib/job-discovery';
import { topRegions, regionBySlug, jobsForRegion } from '../../../../lib/regions.mjs';
import { monthStamp } from '../../../../lib/topic-pages';
import { esc, escAttr } from '../../../../lib/htmlutil';

export function generateStaticParams() {
  return topRegions(openJobs).map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const r = regionBySlug(slug, openJobs);
  if (!r) return {};
  const stamp = monthStamp();
  const title = r.count + ' AI agent engineering jobs in ' + r.name + ' (' + stamp + ') | AgentJobs';
  const desc = r.count + ' verified AI agent engineering role' + (r.count === 1 ? '' : 's')
    + ' hiring in ' + r.name + ' in ' + stamp + '. Every listing is re-checked against its original posting.';
  return {
    title,
    description: desc,
    alternates: { canonical: SITE + '/regions/' + r.slug + '/' },
    openGraph: { type: 'website', title, description: desc, url: SITE + '/regions/' + r.slug + '/' },
  };
}

export default async function RegionPage({ params }) {
  const { slug } = await params;
  const r = regionBySlug(slug, openJobs);
  if (!r) {
    return (
      <main>
        <p className="eyebrow">AgentJobs</p>
        <h1>Region not found</h1>
        <p className="nav">Back to <a href="/regions/">all regions</a>.</p>
      </main>
    );
  }

  const jobs = jobsForRegion(r, openJobs);
  const stamp = monthStamp();
  const others = topRegions(openJobs)
    .filter((o) => o.slug !== r.slug)
    .map((o) => '<a href="/regions/' + escAttr(o.slug) + '/">' + esc(o.name) + ' (' + o.count + ')</a>')
    .join(' \u00b7 ');
  const rows = jobs.map((job) =>
    '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
    + esc(job.company) + ' \u00b7 ' + esc(job.location)
    + (job.salary ? ' \u00b7 ' + esc(job.salary) : '')
    + '</li>'
  ).join('\n');

  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Region</p>\n'
          + '<h1>AI agent engineering jobs in ' + esc(r.name) + '</h1>\n'
          + '<p class="meta">' + jobs.length + ' verified open role' + (jobs.length === 1 ? '' : 's')
          + ' across ' + r.companies + ' compan' + (r.companies === 1 ? 'y' : 'ies')
          + (r.remote > 0 ? ' \u00b7 ' + r.remote + ' remote' : '')
          + ' in ' + esc(stamp) + '.</p>\n'
          + '<p class="nav"><a href="/regions/">All regions</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/companies/">Companies</a> \u00b7 <a href="/saved">Saved</a> \u00b7 <a href="/jobs/rss.xml">RSS</a></p>\n'
          + '<ul>\n' + rows + '\n</ul>\n'
          + '<hr />\n'
          + '<p class="nav">Other regions: ' + others + '</p>\n',
      }} />
    </main>
  );
}
