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

describe('homepage save-search flow', () => {
  it('saves the active board filters as a named search, rejects empty/duplicate names, and undoes', async () => {
    const dom = await loadHome();
    const { window } = dom;
    const doc = window.document;

    const saveBtn = doc.querySelector('#save-search-btn');
    expect(saveBtn).toBeTruthy();
    expect(saveBtn.disabled).toBe(true);
    expect(doc.querySelector('#save-search-panel').hidden).toBe(true);

    const q = doc.querySelector('#q');
    q.value = 'engineer';
    q.dispatchEvent(new window.Event('input'));
    expect(saveBtn.disabled).toBe(false);
    expect(window.location.hash).toBe('#/?q=engineer');

    saveBtn.click();
    const panel = doc.querySelector('#save-search-panel');
    const input = doc.querySelector('#save-search-name');
    const error = doc.querySelector('#save-search-error');
    expect(panel.hidden).toBe(false);
    expect(saveBtn.getAttribute('aria-expanded')).toBe('true');
    expect(doc.querySelector('#save-search-preview').textContent).toContain('Search: “engineer”');
    expect(doc.querySelector('#save-search-preview').textContent).toContain('Saved in this browser only');
    expect(doc.activeElement).toBe(input);

    // Empty name is rejected inline, nothing written.
    doc.querySelector('#save-search-confirm').click();
    expect(error.hidden).toBe(false);
    expect(error.textContent).toContain('Give this search a name first');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(window.localStorage.getItem(SEARCHES_KEY)).toBeNull();

    // Valid save stores the filter hash, summary, and timestamp.
    input.value = 'Senior eng';
    doc.querySelector('#save-search-confirm').click();
    const stored = JSON.parse(window.localStorage.getItem(SEARCHES_KEY));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ name: 'Senior eng', hash: '#/?q=engineer' });
    expect(stored[0].summary).toContain('Search: “engineer”');
    expect(Number.isNaN(Date.parse(stored[0].createdAt))).toBe(false);
    expect(panel.hidden).toBe(true);
    expect(saveBtn.getAttribute('aria-expanded')).toBe('false');
    expect(doc.querySelector('.toast-msg').textContent).toBe('Saved search “Senior eng”');

    // Undo from the toast removes the saved search.
    doc.querySelector('.toast-undo').click();
    expect(JSON.parse(window.localStorage.getItem(SEARCHES_KEY))).toEqual([]);

    // Save again, then confirm a duplicate name is rejected.
    saveBtn.click();
    doc.querySelector('#save-search-name').value = 'Senior eng';
    doc.querySelector('#save-search-confirm').click();
    expect(JSON.parse(window.localStorage.getItem(SEARCHES_KEY))).toHaveLength(1);
    saveBtn.click();
    doc.querySelector('#save-search-name').value = '  senior   ENG ';
    doc.querySelector('#save-search-confirm').click();
    expect(doc.querySelector('#save-search-error').hidden).toBe(false);
    expect(doc.querySelector('#save-search-error').textContent).toContain('already have a saved search named');
    expect(JSON.parse(window.localStorage.getItem(SEARCHES_KEY))).toHaveLength(1);

    // Escape closes the panel and returns focus to the trigger.
    input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.hidden).toBe(true);
    expect(doc.activeElement).toBe(saveBtn);

    // Saved-only is part of the URL hash and can be saved too.
    doc.querySelector('#clear').click();
    expect(saveBtn.disabled).toBe(true);
    const savedToggle = doc.querySelector('#saved-toggle');
    expect(savedToggle).toBeTruthy();
    savedToggle.click();
    expect(savedToggle.getAttribute('aria-pressed')).toBe('true');
    expect(window.location.hash).toBe('#/?saved=1');
    expect(saveBtn.disabled).toBe(false);
    saveBtn.click();
    expect(doc.querySelector('#save-search-preview').textContent).toContain('Saved roles only');
    doc.querySelector('#save-search-name').value = 'My shortlist';
    doc.querySelector('#save-search-confirm').click();
    const withSavedOnly = JSON.parse(window.localStorage.getItem(SEARCHES_KEY));
    expect(withSavedOnly.map((s) => [s.name, s.hash])).toEqual([
      ['My shortlist', '#/?saved=1'],
      ['Senior eng', '#/?q=engineer'],
    ]);
    dom.window.close();
  });
});

describe('/saved saved-searches section', () => {
  it('lists saved searches with live counts and one-click Run search links', async () => {
    const dom = await loadSavedDom({ searches: baseSearches() });
    const doc = dom.window.document;
    const items = doc.querySelectorAll('.saved-search-item');
    expect(items).toHaveLength(3);
    expect(doc.querySelector('#saved-searches-count').textContent).toBe('3 saved searches · 6 matching roles now');
    expect(doc.querySelector('#saved-searches-empty').hidden).toBe(true);
    expect(doc.querySelector('#saved-searches-clear').hidden).toBe(false);

    const runs = Array.from(doc.querySelectorAll('.saved-search-run'));
    expect(runs.map((a) => a.getAttribute('href'))).toEqual([
      '/#/?company=Acme&mode=Remote',
      '/#/?q=evals&sen=Senior',
      '/#/?category=evals&sen=Senior',
    ]);
    expect(runs[0].textContent).toBe('Run search');

    const first = items[0];
    expect(first.querySelector('.saved-search-name').textContent).toBe('Company Acme');
    expect(first.querySelector('.saved-search-summary').textContent).toBe('Acme · Remote');
    expect(first.querySelector('.saved-search-matches').textContent.replace(/\s+/g, ' ').trim()).toBe('2 matching roles now');
    expect(items[1].querySelector('.saved-search-matches').textContent.replace(/\s+/g, ' ').trim()).toBe('2 matching roles now');
    expect(items[2].querySelector('.saved-search-matches').textContent.replace(/\s+/g, ' ').trim()).toBe('2 matching roles now');
    dom.window.close();
  });

  it('matches the board semantics for salary, unsal, saved-only, dead, closed, and expired roles', async () => {
    const searches = [
      { id: 'sa', name: 'Salary 100', hash: '#/?sal=100', summary: 'Salary $100k+', createdAt: '2026-12-24T10:00:00Z' },
      { id: 'sb', name: 'Salary 200', hash: '#/?sal=200', summary: 'Salary $200k+', createdAt: '2026-12-24T10:00:00Z' },
      { id: 'se', name: 'Salary 100 no unlisted', hash: '#/?sal=100&unsal=0', summary: 'Salary $100k+ · exclude unlisted', createdAt: '2026-12-24T10:00:00Z' },
      { id: 'sc', name: 'Unsal only', hash: '#/?unsal=0', summary: 'Exclude unlisted', createdAt: '2026-12-24T10:00:00Z' },
      { id: 'sd', name: 'Saved only', hash: '#/?saved=1', summary: 'Saved roles only', createdAt: '2026-12-24T10:00:00Z' },
    ];
    const dom = await loadSavedDom({ searches, savedIds: ['j1', 'j5', 'j6'] });
    const doc = dom.window.document;
    const matches = Array.from(doc.querySelectorAll('.saved-search-matches')).map((el) => el.textContent.replace(/\s+/g, ' ').trim());
    // sal=100: j1 ($180k), j3 ($200k), j7 (€100k≈$110k), plus j2 because the
    // board includes roles without a listed salary by default (unsal != 0).
    // sal=200: j3 at $200k plus unlisted j2 included by default.
    // sal=100&unsal=0: j1, j3, j7 only; unlisted j2 excluded.
    // unsal=0 without a salary tier: the board applies no salary filter, so j1, j2, j3, j7 = 4.
    // saved=1: only live saved job j1 (j5 closed and j6 expired, j4 dead link excluded; j4 link status loaded).
    expect(matches).toEqual([
      '4 matching roles now',
      '2 matching roles now',
      '3 matching roles now',
      '4 matching roles now',
      '1 matching role now',
    ]);
    dom.window.close();
  });

  it('renames, rejects duplicate renames, deletes with undo, and clears all with undo', async () => {
    const dom = await loadSavedDom({ searches: baseSearches() });
    const { window } = dom;
    const doc = window.document;
    const read = () => JSON.parse(window.localStorage.getItem(SEARCHES_KEY));
    const status = () => doc.querySelector('#saved-searches-status');

    // Rename s1.
    doc.querySelector('[data-rename-search="s1"]').click();
    const input = doc.querySelector('[data-rename-input="s1"]');
    expect(input).toBeTruthy();
    expect(doc.activeElement).toBe(input);
    input.value = 'Acme remote';
    doc.querySelector('[data-rename-form="s1"]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    expect(read().map((s) => s.name)).toEqual(['Acme remote', 'Evals senior', 'Evals category']);
    expect(doc.querySelector('[data-search-id="s1"] .saved-search-name').textContent).toBe('Acme remote');
    expect(status().hidden).toBe(false);
    expect(status().textContent).toContain('Renamed “Company Acme” to “Acme remote”.');

    // Duplicate rename rejected and stays in edit mode.
    doc.querySelector('[data-rename-search="s1"]').click();
    const dupInput = doc.querySelector('[data-rename-input="s1"]');
    dupInput.value = 'evals senior';
    doc.querySelector('[data-rename-form="s1"]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    expect(read()[0].name).toBe('Acme remote');
    expect(status().textContent).toContain('already exists');
    expect(dupInput.getAttribute('aria-invalid')).toBe('true');
    doc.querySelector('[data-rename-cancel="s1"]').click();
    expect(doc.querySelector('[data-rename-input="s1"]')).toBeNull();

    // Empty rename rejected.
    doc.querySelector('[data-rename-search="s2"]').click();
    doc.querySelector('[data-rename-input="s2"]').value = '   ';
    doc.querySelector('[data-rename-form="s2"]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    expect(read().map((s) => s.name)).toEqual(['Acme remote', 'Evals senior', 'Evals category']);
    expect(status().textContent).toContain('Enter a name for this saved search');
    doc.querySelector('[data-rename-cancel="s2"]').click();

    // Delete s2 then undo restores order.
    doc.querySelector('[data-delete-search="s2"]').click();
    expect(read().map((s) => s.id)).toEqual(['s1', 's3']);
    expect(status().textContent).toContain('Deleted “Evals senior”.');
    doc.querySelector('[data-undo-search="delete"]').click();
    expect(read().map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(status().textContent).toContain('Restored “Evals senior”.');

    // Clear all then undo restores everything.
    doc.querySelector('#saved-searches-clear').click();
    expect(read()).toEqual([]);
    expect(doc.querySelector('#saved-searches-list').hidden).toBe(true);
    expect(doc.querySelector('#saved-searches-empty').hidden).toBe(false);
    expect(doc.querySelector('#saved-searches-clear').hidden).toBe(true);
    expect(doc.querySelector('#saved-searches-count').textContent).toBe('0 saved searches');
    expect(status().textContent).toContain('Cleared 3 saved searches.');
    doc.querySelector('[data-undo-search="clear"]').click();
    expect(read().map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(doc.querySelectorAll('.saved-search-item')).toHaveLength(3);
    expect(status().textContent).toContain('Restored 3 saved searches.');
    dom.window.close();
  });

  it('shows the empty state when there are no saved searches and escapes stored names', async () => {
    const empty = await loadSavedDom();
    const emptyDoc = empty.window.document;
    expect(emptyDoc.querySelector('#saved-searches-list').hidden).toBe(true);
    expect(emptyDoc.querySelector('#saved-searches-empty').hidden).toBe(false);
    expect(emptyDoc.querySelector('#saved-searches-empty').textContent).toContain('No saved searches yet');
    expect(emptyDoc.querySelector('#saved-searches-empty').querySelector('a').getAttribute('href')).toBe('/');
    expect(emptyDoc.querySelector('#saved-searches-clear').hidden).toBe(true);
    expect(emptyDoc.querySelector('#saved-searches-count').textContent).toBe('0 saved searches');
    empty.window.close();

    const evil = await loadSavedDom({
      searches: [{ id: 'e1', name: 'Bold <img src=x onerror=alert(1)>', hash: '#/?q=%3Cscript%3E', summary: '<script>x</script>', createdAt: '2026-12-24T10:00:00Z' }],
    });
    const evilDoc = evil.window.document;
    expect(evilDoc.querySelector('#saved-searches-list img')).toBeNull();
    expect(evilDoc.querySelector('#saved-searches-list script')).toBeNull();
    expect(evilDoc.querySelector('.saved-search-name').textContent).toBe('Bold <img src=x onerror=alert(1)>');
    expect(evilDoc.querySelector('.saved-search-summary').textContent).toBe('<script>x</script>');
    expect(evilDoc.querySelector('.saved-search-run').getAttribute('href')).toBe('/#/?q=%3Cscript%3E');
    evil.window.close();
  });

  it('syncs saved searches across tabs via the storage event', async () => {
    const dom = await loadSavedDom({ searches: [baseSearches()[0]] });
    const { window } = dom;
    const doc = window.document;
    expect(doc.querySelectorAll('.saved-search-item')).toHaveLength(1);
    window.localStorage.setItem(SEARCHES_KEY, JSON.stringify([baseSearches()[0], baseSearches()[1]]));
    window.dispatchEvent(new window.StorageEvent('storage', { key: SEARCHES_KEY, newValue: window.localStorage.getItem(SEARCHES_KEY) }));
    expect(doc.querySelectorAll('.saved-search-item')).toHaveLength(2);
    dom.window.close();
  });
});

describe('saved searches markup and mobile styling', () => {
  it('ships semantic markup on the homepage panel and /saved section', () => {
    expect(homeHtml).toContain('id="save-search-btn"');
    expect(homeHtml).toContain('aria-controls="save-search-panel"');
    expect(homeHtml).toContain('id="save-search-panel" hidden');
    expect(homeHtml).toContain('aria-describedby="save-search-preview save-search-error"');
    expect(homeHtml).toContain('role="alert"');
    expect(savedHtml).toContain('id="saved-searches"');
    expect(savedHtml).toContain('aria-labelledby="saved-searches-title"');
    expect(savedHtml).toContain('id="saved-searches-list"');
    expect(savedHtml).toContain('id="saved-searches-status"');
    expect(savedHtml.indexOf('id="saved-searches"')).toBeLessThan(savedHtml.indexOf('id="saved-tracker"'));
  });

  it('keeps 390px layouts usable with wrapping action rows and 44px targets', () => {
    expect(homeCss).toMatch(/\.save-search-panel\s*\{/);
    expect(homeCss).toContain('.save-search-panel-actions');
    expect(homeCss).toMatch(/@media \(max-width: 540px\) \{[\s\S]*?\.filter-footer-actions \{ width: 100%; \}/);
    expect(v2Css).toMatch(/\.saved-searches\s*\{/);
    expect(v2Css).toMatch(/\.saved-search-actions\s*\{[^}]*flex-wrap: wrap/);
    expect(v2Css).toMatch(/@media \(max-width: 480px\) \{[\s\S]*?\.saved-search-actions \.btn-inline \{ flex: 1 1 auto; \}/);
    expect(v2Css).toMatch(/\.aj-static \.saved-search-actions \.btn-inline \{[^}]*min-height: 44px/);
    expect(v2Css).toContain('overflow-wrap: anywhere');
    expect(v2Css).toMatch(/\.saved-search-rename-input \{[^}]*min-height: 44px/);
  });
});
