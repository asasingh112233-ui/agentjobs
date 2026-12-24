import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const html = readFileSync('out/index.html', 'utf8');
const app = readFileSync('out/app.js', 'utf8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf8'));
const descriptions = JSON.parse(readFileSync('out/data/job-descriptions.json', 'utf8')).descriptions;

describe('opt-in full description search', () => {
  it('publishes real descriptions only against matching job identity', () => {
    const byId = new Map(data.jobs.map(j => [j.id, j]));
    for (const [id, record] of Object.entries(descriptions)) {
      expect(record.sourceUrl).toBe(byId.get(id)?.sourceUrl);
      expect(record.title).toBe(byId.get(id)?.title);
      expect(record.text.trim().length).toBeGreaterThan(0);
    }
    expect(Object.keys(descriptions).length).toBeGreaterThan(0);
  });
  it('defaults off, loads once on opt-in, matches description-only text and restores standard search', async () => {
    const fixture = { ...data, jobs: data.jobs.slice(0, 12) };
    const target = fixture.jobs[0];
    const term = 'xylophoneprotocol';
    const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/', runScripts: 'outside-only' });
    const w = dom.window;
    w.matchMedia = () => ({ matches: false });
    w.scrollTo = () => {};
    let requests = 0;
    w.fetch = async (url) => {
      if (String(url).includes('job-descriptions.json')) {
        requests++;
        return { ok: true, json: async () => ({ descriptions: { [target.id]: {
          title: target.title, sourceUrl: target.sourceUrl, text: 'Responsibilities include ' + term
        } } }) };
      }
      return { ok: true, json: async () => fixture };
    };
    w.eval(app);
    w.applyData(fixture);
    await new Promise(resolve => setTimeout(resolve, 0));
    const checkbox = w.document.querySelector('#search-descriptions');
    const q = w.document.querySelector('#q');
    expect(checkbox.checked).toBe(false);
    expect(requests).toBe(0);
    q.value = term;
    q.dispatchEvent(new w.Event('input'));
    expect(w.visible()).toHaveLength(0);
    checkbox.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(requests).toBe(1);
    expect(w.visible().map(j => j.id)).toEqual([target.id]);
    expect(w.document.querySelector('#description-search-status').textContent).toContain('1 of 12');
    checkbox.click();
    expect(w.visible()).toHaveLength(0);
    checkbox.click();
    expect(requests).toBe(1);
    expect(w.visible().map(j => j.id)).toEqual([target.id]);
    dom.window.close();
  });
});
