import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const api = require('../public/recently-viewed.js');

const SITE = 'https://agent-jobs.pages.dev';
const RECENT_KEY = 'agentjobs_recently_viewed_v1';
const DAY_MS = 86400000;
const HOUR_MS = 3600000;
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const savedHtml = readFileSync('out/saved.html', 'utf-8');
const recentJs = readFileSync('out/recently-viewed.js', 'utf-8');
const viewedJs = readFileSync('out/viewed.js', 'utf-8');
const savedJs = readFileSync('out/saved.js', 'utf-8');
const v2Css = readFileSync('app/v2.css', 'utf-8');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

describe('recently-viewed storage API', () => {
  const T0 = Date.parse('2026-12-24T12:00:00.000Z');

  it('records newest-first, refreshes revisits, trims text, and caps the list', () => {
    const storage = memoryStorage();
    api.recordView(storage, { id: 'a', title: '  Senior   Agent\nEngineer ', company: ' Acme ' }, T0 - 60000);
    let list = api.read(storage, T0);
    expect(list).toEqual([{ id: 'a', title: 'Senior Agent Engineer', company: 'Acme', viewedAt: new Date(T0 - 60000).toISOString() }]);

    api.recordView(storage, { id: 'b', title: 'Agent Platform Engineer', company: 'Beta' }, T0);
    list = api.read(storage, T0);
    expect(list.map((e) => e.id)).toEqual(['b', 'a']);

    // Revisiting a moves it to the top with a fresh timestamp.
    api.recordView(storage, { id: 'a', title: 'Senior Agent Engineer', company: 'Acme' }, T0 + 1000);
    list = api.read(storage, T0 + 1000);
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
    expect(list[0].viewedAt).toBe(new Date(T0 + 1000).toISOString());

    // Invalid ids are ignored.
    api.recordView(storage, { id: '   ', title: 'x', company: 'y' }, T0 + 2000);
    expect(api.read(storage, T0 + 2000)).toHaveLength(2);

    // Cap at MAX_ENTRIES with the newest kept.
    const capped = memoryStorage();
    for (let i = 0; i < api.MAX_ENTRIES + 5; i++) {
      api.recordView(capped, { id: 'job-' + i, title: 'Role ' + i, company: 'Co' }, T0 + i * 1000);
    }
    const cappedList = api.read(capped, T0 + (api.MAX_ENTRIES + 5) * 1000);
    expect(cappedList).toHaveLength(api.MAX_ENTRIES);
    expect(cappedList[0].id).toBe('job-' + (api.MAX_ENTRIES + 4));
    expect(cappedList[cappedList.length - 1].id).toBe('job-5');
  });

  it('prunes entries older than 7 days and rejects invalid or far-future timestamps', () => {
    const storage = memoryStorage({
      [RECENT_KEY]: JSON.stringify([
        { id: 'fresh', title: 'Fresh', company: 'A', viewedAt: new Date(T0 - 6 * DAY_MS).toISOString() },
        { id: 'stale', title: 'Stale', company: 'B', viewedAt: new Date(T0 - 7 * DAY_MS - 1000).toISOString() },
        { id: 'future', title: 'Future', company: 'C', viewedAt: new Date(T0 + 10 * 60000).toISOString() },
        { id: 'skew', title: 'Skew', company: 'D', viewedAt: new Date(T0 + 2 * 60000).toISOString() },
        { id: 'bad-date', title: 'Bad', company: 'E', viewedAt: 'not-a-date' },
        { id: 'dup', title: 'Old dup', company: 'F', viewedAt: new Date(T0 - 3 * DAY_MS).toISOString() },
        { id: 'dup', title: 'New dup', company: 'G', viewedAt: new Date(T0 - 1 * DAY_MS).toISOString() },
        null,
        'nope',
      ]),
    });
    const list = api.read(storage, T0);
    expect(list.map((e) => e.id)).toEqual(['skew', 'dup', 'fresh']);
    expect(list.find((e) => e.id === 'dup').title).toBe('New dup');

    // Corrupt storage never throws and reads as empty.
    expect(api.read(memoryStorage({ [RECENT_KEY]: '{bad json' }), T0)).toEqual([]);
    expect(api.read(null, T0)).toEqual([]);
  });

  it('dismisses, clears, and restores a previous snapshot within the rolling window', () => {
    const storage = memoryStorage();
    api.recordView(storage, { id: 'a', title: 'Alpha', company: 'Acme' }, T0 - 2 * HOUR_MS);
    api.recordView(storage, { id: 'b', title: 'Beta', company: 'Beta' }, T0 - HOUR_MS);
    const snapshot = api.read(storage, T0);
    expect(snapshot.map((e) => e.id)).toEqual(['b', 'a']);

    expect(api.dismiss(storage, 'b', T0).map((e) => e.id)).toEqual(['a']);
    expect(api.restore(storage, snapshot, T0).map((e) => e.id)).toEqual(['b', 'a']);

    expect(api.clear(storage)).toEqual([]);
    expect(api.read(storage, T0)).toEqual([]);

    // Restoring after entries aged out drops anything beyond the 7-day window.
    expect(api.restore(storage, snapshot, T0 + 7 * DAY_MS).map((e) => e.id)).toEqual([]);
  });
});

describe('job page view recorder', () => {
  const realJobs = data.jobs.filter((j) => /^[a-z0-9-]+$/.test(j.id));
  const jobA = realJobs[0];
  const jobB = realJobs[1];
  const jobHtml = readFileSync(`out/jobs/${jobA.id}.html`, 'utf-8');
  const jobBHtml = readFileSync(`out/jobs/${jobB.id}.html`, 'utf-8');

  it('ships job pages with data attributes and both recorder scripts, but not category pages', () => {
    const dom = new JSDOM(jobHtml, { url: SITE + '/jobs/' + jobA.id });
    const main = dom.window.document.querySelector('main[data-job-id]');
    expect(main).toBeTruthy();
    expect(main.getAttribute('data-job-id')).toBe(jobA.id);
    expect(main.getAttribute('data-job-title')).toBe(jobA.title);
    expect(main.getAttribute('data-job-company')).toBe(jobA.company);
    expect(jobHtml).toContain('src="/recently-viewed.js"');
    expect(jobHtml).toContain('src="/viewed.js"');
    expect(jobHtml.indexOf('/recently-viewed.js')).toBeLessThan(jobHtml.indexOf('/viewed.js'));
    dom.window.close();

    const categoryHtml = readFileSync('out/jobs/remote.html', 'utf-8');
    expect(categoryHtml).not.toContain('src="/viewed.js"');
    expect(categoryHtml).not.toContain('src="/recently-viewed.js"');
  });

  it('records a viewed role into localStorage and orders revisits newest-first', () => {
    const dom = new JSDOM(jobHtml, { url: SITE + '/jobs/' + jobA.id, runScripts: 'outside-only' });
    const { window } = dom;
    window.eval(recentJs);
    window.eval(viewedJs);

    let stored = JSON.parse(window.localStorage.getItem(RECENT_KEY));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id: jobA.id, title: jobA.title, company: jobA.company });
    expect(Math.abs(Date.now() - Date.parse(stored[0].viewedAt))).toBeLessThan(10000);

    // Simulate opening the second role in the same browser profile.
    const main = window.document.querySelector('main[data-job-id]');
    main.setAttribute('data-job-id', jobB.id);
    main.setAttribute('data-job-title', jobB.title);
    main.setAttribute('data-job-company', jobB.company);
    window.eval(viewedJs);
    stored = JSON.parse(window.localStorage.getItem(RECENT_KEY));
    expect(stored.map((e) => e.id)).toEqual([jobB.id, jobA.id]);

    // Revisit the first role: it returns to the top without duplicating.
    main.setAttribute('data-job-id', jobA.id);
    main.setAttribute('data-job-title', jobA.title);
    main.setAttribute('data-job-company', jobA.company);
    window.eval(viewedJs);
    stored = JSON.parse(window.localStorage.getItem(RECENT_KEY));
    expect(stored.map((e) => e.id)).toEqual([jobA.id, jobB.id]);
    expect(stored[0].id).toBe(jobA.id);
    dom.window.close();

    // Category/list pages without main[data-job-id] record nothing even if loaded.
    const category = new JSDOM(readFileSync('out/jobs/remote.html', 'utf-8'), { url: SITE + '/jobs/remote/', runScripts: 'outside-only' });
    category.window.eval(recentJs);
    category.window.eval(viewedJs);
    expect(category.window.localStorage.getItem(RECENT_KEY)).toBeNull();
    category.window.close();
    expect(jobBHtml).toContain('data-job-id="' + jobB.id + '"');
  });
});

const fixtureJobs = [
  { id: 'j1', title: 'Senior Agent Engineer', company: 'Acme', location: 'Remote', workMode: 'Remote', status: 'open', salary: '$180k', applyUrl: 'https://example.com/j1' },
  { id: 'j2', title: 'Staff Evals Engineer', company: 'Beta', location: 'London', workMode: 'Hybrid', status: 'closed', salary: '', applyUrl: 'https://example.com/j2' },
  { id: 'j3', title: 'Mid Platform Engineer', company: 'Gamma', location: 'Berlin', workMode: 'On-site', status: 'open', salary: '', applyUrl: 'https://example.com/j3' },
];
const fixtureData = { ...data, jobs: fixtureJobs };

async function loadSavedDom({ recent = null, recentRaw = null } = {}) {
  const dom = new JSDOM(savedHtml, { url: SITE + '/saved', runScripts: 'outside-only' });
  if (recentRaw !== null) dom.window.localStorage.setItem(RECENT_KEY, recentRaw);
  else if (recent !== null) dom.window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  dom.window.fetch = async (url) => {
    if (String(url).includes('link_status.json')) return { ok: true, status: 200, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => fixtureData };
  };
  dom.window.eval(recentJs);
  dom.window.eval(savedJs);
  await new Promise((r) => setTimeout(r, 30));
  return dom;
}

describe('/saved recently-viewed rail', () => {
  it('renders open and closed roles newest-first, enriches from the dataset, and prunes outside the 7-day window', async () => {
    const now = Date.now();
    const recent = [
      { id: 'j1', title: 'Stale stored title', company: 'Old Co', viewedAt: new Date(now - 2 * HOUR_MS - 30000).toISOString() },
      { id: 'ghost-job', title: 'Head of Applied Agents', company: 'Ghost Co', viewedAt: new Date(now - 5 * 60000 - 5000).toISOString() },
      { id: 'j2', title: 'Staff Evals Engineer', company: 'Beta', viewedAt: new Date(now - 25 * HOUR_MS).toISOString() },
      { id: 'j1', title: 'Older duplicate', company: 'Old Co', viewedAt: new Date(now - 6 * DAY_MS).toISOString() },
      { id: 'expired-job', title: 'Expired view', company: 'Old Co', viewedAt: new Date(now - 8 * DAY_MS).toISOString() },
    ];
    const dom = await loadSavedDom({ recent });
    const doc = dom.window.document;
    const section = doc.querySelector('#recently-viewed');
    expect(section.hidden).toBe(false);
    expect(doc.querySelector('#recently-viewed-title').textContent).toBe('Recently viewed');
    expect(doc.querySelector('#recently-viewed-count').textContent).toBe('3 roles viewed in the last 7 days · kept in this browser');
    expect(doc.querySelector('#recently-viewed-clear').hidden).toBe(false);

    const cards = Array.from(doc.querySelectorAll('.recently-viewed-item'));
    expect(cards.map((c) => c.getAttribute('data-recent-id'))).toEqual(['ghost-job', 'j1', 'j2']);

    // Newest: snapshot-only role (not in dataset).
    expect(cards[0].querySelector('.recently-viewed-title').textContent).toBe('Head of Applied Agents');
    expect(cards[0].querySelector('.recently-viewed-title').getAttribute('href')).toBe('/jobs/ghost-job');
    expect(cards[0].querySelector('.recently-viewed-company').textContent).toBe('Ghost Co');
    expect(cards[0].querySelector('.recently-viewed-time').textContent).toBe('Viewed 5 min ago');

    // Dataset values win over stored snapshot; duplicate entries collapse to the newest view.
    expect(cards[1].querySelector('.recently-viewed-title').textContent).toBe('Senior Agent Engineer');
    expect(cards[1].querySelector('.recently-viewed-title').getAttribute('href')).toBe('/jobs/j1');
    expect(cards[1].querySelector('.recently-viewed-company').textContent).toBe('Acme · Remote');
    expect(cards[1].querySelector('.recently-viewed-time').textContent).toBe('Viewed 2 hours ago');

    // Closed status comes from the live dataset, and remote === location isn't repeated.
    expect(cards[2].querySelector('.recently-viewed-title').textContent).toBe('Staff Evals Engineer');
    expect(cards[2].querySelector('.recently-viewed-company').textContent).toBe('Beta · London · Hybrid · Closed');
    expect(cards[2].querySelector('.recently-viewed-time').textContent).toBe('Viewed 1 day ago');

    for (const card of cards) {
      const time = card.querySelector('time');
      expect(Number.isNaN(Date.parse(time.getAttribute('datetime')))).toBe(false);
      expect(time.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
    dom.window.close();
  });

  it('hides the rail when there is no history or storage is corrupt', async () => {
    const empty = await loadSavedDom();
    expect(empty.window.document.querySelector('#recently-viewed').hidden).toBe(true);
    expect(empty.window.document.querySelectorAll('.recently-viewed-item')).toHaveLength(0);
    empty.window.close();

    const corrupt = await loadSavedDom({ recentRaw: '{not json' });
    expect(corrupt.window.document.querySelector('#recently-viewed').hidden).toBe(true);
    corrupt.window.close();
  });

  it('dismisses a card with undo, hides after all are dismissed on reload, and clears history with undo', async () => {
    const now = Date.now();
    const dom = await loadSavedDom({
      recent: [
        { id: 'j3', title: 'Mid Platform Engineer', company: 'Gamma', viewedAt: new Date(now - 60000).toISOString() },
        { id: 'j1', title: 'Senior Agent Engineer', company: 'Acme', viewedAt: new Date(now - 2 * HOUR_MS).toISOString() },
      ],
    });
    const { window } = dom;
    const doc = window.document;
    const stored = () => JSON.parse(window.localStorage.getItem(RECENT_KEY));
    const status = () => doc.querySelector('#recently-viewed-status');

    // Dismiss j3 and undo.
    doc.querySelector('[data-dismiss-viewed="j3"]').click();
    expect(stored().map((e) => e.id)).toEqual(['j1']);
    expect(doc.querySelectorAll('.recently-viewed-item')).toHaveLength(1);
    expect(doc.querySelector('#recently-viewed-count').textContent).toBe('1 role viewed in the last 7 days · kept in this browser');
    expect(status().hidden).toBe(false);
    expect(status().textContent).toContain('Removed “Mid Platform Engineer” from recently viewed.');
    doc.querySelector('[data-undo-viewed]').click();
    expect(stored().map((e) => e.id)).toEqual(['j3', 'j1']);
    expect(doc.querySelectorAll('.recently-viewed-item')).toHaveLength(2);
    expect(status().textContent).toContain('Restored 2 recently viewed roles.');

    // Dismiss both; the section stays open only to offer Undo, with empty state.
    doc.querySelector('[data-dismiss-viewed="j3"]').click();
    doc.querySelector('[data-dismiss-viewed="j1"]').click();
    expect(stored()).toEqual([]);
    expect(doc.querySelector('#recently-viewed').hidden).toBe(false);
    expect(doc.querySelector('#recently-viewed-list').hidden).toBe(true);
    expect(doc.querySelector('#recently-viewed-empty').hidden).toBe(false);
    expect(doc.querySelector('#recently-viewed-clear').hidden).toBe(true);
    expect(doc.querySelector('#recently-viewed-count').textContent).toBe('No roles viewed in the last 7 days');
    doc.querySelector('[data-undo-viewed]').click();
    expect(stored().map((e) => e.id)).toEqual(['j1']);
    expect(doc.querySelectorAll('.recently-viewed-item')).toHaveLength(1);
    expect(doc.querySelector('#recently-viewed-empty').hidden).toBe(true);
    expect(status().textContent).toContain('Restored 1 recently viewed role.');
    dom.window.close();

    // Reloading with an empty stored list hides the rail entirely.
    const afterReload = await loadSavedDom({ recent: [] });
    expect(afterReload.window.document.querySelector('#recently-viewed').hidden).toBe(true);
    afterReload.window.close();

    // Clear history then undo restores the full list in order.
    const dom2 = await loadSavedDom({
      recent: [
        { id: 'j1', title: 'Senior Agent Engineer', company: 'Acme', viewedAt: new Date(now - HOUR_MS).toISOString() },
        { id: 'j2', title: 'Staff Evals Engineer', company: 'Beta', viewedAt: new Date(now - 3 * HOUR_MS).toISOString() },
      ],
    });
    const doc2 = dom2.window.document;
    doc2.querySelector('#recently-viewed-clear').click();
    expect(JSON.parse(dom2.window.localStorage.getItem(RECENT_KEY))).toEqual([]);
    expect(doc2.querySelector('#recently-viewed-list').hidden).toBe(true);
    expect(doc2.querySelectorAll('.recently-viewed-item')).toHaveLength(0);
    expect(doc2.querySelector('#recently-viewed-empty').hidden).toBe(false);
    expect(doc2.querySelector('#recently-viewed-count').textContent).toBe('No roles viewed in the last 7 days');
    expect(doc2.querySelector('#recently-viewed-status').textContent).toContain('Cleared 2 recently viewed roles.');
    doc2.querySelector('[data-undo-viewed]').click();
    expect(JSON.parse(dom2.window.localStorage.getItem(RECENT_KEY)).map((e) => e.id)).toEqual(['j1', 'j2']);
    expect(doc2.querySelectorAll('.recently-viewed-item')).toHaveLength(2);
    expect(doc2.querySelector('#recently-viewed-status').textContent).toContain('Restored 2 recently viewed roles.');
    dom2.window.close();
  });

  it('escapes stored snapshots and syncs across tabs via the storage event', async () => {
    const evil = await loadSavedDom({
      recent: [{ id: 'ghost-xss', title: '<img src=x onerror=alert(1)>', company: '<script>x</script>', viewedAt: new Date(Date.now() - 10000).toISOString() }],
    });
    const evilDoc = evil.window.document;
    expect(evilDoc.querySelector('#recently-viewed-list img')).toBeNull();
    expect(evilDoc.querySelector('#recently-viewed-list script')).toBeNull();
    expect(evilDoc.querySelector('.recently-viewed-title').textContent).toBe('<img src=x onerror=alert(1)>');
    expect(evilDoc.querySelector('.recently-viewed-company').textContent).toBe('<script>x</script>');
    expect(evilDoc.querySelector('.recently-viewed-time').textContent).toBe('Viewed just now');
    evil.window.close();

    const sync = await loadSavedDom({ recent: [] });
    const { window } = sync;
    const doc = window.document;
    expect(doc.querySelector('#recently-viewed').hidden).toBe(true);
    const next = [{ id: 'j3', title: 'Mid Platform Engineer', company: 'Gamma', viewedAt: new Date(Date.now() - 60000).toISOString() }];
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    window.dispatchEvent(new window.StorageEvent('storage', { key: RECENT_KEY, newValue: JSON.stringify(next) }));
    expect(doc.querySelector('#recently-viewed').hidden).toBe(false);
    expect(doc.querySelectorAll('.recently-viewed-item')).toHaveLength(1);
    window.localStorage.removeItem(RECENT_KEY);
    window.dispatchEvent(new window.StorageEvent('storage', { key: null }));
    expect(doc.querySelector('#recently-viewed').hidden).toBe(true);
    sync.window.close();
  });
});

describe('recently-viewed markup, scripts, and mobile rail styling', () => {
  it('ships semantic markup and loads the shared history script before saved.js', () => {
    expect(existsSync('public/recently-viewed.js')).toBe(true);
    expect(existsSync('public/viewed.js')).toBe(true);
    expect(existsSync('out/recently-viewed.js')).toBe(true);
    expect(existsSync('out/viewed.js')).toBe(true);
    expect(savedHtml).toContain('id="recently-viewed"');
    expect(savedHtml).toContain('aria-labelledby="recently-viewed-title"');
    expect(savedHtml).toContain('id="recently-viewed-list"');
    expect(savedHtml).toContain('id="recently-viewed-clear"');
    expect(savedHtml).toContain('aria-live="polite"');
    expect(savedHtml).toContain('src="/recently-viewed.js"');
    expect(savedHtml.indexOf('src="/recently-viewed.js"')).toBeLessThan(savedHtml.indexOf('src="/saved.js"'));
    expect(readFileSync('components/JobStatic.js', 'utf-8')).toContain('data-job-id={job.id} data-job-title={job.title} data-job-company={job.company}');
  });

  it('styles the horizontal snap rail for 390px screens with 44px dismiss targets', () => {
    expect(v2Css).toMatch(/\.recently-viewed\s*\{/);
    expect(v2Css).toMatch(/\.recently-viewed-list\s*\{[^}]*overflow-x: auto/);
    expect(v2Css).toMatch(/\.recently-viewed-list\s*\{[^}]*scroll-snap-type: x proximity/);
    expect(v2Css).toMatch(/\.recently-viewed-item\s*\{[^}]*flex: 0 0 min\(78%, 280px\)/);
    expect(v2Css).toMatch(/\.recently-viewed-card\s*\{[^}]*overflow-wrap: anywhere/);
    expect(v2Css).toMatch(/@media \(max-width: 480px\) \{[\s\S]*?\.recently-viewed-item \{ flex-basis: 82%; \}[\s\S]*?\.recently-viewed-dismiss \{ min-height: 44px; \}/);
    expect(v2Css).not.toMatch(/\.recently-viewed-list\s*\{[^}]*flex-wrap: wrap/);
  });
});
