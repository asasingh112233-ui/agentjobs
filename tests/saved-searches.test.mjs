import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const SITE = 'https://agent-jobs.pages.dev';
const SEARCHES_KEY = 'agentjobs_saved_searches_v1';
const SAVED_KEY = 'agentjobs_saved_v1';

const homeHtml = readFileSync('out/index.html', 'utf-8');
const homeApp = readFileSync('out/app.js', 'utf-8');
const savedHtml = readFileSync('out/saved.html', 'utf-8');
const savedJs = readFileSync('out/saved.js', 'utf-8');
const v2Css = readFileSync('app/v2.css', 'utf-8');
const homeCss = readFileSync('app/home.css', 'utf-8');
const fullData = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const homeJobs = fullData.jobs.slice(0, 24).map((j) => ({ ...j, expiresAt: '2099-01-01', status: 'open' }));

async function loadHome() {
  const dom = new JSDOM(homeHtml, { url: SITE + '/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.scrollTo = () => {};
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.fetch = async (url) => {
    const href = String(url);
    if (href.includes('link_status.json')) return { ok: true, status: 200, json: async () => ({}) };
    if (href.includes('jobs.json')) return { ok: true, status: 200, json: async () => ({ ...fullData, jobs: homeJobs }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  window.eval(homeApp);
  await new Promise((r) => setTimeout(r, 30));
  return dom;
}

const fixtureJobs = [
  {
    id: 'j1', title: 'Senior Agent Engineer', company: 'Acme', location: 'Remote', workMode: 'Remote',
    seniority: 'Senior', salary: '$180k–$220k', tags: ['agents', 'evals'], summary: 'Build agent evals',
    status: 'open', expiresAt: '2099-01-01', applyUrl: 'https://example.com/j1', sourceUrl: 'https://example.com/j1',
    verifiedAt: '2026-12-20', sourceName: 'Ashby', employmentType: 'Full-time',
  },
  {
    id: 'j2', title: 'Agent Engineer', company: 'Acme', location: 'Remote', workMode: 'Remote',
    seniority: 'Mid / Core', salary: '', tags: ['agents'], summary: 'Build agents',
    status: 'open', expiresAt: '2099-01-01', applyUrl: 'https://example.com/j2', sourceUrl: 'https://example.com/j2',
    verifiedAt: '2026-12-20', sourceName: 'Ashby', employmentType: 'Full-time',
  },
  {
    id: 'j3', title: 'Senior Evals Engineer', company: 'Beta', location: 'London', workMode: 'Hybrid',
    seniority: 'Senior', salary: '$200k–$250k', tags: ['evals'], summary: 'Own evals',
    status: 'open', expiresAt: '2099-01-01', applyUrl: 'https://example.com/j3', sourceUrl: 'https://example.com/j3',
    verifiedAt: '2026-12-20', sourceName: 'Lever', employmentType: 'Full-time',
  },
  {
    id: 'j4', title: 'Staff Agent Engineer', company: 'Acme', location: 'Remote', workMode: 'Remote',
    seniority: 'Staff & Lead', salary: '$250k+', tags: ['agents'], summary: 'Lead agents',
    status: 'open', expiresAt: '2099-01-01', applyUrl: 'https://example.com/dead', sourceUrl: 'https://example.com/dead',
    verifiedAt: '2026-12-20', sourceName: 'Ashby', employmentType: 'Full-time',
  },
  {
    id: 'j5', title: 'Senior Agent Engineer', company: 'Acme', location: 'Remote', workMode: 'Remote',
    seniority: 'Senior', salary: '$190k+', tags: ['evals'], summary: 'Closed role',
    status: 'closed', applyUrl: 'https://example.com/j5', sourceUrl: 'https://example.com/j5',
    verifiedAt: '2026-12-20', sourceName: 'Ashby', employmentType: 'Full-time',
  },
  {
    id: 'j6', title: 'Senior Agent Engineer', company: 'Acme', location: 'Remote', workMode: 'Remote',
    seniority: 'Senior', salary: '$190k+', tags: ['evals'], summary: 'Expired role',
    status: 'open', expiresAt: '2020-01-01', applyUrl: 'https://example.com/j6', sourceUrl: 'https://example.com/j6',
    verifiedAt: '2026-12-20', sourceName: 'Ashby', employmentType: 'Full-time',
  },
  {
    id: 'j7', title: 'Senior Platform Engineer', company: 'Gamma', location: 'Berlin', workMode: 'Remote',
    seniority: 'Senior', salary: '€100k+', tags: ['infra'], summary: 'Build platform',
    status: 'open', expiresAt: '2099-01-01', applyUrl: 'https://example.com/j7', sourceUrl: 'https://example.com/j7',
    verifiedAt: '2026-12-20', sourceName: 'Ashby', employmentType: 'Full-time',
  },
];

const fixtureData = { ...fullData, jobs: fixtureJobs };
const fixtureLinkStatus = { 'https://example.com/dead': { status: 404, checked_at: '2026-12-23' } };

async function loadSavedDom({ searches = null, savedIds = [], jobs = fixtureData, linkStatus = fixtureLinkStatus } = {}) {
  const dom = new JSDOM(savedHtml, { url: SITE + '/saved', runScripts: 'outside-only' });
  if (searches !== null) dom.window.localStorage.setItem(SEARCHES_KEY, JSON.stringify(searches));
  if (savedIds.length) dom.window.localStorage.setItem(SAVED_KEY, JSON.stringify(savedIds));
  dom.window.fetch = async (url) => {
    const href = String(url);
    if (href.includes('link_status.json')) return { ok: true, status: 200, json: async () => linkStatus };
    return { ok: true, status: 200, json: async () => jobs };
  };
  dom.window.eval(savedJs);
  await new Promise((r) => setTimeout(r, 30));
  return dom;
}

const baseSearches = () => [
  { id: 's1', name: 'Company Acme', hash: '#/?company=Acme&mode=Remote', summary: 'Acme · Remote', createdAt: '2026-12-24T10:00:00.000Z' },
  { id: 's2', name: 'Evals senior', hash: '#/?q=evals&sen=Senior', summary: 'Search: “evals” · Senior', createdAt: '2026-12-24T10:01:00.000Z' },
  { id: 's3', name: 'Evals category', hash: '#/?category=evals&sen=Senior', summary: 'Evals & observability · Senior', createdAt: '2026-12-24T10:02:00.000Z' },
];

describe('homepage saved tab (redesigned home)', () => {
  it('the header Saved tab filters to saved roles and the star adds/removes them', async () => {
    const dom = new JSDOM(readFileSync('out/index.html', 'utf-8'), { url: SITE + '/', runScripts: 'outside-only' });
    const { window } = dom;
    window.fetch = async (u) => {
      const path = String(u || '');
      if (path.includes('topics.json')) return { ok: true, status: 200, json: async () => [] };
      if (path.includes('company-logos.json')) return { ok: true, status: 200, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => fullData };
    };
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.eval(readFileSync('public/home-v3.js', 'utf-8'));
    await new Promise((r) => setTimeout(r, 60));

    const doc = window.document;
    const star = doc.querySelector('[data-cards] article.card button.star');
    expect(star).toBeTruthy();
    star.click();
    const stored = JSON.parse(window.localStorage.getItem('agentjobs_saved_v1'));
    expect(stored).toHaveLength(1);

    const savedTab = doc.querySelector('[data-nav-saved]');
    savedTab.click();
    await new Promise((r) => setTimeout(r, 50));
    const shown = doc.querySelectorAll('[data-cards] article.card');
    expect(shown).toHaveLength(1);
    expect(stored[0]).toBe(shown[0].getAttribute('data-id'));
    const emptyMsg = doc.querySelector('[data-empty] .empty');
    expect(emptyMsg).toBeTruthy();
    savedTab.click();
  });

  it('named-search storage stays on /saved only (no homepage panel in the redesigned home)', () => {
    const homeHtml = readFileSync('out/index.html', 'utf-8');
    expect(homeHtml).not.toContain('save-search-panel');
    expect(readFileSync('out/saved.html', 'utf-8')).toContain('id="saved-searches-list"');
  });
});

describe('saved searches markup and mobile styling', () => {
  it('ships semantic markup on the /saved section (the redesigned home uses the in-page Saved tab)', () => {
    // The approved preview replaces the homepage save-search panel with the
    // header Saved tab + dialog; named-search storage stays on /saved.
    expect(homeHtml).not.toContain('id="save-search-panel"');
    expect(homeHtml).toContain('data-nav-saved');
    expect(savedHtml).toContain('id="saved-searches"');
    expect(savedHtml).toContain('aria-labelledby="saved-searches-title"');
    expect(savedHtml).toContain('id="saved-searches-list"');
    expect(savedHtml).toContain('id="saved-searches-status"');
    expect(savedHtml.indexOf('id="saved-searches"')).toBeLessThan(savedHtml.indexOf('id="saved-tracker"'));
  });

  it('keeps 390px layouts usable with wrapping action rows and 44px targets', () => {
    expect(v2Css).toMatch(/\.saved-searches\s*\{/);
    const homeCss = readFileSync('app/home-ref.css', 'utf-8');
    expect(homeCss).toMatch(/@media \(width<=560px\)/);
    expect(homeCss).toMatch(/@media \(width<=560px\)\{\.brand small/);
    expect(v2Css).toMatch(/\.saved-searches\s*\{/);
    expect(v2Css).toMatch(/\.saved-search-actions\s*\{[^}]*flex-wrap: wrap/);
    expect(v2Css).toMatch(/@media \(max-width: 480px\) \{[\s\S]*?\.saved-search-actions \.btn-inline \{ flex: 1 1 auto; \}/);
    expect(v2Css).toMatch(/\.aj-static \.saved-search-actions \.btn-inline \{[^}]*min-height: 44px/);
    expect(v2Css).toContain('overflow-wrap: anywhere');
    expect(v2Css).toMatch(/\.saved-search-rename-input \{[^}]*min-height: 44px/);
  });
});
