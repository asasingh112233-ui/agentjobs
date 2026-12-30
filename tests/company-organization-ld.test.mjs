import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { companyOrganizationLd } from '../lib/company-ld.mjs';
import { companyLogo } from '../lib/company-logos.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const domains = JSON.parse(readFileSync('data/company-domains.json', 'utf-8'));
const ALLOWED = new Set(['@context', '@type', 'name', 'url', 'description', 'logo', 'sameAs']);

function slugify(name) {
  return String(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function orgLdFromHtml(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  const found = [];
  for (const m of scripts) {
    const parsed = JSON.parse(m[1]);
    if (parsed && parsed['@type'] === 'Organization') found.push(parsed);
  }
  return found;
}

describe('company page Organization JSON-LD', () => {
  const files = readdirSync('out/companies').filter((f) => f.endsWith('.html') && f !== 'index.html');

  it('ships on every company page with only on-file fields', () => {
    expect(files.length).toBeGreaterThan(700);
    const jobsByCompany = new Map();
    for (const job of data.jobs) {
      if (!jobsByCompany.has(job.company)) jobsByCompany.set(job.company, []);
      jobsByCompany.get(job.company).push(job);
    }
    const failures = [];
    for (const file of files) {
      const slug = file.slice(0, -5);
      const html = readFileSync('out/companies/' + file, 'utf-8');
      const h1 = html.match(/<h1>([^<]+)<\/h1>/);
      const name = h1 ? h1[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x27;|&#39;/g, "'") : '';
      const lds = orgLdFromHtml(html);
      if (lds.length !== 1) { failures.push(`${slug}: expected 1 Organization LD, got ${lds.length}`); continue; }
      const ld = lds[0];
      if (ld['@context'] !== 'https://schema.org') failures.push(`${slug}: context`);
      if (ld.name !== name) failures.push(`${slug}: name ${ld.name} != ${name}`);
      if (ld.url !== `${SITE}/companies/${slug}/`) failures.push(`${slug}: url ${ld.url}`);
      if (!ld.description || typeof ld.description !== 'string') failures.push(`${slug}: description`);
      for (const key of Object.keys(ld)) if (!ALLOTED.has(key)) failures.push(`${slug}: unexpected field ${key}`);

      const logo = companyLogo(name);
      if (logo && logo.src.startsWith('/logos/')) {
        if (ld.logo !== SITE + logo.src) failures.push(`${slug}: logo ${ld.logo} != ${SITE + logo.src}`);
        if (!ld.logo.startsWith(SITE + '/logos/')) failures.push(`${slug}: logo not /logos/ tile`);
      } else if ('logo' in ld) {
        failures.push(`${slug}: logo should be omitted (no /logos/ tile)`);
      }

      const siteUrls = new Set((jobsByCompany.get(name) || []).map((j) => j.companyUrl).filter((u) => /^https?:\/\//.test(String(u || ''))));
      if (!siteUrls.size && domains[name]) siteUrls.add('https://' + domains[name].replace(/^https?:\/\//i, '').replace(/\/+$/, ''));
      const sameAs = Array.isArray(ld.sameAs) ? ld.sameAs : (ld.sameAs ? [ld.sameAs] : []);
      if (siteUrls.size) {
        for (const url of sameAs) if (!siteUrls.has(url)) failures.push(`${slug}: sameAs ${url} not on file`);
        if (!sameAs.length) failures.push(`${slug}: missing sameAs for on-file site`);
      } else if (sameAs.length) {
        failures.push(`${slug}: sameAs invented`);
      }
    }
    expect(failures, failures.slice(0, 20).join('\n')).toEqual([]);
  });

  it('omits logo for favicon-only companies and keeps sameAs to the on-file site', () => {
    const logs = readFileSync('out/companies/anthropic.html', 'utf-8');
    const anthropic = orgLdFromHtml(logs)[0];
    expect(anthropic.logo).toBe(SITE + '/logos/anthropic.svg');
    expect(anthropic.sameAs).toBe('https://anthropic.com');

    const baseten = orgLdFromHtml(readFileSync('out/companies/baseten.html', 'utf-8'))[0];
    expect(companyLogo('Baseten').src).toMatch(/^\/favicons\//);
    expect('logo' in baseten).toBe(false);
    expect(baseten.sameAs).toBe('https://www.baseten.co');
  });

  it('never invents fields for a company with no site or logo on file', () => {
    const ld = companyOrganizationLd({
      name: 'No Such Company',
      slug: 'no-such-company',
      jobs: [],
      trust: { total: 1, open: 1 },
      site: SITE,
    });
    expect(Object.keys(ld)).toEqual(['@context', '@type', 'name', 'url', 'description']);
    expect(ld).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'No Such Company',
      url: SITE + '/companies/no-such-company/',
      description: '1 of 1 listed AI agent engineering roles open at No Such Company right now.',
    });
    expect(slugify('No Such Company')).toBe('no-such-company');
  });
});
