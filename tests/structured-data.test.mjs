import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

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
