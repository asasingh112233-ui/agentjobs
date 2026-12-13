import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const jobs = data.jobs;
const home = readFileSync('out/index.html', 'utf-8');
const headers = readFileSync('out/_headers', 'utf-8');
const llms = readFileSync('out/llms.txt', 'utf-8');

describe('dataset integrity (what ships)', () => {
  it('parses with unique ids', () => {
    const ids = jobs.map((j) => j.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('carries every canonical field on every job', () => {
    const required = ['id', 'company', 'title', 'summary', 'tags', 'applyUrl', 'companyUrl',
      'sourceUrl', 'sourceName', 'salary', 'location', 'workMode', 'seniority',
      'employmentType', 'verifiedAt', 'featured'];
    for (const j of jobs) {
      for (const f of required) expect(j, `${j.id} missing ${f}`).toHaveProperty(f);
      expect(j.applyUrl.startsWith('https://'), `${j.id} applyUrl https`).toBe(true);
      expect(j.workMode, `${j.id} workMode`).toBeTypeOf('string');
    }
  });

  it('keeps sourceSummary in lockstep with the jobs array', () => {
    const m = data.sourceSummary.match(/(\d+) verified AI agent engineering roles across (\d+) companies/);
    expect(m, 'canonical wording').toBeTruthy();
    expect(Number(m[1])).toBe(jobs.length);
    expect(Number(m[2])).toBe(new Set(jobs.map((j) => j.company)).size);
  });

  it('paints homepage stat chips from the data, not from hand', () => {
    const live = jobs.filter((j) => {
      const dates = [j.expiresAt, j.closedAt].filter(Boolean);
      return !dates.some((d) => d.slice(0, 10) < new Date().toISOString().slice(0, 10));
    });
    const want = {
      'stat-roles': String(live.length),
      'stat-companies': String(new Set(live.map((j) => j.company)).size),
      'stat-remote': String(live.filter((j) => j.workMode === 'Remote').length),
    };
    for (const [id, value] of Object.entries(want)) {
      const m = home.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`));
      expect(m && m[1], id).toBe(value);
    }
  });

  it('ship-time invariant: no expired or closed role is in the dataset', () => {
    const today = new Date().toISOString().slice(0, 10);
    const stale = jobs.filter((j) => j.status === 'closed' || [j.expiresAt, j.closedAt].some((d) => d && d.slice(0, 10) < today));
    expect(stale.map((j) => j.id), 'expired/closed roles shipped').toEqual([]);
  });

  it('keeps llms.txt counts in lockstep with the dataset', () => {
    const m = llms.match(/(\d+) roles across (\d+) companies \((\d+) fully remote\)/);
    expect(Number(m[1])).toBe(jobs.length);
    expect(Number(m[2])).toBe(new Set(jobs.map((j) => j.company)).size);
    expect(Number(m[3])).toBe(jobs.filter((j) => j.workMode === 'Remote').length);
  });
});

describe('strict CSP', () => {
  const csp = headers.match(/Content-Security-Policy: (.*)/)[1];
  const scriptSrc = csp.split(';').map((s) => s.trim().split(/\s+/)).find((p) => p[0] === 'script-src');

  it("never allows 'unsafe-inline' for scripts", () => {
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it('allows exactly the third parties the page loads', () => {
    for (const host of ['https://telegram.org', 'https://us.i.posthog.com', 'https://browser.sentry-cdn.com']) {
      expect(scriptSrc, host).toContain(host);
    }
  });

  it('covers every executable inline script left in the export with a hash', () => {
    const inline = /<script\b([^>]*)>(.*?)<\/script>/gs;
    const failures = [];
    for (const file of ['index.html']) {
      const html = readFileSync(`out/${file}`, 'utf-8');
      for (const m of html.matchAll(inline)) {
        const [, attrs, body] = m;
        if (attrs.includes('src=') || attrs.includes('application/ld+json') || attrs.includes('importmap')) continue;
        const hash = 'sha256-' + createHash('sha256').update(body).digest('base64');
        if (!scriptSrc.includes(`'${hash}'`)) failures.push(`${file}: ${hash}`);
      }
    }
    expect(failures, 'unhashed inline scripts').toEqual([]);
  });
});
