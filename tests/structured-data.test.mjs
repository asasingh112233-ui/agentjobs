import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { buildJobPostingLd } from '../lib/job-ld.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const jobs = data.jobs;

function ldBlocks(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
}

describe('structured data', () => {
  it('company pages carry Organization JSON-LD matching the company', () => {
    const files = readdirSync('out/companies').filter((f) => f.endsWith('.html') && f !== 'index.html');
    expect(files.length).toBeGreaterThan(0);
    const failures = [];
    for (const file of files) {
      const slug = file.slice(0, -5);
      const html = readFileSync(`out/companies/${file}`, 'utf-8');
      let ld;
      try { ld = ldBlocks(html); } catch { failures.push(`${slug}: unparseable JSON-LD`); continue; }
      const org = ld.find((x) => x['@type'] === 'Organization');
      if (!org) { failures.push(`${slug}: no Organization JSON-LD`); continue; }
      if (org['@context'] !== 'https://schema.org') failures.push(`${slug}: @context`);
      if (org.mainEntityOfPage !== `${SITE}/companies/${slug}/`) failures.push(`${slug}: mainEntityOfPage`);
      if (!org.name) failures.push(`${slug}: name`);
      if (!org.url || !/^https:\/\//.test(org.url)) failures.push(`${slug}: url`);
    }
    expect(failures).toEqual([]);
  });

  it('every exported role has one accurate JobPosting with actual listing dates and remote flags', () => {
    const failures = [];
    for (const job of jobs) {
      const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
      const postings = ldBlocks(html).filter((x) => x['@type'] === 'JobPosting');
      if (postings.length !== 1) { failures.push(`${job.id}: JobPosting count ${postings.length}`); continue; }
      const ld = postings[0];
      const posted = (job.publishedAt || job.datePosted || job.firstSeenAt || job.verifiedAt).slice(0, 10);
      const remote = job.workMode.trim().toLowerCase() === 'remote';
      const dates = [job.closedAt, job.validThrough, job.expiresAt, job.closeDate].filter(Boolean).map((d) => d.slice(0, 10)).sort();
      if (ld['@context'] !== 'https://schema.org' || ld.title !== job.title || ld.datePosted !== posted) failures.push(`${job.id}: context/title/date`);
      if (ld.hiringOrganization?.name !== job.company || ld.hiringOrganization?.['@type'] !== 'Organization') failures.push(`${job.id}: hiringOrganization`);
      if (ld.url !== `${SITE}/jobs/${job.id}` || ld.identifier?.value !== job.id) failures.push(`${job.id}: canonical/identifier`);
      if (remote ? ld.jobLocationType !== 'TELECOMMUTE' : ld.jobLocationType !== undefined) failures.push(`${job.id}: remote flag`);
      if (ld.validThrough !== dates[0]) failures.push(`${job.id}: expiry`);
    }
    expect(failures).toEqual([]);
  });

  it('uses source date first, then recorded board date, and handles close dates without invention', () => {
    const job = { id: 'example', company: 'Example', title: 'Example role', summary: 'Example', employmentType: 'Full-time', workMode: 'Hybrid', location: 'Example location', verifiedAt: '2026-12-20' };
    expect(buildJobPostingLd(job).datePosted).toBe('2026-12-20');
    expect(buildJobPostingLd({ ...job, firstSeenAt: '2026-12-19T10:00:00Z' }).datePosted).toBe('2026-12-19');
    const ld = buildJobPostingLd({ ...job, publishedAt: '2026-12-01', firstSeenAt: '2026-12-19', closedAt: '2026-12-21', expiresAt: '2027-01-01' });
    expect(ld.datePosted).toBe('2026-12-01');
    expect(ld.validThrough).toBe('2026-12-21');
    expect(ld.jobLocationType).toBeUndefined();
    expect(ld.jobLocation.address).toBe(job.location);
    expect(buildJobPostingLd(job).validThrough).toBeUndefined();
    expect(buildJobPostingLd({ ...job, verifiedAt: '2026-02-31' }).datePosted).toBeUndefined();
  });

  it('every job page carries BreadcrumbList JSON-LD alongside JobPosting', () => {
    const failures = [];
    for (const job of jobs) {
      const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
      let ld;
      try { ld = ldBlocks(html); } catch { failures.push(`${job.id}: unparseable JSON-LD`); continue; }
      if (ld[0]?.['@type'] !== 'JobPosting') failures.push(`${job.id}: first JSON-LD is not JobPosting`);
      const crumbs = ld.find((x) => x['@type'] === 'BreadcrumbList');
      if (!crumbs) { failures.push(`${job.id}: no BreadcrumbList`); continue; }
      const items = crumbs.itemListElement || [];
      if (crumbs['@context'] !== 'https://schema.org') failures.push(`${job.id}: @context`);
      if (items.length < 3) { failures.push(`${job.id}: too few crumbs`); continue; }
      items.forEach((item, i) => {
        if (item['@type'] !== 'ListItem') failures.push(`${job.id}: item ${i + 1} type`);
        if (item.position !== i + 1) failures.push(`${job.id}: item ${i + 1} position`);
        if (!item.name) failures.push(`${job.id}: item ${i + 1} name`);
        if (!item.item || !/^https:\/\//.test(item.item)) failures.push(`${job.id}: item ${i + 1} item`);
      });
      if (items[0].name !== 'AgentJobs' || items[0].item !== `${SITE}/`) failures.push(`${job.id}: first crumb`);
      if (items[1].name !== 'All roles' || items[1].item !== `${SITE}/jobs/`) failures.push(`${job.id}: second crumb`);
      const last = items[items.length - 1];
      if (last.name !== job.title || last.item !== `${SITE}/jobs/${job.id}`) failures.push(`${job.id}: last crumb`);
    }
    expect(failures).toEqual([]);
  });
});
