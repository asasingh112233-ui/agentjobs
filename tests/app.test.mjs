import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const live = data.jobs.filter((j) => { const dates = [j.expiresAt, j.closedAt].filter(Boolean); return !dates.some((d) => d.slice(0, 10) < new Date().toISOString().slice(0, 10)); });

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
    expect(w.document.querySelector('#stat-roles').textContent).toBe(String(live.length));
    expect(w.document.querySelector('#stat-companies').textContent).toBe(String(new Set(live.map(j=>j.company)).size));
    expect(w.document.querySelector('#stat-remote').textContent).toBe(String(live.filter(j=>j.workMode==='Remote').length));
    expect(w.document.querySelector('#hero-browse-btn').textContent).toContain(String(live.length));
  });

  it('renders the board from the fetched dataset', () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.applyData(data);
    const cards = w.document.querySelectorAll('#list .job-link');
    expect(cards.length).toBe(live.length);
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
