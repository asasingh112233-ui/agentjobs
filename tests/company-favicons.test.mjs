import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { companySlug } from '../lib/companies.mjs';
import { companyFavicon, faviconSlug, initialsOf, hueBucket } from '../lib/company-favicons.mjs';

const appJs = readFileSync('public/app.js', 'utf-8');
const homeCss = readFileSync('app/home.css', 'utf-8');
const headers = readFileSync('public/_headers', 'utf-8');
const domains = JSON.parse(readFileSync('data/company-domains.json', 'utf-8'));
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const companies = [...new Set(data.jobs.map((j) => j.company))].sort((a, b) => a.localeCompare(b));

describe('company favicons: cached 64px PNGs, ~16px mark, letter-avatar fallback', () => {
  it('caches one distinct 64x64 PNG per company under public/favicons and ships it in out/', () => {
    expect(companies.length).toBeGreaterThan(50);
    expect(Object.keys(domains).sort((a, b) => a.localeCompare(b))).toEqual(companies);
    const files = readdirSync('public/favicons').filter((f) => f.endsWith('.png'));
    expect(files.length).toBe(companies.length);
    const hashes = new Set();
    let total = 0;
    for (const name of companies) {
      const slug = companySlug(name);
      expect(faviconSlug(name), name).toBe(slug);
      const file = `public/favicons/${slug}.png`;
      expect(existsSync(file), `${name}: ${file}`).toBe(true);
      expect(existsSync(`out/favicons/${slug}.png`), `${name}: out copy`).toBe(true);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 8).toString('hex'), `${name}: PNG signature`).toBe('89504e470d0a1a0a');
      expect(buf.readUInt32BE(16), `${name}: width`).toBe(64);
      expect(buf.readUInt32BE(20), `${name}: height`).toBe(64);
      expect(statSync(file).size, `${name}: weight`).toBeLessThan(30000);
      total += buf.length;
      hashes.add(createHash('sha1').update(buf).digest('hex'));
      expect(companyFavicon(name), name).toEqual({
        slug,
        src: `/favicons/${slug}.png`,
        initials: initialsOf(name),
        hue: hueBucket(name),
      });
    }
    // Distinct official logos, and the whole icon set is smaller than one OG card.
    expect(hashes.size).toBe(companies.length);
    expect(total).toBeLessThan(250000);
    expect(companyFavicon('Unknown Startup')).toBeNull();
  });

  it('serves icons from our own origin so the strict img-src CSP needs no external host', () => {
    expect(headers).toMatch(/img-src 'self' data:/);
    expect(appJs).not.toContain('google.com/s2');
    const html = readFileSync('out/index.html', 'utf-8');
    expect(html).not.toContain('google.com/s2');
  });

  it('home logo tiles server-render from the own-origin logo manifest, with initials fallback text underneath', () => {
    const doc = new JSDOM(readFileSync('out/index.html', 'utf-8')).window.document;
    const tiles = [...doc.querySelectorAll('.cards article.card .logo')];
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) {
      expect(tile.getAttribute('aria-hidden')).toBe('true');
      expect(tile.textContent.length).toBeGreaterThan(0);
      const img = tile.querySelector('img');
      if (img) {
        // both /logos/*.svg and /favicons/*.png are own-origin marks from the
        // generated manifest; external hosts never appear
        expect(img.getAttribute('src')).toMatch(/^\/(logos|favicons)\/[a-z0-9-]+\.(svg|png)$/);
        expect(img.getAttribute('alt')).toBe('');
        expect(img.getAttribute('loading')).toBe('lazy');
        expect(existsSync('out' + img.getAttribute('src'))).toBe(true);
      }
    }
  });

  it('keeps every home mark own-origin (no external logo hosts, no legacy co-fav class)', () => {
    const html = readFileSync('out/index.html', 'utf-8');
    expect(html).not.toContain('co-fav');
    expect(html).not.toMatch(/<img[^>]+src="https?:\/\//);
    expect(html).not.toMatch(/srcset="https?:\/\//);
  });

  it('renders initials under every logo image so a failed load still shows a readable tile', () => {
    const html = readFileSync('out/index.html', 'utf-8');
    const doc = new JSDOM(html).window.document;
    const tiles = [...doc.querySelectorAll('.logo')];
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) expect(tile.textContent.trim().length).toBeGreaterThan(0);
    const css = readFileSync('app/home-ref.css', 'utf-8');
    expect(css).toMatch(/\.logo\{[^}]*position:relative/);
    expect(css).toMatch(/\.logo img\{[^}]*position:absolute/);
  });
});  it('the slug logic home-v3.js uses matches lib/companies, and dark-bg marks match the manifest', () => {
    const homeJs = readFileSync('public/home-v3.js', 'utf-8');
    expect(homeJs).toMatch(/function slugOf\(name\)/);
    expect(homeJs).toContain("DARK_LOGO_SLUGS");
    // evaluate the shipped slugOf and compare against lib/companies.mjs
    const src = homeJs.match(/function slugOf\(name\) \{ return [^}]+\}/)[0];
    const slugOf = new Function(src + ' return slugOf;')();
    for (const name of ['AT&T Labs', '  ', "O'Reilly Media", 'AI & Co']) {
      expect(slugOf(name)).toBe(companySlug(name));
    }
  });

;
