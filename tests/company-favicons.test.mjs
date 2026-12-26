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

  it('server-renders the 16px icon (64px source for 2x) beside company names on fresh cards and ledger rows', () => {
    const doc = new JSDOM(readFileSync('out/index.html', 'utf-8')).window.document;
    const fresh = [...doc.querySelectorAll('a.fresh-card')];
    expect(fresh.length).toBeGreaterThan(0);
    for (const card of fresh) {
      const fav = card.querySelector('.fresh-co .co-fav');
      expect(fav, 'fresh card favicon').toBeTruthy();
      const img = fav.querySelector('img.co-fav-img');
      expect(img.getAttribute('src')).toMatch(/^\/favicons\/[a-z0-9-]+\.png$/);
      expect(img.getAttribute('width')).toBe('16');
      expect(img.getAttribute('height')).toBe('16');
      expect(img.getAttribute('alt')).toBe('');
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('decoding')).toBe('async');
      expect(existsSync('out' + img.getAttribute('src'))).toBe(true);
      expect(fav.querySelector('.co-tile.co-tile-sm')?.textContent.length).toBeGreaterThan(0);
      expect(card.querySelector('.fresh-co-text')?.textContent).toContain('·');
    }
    const rows = [...doc.querySelectorAll('#list article.ledger-row')];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const line = row.querySelector('.ledger-company-line');
      const fav = line.querySelector('.co-fav');
      const name = line.querySelector('.co-name');
      expect(fav, 'ledger row favicon').toBeTruthy();
      expect(fav.compareDocumentPosition(name) & doc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING, 'favicon before company name').toBeTruthy();
      const img = fav.querySelector('img.co-fav-img');
      const slug = companySlug(name.textContent);
      expect(img.getAttribute('src')).toBe(`/favicons/${slug}.png`);
      expect(img.getAttribute('width')).toBe('16');
      expect(img.getAttribute('height')).toBe('16');
      expect(fav.querySelector('.co-tile.co-tile-sm')?.textContent).toBe(initialsOf(name.textContent));
    }
  });

  it('gives the small mark 16px display sizing, 2x-ready source and a CSS fallback state', () => {
    expect(homeCss).toMatch(/\.co-fav\s*\{[^}]*width:\s*16px[^}]*height:\s*16px/);
    expect(homeCss).toMatch(/\.co-fav-img\s*\{[^}]*width:\s*16px[^}]*height:\s*16px/);
    expect(homeCss).toMatch(/\.co-fav\.is-fallback\s+\.co-fav-img\s*\{[^}]*display:\s*none/);
    expect(homeCss).toMatch(/\.co-fav\.is-fallback\s+\.co-tile\.co-tile-sm\s*\{[^}]*display:\s*inline-grid/);
    expect(homeCss).toMatch(/\.fresh-co\s*\{[^}]*display:\s*flex/);
  });

  it('client-rendered featured and ledger cards carry the favicon and the slug logic matches lib/companies', () => {
    const html = readFileSync('out/index.html', 'utf-8');
    const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/#/?view=all', runScripts: 'outside-only' });
    const { window } = dom;
    const domData = { ...data, jobs: [{ ...data.jobs[0], featured: true }, ...data.jobs.slice(1, 12)] };
    window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.requestAnimationFrame = (cb) => { cb(); return 1; };
    window.cancelAnimationFrame = () => {};
    window.eval(appJs);
    window.applyData(domData);

    for (const name of companies) {
      expect(window.companyFaviconSlug(name), name).toBe(companySlug(name));
    }
    expect(window.companyFaviconSlug('AT&T Labs')).toBe(companySlug('AT&T Labs'));
    expect(window.companyFaviconSlug('  ')).toBe('');

    const doc = window.document;
    const featured = doc.querySelector('#featured-list article.featured-card');
    expect(featured).toBeTruthy();
    const fLine = featured.querySelector('.ledger-company-line');
    expect(fLine.querySelector('.co-fav')?.compareDocumentPosition(fLine.querySelector('.co-filter-btn')) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fLine.querySelector('img.co-fav-img')?.getAttribute('src')).toMatch(/^\/favicons\/[a-z0-9-]+\.png$/);
    const row = doc.querySelector('#list article.ledger-row');
    expect(row).toBeTruthy();
    expect(row.querySelector('.ledger-company-line .co-fav img.co-fav-img')?.getAttribute('width')).toBe('16');
    expect(row.querySelector('.co-fav .co-tile.co-tile-sm')).toBeTruthy();
  });

  it('swaps the icon for the letter-avatar fallback when an image fails to load', () => {
    const html = readFileSync('out/index.html', 'utf-8');
    const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/#/?view=all', runScripts: 'outside-only' });
    const { window } = dom;
    const doc = window.document;
    // Mark the above-the-fold SSR icon as a failed load (as a real browser would
    // report it: complete but naturalWidth 0) before app.js runs.
    const ssrImg = doc.querySelector('a.fresh-card .co-fav-img');
    Object.defineProperty(ssrImg, 'complete', { configurable: true, value: true });
    Object.defineProperty(ssrImg, 'naturalWidth', { configurable: true, value: 0 });
    window.fetch = async () => ({ ok: true, status: 200, json: async () => data });
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.eval(appJs);

    // SSR icons that were already broken before app.js ran are swept at boot.
    const ssrFav = doc.querySelector('a.fresh-card .co-fav');
    expect(ssrFav.classList.contains('is-fallback')).toBe(true);
    // Still-loading / healthy icons are left alone by the sweep.
    const healthyFav = doc.querySelectorAll('a.fresh-card .co-fav')[1];
    expect(healthyFav.classList.contains('is-fallback')).toBe(false);

    // Icons rendered later fall back through the capture-phase error listener
    // (error events do not bubble; CSP forbids inline onerror handlers).
    window.applyData({ ...data, jobs: data.jobs.slice(0, 8) });
    const fav = doc.querySelector('#list article.ledger-row .co-fav');
    const img = fav.querySelector('img.co-fav-img');
    fav.classList.remove('is-fallback');
    img.dispatchEvent(new window.Event('error'));
    expect(fav.classList.contains('is-fallback')).toBe(true);
    expect(fav.querySelector('.co-tile.co-tile-sm').textContent.length).toBeGreaterThan(0);
    expect(readFileSync('public/_headers', 'utf-8')).not.toMatch(/script-src[^;\n]*unsafe-inline/);
  });
});
