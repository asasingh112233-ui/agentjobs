import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { topRegions } from '../lib/regions.mjs';
import { TOPIC_CATALOG } from '../lib/topic-catalog.mjs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const sitemap = readFileSync('out/sitemap.xml', 'utf-8');

describe('build smoke: everything the site promises exists on disk', () => {
  it('sitemap lists every job URL plus the static pages', () => {
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const live = data.jobs.filter((j) => j.status !== 'closed');
    // static set: 13 question pages + /jobs/ family (3) + /mcp, /privacy, /companies index, company slugs, /how-we-verify/, /regions index, region slugs, /saved, /guides/ + 3 guides, + rest of static pages.
    // Assert the real contract instead of a magic number: every live job, every company slug, and the static pages we ship.
    const companies = [...new Set(live.map((j) => j.company.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')))];
    const regions = topRegions(live);
    for (const c of companies) expect(urls, c).toContain(`https://agent-jobs.pages.dev/companies/${c}/`);
    for (const r of regions) expect(urls, r.slug).toContain(`https://agent-jobs.pages.dev/regions/${r.slug}/`);
    expect(urls, 'companies index').toContain('https://agent-jobs.pages.dev/companies/');
    expect(urls, 'regions index').toContain('https://agent-jobs.pages.dev/regions/');
    expect(urls, 'saved').toContain('https://agent-jobs.pages.dev/saved');
    expect(urls, 'weekly').toContain('https://agent-jobs.pages.dev/weekly');
    expect(urls, 'api').toContain('https://agent-jobs.pages.dev/api');
    expect(urls, 'how-we-verify').toContain('https://agent-jobs.pages.dev/how-we-verify/');
    expect(urls, 'guides index').toContain('https://agent-jobs.pages.dev/guides/');
    for (const slug of [
      'break-into-ai-agent-engineering-without-cs-degree',
      'portfolio-that-gets-replies',
      'what-fde-interviews-test',
      'remote-ai-agent-jobs-that-hire-from-india',
    ]) {
      expect(urls, slug).toContain(`https://agent-jobs.pages.dev/guides/${slug}/`);
    }
    // + /post (audit item 1) and one ledger pagination page per extra 100
    // roles (audit item 6).
    expect(urls.length).toBe(live.length + 25 + companies.length + 2 + 2 + regions.length + TOPIC_CATALOG.length + (Math.ceil(live.length / 100) - 1));
    for (const job of live) {
      expect(urls, job.id).toContain(`https://agent-jobs.pages.dev/jobs/${job.id}`);
    }
    for (const page of ['/jobs/', '/jobs/remote/', '/jobs/evals/', '/jobs/rag/', '/jobs/200k/', '/jobs/san-francisco/', '/walkin/', '/api', '/mcp', '/privacy', '/post', '/jobs/page/2', '/jobs/page/23']) {
      expect(urls, page).toContain(`https://agent-jobs.pages.dev${page}`);
    }
    expect(urls.some((u) => u.endsWith('/404.html'))).toBe(false);
  });

  it('every sitemap URL resolves to a real file in out/', () => {
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const url of urls) {
      const path = url.replace('https://agent-jobs.pages.dev/', '');
      const file = (path === '' || path.endsWith('/')) ? path + 'index.html' : path + '.html';
      expect(existsSync(`out/${file}`), url).toBe(true);
    }
  });

  it('redirects: renames first, inside the 2,100-rule cap, newest job rules kept', () => {
    // Cloudflare Pages caps _redirects at 2,100 rules total (2,000 static +
    // 100 dynamic). With 2,600+ job pages, full .html coverage is impossible,
    // so postbuild spends the budget on the newest roles first and keeps the
    // small fixed rules (renames, privacy/terms, groups) whole.
    const redirects = readFileSync('out/_redirects', 'utf-8').trimEnd().split('\n');
    expect(redirects.length).toBeLessThanOrEqual(2100);
    for (const line of redirects) expect(line).toMatch(/^\/\S+ \/\S+  308$/);
    expect(redirects).toContain('/privacy.html /privacy  308');
    // Job rules run newest-verifiedAt first (id ascending tiebreak), so the
    // cap cut is deterministic.
    const verifiedAtById = new Map(data.jobs.map((j) => [j.id, j.verifiedAt ?? '']));
    const jobRules = redirects.filter((l) => l.startsWith('/jobs/'));
    for (let i = 1; i < jobRules.length; i++) {
      const va = verifiedAtById.get(jobRules[i].split(' ')[0].slice(6, -5)) ?? '';
      const vb = verifiedAtById.get(jobRules[i - 1].split(' ')[0].slice(6, -5)) ?? '';
      expect(vb.localeCompare(va) >= 0, jobRules[i]).toBe(true);
    }
  });

  it('the runtime assets the pages reference are all shipped', () => {
    for (const asset of ['app.js', 'data/jobs.json', 'llms.txt', 'robots.txt', '_headers', '_redirects']) {
      expect(existsSync(`out/${asset}`), asset).toBe(true);
    }
  });

  it('app.js ships without inline credentials or keys', () => {
    const src = readFileSync('public/app.js', 'utf-8');
    expect(src).not.toMatch(/posthogKey:\s*"[^"]/);
    expect(src).not.toMatch(/sentryDsn:\s*"https?:/);
  });

  it('no third-party analytics script ships in the export', () => {
    for (const f of ['index.html', 'telegram.html']) {
      const html = readFileSync(`out/${f}`, 'utf-8');
      expect(html, f).not.toContain('us.i.posthog.com/array.js');
      expect(html, f).not.toContain('browser.sentry-cdn.com');
    }
  });
});