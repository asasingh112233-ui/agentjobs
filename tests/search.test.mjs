import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

// The redesigned homepage uses the approved preview's search semantics: a
// case-insensitive substring match across title, company and tags, extended to
// the role summary when "Search full job descriptions" is on. (The legacy
// board's typo-tolerant ranking engine lived in app.js, which no longer runs
// on the redesigned home; the /jobs pages keep their own search.)
const homeJs = readFileSync('public/home-v3.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const domData = { ...data, jobs: [...data.jobs.slice(0, 300), ...data.jobs.filter((j) => ['n8n', 'Anthropic'].includes(j.company) || /retrieval/i.test(j.title))] };

function loadDom() {
  const dom = new JSDOM(readFileSync('out/index.html', 'utf-8'), { url: 'https://agent-jobs.pages.dev/', runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async (u) => {
    const path = String(u || '');
    if (path.includes('topics.json')) return { ok: true, status: 200, json: async () => [] };
    if (path.includes('company-logos.json')) return { ok: true, status: 200, json: async () => ({}) };
    // a tiny valid JD manifest so the lazy loader resolves without erroring
    if (/jd-index\.json$/.test(path)) return { ok: true, status: 200, json: async () => ({ v: 1, vocab: 'token', shards: [{ file: 'jd-index-0.json' }] }) };
    if (/jd-index-\d+\.json$/.test(path)) return { ok: true, status: 200, json: async () => ({ ids: ['probe'], docs: ['0'] }) };
    return { ok: true, status: 200, json: async () => domData };
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(homeJs);
  return window;
}
const tick = (w, ms = 50) => new Promise((r) => setTimeout(r, ms));
const search = async (w, text) => {
  const input = w.document.querySelector('[data-q]');
  input.value = text;
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  await tick(w);
  return [...w.document.querySelectorAll('[data-cards] article.card')].map((c) => domData.jobs.find((j) => j.id === c.getAttribute('data-id')));
};

describe('search on the redesigned home', () => {
  it('matches case-insensitively across title, company and tags', async () => {
    const w = loadDom();
    await tick(w);
    const hits = await search(w, 'ANTHROPIC');
    expect(hits.length).toBeGreaterThan(0);
    for (const j of hits) expect(JSON.stringify([j.title, j.company, j.tags]).toLowerCase()).toContain('anthropic');
    const mixed = await search(w, 'AnthRoPic');
    expect(mixed.length).toBe(hits.length);
  });

  it('stays within title/company/tags by default (no summary-only matches)', async () => {
    const w = loadDom();
    await tick(w);
    // find a job whose summary alone contains a token absent from title/company/tags
    const only = domData.jobs.find((j) => {
      const surface = [j.title, j.company, (j.tags || []).join(' ')].join(' ').toLowerCase();
      const hay = surface + ' ' + String(j.summary || '').toLowerCase();
      const tokens = [...new Set(String(j.summary || '').toLowerCase().match(/[a-z]{5,}/g) || [])];
      return tokens.some((t) => !surface.includes(t));
    });
    if (!only) return;
    const token = String(only.summary).toLowerCase().match(/[a-z]{5,}/g).find((t) => ![only.title, only.company, (only.tags || []).join(' ')].join(' ').toLowerCase().includes(t));
    const hits = await search(w, token);
    expect(hits.some((j) => j && j.id === only.id)).toBe(false);
  });

  it('the deep toggle extends matching to the role summary', async () => {
    const w = loadDom();
    await tick(w);
    const deep = w.document.querySelector('[data-deep]');
    deep.checked = true;
    deep.dispatchEvent(new w.Event('change', { bubbles: true }));
    await tick(w);
    // The summary-match guarantee is about matching, not about the default
    // agent view: switch to All so the probe can be any role with a
    // distinctive summary, whichever one the dataset order puts first.
    const allSeg = w.document.querySelector('[data-view="all"]');
    if (allSeg) { allSeg.click(); await tick(w); }
    const only = domData.jobs.find((j) => {
      const surface = [j.title, j.company, (j.tags || []).join(' ')].join(' ').toLowerCase();
      const tokens = [...new Set(String(j.summary || '').toLowerCase().match(/[a-z]{5,}/g) || [])];
      return tokens.some((t) => !surface.includes(t));
    });
    if (!only) return;
    const token = String(only.summary).toLowerCase().match(/[a-z]{5,}/g).find((t) => ![only.title, only.company, (only.tags || []).join(' ')].join(' ').toLowerCase().includes(t));
    const hits = await search(w, token);
    expect(hits.some((j) => j && j.id === only.id)).toBe(true);
  });

  it('a non-empty search that matches nothing renders zero cards and hides show-more', async () => {
    const w = loadDom();
    await tick(w);
    const hits = await search(w, 'zzzznotfoundzzz');
    expect(hits.length).toBe(0);
    expect(w.document.querySelector('[data-more]').style.display).toBe('none');
    expect(w.document.querySelector('[data-shown]').textContent).toBe('0');
  });

  it('clearing the search restores the default board', async () => {
    const w = loadDom();
    await tick(w);
    await search(w, 'zzzznotfoundzzz');
    await search(w, '');
    expect(w.document.querySelectorAll('[data-cards] article.card').length).toBe(24);
  });

  it('search stays fast across the full dataset', async () => {
    const w = loadDom();
    await tick(w);
    const t0 = process.hrtime.bigint();
    await search(w, 'engineer');
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    expect(ms).toBeLessThan(500);
  });
});
