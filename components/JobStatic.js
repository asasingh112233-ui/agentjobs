import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { JOBS, SITE } from '../lib/data';
import { esc, escAttr, atsLabel } from '../lib/htmlutil';
import { cityForLocation } from '../lib/cities';
import { jobTopics, topicsFor } from '../lib/job-topics.mjs';
import { buildJobPostingLd, buildBreadcrumbListLd } from '../lib/job-ld.mjs';
import { jobPath, moreAtCompany, moreWithSeniority, seniorityOf } from '../lib/job-discovery';
import { companySlug } from '../lib/companies';

export async function generateJobMetadata({ params }) {
  const { slug } = await params;
  const job = JOBS.jobs.find((j) => j.id === slug);
  if (!job) return {};
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ym = String(job.verifiedAt || '').slice(0, 7);
  const vstamp = /^\d{4}-\d{2}$/.test(ym) ? MONTH_NAMES[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4) : '';
  const title = job.title + ' \u2014 ' + job.company + (vstamp ? ' (verified ' + vstamp + ')' : '') + ' | AgentJobs';
  const roleImage = '/og/jobs/' + job.id + '.png';
  const image = SITE + (existsSync(join(process.cwd(), 'public', roleImage)) ? roleImage : '/og-image.png');
  const desc = job.summary.slice(0, 157).replace(/\s+$/, '');
  return {
    title,
    description: desc,
    alternates: { canonical: SITE + '/jobs/' + job.id },
    openGraph: {
      type: 'website',
      title,
      description: desc,
      url: SITE + '/jobs/' + job.id,
      images: [{ url: image, width: 1200, height: 630, alt: job.title + ' at ' + job.company }],
    },
    twitter: { card: 'summary_large_image', images: [image] },
  };
}

export default function JobStatic({ slug }) {
  const jobs = JOBS.jobs;
  const i = jobs.findIndex((j) => j.id === slug);
  const job = jobs[i];
  const total = jobs.length;
  const prevId = i > 0 ? jobs[i - 1].id : null;
  const nextId = i < total - 1 ? jobs[i + 1].id : null;

  const companySlugValue = companySlug(job.company);
  let nav = '<p class="nav"><a href="' + SITE + '/jobs/">All ' + total + ' roles</a>';
  if (companySlugValue) nav += ' \u00b7 <a href="/companies/' + escAttr(companySlugValue) + '/">More roles at ' + esc(job.company) + '</a>';
  if (prevId) nav += ' \u00b7 <a href="./' + prevId + '">Previous role</a>';
  if (nextId) nav += ' \u00b7 <a href="./' + nextId + '">Next role</a>';
  nav += '</p>';

  const city = cityForLocation(job.location);
  const crumbs = '<p class="crumbs"><a href="/">AgentJobs</a> <span class="crumb-sep" aria-hidden="true">\u203a</span> '
    + '<a href="' + SITE + '/jobs/">All roles</a>'
    + (city ? ' <span class="crumb-sep" aria-hidden="true">\u203a</span> <a href="' + SITE + '/jobs/' + city.slug + '/">' + esc(city.name) + '</a>' : '')
    + ' <span class="crumb-sep" aria-hidden="true">\u203a</span> ' + esc(job.title) + '</p>\n';
  const placeBits = [job.location];
  if (job.workMode.trim().toLowerCase() !== job.location.trim().toLowerCase()) placeBits.push(job.workMode);
  let companyHost = '';
  try { companyHost = job.companyUrl ? esc(new URL(job.companyUrl).host) : ''; } catch {}
  let meta = esc(job.company) + (companyHost ? ' (<a href="' + escAttr(job.companyUrl) + '" rel="noopener noreferrer">' + companyHost + '</a>)' : '') + ' \u00b7 '
    + placeBits.map(esc).join(' \u00b7 ') + ' \u00b7 ' + esc(job.employmentType);
  meta += ' \u00b7 ' + esc(job.seniority);
  if (job.status === 'closed') meta = '<span class="closed-flag">Closed</span> \u00b7 ' + meta;
  if (job.salary) meta += ' \u00b7 ' + esc(job.salary);
  const tags = job.tags.map((t) => '<span class="tag">' + esc(t) + '</span>').join('');
  const myTopics = topicsFor(job, jobTopics);
  const topicLinks = myTopics.map((id) => {
    const entry = jobTopics.find(([tid]) => tid === id);
    return '<a href="' + SITE + '/jobs/' + id + '/">' + esc(entry ? entry[1] : id) + '</a>';
  }).join(' \u00b7 ');
  const seniority = seniorityOf(job);
  const shareUrl = SITE + jobPath(job);
  const shareTitle = String(job.title || '').trim() + ' at ' + job.company;
  const shareText = 'Verified AI agent role on AgentJobs: ' + shareTitle + ' (' + job.workMode + ' \u00b7 ' + job.location + ')';
  const shareIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
  const companyRoles = moreAtCompany(job, 4);
  const seniorityRoles = moreWithSeniority(job, 4);
  const roleItemHtml = (role) => {
    const bits = [role.company, role.location];
    if (role.salary) bits.push(role.salary);
    return '<li><a href="' + escAttr(jobPath(role)) + '">' + esc(role.title) + '</a>'
      + '<p class="related-meta">' + bits.map(esc).join(' \u00b7 ') + '</p></li>';
  };
  const companyFallback = '<p class="related-meta"><a href="/companies/' + escAttr(companySlug(job.company)) + '/">See all verified roles at ' + esc(job.company) + '</a></p>';
  const seniorityFallback = '<p class="related-meta"><a href="/jobs/">Browse all verified roles</a></p>';
  const relatedHtml =
    '<section class="related-roles" aria-labelledby="more-company-roles">\n'
    + '<h2 id="more-company-roles">More roles at ' + esc(job.company) + '</h2>\n'
    + (companyRoles.length ? '<ul class="related-list">\n' + companyRoles.map(roleItemHtml).join('\n') + '\n</ul>\n' : companyFallback + '\n')
    + '</section>\n'
    + '<section class="related-roles" aria-labelledby="more-seniority-roles">\n'
    + '<h2 id="more-seniority-roles">More ' + esc(seniority) + ' roles</h2>\n'
    + (seniorityRoles.length ? '<ul class="related-list">\n' + seniorityRoles.map(roleItemHtml).join('\n') + '\n</ul>\n' : seniorityFallback + '\n')
    + '</section>\n';

  const body = crumbs
    + '<p class="eyebrow">AgentJobs \u00b7 Verified role</p>\n'
    + (job.status === 'closed' ? '<p class="closed-note">The application link for this role stopped responding on our nightly checks, so it is flagged as closed until the next data refresh confirms it.</p>\n' : '')
    + '<h1>' + esc(job.title) + '</h1>\n'
    + '<p class="meta">' + meta + '</p>\n'
    + '<p>' + tags + '</p>\n'
    + '<p class="summary">' + esc(job.summary) + '</p>\n'
    + (city ? '<p class="nav city-more"><a href="' + SITE + '/jobs/' + city.slug + '/">More AI agent engineering jobs in ' + esc(city.name) + '</a></p>\n' : '')
    + '<p class="nav">More by topic: ' + topicLinks + '</p>\n'
    + '<div class="job-actions">\n'
    + '<a class="btn" href="' + escAttr(job.applyUrl) + '" data-apply-slug="' + escAttr(job.id) + '" data-apply-company="' + escAttr(job.company) + '" rel="noopener noreferrer">Apply at ' + esc(atsLabel(job.applyUrl, job.company)) + '</a>\n'
    + '<button type="button" class="btn-share" data-share-job data-share-url="' + escAttr(shareUrl) + '" data-share-title="' + escAttr(shareTitle) + '" data-share-text="' + escAttr(shareText) + '" data-job-slug="' + escAttr(job.id) + '" data-job-company="' + escAttr(job.company) + '">' + shareIcon + '<span data-share-label>Share role</span></button>\n'
    + '<span class="share-status" id="share-status" role="status" aria-live="polite" aria-atomic="true"></span>\n'
    + '</div>\n'
    + '<p class="verified">Verified ' + esc(job.verifiedAt.slice(0, 10)) + ' \u00b7 <a href="' + escAttr(job.sourceUrl) + '" rel="noopener noreferrer">Original posting</a></p>\n'
    + '<hr />\n' + nav + '\n' + relatedHtml;

  const ld = buildJobPostingLd(job, SITE);
  const crumbItems = [
    { name: 'AgentJobs', item: SITE + '/' },
    { name: 'All roles', item: SITE + '/jobs/' },
  ];
  if (city) crumbItems.push({ name: city.name, item: SITE + '/jobs/' + city.slug + '/' });
  crumbItems.push({ name: job.title, item: SITE + '/jobs/' + job.id });
  const breadcrumbLd = buildBreadcrumbListLd(crumbItems);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c') }} />
      <div dangerouslySetInnerHTML={{ __html: body }} />
      <script src="/job-share.js" defer />
    </main>
  );
}