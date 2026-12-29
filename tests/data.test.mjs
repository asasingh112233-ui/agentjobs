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
    const m = data.sourceSummary.match(
      /(\d+) listed open roles across (\d+) companies: (\d+) hand-verified AI agent engineering roles plus open roles ingested live from company ATS boards \(Greenhouse (\d+), Ashby (\d+), Lever (\d+), SmartRecruiters (\d+)\)(?:; (\d+) of (\d+) apply links returned HTTP 200 at last check \((\d{4}-\d{2}-\d{2})\)\.)?(?: and re-checked (\d{4}-\d{2}-\d{2})\.)?/,
    );
    expect(m, 'canonical wording').toBeTruthy();
    // Keep in sync with scripts/source_summary.py (same seed cutoff, same counts).
    const seedLast = '2026-12-10';
    const ats = (name) => jobs.filter((j) => j.sourceName === name && (j.firstSeenAt || j.verifiedAt).slice(0, 10) > seedLast).length;
    expect(Number(m[1])).toBe(jobs.length);
    expect(Number(m[2])).toBe(new Set(jobs.map((j) => j.company)).size);
    expect(Number(m[3]), 'hand-verified count').toBe(jobs.filter((j) => (j.firstSeenAt || j.verifiedAt).slice(0, 10) <= seedLast).length);
    expect(Number(m[4]), 'Greenhouse ingested').toBe(ats('Greenhouse'));
    expect(Number(m[5]), 'Ashby ingested').toBe(ats('Ashby'));
    expect(Number(m[6]), 'Lever ingested').toBe(ats('Lever'));
    expect(Number(m[7]), 'SmartRecruiters ingested').toBe(ats('SmartRecruiters'));
    if (m[8]) {
      const ls = JSON.parse((() => { try { return readFileSync('out/data/link_status.json', 'utf-8'); } catch { return readFileSync('data/link_status.json', 'utf-8'); } })());
      const okCount = jobs.filter((j) => { const e = ls[j.applyUrl]; return e && typeof e.status === 'number' && e.status >= 200 && e.status < 300 && e.status !== 202; }).length;
      expect(Number(m[8]), 'HTTP 200 apply-link count').toBe(okCount);
      expect(Number(m[9]), 'apply-link total').toBe(jobs.filter((j) => j.applyUrl).length);
      expect(m[10], 'last check date').toBe(Object.values(ls).map((e) => String(e.checkedAt || '').slice(0, 10)).sort().pop());
    } else {
      expect(m[11], 're-checked date').toBe([...new Set(jobs.map((j) => j.verifiedAt.slice(0, 10)))].sort().pop());
    }
  });

  it('paints homepage stat chips from the data, not from hand', () => {
    const live = jobs.filter((j) => {
      const dates = [j.expiresAt, j.closedAt].filter(Boolean);
      return !dates.some((d) => d.slice(0, 10) < new Date().toISOString().slice(0, 10));
    });
    const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const seg = home.slice(home.indexOf('stat-line'), home.indexOf('live mono'));
    expect(seg, 'headline count').toContain(fmt(live.length));
    expect(seg, 'company count').toContain(String(new Set(live.map((j) => j.company)).size));
    expect(seg, 'provenance').toContain('counted from the hiring pages');
    expect(home).toContain(fmt(live.length));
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
