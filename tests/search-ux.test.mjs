import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync('out/index.html', 'utf-8');
const app = readFileSync('out/app.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const domData = { ...data, jobs: data.jobs.slice(0, 300) };

function loadBoard() {
  const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.scrollTo = () => {};
  window.fetch = async () => ({ ok: true, json: async () => domData });
  window.eval(app);
  window.applyData(domData);
  return window;
}

describe('search results summary and active-filter chips', () => {
  it('shows the match count and chips above the results, and chips remove filters', async () => {
    const w = loadBoard();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const doc = w.document;
    const count = doc.querySelector('#count');
    const chips = doc.querySelector('#active-filters');
    const list = doc.querySelector('#list');

    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(count.getAttribute('role')).toBe('status');
    expect(count.getAttribute('aria-atomic')).toBe('true');
    expect(count.textContent).toBe(`${domData.jobs.length} roles match`);
    expect(chips.textContent).toBe('');
    expect(doc.querySelector('.meta-row').compareDocumentPosition(list) & w.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    doc.querySelector('#mode-pills [data-mode="Remote"]').click();
    doc.querySelector('#fsalary').value = '150';
    doc.querySelector('#fsalary').dispatchEvent(new w.Event('change'));

    const expected = w.visible().length;
    expect(count.textContent).toBe(`${expected} roles match:`);
    const labels = Array.from(chips.querySelectorAll('.filter-chip span:first-child')).map((el) => el.textContent);
    expect(labels).toEqual(['remote', '$150k+']);

    chips.querySelector('[data-remove-filter="mode"]').click();
    expect(count.textContent).toBe(`${w.visible().length} roles match:`);
    expect(Array.from(chips.querySelectorAll('.filter-chip span:first-child')).map((el) => el.textContent)).toEqual(['$150k+']);

    chips.querySelector('[data-remove-filter="salary"]').click();
    expect(count.textContent).toBe(`${domData.jobs.length} roles match`);
    expect(chips.textContent).toBe('');
  });

  it('does not replace identical live counts and restores keyboard focus when filters are removed', async () => {
    const w = loadBoard();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const doc = w.document;
    const count = doc.querySelector('#count');
    const original = count.firstChild;
    w.render(true);
    expect(count.firstChild).toBe(original);
    doc.querySelector('#mode-pills [data-mode="Remote"]').click();
    doc.querySelector('#fsalary').value = '150';
    doc.querySelector('#fsalary').dispatchEvent(new w.Event('change'));
    const mode = doc.querySelector('[data-remove-filter="mode"]');
    mode.focus();
    mode.click();
    expect(doc.activeElement.dataset.removeFilter).toBe('salary');
    doc.activeElement.click();
    expect(doc.activeElement.id).toBe('q');
    expect(count.textContent).toBe(`${domData.jobs.length} roles match`);
  });
});
