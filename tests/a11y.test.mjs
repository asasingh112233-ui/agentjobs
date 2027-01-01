import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const homeJs = readFileSync('public/home-v3.js', 'utf-8');
const homeCss = readFileSync('app/home-ref.css', 'utf-8');
const v2Css = readFileSync('app/v2.css', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const ssrHtml = readFileSync('out/index.html', 'utf-8');
const ssrIds = [...new Set([...ssrHtml.matchAll(/<article[^>]*data-id="([^"]+)"/g)].map((m) => m[1]))];
const ssrJobs = ssrIds.map((id) => data.jobs.find((j) => String(j.id) === id)).filter(Boolean);
const domData = {
  ...data,
  jobs: ssrJobs.map((j, i) => ({ ...j, featured: i === 0 })),
};

async function tick(w) {
  await new Promise((resolve) => setTimeout(resolve, 60));
}

function loadDom(url = 'https://agent-jobs.pages.dev/', script = homeJs) { // redesigned home: SSR-first home-v3
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  // jsdom does not implement the dialog API; polyfill open/close semantics
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.show = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.requestAnimationFrame = (cb) => { cb(); return 1; };
  window.cancelAnimationFrame = () => {};
  window.eval(script);
  return window;
}

function parseBlockTokens(css, selectorPattern) {
  const m = css.match(selectorPattern);
  if (!m) throw new Error(`Missing CSS block for ${selectorPattern}`);
  const tokens = {};
  for (const [, name, value] of m[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens[name] = value.trim();
  }
  return tokens;
}

function parseColor(raw) {
  const s = raw.trim();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], a: 1 };
  }
  const rgba = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgba) {
    return {
      rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])],
      a: rgba[4] === undefined ? 1 : Number(rgba[4]),
    };
  }
  throw new Error(`Unsupported color token: ${raw}`);
}

function composite(fg, bgRgb) {
  if (fg.a >= 1) return fg.rgb;
  return fg.rgb.map((c, i) => Math.round(c * fg.a + bgRgb[i] * (1 - fg.a)));
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgRaw, bgRaw) {
  const bg = parseColor(bgRaw);
  const fg = parseColor(fgRaw);
  const fgRgb = composite(fg, bg.rgb);
  const l1 = luminance(fgRgb);
  const l2 = luminance(bg.rgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('accessibility: markup, ARIA, keyboard & live regions', () => {
  it('renders a skip-to-content link targeting focusable #main and labeled controls', () => {
    const w = loadDom();
    const doc = w.document;
    const skip = doc.querySelector('a.sr-only.focus\\:not-sr-only, a.skip-link');
    expect(skip, 'skip link').toBeTruthy();
    expect(skip.getAttribute('href')).toBe('#main');
    const main = doc.querySelector('#main');
    expect(main).toBeTruthy();
    expect(main.getAttribute('tabindex')).toBe('-1');

    for (const sel of ['[data-sort]', '[data-topic]', '[data-company]', '[data-place]', '[data-salary]']) {
      const el = doc.querySelector(sel);
      expect(el, sel).toBeTruthy();
      const wrapLabel = el.closest('label');
      const named = (wrapLabel && wrapLabel.textContent.trim().length > 0)
        || el.getAttribute('aria-label')
        || el.getAttribute('aria-labelledby');
      expect(named, sel + ' has an accessible name').toBeTruthy();
    }
    /* No label element wraps more than one labelable control: a compound label
     * mashes both controls' names together. The company filter input is
     * separately named and points at the select it narrows. */
    for (const l of doc.querySelectorAll('label')) {
      expect(l.querySelectorAll('input,select,textarea').length, 'label wraps at most one control').toBeLessThanOrEqual(1);
    }
    const coFilter = doc.querySelector('[data-company-filter]');
    expect(coFilter?.getAttribute('aria-label')).toBe('Filter the company list');
    expect(coFilter?.getAttribute('aria-controls')).toBe('aj-company-select');
    expect(doc.querySelector('[data-company]')?.getAttribute('aria-labelledby')).toBe('aj-company-label');
    expect(doc.getElementById('aj-company-label')?.textContent.trim()).toBe('Company');
    const q = doc.querySelector('[data-q]');
    expect(q.getAttribute('aria-label')).toBeTruthy();
    expect(doc.querySelector('[data-detail-dlg]')?.getAttribute('aria-label')).toBeTruthy();
    const toast = doc.querySelector('[data-toast]');
    expect(toast?.getAttribute('aria-live')).toBe('polite');
    expect(toast?.getAttribute('role')).toBe('status');
    const meta = doc.querySelector('.result-meta');
    expect(meta?.getAttribute('aria-live')).toBe('polite');
    expect([...doc.querySelectorAll('label')].some((l) => /Search full job descriptions/.test(l.textContent))).toBe(true);
    expect([...doc.querySelectorAll('label')].some((l) => /roles without a listed salary/.test(l.textContent))).toBe(true);
  });

  it('announces visible result count on search and filter changes via the polite live region', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/', homeJs);
    await tick(w);
    const doc = w.document;
    const meta = doc.querySelector('.result-meta');
    const total = meta.textContent.match(/of ([\d,]+) roles/)[1];
    expect(meta.getAttribute('aria-live')).toBe('polite');
    expect(meta.textContent).toContain('Showing');

    const q = doc.querySelector('[data-q]');
    q.value = 'zzzznotfoundzzz';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    await tick(w);
    expect(doc.querySelector('[data-shown]').textContent).toBe('0');
    expect(doc.querySelector('[data-more]').style.display).toBe('none');

    q.value = '';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    await tick(w);
    expect(Number(doc.querySelector('[data-shown]').textContent.replace(/,/g, ''))).toBeGreaterThan(0);
    expect(meta.textContent).toContain('of ' + total + ' roles');

    // switch to the all-roles view first so the mode chip filters the whole payload
    doc.querySelector('.seg [data-view="all"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await tick(w);
    // pick a mode chip the mock data actually has roles for
    const modeFor = (m) => domData.jobs.some((j) => String(j.workMode || '').toLowerCase().replace(/[^a-z]/g, '').includes(m.toLowerCase())) ? m : null;
    const mode = ['Remote', 'Hybrid', 'On-site'].map(modeFor).find(Boolean);
    const modeChip = doc.querySelector('[data-mode="' + mode + '"]');
    modeChip.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await tick(w);
    const shown = Number(doc.querySelector('[data-shown]').textContent.replace(/,/g, ''));
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(Number(total.replace(/,/g, '')));
  });

  it('keeps a sensible keyboard tab order with no positive tabindex', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/', homeJs);
    await tick(w);
    const doc = w.document;
    const all = [...doc.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')];
    expect(all.filter((el) => Number(el.getAttribute('tabindex')) > 0)).toEqual([]);
    expect(all[0].getAttribute('href')).toBe('#main');
    const seg = doc.querySelector('.seg [data-view="agent"]');
    const search = doc.querySelector('[data-q]');
    const chip = doc.querySelector('[data-mode="Remote"]');
    expect(seg.compareDocumentPosition(search) & w.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(search.compareDocumentPosition(chip) & w.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const card = doc.querySelector('[data-cards] article.card');
    const focusables = [...card.querySelectorAll('a[href], button')];
    expect(focusables.length).toBeGreaterThanOrEqual(3);
    expect(focusables.every((el) => Number(el.getAttribute('tabindex') || 0) <= 0)).toBe(true);
  });

  it('labels SSR job cards and their Details/Apply/Save actions', () => {
    const doc = new JSDOM(readFileSync('out/index.html', 'utf-8')).window.document;
    const cards = [...doc.querySelectorAll('[data-cards] article.card')];
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards.slice(0, 10)) {
      const star = card.querySelector('button.star');
      expect(star.getAttribute('aria-label')).toMatch(/^(Save|Unsave) /);
      expect(star.getAttribute('aria-pressed')).toMatch(/^(true|false)$/);
      expect(card.querySelector('button[data-details]')?.textContent).toBe('Details');
      const apply = card.querySelector('a.btn-dark');
      expect(apply.textContent.trim()).toMatch(/^Apply/);
      expect(apply.getAttribute('href')).toMatch(/^https:\/\//);
      expect(apply.getAttribute('rel')).toContain('noopener');
    }
  });

  it('labels client-rendered cards, actions, and save toggles the same way', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/', homeJs);
    await tick(w);
    const doc = w.document;
    const card = doc.querySelector('[data-cards] article.card');
    expect(card).toBeTruthy();
    expect(card.querySelector('button.star')?.getAttribute('aria-label')).toMatch(/^(Save|Unsave) /);
    expect(card.querySelector('button[data-details]')?.textContent).toBe('Details');
    expect(card.querySelector('a.btn-dark')?.textContent.trim()).toMatch(/^Apply/);
    // toggling save flips aria-pressed and the star fill
    const star = card.querySelector('button.star');
    star.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await tick(w);
    // renderList re-renders the grid on save, so read the live node
    const starNow = doc.querySelector('[data-cards] article.card button.star');
    expect(starNow.getAttribute('aria-pressed')).toBe('true');
  });

  it('announces save/unsave and filter reset via the polite toast', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/', homeJs);
    await tick(w);
    const doc = w.document;
    const toastEl = doc.querySelector('[data-toast]');
    const star = doc.querySelector('[data-cards] article.card button.star');
    star.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await tick(w);
    expect(toastEl.hidden).toBe(false);
    expect(toastEl.textContent).toContain('Saved');

    const reset = doc.querySelector('[data-reset]');
    const q = doc.querySelector('[data-q]');
    q.value = 'anthropic';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    await tick(w);
    expect(reset.disabled).toBe(false);
    reset.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await tick(w);
    expect(q.value).toBe('');
    expect(reset.disabled).toBe(true);
  });

  it('opens the native details dialog and closes it cleanly', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/', homeJs);
    await tick(w);
    const doc = w.document;
    const dlg = doc.querySelector('[data-detail-dlg]');
    expect(dlg.getAttribute('aria-label')).toBeTruthy();
    const known = new Set(domData.jobs.map((j) => String(j.id)));
    const btn = [...doc.querySelectorAll('[data-cards] article.card button[data-details]')].find((b) => known.has(b.getAttribute('data-details')));
    btn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    expect(dlg.open).toBe(true);
    expect(dlg.querySelector('h2')?.textContent.length).toBeGreaterThan(0);
    expect(dlg.querySelector('[data-dlg-x]')).toBeTruthy();
    dlg.querySelector('[data-dlg-x]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    expect(dlg.open).toBe(false);
    expect(dlg.querySelector('[data-dlg-body]').innerHTML).toBe('');
  });
});

describe('accessibility: visible focus indicators on every control and role card (redesigned home)', () => {
  const refCss = readFileSync('app/home-ref.css', 'utf-8');
  it('home-ref.css gives every control a visible focus ring and cards a focus-within ring', () => {
    expect(refCss).toMatch(/:focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid/);
    expect(refCss).toMatch(/\.card:focus-within/);
  });

  it('role cards show a visible focus ring when any action inside them is focused', async () => {
    const re = /\.card:focus-within\s*,?\s*\.tile:focus-within\s*\{[^}]*outline\s*:\s*2px\s+solid/;
    expect(refCss).toMatch(re);
    const doc = new JSDOM(readFileSync('out/index.html', 'utf-8')).window.document;
    const card = doc.querySelector('[data-cards] article.card');
    expect(card).toBeTruthy();
    const focusables = [...card.querySelectorAll('a[href], button')];
    expect(focusables.length).toBeGreaterThan(0);
  });

  it('v2.css gives links, buttons, inputs, selects, textareas and tabbable controls a visible focus ring', () => {
    expect(v2Css).toMatch(/a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible, \[tabindex\]:focus-visible/);
    for (const cls of ['btn-primary', 'btn-secondary', 'btn-details', 'btn-apply', 'pill', 'co-filter-btn', 'save-btn', 'share-btn', 'fresh-card', 'job-link']) {
      expect(v2Css, `${cls} focus`).toContain('.' + cls + ':focus-visible');
    }
    expect(v2Css).toMatch(/\.field:focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--live\)/);
    expect(v2Css).toMatch(/\.controls\s+:is\(button, a, input, select, label\):focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--live\)/);
  });

  it('does not suppress outlines on interactive controls', () => {
    // .cmdk-input resets outline only to immediately provide a focus-visible ring.
    const noOutline = [...v2Css.matchAll(/([^{}]*)\{[^}]*outline\s*:\s*(?:none|0)\b[^}]*\}/g)].map((m) => m[1].trim());
    for (const sel of noOutline) expect(sel).toContain('.cmdk-input');
    expect(v2Css).toMatch(/\.cmdk-input:focus-visible\s*\{[^}]*outline\s*:/);
  });
});

describe('accessibility: app/v2.css theme token WCAG contrast & focus styles', () => {
  const dark = parseBlockTokens(v2Css, /:root\s*\{([^}]+)\}/);
  const light = parseBlockTokens(v2Css, /\[data-theme="light"\]\s*\{([^}]+)\}/);

  it('defines visible :focus-visible and skip-link focus rules', () => {
    expect(v2Css).toMatch(/:focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--live\)/);
    expect(v2Css).toMatch(/\.skip-link:focus[^{]*\{[^}]*transform\s*:\s*translateY\(0\)/);
    expect(v2Css).toMatch(/\.cmdk-input:focus-visible\s*\{[^}]*outline\s*:/);
  });

  for (const [themeName, tokens] of [['dark (emerald)', dark], ['light', light]]) {
    it(`${themeName} text, semantic, focus, and boundary tokens meet WCAG AA`, () => {
      const surfaces = ['--bg', '--surface-1', '--surface-2', '--surface-3'];
      const textTokens = ['--text', '--text-2', '--muted', '--live', '--featured-fg', '--saved-fg', '--dead-fg'];
      for (const fg of textTokens) {
        for (const bg of surfaces) {
          const r = contrastRatio(tokens[fg], tokens[bg]);
          expect(r, `${themeName}: ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]})`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrastRatio(tokens['--primary-ink'], tokens['--primary-bg']), `${themeName}: primary`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens['--primary-ink'], tokens['--primary-hover']), `${themeName}: primary hover`).toBeGreaterThanOrEqual(4.5);

      const softPairs = [
        ['--live', '--live-soft'],
        ['--featured-fg', '--featured-soft'],
        ['--saved-fg', '--saved-soft'],
        ['--dead-fg', '--dead-soft'],
      ];
      for (const [fg, soft] of softPairs) {
        for (const base of ['--surface-1', '--surface-2']) {
          const softComp = composite(parseColor(tokens[soft]), parseColor(tokens[base]).rgb);
          const softHex = `rgb(${softComp.join(', ')})`;
          const r = contrastRatio(tokens[fg], softHex);
          expect(r, `${themeName}: ${fg} on ${soft} over ${base}`).toBeGreaterThanOrEqual(4.5);
        }
      }

      for (const bg of surfaces) {
        expect(contrastRatio(tokens['--live'], tokens[bg]), `${themeName}: focus ring --live on ${bg}`).toBeGreaterThanOrEqual(3.0);
        expect(contrastRatio(tokens['--border-strong'], tokens[bg]), `${themeName}: UI border --border-strong on ${bg}`).toBeGreaterThanOrEqual(3.0);
      }
    });
  }
});
