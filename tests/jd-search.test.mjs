import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const fullData = JSON.parse(readFileSync('data/jobs.json', 'utf-8'));
const jdManifest = JSON.parse(readFileSync('data/jd-index.json', 'utf-8'));
const jdShards = new Map(jdManifest.shards.map((s) => [s.file, JSON.parse(readFileSync('data/' + s.file, 'utf-8'))]));
const jdPayload = {
  ...jdManifest,
  ids: [...jdShards.values()].flatMap((s) => s.ids),
  docs: [...jdShards.values()].flatMap((s) => s.docs),
};

const TARGET_ID = 'lyft-8806580002'; // Senior AI Software Engineer, Risk — title never says "agent"
const target = fullData.jobs.find((j) => j.id === TARGET_ID);
const dataset = {
  ...fullData,
  jobs: [target, ...fullData.jobs.filter((j) => j.id !== TARGET_ID).slice(0, 1)],
};

function loadDom({ failIndex = false } = {}) {
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/#/?view=all', runScripts: 'outside-only' });
  const { window } = dom;
  const calls = [];
  window.fetch = async (url) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('jd-index')) {
      if (failIndex) return { ok: false, status: 503, json: async () => ({}) };
      if (u.endsWith('jd-index.json')) return { ok: true, status: 200, json: async () => jdManifest };
      const file = u.split('/').pop();
      const shard = jdShards.get(file);
      return shard ? { ok: true, status: 200, json: async () => shard } : { ok: false, status: 404, json: async () => ({}) };
    }
    if (u.includes('link_status')) {
      return { ok: true, status: 200, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => dataset };
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
  window.requestAnimationFrame = (cb) => { cb(); return 1; };
  window.cancelAnimationFrame = () => {};
  window.eval(appJs);
  window.applyData(dataset);
  return { window, calls };
}

async function waitFor(predicate, timeoutMs = 2000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return predicate();
}

describe('full-text JD search index', () => {
  it('ships a compact trimmed sharded index copied into the static export for every known description', () => {
    expect(jdPayload.v).toBe(1);
    expect(jdPayload.jobs).toBeGreaterThan(2000);
    expect(jdManifest.shards.length).toBe(6);
    expect(jdPayload.ids.length).toBe(jdPayload.jobs);
    expect(jdPayload.docs.length).toBe(jdPayload.jobs);
    expect(jdPayload.vocab.split(' ').length).toBeLessThan(30000);
    expect(jdPayload.vocab).not.toMatch(/[<>]/);
    expect(jdPayload.ids).toContain(TARGET_ID);
    // The raw index is trimmed to unique normalised tokens, not full JD HTML,
    // and split into small shards so no single lazy fetch blocks the toggle.
    expect(statSync('data/jd-index.json').size).toBeLessThan(250_000);
    let totalBytes = statSync('data/jd-index.json').size;
    for (const shard of jdManifest.shards) {
      expect(statSync('data/' + shard.file).size).toBeLessThan(450_000);
      totalBytes += statSync('data/' + shard.file).size;
      expect(readFileSync('out/data/' + shard.file, 'utf-8')).toBe(readFileSync('data/' + shard.file, 'utf-8'));
    }
    expect(totalBytes).toBeLessThan(3_500_000);
    expect(readFileSync('out/data/jd-index.json', 'utf-8')).toBe(readFileSync('data/jd-index.json', 'utf-8'));
  });

  it('keeps full-text search off by default, lazily loads descriptions on toggle, and surfaces JD-only roles', async () => {
    const { window: w, calls } = loadDom();
    await new Promise((resolve) => setTimeout(resolve, 20));
    w.applyData(dataset);
    const doc = w.document;
    const toggle = doc.querySelector('#fjd');
    const status = doc.querySelector('#jd-status');
    const q = doc.querySelector('#q');
    const manifestCalls = () => calls.filter((u) => u.endsWith('jd-index.json')).length;
    const shardCalls = () => calls.filter((u) => /jd-index-\d+\.json$/.test(u)).length;

    expect(toggle).toBeTruthy();
    expect(toggle.checked).toBe(false);
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toMatch(/Off by default/);
    expect(calls.some((u) => u.includes('jd-index'))).toBe(false);

    // Query matches the description ("agentic workflows") but no standard field.
    q.value = 'agentic';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect(w.visible().some((j) => j.id === TARGET_ID)).toBe(false);
    expect(doc.querySelector('#count').textContent.replace(/\s+/g, ' ')).toContain('Showing 0 of 2 roles');
    expect(calls.some((u) => u.includes('jd-index'))).toBe(false);

    // Switching the clearly labelled toggle on fetches manifest + shards only then.
    toggle.checked = true;
    toggle.dispatchEvent(new w.Event('change', { bubbles: true }));
    expect(status.textContent).toMatch(/Loading full job descriptions/);
    expect(await waitFor(() => status.textContent.startsWith('On'))).toBe(true);
    expect(manifestCalls()).toBe(1);
    expect(shardCalls()).toBe(jdManifest.shards.length);
    expect(status.textContent).toBe('On — searching 2,153 full job descriptions');

    const hits = w.visible();
    expect(hits.some((j) => j.id === TARGET_ID)).toBe(true);
    const expectedCount = hits.length === dataset.jobs.length
      ? `Showing ${hits.length} verified roles`
      : `Showing ${hits.length} of ${dataset.jobs.length} roles`;
    expect(doc.querySelector('#count').textContent.replace(/\s+/g, ' ')).toContain(expectedCount);
    const badge = doc.querySelector('#list .jd-match-badge');
    expect(badge?.textContent).toBe('Description match');
    expect(doc.querySelector('#list article')?.getAttribute('aria-label')).toContain('matched in job description');

    // Toggling off returns to title/summary/tag/company-only search and clears badges.
    toggle.checked = false;
    toggle.dispatchEvent(new w.Event('change', { bubbles: true }));
    expect(status.textContent).toMatch(/Off by default/);
    expect(w.visible().some((j) => j.id === TARGET_ID)).toBe(false);
    expect(doc.querySelector('.jd-match-badge')).toBeNull();
    expect(manifestCalls()).toBe(1);
    expect(shardCalls()).toBe(jdManifest.shards.length);
  });

  it('returns a clear error state and stays off if the lazy index cannot load', async () => {
    const { window: w } = loadDom({ failIndex: true });
    await new Promise((resolve) => setTimeout(resolve, 20));
    w.applyData(dataset);
    const doc = w.document;
    const toggle = doc.querySelector('#fjd');
    const status = doc.querySelector('#jd-status');
    toggle.checked = true;
    toggle.dispatchEvent(new w.Event('change', { bubbles: true }));
    expect(await waitFor(() => /Couldn’t load/.test(status.textContent))).toBe(true);
    expect(toggle.checked).toBe(false);
    expect(status.textContent).toMatch(/try again/i);
  });
});
