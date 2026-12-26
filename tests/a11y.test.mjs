import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const v2Css = readFileSync('app/v2.css', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const domData = {
  ...data,
  jobs: [
    { ...data.jobs[0], featured: true },
    ...data.jobs.slice(1, 15),
  ],
};

function loadDom(url = 'https://agent-jobs.pages.dev/#/?view=all', script = appJs) { // legacy UI assertions run under the reversible all-jobs view
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
  window.HTMLElement.prototype.scrollIntoView = () => {};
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
  it('renders a skip-to-content link targeting focusable #main and clear filter/theme/modal labels', () => {
    const w = loadDom();
    const doc = w.document;
    const skip = doc.querySelector('a.skip-link');
    expect(skip).toBeTruthy();
    expect(skip.getAttribute('href')).toBe('#main');
    const main = doc.querySelector('#main');
    expect(main).toBeTruthy();
    expect(main.getAttribute('tabindex')).toBe('-1');

    for (const id of ['#sort', '#fcompany', '#floc', '#fsalary']) {
      const el = doc.querySelector(id);
      expect(el, id).toBeTruthy();
      expect(el.getAttribute('aria-label'), `${id} aria-label`).toBeTruthy();
    }
    expect(doc.querySelector('[data-theme-toggle]')?.getAttribute('aria-label')).toBeTruthy();
    expect(doc.querySelector('#q-clear')?.getAttribute('aria-label')).toBeTruthy();
    expect(doc.querySelector('#closex')?.getAttribute('aria-label')).toBeTruthy();
    expect(doc.querySelector('#toast-stack')?.getAttribute('aria-live')).toBe('polite');
    expect(doc.querySelector('#count')?.getAttribute('aria-live')).toBe('polite');
    expect(doc.querySelector('#count')?.getAttribute('role')).toBe('status');
    expect(doc.querySelector('#count')?.getAttribute('aria-atomic')).toBe('true');
    expect(doc.querySelector('label[for="finclunsal"]')).toBeTruthy();
    expect(doc.querySelector('label[for="fjd"]')?.textContent).toMatch(/Search full job descriptions/);
    expect(doc.querySelector('#fjd')?.getAttribute('aria-describedby')).toBe('jd-status');
    expect(doc.querySelector('#jd-status')?.getAttribute('aria-live')).toBe('polite');
    expect(doc.querySelector('#fcategory')?.getAttribute('aria-label')).toBe('Filter by category');
  });

  it('announces visible result count on search and filter changes via the polite live region', () => {
    const w = loadDom();
    w.applyData(domData);
    const doc = w.document;
    const count = doc.querySelector('#count');
    const total = domData.jobs.length;
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(count.textContent.replace(/\s+/g, ' ')).toContain(`Showing ${total} verified roles`);

    const q = doc.querySelector('#q');
    q.value = 'zzzznotfoundzzz';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect(count.textContent.replace(/\s+/g, ' ')).toContain(`Showing 0 of ${total} roles`);

    q.value = '';
    q.dispatchEvent(new w.Event('input', { bubbles: true }));
    expect(count.textContent.replace(/\s+/g, ' ')).toContain(`Showing ${total} verified roles`);

    const remotePill = doc.querySelector('#mode-pills [data-mode="Remote"]');
    expect(remotePill).toBeTruthy();
    remotePill.click();
    const shown = w.visible().length;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(total);
    expect(count.textContent.replace(/\s+/g, ' ')).toContain(`Showing ${shown} of ${total} roles`);
  });

  it('keeps a sensible keyboard tab order with no positive tabindex and logical control sequence', () => {
    const w = loadDom();
    w.applyData(domData);
    const doc = w.document;
    const all = [...doc.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')];
    expect(all.filter((el) => Number(el.getAttribute('tabindex')) > 0)).toEqual([]);

    const first = all[0];
    expect(first.className).toContain('skip-link');
    expect(first.getAttribute('href')).toBe('#main');
    expect(doc.querySelector('#main').getAttribute('tabindex')).toBe('-1');

    const orderIds = ['view-pills', 'q', 'q-clear', 'sort', 'mode-pills', 'sen-pills', 'fcategory', 'fcompany', 'floc', 'fsalary', 'finclunsal', 'fjd', 'save-search-btn', 'clear'];
    const nodes = orderIds.map((id) => doc.getElementById(id));
    for (const n of nodes) expect(n, 'missing control').toBeTruthy();
    for (let i = 0; i < nodes.length - 1; i++) {
      const rel = nodes[i].compareDocumentPosition(nodes[i + 1]);
      expect(rel & w.Node.DOCUMENT_POSITION_FOLLOWING, `${orderIds[i]} before ${orderIds[i + 1]}`).toBeTruthy();
    }

    const row = doc.querySelector('#list article.ledger-row');
    expect(row).toBeTruthy();
    const focusables = [...row.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')];
    expect(focusables.length).toBeGreaterThanOrEqual(6);
    expect(focusables.every((el) => Number(el.getAttribute('tabindex') || 0) <= 0)).toBe(true);
    const classes = focusables.map((el) => el.className);
    expect(classes.findIndex((c) => c.includes('co-filter-btn'))).toBe(0);
    expect(classes.findIndex((c) => c.includes('job-link'))).toBeGreaterThan(0);
    expect(classes.findIndex((c) => c.includes('btn-details'))).toBeGreaterThan(0);
    expect(classes.findIndex((c) => c.includes('btn-apply'))).toBeGreaterThan(0);
    expect(classes.findIndex((c) => c.includes('save-btn'))).toBe(focusables.length - 1);
  });

  it('labels SSR job cards and their Details/Apply actions', () => {
    const html = readFileSync('out/index.html', 'utf-8');
    const doc = new JSDOM(html).window.document;
    const cards = [...doc.querySelectorAll('#list article.ledger-row')];
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards.slice(0, 10)) {
      expect(card.getAttribute('aria-label')).toMatch(/\S+\s+at\s+\S+/);
      expect(card.querySelector('.btn-details')?.getAttribute('aria-label')).toMatch(/^Details for /);
      expect(card.querySelector('.btn-apply')?.getAttribute('aria-label')).toMatch(/^Apply to /);
    }
  });

  it('labels client-rendered featured and ledger cards, actions, share groups, and save toggles', () => {
    const w = loadDom();
    w.applyData(domData);
    const featured = w.document.querySelector('#featured-list article.featured-card');
    expect(featured).toBeTruthy();
    expect(featured.getAttribute('aria-label')).toMatch(/\(Featured\)$/);
    expect(featured.querySelector('.co-filter-btn')?.getAttribute('aria-label')).toMatch(/^Filter by /);
    expect(featured.querySelector('.btn-details')?.getAttribute('aria-label')).toMatch(/^Details for /);
    expect(featured.querySelector('.btn-apply')?.getAttribute('aria-label')).toMatch(/^Apply to /);
    expect(featured.querySelector('.share-group')?.getAttribute('role')).toBe('group');
    expect(featured.querySelector('.save-btn')?.getAttribute('aria-label')).toMatch(/^Save /);

    const row = w.document.querySelector('#list article.ledger-row');
    expect(row).toBeTruthy();
    expect(row.getAttribute('aria-label')).toMatch(/\S+ at \S+/);
    expect(row.querySelector('.co-filter-btn')?.getAttribute('aria-label')).toMatch(/^Filter by /);
    expect(row.querySelector('.btn-details')?.getAttribute('aria-label')).toMatch(/^Details for /);
    expect(row.querySelector('.btn-apply')?.getAttribute('aria-label')).toMatch(/^Apply to /);
    expect(row.querySelector('.share-group')?.getAttribute('role')).toBe('group');
    expect(row.querySelector('.save-btn')?.getAttribute('aria-label')).toMatch(/^Save /);
  });

  it('announces save/unsave, saved-filter toggle, and reset-filters via aria-live toasts', () => {
    const w = loadDom();
    w.initSavedUi();
    w.applyData(domData);
    const targetJob = domData.jobs[1];
    const saveBtn = w.document.querySelector(`[data-save-id="${targetJob.id}"]`);
    expect(saveBtn).toBeTruthy();
    expect(saveBtn.getAttribute('aria-pressed')).toBe('false');

    w.toggleSaved(targetJob.id);
    expect(w.document.querySelector(`[data-save-id="${targetJob.id}"]`).getAttribute('aria-pressed')).toBe('true');
    expect(w.document.querySelector(`[data-save-id="${targetJob.id}"]`).getAttribute('aria-label')).toMatch(/^Remove .+ from saved$/);
    expect(w.document.querySelector('#toast-stack')?.textContent).toContain('Saved to your shortlist');

    const savedChip = w.document.querySelector('#saved-toggle');
    expect(savedChip).toBeTruthy();
    expect(savedChip.getAttribute('aria-pressed')).toBe('false');
    savedChip.click();
    expect(savedChip.getAttribute('aria-pressed')).toBe('true');
    expect(w.document.querySelector('#toast-stack')?.textContent).toContain('Showing saved jobs only');
    expect(w.document.querySelector('#clear').disabled).toBe(false);

    w.resetFilters(true);
    expect(savedChip.getAttribute('aria-pressed')).toBe('false');
    expect(w.document.querySelector('#toast-stack')?.textContent).toContain('Filters reset');

    w.toggleSaved(targetJob.id);
    expect(w.document.querySelector(`[data-save-id="${targetJob.id}"]`).getAttribute('aria-pressed')).toBe('false');
    expect(w.document.querySelector('#toast-stack')?.textContent).toContain('Removed from saved');
  });

  it('traps Tab inside the job modal and restores focus to the re-rendered trigger on close', () => {
    const w = loadDom();
    w.applyData(domData);
    const job = domData.jobs[1];
    const trigger = w.document.querySelector(`#list a.btn-details[href="#/job/${encodeURIComponent(job.id)}"]`);
    expect(trigger).toBeTruthy();
    trigger.focus();
    expect(w.document.activeElement).toBe(trigger);

    w.location.hash = `#/job/${encodeURIComponent(job.id)}`;
    w.route();
    const closeBtn = w.document.querySelector('#closex');
    expect(w.document.activeElement).toBe(closeBtn);

    // Shift+Tab from first element wraps to last focusable inside modal.
    closeBtn.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(w.document.querySelector('#overlay .sheet').contains(w.document.activeElement)).toBe(true);
    expect(w.document.activeElement).not.toBe(closeBtn);

    // Tab from last element wraps back to first (#closex).
    w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(w.document.activeElement).toBe(closeBtn);

    // Closing re-renders the board and restores focus to the matching card link.
    w.location.hash = '#/';
    w.route();
    expect(w.document.activeElement?.getAttribute('href')).toBe(`#/job/${encodeURIComponent(job.id)}`);
  });
});

describe('accessibility: visible focus indicators on every control and role card', () => {
  const homeCss = readFileSync('app/home.css', 'utf-8');
  it('v2.css gives links, buttons, inputs, selects, textareas and tabbable controls a visible focus ring', () => {
    expect(v2Css).toMatch(/a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible, \[tabindex\]:focus-visible/);
    for (const cls of ['btn-primary', 'btn-secondary', 'btn-details', 'btn-apply', 'pill', 'co-filter-btn', 'save-btn', 'share-btn', 'fresh-card', 'job-link']) {
      expect(v2Css, `${cls} focus`).toContain('.' + cls + ':focus-visible');
    }
    expect(v2Css).toMatch(/\.field:focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--live\)/);
    expect(v2Css).toMatch(/\.controls\s+:is\(button, a, input, select, label\):focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--live\)/);
  });

  it('role cards show a visible focus ring when any action inside them is focused', () => {
    const re = /:is\(\.ledger-row, \.featured-card, \.fresh-card\):focus-within\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--live\)/;
    expect(v2Css).toMatch(re);
    expect(homeCss).toMatch(re);
    const w = loadDom();
    w.applyData(domData);
    for (const sel of ['#list article.ledger-row', '#featured-list article.featured-card']) {
      const card = w.document.querySelector(sel);
      expect(card, sel).toBeTruthy();
      const focusables = [...card.querySelectorAll('a[href], button, input, select, [tabindex]')];
      expect(focusables.length, sel + ' focusable controls').toBeGreaterThan(0);
    }
    const fresh = w.document.querySelector('a.fresh-card');
    expect(fresh).toBeTruthy();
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
