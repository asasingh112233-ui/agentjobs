import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { companySlug } from '../lib/companies.mjs';
import { companyLogo } from '../lib/company-logos.mjs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const companies = [...new Set(data.jobs.map((j) => j.company))].sort((a, b) => a.localeCompare(b));
const manifest = JSON.parse(readFileSync('app/data/company-logos.json', 'utf-8'));
const log = JSON.parse(readFileSync('scripts/logos-source-log.json', 'utf-8'));

describe('company logos: real brand marks with letter-tile fallback', () => {
  it('covers every company on the board with a locally cached asset', () => {
    expect(Object.keys(manifest).sort()).toEqual(companies.map(companySlug).sort());
    for (const [slug, entry] of Object.entries(manifest)) {
      expect(entry.src, slug).toMatch(/^\//);
      expect(entry.source, slug).toBeTruthy();
      expect(existsSync('public' + entry.src), `${slug}: ${entry.src}`).toBe(true);
      if (entry.kind === 'svg') {
        const svg = readFileSync('public' + entry.src, 'utf-8');
        expect(svg.trimStart().startsWith('<svg'), `${slug}: svg root`).toBe(true);
        expect(svg, slug).toMatch(/<\/svg>\s*$/);
        expect(svg, slug).not.toMatch(/<script|onload|xlink|<use|<image|<a[\s>]/);
        expect(svg, slug).toMatch(/<title>/);
      } else {
        const buf = readFileSync('public' + entry.src);
        expect(buf.subarray(0, 4).toString('hex'), `${slug}: PNG signature`).toBe('89504e47');
        expect(buf.length, `${slug}: weight`).toBeLessThan(300000);
      }
    }
  });

  it('records a per-asset source and keeps every mark on our own origin (strict CSP)', () => {
    expect(log.length).toBe(Object.keys(manifest).length);
    for (const e of log) {
      expect(e.company).toBeTruthy();
      expect(e.source).toBeTruthy();
      expect(e.fetchedAt).toBeTruthy();
    }
    const headers = readFileSync('public/_headers', 'utf-8');
    expect(headers).toMatch(/img-src 'self' data:/);
  });

  it('SSR and the dynamic list share one map; the letter tile is the fallback everywhere', () => {
    const page = readFileSync('app/(home)/page.js', 'utf-8');
    expect(page).toMatch(/from '\.\.\/\.\.\/lib\/company-logos\.mjs'/);
    expect((page.match(/<LogoTile company=\{(j|first)\.company\}[^/]*\/>/g) || []).length).toBeGreaterThanOrEqual(2);
    const homeJs = readFileSync('public/home-v3.js', 'utf-8');
    expect(homeJs).toMatch(/company-logos\.json/);
    const appJs = readFileSync('public/app.js', 'utf-8');
    expect(appJs).toMatch(/company-logos\.json/);
    expect(readFileSync('public/data/company-logos.json', 'utf-8')).toBe(readFileSync('app/data/company-logos.json', 'utf-8'));
    expect(appJs).toMatch(/co-logo/);
    expect(appJs).toMatch(/co-tile-fallback/);
    expect(appJs).toMatch(/markLogoFallback/);
    expect(companyLogo('Stripe')).toMatchObject({ src: '/logos/stripe.svg', kind: 'svg' });
    expect(companyLogo('Anthropic')).toMatchObject({ src: '/logos/anthropic.svg', kind: 'svg' });
    expect(companyLogo('OpenAI')).toMatchObject({ src: '/logos/openai.png' });
    expect(companyLogo('Unknown Startup')).toBeNull();
    expect(companyLogo('')).toBeNull();
  });
});
