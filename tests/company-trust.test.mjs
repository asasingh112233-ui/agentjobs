import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { companyTrust } from '../lib/companies.mjs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const v2Css = readFileSync('app/v2.css', 'utf-8');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function slugify(name) {
  return String(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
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
function text(el) {
  return String(el?.textContent || '').replace(/\s+/g, ' ').trim();
}

describe('company page trust row', () => {
  it('derives open count, remote count and latest verified date from a company roles array', () => {
    const jobs = [
      { status: 'open', verifiedAt: '2026-12-20', location: 'Remote', workMode: 'Remote' },
      { status: 'open', verifiedAt: '2026-12-24', location: 'New York, NY', workMode: 'Hybrid' },
      { status: 'closed', verifiedAt: '2026-12-23', location: 'Remote', workMode: 'Remote' },
      { status: 'open', verifiedAt: '2026-12-22', expiresAt: '2020-01-01', location: 'London', workMode: 'Onsite' },
    ];
    expect(companyTrust(jobs)).toEqual({ total: 4, open: 2, remote: 1, latest: '2026-12-24' });
    expect(companyTrust([])).toEqual({ total: 0, open: 0, remote: 0, latest: '' });
  });

  it('renders a dataset-derived trust row on every company page', () => {
    const byCompany = new Map();
    for (const job of data.jobs) {
      if (!byCompany.has(job.company)) byCompany.set(job.company, []);
      byCompany.get(job.company).push(job);
    }
    expect(byCompany.size).toBeGreaterThan(0);
    for (const [name, jobs] of byCompany) {
      const slug = slugify(name);
      const html = readFileSync(`out/companies/${slug}/index.html`, 'utf-8');
      const doc = new JSDOM(html).window.document;
      const trust = doc.querySelector('.company-trust');
      expect(trust, `${name}: trust row`).toBeTruthy();
      expect(trust.getAttribute('role'), `${name}: group role`).toBe('group');
      expect(trust.getAttribute('aria-label'), `${name}: group label`).toContain('verification');

      const openJobs = jobs.filter((j) => j.status !== 'closed'
        && !(j.expiresAt && new Date(j.expiresAt) <= new Date()));
      const latest = jobs.map((j) => String(j.verifiedAt || '').slice(0, 10)).sort().pop();
      const openCell = trust.querySelector('[data-trust="open-roles"]');
      expect(text(openCell), `${name}: open roles`).toBe(openJobs.length + ' open role' + (openJobs.length === 1 ? '' : 's'));
      expect(openCell.querySelector('.company-trust-num').textContent, `${name}: count`).toBe(String(openJobs.length));

      const dateCell = trust.querySelector('[data-trust="last-verified"]');
      expect(text(dateCell), `${name}: last verified label`).toContain('last verified');
      const time = dateCell.querySelector('time');
      expect(time?.getAttribute('datetime'), `${name}: datetime`).toBe(latest);
      const relVerified = daysAgoLabel(latest);
      expect(time?.textContent, `${name}: visible date`).toBe(relVerified || longDate(latest));
      expect(text(dateCell), `${name}: phrase`).toBe('last verified ' + (relVerified || longDate(latest)));
    }
  });

  it('ships responsive emerald-theme styles for the trust row', () => {
    expect(v2Css).toMatch(/\.company-trust\s*\{[^}]*display\s*:\s*flex[^}]*flex-wrap\s*:\s*wrap/);
    expect(v2Css).toMatch(/\.company-trust\s*\{[^}]*var\(--live-soft\)/);
    expect(v2Css).toMatch(/@media\s*\(max-width\s*:\s*420px\)\s*\{[\s\S]*?\.company-trust/);
  });
});
