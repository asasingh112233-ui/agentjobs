import { SITE } from '../../../../lib/data';
import { openJobs, jobPath } from '../../../../lib/job-discovery';
import { topRegions, regionBySlug, jobsForRegion } from '../../../../lib/regions.mjs';
import { monthStamp } from '../../../../lib/topic-pages';
import linkStatusRaw from '../../../../data/link_status.json';
import { linkCheckedDay } from '../../../../lib/link-status.mjs';
import { esc, escAttr } from '../../../../lib/htmlutil';

export function generateStaticParams() {
  return topRegions(openJobs).map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const r = regionBySlug(slug, openJobs);
  if (!r) return {};
  const stamp = monthStamp();
  const title = r.count + ' AI & engineering jobs in ' + r.name + ' (' + stamp + ') | AgentJobs';
  const desc = r.count + ' listed AI & engineering role' + (r.count === 1 ? '' : 's')
    + ' in ' + r.name + ' in ' + stamp + '. Listings link to the employer\u2019s original posting; apply links are re-checked on a schedule.';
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
  /* Remote scope is surfaced ONLY where the posting itself states it: a
   * geographic scope the employer wrote into a remote location ("Remote - EU",
   * "(USA or Canada)"). A plain city or country line is a location, never a
   * scope claim, and nothing is inferred: no visa, no residency, no worldwide
   * default. */
  const SCOPE_WORDS = '(?:US|USA|United States|Canada|UK|United Kingdom|European Union|EU|EEA|EMEA|APAC|LATAM|NORDICS|Global|Worldwide)';
  const scopeRe = new RegExp('\\b' + SCOPE_WORDS + '\\b', 'i');
  /* A tail qualifies as a posted eligibility statement only when it is built
   * from scope words, connectors and a few stock qualifiers - never when a
   * scope word merely appears somewhere inside a longer city list. */
  const SEP = "(?:\\s*(?:[|,/\\u2013-]|\\band\\b|\\bor\\b|only)\\s*)";
  const tailRe = new RegExp('^\\s*(?:remote\\s*[-:\\u2013]\\s*)?(?:' + SCOPE_WORDS + ')(?:' + SEP + '(?:' + SCOPE_WORDS + '|only))*(?:\\s*[:\\u2013-]\\s*(?:select locations|all locations|only|remote))?\\s*$', 'i');
  function remoteScopePosted(location) {
    const loc = String(location || '');
    if (!/remote/i.test(loc)) return '';
    const paren = loc.match(/\(([^)]+)\)/);
    if (paren && scopeRe.test(paren[1])) return paren[1].trim();
    const pre = loc.match(/^(EU|European Union|EEA|EMEA|APAC|LATAM|NORDICS)\s+remote$/i);
    if (pre) return pre[1];
    if (tailRe.test(loc)) return loc.replace(/^\s*remote\s*[-:\u2013]\s*/i, '').trim();
    return '';
  }
  const rows = jobs.map((job) => {
    const rec = linkStatusRaw[job.applyUrl];
    const bits = [esc(job.company), esc(job.location)];
    if (job.salary) bits.push(esc(job.salary));
    if (rec) {
      const day = linkCheckedDay(rec.checkedAt);
      bits.push('apply link ' + esc(String(rec.status)) + (day ? ' (' + day + ')' : ' (no dated check yet)'));
    } else {
      bits.push('apply link not yet checked');
    }
    const scope = remoteScopePosted(job.location);
    if (scope) bits.push('Remote scope as posted: ' + esc(scope));
    return '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
      + bits.join(' \u00b7 ')
      + '</li>';
  }).join('\n');

  return (
    <main>
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Region</p>\n'
          + '<h1>AI &amp; engineering jobs in ' + esc(r.name) + '</h1>\n'
          + '<p class="meta">' + jobs.length + ' listed open role' + (jobs.length === 1 ? '' : 's')
          + ' across ' + r.companies + ' compan' + (r.companies === 1 ? 'y' : 'ies')
          + (r.remote > 0 ? ' \u00b7 ' + r.remote + ' remote' : '')
          + ' in ' + esc(stamp) + '.</p>\n'
          + '<p class="nav"><a href="/regions/">All regions</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/companies/">Companies</a> \u00b7 <a href="/saved">Saved</a> \u00b7 <a href="/jobs/rss.xml">RSS</a></p>\n'
          + '<ul>\n' + rows + '\n</ul>\n'
          + '<p class="meta">Link status is the last recorded scheduled check of each apply URL: 200 means the employer\u2019s page answered HTTP 200 that day; any other code, timeout or error means the link was not confirmed at that check (not proof a role is closed). Check dates are UTC. Remote scope is shown only where the posting itself states it; a plain city or country line is not a scope claim, and visa or residency rules are never inferred.</p>\n'
          + '<hr />\n'
          + '<p class="nav">Other regions: ' + others + '</p>\n',
      }} />
    </main>
  );
}
