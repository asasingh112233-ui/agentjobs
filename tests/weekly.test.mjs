import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { buildWeeklyData, PICK_COUNT, WINDOW_DAYS } from '../scripts/build_weekly.mjs';

const weekly = JSON.parse(readFileSync('data/weekly.json', 'utf-8'));
const picksDoc = JSON.parse(readFileSync('scripts/weekly-picks.json', 'utf-8'));
const jobsDoc = JSON.parse(readFileSync('data/jobs.json', 'utf-8'));
const html = readFileSync('out/weekly.html', 'utf-8');
const homeHtml = readFileSync('out/index.html', 'utf-8');
const sitemap = readFileSync('out/sitemap.xml', 'utf-8');
const v2Css = readFileSync('app/v2.css', 'utf-8');
const doc = new JSDOM(html).window.document;
const homeDoc = new JSDOM(homeHtml).window.document;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function text(el) {
  return String(el?.textContent || '').replace(/\s+/g, ' ').trim();
}
function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return MONTHS[m - 1] + ' ' + d + ', ' + y;
}

describe('/weekly top-10 edition', () => {
  it('regenerates the committed edition exactly from the picks and dataset', () => {
    expect(buildWeeklyData(picksDoc, jobsDoc)).toEqual(weekly);
    expect(weekly.picks).toHaveLength(PICK_COUNT);
    expect(new Set(weekly.picks.map((p) => p.id)).size).toBe(PICK_COUNT);
    expect(new Set(weekly.picks.map((p) => p.company)).size).toBeGreaterThan(1);
    expect(new Date(weekly.edition + 'T00:00:00Z').getUTCDay()).toBe(5);
    expect(weekly.window.days).toBe(WINDOW_DAYS);
    expect(weekly.criteria.rules.length).toBeGreaterThanOrEqual(4);
    expect(weekly.criteria.rules.join(' ')).toMatch(/Open now/);
    expect(weekly.criteria.rules.join(' ')).toMatch(/Fresh/);
    expect(weekly.criteria.rules.join(' ')).toMatch(/High-fit/);
    expect(weekly.criteria.rules.join(' ')).toMatch(/Top 10/);

    const byId = new Map(jobsDoc.jobs.map((job) => [job.id, job]));
    for (const pick of weekly.picks) {
      const job = byId.get(pick.id);
      expect(job, pick.id).toBeTruthy();
      expect(job.status).not.toBe('closed');
      expect(pick.verifiedAt).toBe(job.verifiedAt.slice(0, 10));
      expect(pick.firstSeenAt).toBe(job.firstSeenAt.slice(0, 10));
      expect(pick.verifiedAt <= weekly.edition && pick.verifiedAt >= weekly.window.from).toBe(true);
      expect(pick.firstSeenAt <= weekly.edition && pick.firstSeenAt >= weekly.window.from).toBe(true);
      for (const field of ['title', 'company', 'location', 'workMode', 'seniority', 'salary', 'applyUrl', 'sourceName']) {
        expect(pick[field], pick.id + ' ' + field).toBe(job[field] || '');
      }
    }
  });

  it('refuses picks that are closed, stale, duplicated or outside AI/agent engineering', () => {
    const base = () => ({
      edition: picksDoc.edition,
      picks: weekly.picks.map((pick) => ({ id: pick.id, note: pick.note })),
    });
    expect(() => buildWeeklyData(base(), jobsDoc)).not.toThrow();

    const duplicate = base();
    duplicate.picks[1] = { id: duplicate.picks[0].id };
    expect(() => buildWeeklyData(duplicate, jobsDoc)).toThrow(/duplicate/);

    const stale = base();
    const staleJobs = JSON.parse(JSON.stringify(jobsDoc));
    staleJobs.jobs.find((j) => j.id === stale.picks[0].id).verifiedAt = '2020-01-01';
    expect(() => buildWeeklyData(stale, staleJobs)).toThrow(/outside the 7-day window/);

    const closed = base();
    const closedJobs = JSON.parse(JSON.stringify(jobsDoc));
    closedJobs.jobs.find((j) => j.id === closed.picks[0].id).status = 'closed';
    expect(() => buildWeeklyData(closed, closedJobs)).toThrow(/closed or expired/);

    const badTitle = base();
    const badJobs = JSON.parse(JSON.stringify(jobsDoc));
    badJobs.jobs.find((j) => j.id === badTitle.picks[0].id).title = 'Account Executive, AI Sales';
    expect(() => buildWeeklyData(badTitle, badJobs)).toThrow(/not an AI\/agent engineering IC role/);
  });

  it('renders exactly ten dataset-verified picks with stated criteria and real dates', () => {
    expect(text(doc.querySelector('h1'))).toBe('Top 10 AI agent roles this week');
    const meta = text(doc.querySelector('.weekly-meta'));
    expect(meta).toContain(weekly.weekday + ', ' + weekly.editionLabel);
    expect(meta).toContain('within ' + weekly.window.days + ' days');
    expect(meta).toContain('Dataset updated ' + fmtDate(weekly.dataset.updatedAt));

    expect(text(doc.querySelector('#weekly-criteria-title'))).toBe(weekly.criteria.title);
    const criteria = [...doc.querySelectorAll('.weekly-criteria-list li')].map(text);
    expect(criteria).toEqual(weekly.criteria.rules);
    const windowCopy = text(doc.querySelector('.weekly-window'));
    expect(windowCopy).toContain(fmtDate(weekly.window.from));
    expect(windowCopy).toContain(fmtDate(weekly.window.to));
    expect(windowCopy).toContain(weekly.dataset.openRoles.toLocaleString('en-US'));
    expect(windowCopy).toContain(String(weekly.dataset.companies) + ' companies');

    const cards = [...doc.querySelectorAll('.weekly-picks > .weekly-pick')];
    expect(cards).toHaveLength(PICK_COUNT);
    const byId = new Map(jobsDoc.jobs.map((job) => [job.id, job]));
    cards.forEach((card, index) => {
      const pick = weekly.picks[index];
      const job = byId.get(pick.id);
      expect(card.getAttribute('data-rank')).toBe(String(pick.rank));
      expect(card.getAttribute('data-job-id')).toBe(pick.id);
      expect(text(card.querySelector('.weekly-rank'))).toBe(String(pick.rank).padStart(2, '0'));

      const companyLink = card.querySelector('.weekly-company a');
      expect(text(companyLink)).toBe(job.company);
      expect(companyLink.getAttribute('href')).toBe('/companies/' + pick.companySlug + '/');

      const titleLink = card.querySelector('h3 a');
      expect(text(titleLink)).toBe(job.title);
      expect(titleLink.getAttribute('href')).toBe('/jobs/' + encodeURIComponent(job.id));
      expect(text(card.querySelector('.weekly-note'))).toBe(pick.note);

      const facts = text(card.querySelector('.weekly-facts'));
      expect(facts).toContain(job.location);
      if (job.workMode) expect(facts).toContain(job.workMode);
      if (job.seniority) expect(facts).toContain(job.seniority);
      if (job.salary) expect(facts).toContain(job.salary);

      const times = [...card.querySelectorAll('.weekly-dates time')];
      expect(times.map((t) => t.getAttribute('datetime'))).toEqual([job.verifiedAt, job.firstSeenAt]);
      expect(times.map(text)).toEqual([fmtDate(job.verifiedAt), fmtDate(job.firstSeenAt)]);
      const dates = text(card.querySelector('.weekly-dates'));
      expect(dates).toContain('Verified ' + fmtDate(job.verifiedAt));
      expect(dates).toContain('First seen ' + fmtDate(job.firstSeenAt));

      expect(card.querySelector('.weekly-role-link').getAttribute('href')).toBe('/jobs/' + encodeURIComponent(job.id));
      const posting = [...card.querySelectorAll('.weekly-links a')]
        .find((a) => a.getAttribute('href') === job.applyUrl);
      expect(posting, pick.id + ': apply link').toBeTruthy();
      expect(posting.getAttribute('rel')).toContain('noopener');
      expect(posting.getAttribute('rel')).toContain('noreferrer');
      expect(text(posting)).toContain('Original posting');
      if (job.sourceName) expect(text(posting)).toContain('via ' + job.sourceName);
    });

    const datetimes = [...doc.querySelectorAll('time[datetime]')].map((t) => t.getAttribute('datetime'));
    const allowed = new Set([
      weekly.edition,
      weekly.dataset.updatedAt,
      weekly.window.from,
      weekly.window.to,
      ...weekly.picks.flatMap((p) => [p.verifiedAt, p.firstSeenAt]),
    ]);
    expect(datetimes.length).toBeGreaterThan(0);
    for (const dt of datetimes) {
      expect(dt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(allowed.has(dt), dt).toBe(true);
    }
  });

  it('links from the homepage and sitemap, and stays mobile-first at 390px', () => {
    // The redesigned home carries the weekly hook as the hero's in-page "This
    // Week's Top 10" button (visual parity with the approved preview); /weekly
    // itself stays discoverable through the sitemap and other pages.
    // Audit item 2: the hero "This Week's Top 10" is now a real link to the
    // curated strip (#top10); data-nav-new stays as the "See what's new" sort.
    const homeTop10 = homeDoc.querySelector('a[href="#top10"]');
    expect(homeTop10, 'hero top-10 link to the curated strip').toBeTruthy();
    expect(/Top 10/i.test(homeTop10.textContent)).toBe(true);
    expect(homeDoc.querySelector('[data-nav-new]'), 'see-what-is-new control stays').toBeTruthy();
    expect(sitemap).toContain('<loc>https://agent-jobs.pages.dev/weekly</loc>');

    expect(v2Css).toMatch(/\.weekly-picks\s*\{[^}]*display\s*:\s*grid/);
    expect(v2Css).toMatch(/\.weekly-pick\s*\{[^}]*min-width\s*:\s*0/);
    expect(v2Css).toMatch(/@media\(max-width:420px\)\s*\{[\s\S]*?\.weekly-pick\s*\{/);
    expect(v2Css).toMatch(/\.aj-static \.weekly-links a\s*\{[^}]*min-height\s*:\s*44px/);
  });
});
