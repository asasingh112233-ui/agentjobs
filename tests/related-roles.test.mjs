import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const jobs = data.jobs;

function seniorityOf(job) {
  if (job.seniority) return job.seniority;
  const title = String(job.title || '');
  if (!/member of technical staff/i.test(title) && /\b(staff|principal|lead|manager|director|head|vp)\b/i.test(title)) return 'Staff & Lead';
  if (/\b(senior|sr\.?)\b/i.test(title)) return 'Senior';
  return 'Mid / Core';
}

function section(html, id) {
  const start = html.indexOf(`<h2 id="${id}">`);
  if (start === -1) return '';
  const next = html.indexOf('</section>', start);
  return html.slice(start, next === -1 ? undefined : next);
}

function linkedIds(sectionHtml) {
  return [...sectionHtml.matchAll(/href="\/jobs\/([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
}

describe('related role modules on job pages', () => {
  it('every job page ends with both related-role modules built from the catalog', () => {
    const failures = [];
    for (const job of jobs) {
      const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
      const companySection = section(html, 'more-company-roles');
      const senioritySection = section(html, 'more-seniority-roles');
      if (!companySection) { failures.push(`${job.id}: missing More roles at company`); continue; }
      if (!senioritySection) { failures.push(`${job.id}: missing More seniority roles`); continue; }

      const companyHeading = companySection.match(/<h2[^>]*>([^<]+)<\/h2>/)?.[1] || '';
      if (!companyHeading.startsWith('More roles at ')) failures.push(`${job.id}: company heading`);
      const seniorityHeading = senioritySection.match(/<h2[^>]*>([^<]+)<\/h2>/)?.[1] || '';
      if (seniorityHeading !== `More ${seniorityOf(job)} roles`.replace(/&/g, '&amp;')) {
        failures.push(`${job.id}: seniority heading ${seniorityHeading} != More ${seniorityOf(job)} roles`);
      }

      const companyIds = linkedIds(companySection);
      const seniorityIds = linkedIds(senioritySection);
      if (companyIds.length === 0 && !companySection.includes(`/companies/`)) failures.push(`${job.id}: empty company module has no company link`);
      if (seniorityIds.length === 0 && !senioritySection.includes('/jobs/')) failures.push(`${job.id}: empty seniority module has no fallback link`);
      for (const id of [...companyIds, ...seniorityIds]) {
        if (id === job.id) failures.push(`${job.id}: links to itself`);
        if (!existsSync(`out/jobs/${id}.html`)) failures.push(`${job.id}: related target ${id} missing`);
      }
      for (const id of companyIds) {
        const target = jobs.find((j) => j.id === id);
        if (!target || target.company !== job.company) failures.push(`${job.id}: company module includes ${id}`);
      }
      for (const id of seniorityIds) {
        const target = jobs.find((j) => j.id === id);
        if (!target || seniorityOf(target) !== seniorityOf(job)) failures.push(`${job.id}: seniority module includes ${id}`);
      }
      if (companyIds.length > 4 || seniorityIds.length > 4) failures.push(`${job.id}: module has more than 4 links`);
    }
    expect(failures).toEqual([]);
  });

  it('fills a full four-role company module where the company has more open roles', () => {
    const job = jobs.find((j) => jobs.filter((x) => x.company === j.company && x.id !== j.id).length >= 4);
    expect(job).toBeTruthy();
    const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
    const companyIds = linkedIds(section(html, 'more-company-roles'));
    expect(companyIds).toHaveLength(4);
    const seniorityIds = linkedIds(section(html, 'more-seniority-roles'));
    expect(seniorityIds.length).toBeGreaterThan(0);
  });
});
