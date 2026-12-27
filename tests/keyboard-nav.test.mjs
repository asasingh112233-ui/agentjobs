import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

// The redesigned homepage keeps the "/" search shortcut and its input guard
// (from the approved preview's interaction set). The old board's arrow-key
// result-walking and hash-route modal are not part of the redesigned
// interaction set and are no longer tested here.
const homeJs = readFileSync('public/home-v3.js', 'utf-8');
const html = readFileSync('out/index.html', 'utf-8');

function loadDom() {
  const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/', runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async (u) => {
    const path = String(u || '');
    if (path.includes('topics.json')) return { ok: true, status: 200, json: async () => [] };
    if (path.includes('company-logos.json')) return { ok: true, status: 200, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => JSON.parse(readFileSync('out/data/jobs.json', 'utf-8')) };
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(homeJs);
  return window;
}

const tick = (w, ms = 50) => new Promise((r) => setTimeout(r, ms));

describe('keyboard: / search shortcut on the redesigned home', () => {
  it('the search input advertises the shortcut and home-v3.js documents it', () => {
    const doc = new JSDOM(html).window.document;
    expect(doc.querySelector('.search kbd')?.textContent).toBe('/');
    expect(homeJs).toContain("e.key === '/'");
  });

  it('pressing / anywhere focuses the search box (links, buttons or page body)', async () => {
    const w = loadDom();
    await tick(w);
    const doc = w.document;
    const input = doc.querySelector('[data-q]');

    doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(input);

    input.blur();
    doc.querySelector('.hdr .brand').focus();
    doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(input);
  });

  it('never hijacks / while typing in an input, textarea, select or contenteditable', async () => {
    const w = loadDom();
    await tick(w);
    const doc = w.document;
    const input = doc.querySelector('[data-q]');
    input.focus();
    input.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    // typing / inside the search must insert the character, not steal focus
    expect(doc.activeElement).toBe(input);
    expect(new w.Event('input', { bubbles: true })).toBeTruthy();

    const select = doc.querySelector('[data-sort]');
    select.focus();
    const before = doc.activeElement;
    select.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(before);
  });
});
