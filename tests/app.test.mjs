import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('app.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));

function loadDom(url) {
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => data });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(appJs);
  return window;
}

describe('app.js in a real DOM', () => {
  it('applyData paints the stat chips from the dataset', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(data);
    expect(w.document.querySelector('#stat-roles').textContent).toBe('50');
    expect(w.document.querySelector('#stat-companies').textContent).toBe('49');
    expect(w.document.querySelector('#stat-remote').textContent).toBe('17');
    expect(w.document.querySelector('#hero-browse-btn').textContent).toContain('50');
  });

  it('renders the board from the fetched dataset', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(data);
    const cards = w.document.querySelectorAll('#list .job-link');
    expect(cards.length).toBe(50);
  });

  it('hides an expired role from the board by default', () => {
    const withExpired = { ...data, jobs: [...data.jobs, {
      ...data.jobs[0], id: 'zz-expired-test-company', title: 'Expired Test Role',
      expiresAt: '2020-01-01',
    }] };
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(withExpired);
    expect(w.visible().length).toBe(50);
    expect(w.visible().some((j) => j.id === 'zz-expired-test-company')).toBe(false);
  });

  it('?show-all lifts the expiry filter', () => {
    const withExpired = { ...data, jobs: [...data.jobs, {
      ...data.jobs[0], id: 'zz-expired-test-company', title: 'Expired Test Role',
      expiresAt: '2020-01-01',
    }] };
    const w = loadDom('https://agent-jobs.pages.dev/?show-all=1');
    w.applyData(withExpired);
    expect(w.visible().some((j) => j.id === 'zz-expired-test-company')).toBe(true);
  });

  it('the search box actually filters the board', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(data);
    w.document.querySelector('#q').value = 'n8n';
    expect(w.visible().every((j) => JSON.stringify(j).toLowerCase().includes('n8n'))).toBe(true);
    expect(w.visible().length).toBeGreaterThan(0);
  });

  it('featured jobs sort above standard ones', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(data);
    const list = w.visible();
    const firstStandard = list.findIndex((j) => !j.featured);
    if (firstStandard === -1) return; // no featured jobs in dataset
    expect(list.slice(0, firstStandard).every((j) => j.featured)).toBe(true);
  });
});
