import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
// One featured engineering role plus more engineering roles, so a search for
// "engineer" returns a featured card followed by ledger rows.
const featuredJob = { ...data.jobs.find((j) => /engineer/i.test(j.title) && j.status !== 'closed'), featured: true };
const engineerJobs = data.jobs
  .filter((j) => j.id !== featuredJob.id && /engineer/i.test(j.title) && j.status !== 'closed')
  .slice(0, 10);
const domData = { ...data, jobs: [featuredJob, ...engineerJobs] };

function loadDom(url = 'https://agent-jobs.pages.dev/') {
  if (url && !url.includes('#')) url += '#/?view=all'; // legacy board assertions run under the reversible all-jobs view
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.requestAnimationFrame = (cb) => { cb(); return 1; };
  window.cancelAnimationFrame = () => {};
  window.eval(appJs);
  window.applyData(domData);
  return window;
}

function press(window, target, key, opts = {}) {
  const ev = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opts });
  target.dispatchEvent(ev);
  return ev;
}

function activeCard(window) {
  return window.document.querySelector('.is-kb-active');
}

function typeQuery(window, value) {
  const q = window.document.querySelector('#q');
  q.focus();
  q.value = value;
  q.dispatchEvent(new window.Event('input', { bubbles: true }));
  return q;
}

describe('keyboard-first navigation: / focuses search, arrows walk results, Enter opens', () => {
  it('documents the shortcut and exposes the hint to assistive tech', () => {
    const w = loadDom();
    const q = w.document.querySelector('#q');
    const hint = w.document.querySelector('#q-kbd-hint');
    expect(q.getAttribute('aria-describedby')).toBe('q-kbd-hint');
    expect(hint.textContent).toMatch(/slash/i);
    expect(hint.textContent).toMatch(/arrow/i);
    expect(hint.textContent).toMatch(/Enter/);
    expect(w.document.querySelector('#q-kbd')?.textContent).toBe('/');
  });

  it('pressing / anywhere focuses the search box (links, buttons or page body)', () => {
    const w = loadDom();
    const doc = w.document;
    const q = doc.querySelector('#q');

    const link = doc.querySelector('.fresh-more');
    link.focus();
    expect(doc.activeElement).toBe(link);
    let ev = press(w, link, '/');
    expect(ev.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(q);
    expect(q.selectionStart).toBe(0);
    expect(q.selectionEnd).toBe(q.value.length);

    const themeBtn = doc.querySelector('[data-theme-toggle]');
    themeBtn.focus();
    ev = press(w, themeBtn, '/');
    expect(ev.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(q);

    // From the page body too.
    q.blur();
    ev = press(w, doc.body, '/');
    expect(ev.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(q);
  });

  it('never hijacks / or arrow keys while typing in an input, textarea, select or contenteditable', () => {
    const w = loadDom();
    const doc = w.document;
    const q = doc.querySelector('#q');

    const input = doc.createElement('input');
    const area = doc.createElement('textarea');
    const editable = doc.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.setAttribute('tabindex', '0');
    doc.body.append(input, area, editable);

    for (const el of [input, area, editable, doc.querySelector('#fcompany')]) {
      el.focus();
      const slash = press(w, el, '/');
      expect(slash.defaultPrevented, el.tagName + ' /').toBe(false);
      expect(doc.activeElement, el.tagName + ' keeps focus').toBe(el);
      const down = press(w, el, 'ArrowDown');
      expect(down.defaultPrevented, el.tagName + ' ArrowDown').toBe(false);
      const up = press(w, el, 'ArrowUp');
      expect(up.defaultPrevented, el.tagName + ' ArrowUp').toBe(false);
      expect(doc.activeElement, el.tagName + ' focus unchanged').toBe(el);
    }
    expect(activeCard(w)).toBeNull();

    // A literal "/" typed into the search box is a character, not a shortcut.
    q.focus();
    const slashInSearch = press(w, q, '/');
    expect(slashInSearch.defaultPrevented).toBe(false);
    expect(doc.activeElement).toBe(q);
  });

  it('ArrowDown / ArrowUp walk visible result cards in board order without stealing input focus', () => {
    const w = loadDom();
    const doc = w.document;
    const q = typeQuery(w, 'engineer');
    const cards = w.kbResultCards();
    expect(cards.length).toBeGreaterThan(2);
    expect(cards[0].classList.contains('featured-card')).toBe(true);
    expect(cards[1].classList.contains('ledger-row')).toBe(true);
    expect(cards[0]).toBe(doc.querySelector('#featured-list article'));
    expect(cards[1]).toBe(doc.querySelector('#list article.ledger-row'));

    let ev = press(w, q, 'ArrowDown');
    expect(ev.defaultPrevented).toBe(true);
    expect(activeCard(w)).toBe(cards[0]);
    expect(cards[0].getAttribute('data-kb-active')).toBe('true');
    expect(doc.activeElement).toBe(q);
    const status = doc.querySelector('#kb-status');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toMatch(new RegExp('Result 1 of ' + cards.length));
    expect(status.textContent).toContain('Press Enter to open');
    expect(doc.querySelectorAll('.is-kb-active').length).toBe(1);

    ev = press(w, q, 'ArrowDown');
    expect(ev.defaultPrevented).toBe(true);
    expect(activeCard(w)).toBe(cards[1]);
    expect(cards[0].classList.contains('is-kb-active')).toBe(false);
    expect(status.textContent).toContain('Result 2 of ' + cards.length);
    expect(doc.activeElement).toBe(q);

    ev = press(w, q, 'ArrowUp');
    expect(activeCard(w)).toBe(cards[0]);
    // Clamps at the top instead of wrapping or moving the caret.
    ev = press(w, q, 'ArrowUp');
    expect(ev.defaultPrevented).toBe(true);
    expect(activeCard(w)).toBe(cards[0]);
    expect(doc.activeElement).toBe(q);

    // Starting with ArrowUp from no highlight jumps to the last result.
    w.kbReset();
    expect(activeCard(w)).toBeNull();
    ev = press(w, q, 'ArrowUp');
    expect(ev.defaultPrevented).toBe(true);
    expect(activeCard(w)).toBe(cards[cards.length - 1]);

    // ArrowDown clamps at the last result.
    ev = press(w, q, 'ArrowDown');
    expect(activeCard(w)).toBe(cards[cards.length - 1]);
  });

  it('resets the highlight when the search text or filters change', () => {
    const w = loadDom();
    const q = typeQuery(w, 'engineer');
    press(w, q, 'ArrowDown');
    expect(activeCard(w)).toBeTruthy();

    q.value = 'engineer';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect(activeCard(w)).toBeNull();
    expect(w.document.querySelector('#kb-status').textContent).toBe('');

    // With zero results the arrow keys stay inert (no preventDefault).
    q.value = 'zzzznotfoundzzz';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect(w.kbResultCards().length).toBe(0);
    const ev = press(w, q, 'ArrowDown');
    expect(ev.defaultPrevented).toBe(false);
    expect(activeCard(w)).toBeNull();
  });

  it('Enter opens the highlighted role (role modal) instead of just focusing it', async () => {
    const w = loadDom();
    const doc = w.document;
    const q = typeQuery(w, 'engineer');
    const cards = w.kbResultCards();
    expect(cards.length).toBeGreaterThan(2);

    press(w, q, 'ArrowDown');
    press(w, q, 'ArrowDown');
    expect(activeCard(w)).toBe(cards[1]);
    const link = cards[1].querySelector('.job-link');
    const expectedHash = link.getAttribute('href');
    let clicks = 0;
    link.addEventListener('click', () => { clicks += 1; });

    const ev = press(w, q, 'Enter');
    expect(ev.defaultPrevented).toBe(true);
    expect(clicks).toBe(1);
    // jsdom dispatches the hash change for an anchor click asynchronously.
    for (let i = 0; i < 30 && !doc.querySelector('#overlay').classList.contains('is-visible'); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(w.location.hash).toBe(expectedHash);
    expect(w.location.hash).toMatch(/^#\/job\//);
    expect(doc.querySelector('#overlay').classList.contains('is-visible')).toBe(true);
    expect(doc.activeElement).toBe(doc.querySelector('#closex'));
  });

  it('Enter with no highlighted result keeps the old behaviour: render and focus the first role', () => {
    const w = loadDom();
    const doc = w.document;
    const q = doc.querySelector('#q');
    q.focus();
    const ev = press(w, q, 'Enter');
    expect(ev.defaultPrevented).toBe(true);
    const firstTarget = doc.querySelector('#featured-list .job-link, #list .job-link');
    expect(doc.activeElement).toBe(firstTarget);
    expect(w.location.hash).not.toMatch(/^#\/job\//);
    expect(doc.querySelector('#overlay').classList.contains('is-visible')).toBe(false);
  });

  it('arrow keys also walk cards when focus is already on a link inside a result', () => {
    const w = loadDom();
    const doc = w.document;
    const cards = w.kbResultCards();
    const firstLink = cards[0].querySelector('.job-link');
    const secondLink = cards[1].querySelector('.job-link');
    firstLink.focus();

    let ev = press(w, firstLink, 'ArrowDown');
    expect(ev.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(secondLink);
    expect(activeCard(w)).toBe(cards[1]);

    ev = press(w, secondLink, 'ArrowDown');
    expect(ev.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(cards[2].querySelector('.job-link'));
    expect(activeCard(w)).toBe(cards[2]);

    ev = press(w, cards[2].querySelector('.job-link'), 'ArrowUp');
    expect(ev.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(secondLink);
    expect(activeCard(w)).toBe(cards[1]);

    // At the last card, ArrowDown is left to the page (normal scrolling).
    const lastLink = cards[cards.length - 1].querySelector('.job-link');
    lastLink.focus();
    ev = press(w, lastLink, 'ArrowDown');
    expect(ev.defaultPrevented).toBe(false);
    expect(doc.activeElement).toBe(lastLink);
  });

  it('does nothing while the job modal is open, so / and arrows stay free for the dialog', () => {
    const w = loadDom();
    const doc = w.document;
    const job = domData.jobs[1];
    const q = typeQuery(w, 'engineer');
    w.location.hash = `#/job/${encodeURIComponent(job.id)}`;
    w.route();
    expect(doc.querySelector('#overlay').classList.contains('is-visible')).toBe(true);

    const closeBtn = doc.querySelector('#closex');
    closeBtn.focus();
    const slash = press(w, closeBtn, '/');
    expect(slash.defaultPrevented).toBe(false);
    expect(doc.activeElement).toBe(closeBtn);
    const down = press(w, closeBtn, 'ArrowDown');
    expect(down.defaultPrevented).toBe(false);
    expect(activeCard(w)).toBeNull();
    expect(q).toBeTruthy();
  });
});
