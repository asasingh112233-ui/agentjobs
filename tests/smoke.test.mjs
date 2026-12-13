import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const sitemap = readFileSync('out/sitemap.xml', 'utf-8');

describe('build smoke: everything the site promises exists on disk', () => {
  it('sitemap lists every job URL plus the static pages', () => {
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const job of data.jobs) {
      expect(urls, job.id).toContain(`https://agent-jobs.pages.dev/jobs/${job.id}`);
    }
  });

  it('every sitemap URL resolves to a real file in out/', () => {
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const url of urls) {
      const path = url.replace('https://agent-jobs.pages.dev/', '');
      const file = (path === '' ) ? 'index.html' : (path.endsWith('/') ? path.replace(/\/$/, '') + '.html' : (path.endsWith('.html') ? path : path + '.html'));
      expect(existsSync(`out/${file}`), url).toBe(true);
    }
  });


  it('the runtime assets the pages reference are all shipped', () => {
    for (const asset of ['app.js', 'data/jobs.json', 'llms.txt', 'robots.txt', '_headers', '_routes.json']) {
      expect(existsSync(`out/${asset}`), asset).toBe(true);
    }
  });

  it('app.js ships without inline credentials or keys', () => {
    const src = readFileSync('public/app.js', 'utf-8');
    expect(src).not.toMatch(/posthogKey:\s*"[^"]/);
    expect(src).not.toMatch(/sentryDsn:\s*"https?:/);
  });

});
