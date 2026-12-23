import { SITE } from '../../../../lib/data';
import { companyBySlug, companyJobs, companiesAll } from '../../../../lib/companies';
import { jobPath } from '../../../../lib/job-discovery';
import { esc, escAttr } from '../../../../lib/htmlutil';
import { buildOrganizationLd } from '../../../../lib/job-ld.mjs';

export function generateStaticParams() {
  return companiesAll().map((c) => ({ slug: c.slug }));
}

export function generateMetadata({ params }) {
  const c = companyBySlug(params.slug);
  if (!c) return {};
  return {
    title: c.name + ' AI agent engineering jobs (' + c.open + ' open) | AgentJobs',
    description: c.open + ' of ' + c.total + ' verified AI agent engineering roles open at ' + c.name
      + ' right now. Every listing re-checked against the company\u2019s own job board.',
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
  const rows = jobs.map((job) => {
    const salary = job.salary ? ' \u00b7 ' + esc(job.salary) : '';
    return '<li><a href="' + escAttr(jobPath(job)) + '">' + esc(job.title) + '</a> \u2014 '
      + esc(job.location) + salary + '</li>';
  }).join('\n');
  const remote = jobs.filter((j) => /remote/i.test(String(j.location || '')) || j.workMode === 'Remote').length;
  const pageUrl = SITE + '/companies/' + c.slug + '/';
  const organizationLd = buildOrganizationLd({
    name: c.name,
    website: c.website,
    pageUrl,
    description: c.open + ' open AI agent engineering roles at ' + c.name + ' on AgentJobs, re-checked against the company\u2019s own job board.',
  });
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd).replace(/</g, '\\u003c') }} />
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Company</p>\n'
          + '<h1>' + esc(c.name) + '</h1>\n'
          + '<p class="meta">' + c.open + ' of ' + c.total + ' verified AI agent engineering roles open right now'
          + (remote > 0 ? ' \u00b7 ' + remote + ' remote' : '')
          + ' \u00b7 last re-checked ' + esc(c.latest) + '.</p>\n'
          + '<p class="nav"><a href="/companies/">All companies</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/salaries">Salary data</a> \u00b7 <a href="/how-we-verify/">How we verify</a></p>\n'
          + '<ul>\n' + rows + '\n</ul>\n'
          + '<hr />\n'
          + '<p class="nav">Open roles are counted the moment we re-check ' + esc(c.name) + '\u2019s own job board; closed roles stay listed with their verification history. See <a href="/how-we-verify/">how we verify</a>.</p>\n'
      }} />
    </main>
  );
}
