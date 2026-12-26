import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
// DOM tests run on a bounded sample: the board must still render every job it is
// given, but a full 2,900-job jsdom run blows the heap. Full-dataset math stays
// covered in tests/data.test.mjs and tests/pages.test.mjs (built files).
// Bounded sample, plus every row for the companies the search/suggest tests
// pin (n8n, Anthropic) and a few retrieval-tagged rows: a dedupe pass can shift
// which rows land in the first 300, so the fixture must not depend on position.
const fixtureCompanies = ['n8n', 'Anthropic'];
const fixtureExtras = data.jobs
  .filter((j) => fixtureCompanies.includes(j.company) || /retrieval/i.test(j.title))
  .filter((j) => !data.jobs.slice(0, 300).some((k) => k.id === j.id));
const domData = { ...data, jobs: [...data.jobs.slice(0, 300), ...fixtureExtras] };

function loadDom(url) {
  if (url && !url.includes('#')) url += '#/?view=all'; // legacy board assertions run under the reversible all-jobs view
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(appJs);
  return window;
}

describe('app.js in a real DOM', () => {
  it('applyData paints the stat chips from the dataset', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(domData);
    expect(w.document.querySelector('#stat-roles').textContent).toBe(String(domData.jobs.filter((j) => j.status !== 'closed').length));
    expect(w.document.querySelector('#stat-companies').textContent).toBe(String(new Set(domData.jobs.filter((j) => j.status !== 'closed').map((j) => j.company)).size));
    expect(w.document.querySelector('#stat-remote').textContent).toBe(String(domData.jobs.filter((j) => (j.workMode || '').toLowerCase() === 'remote').length));
    expect(w.document.querySelector('#hero-browse-btn').textContent).toContain(String(domData.jobs.length));
  });

  it('renders the board from the fetched dataset', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(domData);
    const cards = w.document.querySelectorAll('#list .job-link');
    expect(cards.length).toBe(domData.jobs.filter((j) => j.status !== 'closed').length);
  });

  it('hides an expired role from the board by default', () => {
    const withExpired = { ...domData, jobs: [...domData.jobs, {
      ...data.jobs[0], id: 'zz-expired-test-company', title: 'Expired Test Role',
      expiresAt: '2020-01-01',
    }] };
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(withExpired);
    expect(w.visible().length).toBe(domData.jobs.filter((j) => j.status !== 'closed').length);
    expect(w.visible().some((j) => j.id === 'zz-expired-test-company')).toBe(false);
  });

  it('?show-all lifts the expiry filter', () => {
    const withExpired = { ...domData, jobs: [...domData.jobs, {
      ...data.jobs[0], id: 'zz-expired-test-company', title: 'Expired Test Role',
      expiresAt: '2020-01-01',
    }] };
    const w = loadDom('https://agent-jobs.pages.dev/?show-all=1');
    w.applyData(withExpired);
    expect(w.visible().some((j) => j.id === 'zz-expired-test-company')).toBe(true);
  });

  it('the search box actually filters the board', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(domData);
    w.document.querySelector('#q').value = 'n8n';
    expect(w.visible().every((j) => JSON.stringify(j).toLowerCase().includes('n8n'))).toBe(true);
    expect(w.visible().length).toBeGreaterThan(0);
  });

  it('featured jobs sort above standard ones', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(domData);
    const list = w.visible();
    const firstStandard = list.findIndex((j) => !j.featured);
    if (firstStandard === -1) return; // no featured jobs in dataset
    expect(list.slice(0, firstStandard).every((j) => j.featured)).toBe(true);
  });
});
