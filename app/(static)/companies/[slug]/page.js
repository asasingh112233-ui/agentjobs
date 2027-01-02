import { SITE } from '../../../../lib/data';
import { companyBySlug, companyJobs, companiesAll, companyTrust } from '../../../../lib/companies';
import { jobPath } from '../../../../lib/job-discovery';
import { esc, escAttr } from '../../../../lib/htmlutil';
import { companyOrganizationLd } from '../../../../lib/company-ld.mjs';
import { linkStats, linkCheckDateLabel } from '../../../../lib/link-status.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function longDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return String(iso || '');
  return MONTHS[m - 1] + ' ' + d + ', ' + y;
}

function daysAgoLabel(iso) {
  const d = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  const then = Date.parse(d + 'T00:00:00Z');
  if (!Number.isFinite(then)) return '';
  const days = Math.max(0, Math.floor((Date.now() - then) / 86400000));
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return days + ' days ago';
}

export function generateStaticParams() {
  return companiesAll().map((c) => ({ slug: c.slug }));
}

export function generateMetadata({ params }) {
  const c = companyBySlug(params.slug);
  if (!c) return {};
  return {
    title: c.name + ' AI agent engineering jobs (' + c.open + ' open) | AgentJobs',
    description: c.open + ' of ' + c.total + ' listed AI agent engineering roles open at ' + c.name
      + ' right now. Apply links are re-checked on a schedule.',
    alternates: { canonical: SITE + '/companies/' + c.slug + '/' },
    openGraph: { type: 'website', title: c.name + ' AI agent engineering jobs (' + c.open + ' open) | AgentJobs', url: SITE + '/companies/' + c.slug + '/' },
  };
}

export default function CompanyPage({ params }) {
  const c = companyBySlug(params.slug);
  if (!c) {
    return (
      <main>
        <p className="eyebrow">AgentJobs</p>
        <h1>Company not found</h1>
        <p className="nav">Back to <a href="/companies/">all companies</a>.</p>
      </main>
    );
  }
  const jobs = companyJobs(c);
  const trust = companyTrust(jobs);
  const companyOpen = jobs.filter((j) => j.status !== 'closed');
  const C_LINK = linkStats(companyOpen);
  const C_LINK_DATE = linkCheckDateLabel(C_LINK.latestOkAt);
  const organizationLd = companyOrganizationLd({ name: c.name, slug: c.slug, jobs, trust, site: SITE });
  const rows = jobs.map((job) => {
    const salary = job.salary ? ' \u00b7 ' + esc(job.salary) : '';
    return '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
      + esc(job.location) + salary + '</li>';
  }).join('\n');
  const relVerified = daysAgoLabel(trust.latest);
  const verifiedLabel = trust.latest
    ? '<time datetime="' + escAttr(trust.latest) + '" title="' + escAttr(longDate(trust.latest)) + '">'
      + esc(relVerified || longDate(trust.latest)) + '</time>'
    : '<span>not yet checked</span>';
  const trustRow = '<div class="company-trust" role="group" aria-label="Company verification summary">'
    + '<span class="company-trust-item company-trust-open" data-trust="open-roles">'
    + '<span class="live-dot" aria-hidden="true"></span>'
    + '<strong class="company-trust-num">' + trust.open + '</strong> <span class="company-trust-label">'
    + (trust.open === 1 ? 'open role' : 'open roles') + '</span></span>'
    + '<span class="company-trust-divider" aria-hidden="true"></span>'
    + '<span class="company-trust-item company-trust-date" data-trust="last-verified">'
    + '<span class="company-trust-label">last verified</span> ' + verifiedLabel + '</span>'
    + (trust.remote > 0
      ? '<span class="company-trust-divider company-trust-extra" aria-hidden="true"></span>'
        + '<span class="company-trust-item company-trust-extra" data-trust="remote">'
        + '<strong class="company-trust-num">' + trust.remote + '</strong> '
        + '<span class="company-trust-label">remote</span></span>'
      : '')
    + '</div>\n';
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd).replace(/</g, '\\u003c') }} />
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Company</p>\n'
          + '<h1>' + esc(c.name) + '</h1>\n'
          + trustRow
          + '<p class="meta">' + trust.open + ' of ' + trust.total + ' listed AI agent engineering roles open right now'
          + (trust.remote > 0 ? ' \u00b7 ' + trust.remote + ' remote' : '')
          + '.</p>\n'
          + '<p class="meta">Apply links: ' + C_LINK.ok.toLocaleString('en-US') + ' of ' + C_LINK.total.toLocaleString('en-US')
          + ' returned HTTP 200 at the latest check' + (C_LINK_DATE ? ' (' + C_LINK_DATE + ')' : '')
          + '; other responses stay listed as unconfirmed, never counted closed.</p>\n'
          + '<p class="nav"><a href="/companies/">All companies</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/salaries">Salary data</a> \u00b7 <a href="/how-we-verify/">How we verify</a></p>\n'
          + '<ul>\n' + rows + '\n</ul>\n'
          + '<hr />\n'
          + '<p class="nav">Open-role counts come from our own re-check of ' + esc(c.name) + '\u2019s job board; closed roles stay listed with their verification history. See <a href="/how-we-verify/">how we verify</a>.</p>\n'
      }} />
    </main>
  );
}
