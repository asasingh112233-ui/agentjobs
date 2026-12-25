import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { companiesAll, companySlug, sortCompanies, COMPANY_SORTS } from '../lib/companies.mjs';
import { isOpenJob } from '../lib/job-discovery';

const companiesScript = readFileSync('public/companies.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const v2Css = readFileSync('app/v2.css', 'utf-8');

const expectedOpenOrder = () => {
  const by = new Map();
  for (const job of data.jobs) {
    const name = job.company;
    if (!by.has(name)) by.set(name, { name, open: 0, total: 0 });
    const c = by.get(name);
    c.total += 1;
    if (isOpenJob(job)) c.open += 1;
  }
  return [...by.values()].sort((a, b) => (b.open - a.open) || (b.total - a.total) || a.name.localeCompare(b.name)).map((c) => c.name);
};

function loadCompanies(search = '') {
  const html = readFileSync('out/companies/index.html', 'utf-8');
  const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/companies/' + search, runScripts: 'outside-only' });
  const { window } = dom;
  window.eval(companiesScript);
  return window;
}

function listedNames(window) {
  return [...window.document.querySelectorAll('#companies-list > li')].map((li) => li.getAttribute('data-name'));
}

describe('/companies index: "Most agent roles open" is the default sort', () => {
  it('lib default sorts by open roles desc with deterministic tie-breaks; A–Z is opt-in', () => {
    expect(COMPANY_SORTS.map((s) => s.label)).toEqual(['Most agent roles open', 'A\u2013Z']);
    const sample = [
      { name: 'Zeta', open: 3, total: 10 },
      { name: 'Alpha', open: 9, total: 9 },
      { name: 'Beta', open: 3, total: 12 },
      { name: 'Gamma', open: 3, total: 10 },
      { name: 'Delta', open: 0, total: 20 },
    ];
    expect(sortCompanies(sample).map((c) => c.name)).toEqual(['Alpha', 'Beta', 'Gamma', 'Zeta', 'Delta']);
    expect(sortCompanies(sample, 'open').map((c) => c.name)).toEqual(['Alpha', 'Beta', 'Gamma', 'Zeta', 'Delta']);
    expect(sortCompanies(sample, 'az').map((c) => c.name)).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma', 'Zeta']);
    expect(sortCompanies(sample, 'bogus').map((c) => c.name)).toEqual(sortCompanies(sample, 'open').map((c) => c.name));

    const all = companiesAll();
    const expected = expectedOpenOrder();
    expect(all.map((c) => c.name)).toEqual(expected);
    // Default order is not alphabetical, and the first company has the most open roles.
    expect(all.map((c) => c.name)).not.toEqual([...all.map((c) => c.name)].sort((a, b) => a.localeCompare(b)));
    const maxOpen = Math.max(...all.map((c) => c.open));
    expect(all[0].open).toBe(maxOpen);
    for (let i = 1; i < all.length; i += 1) expect(all[i - 1].open).toBeGreaterThanOrEqual(all[i].open);
  });

  it('server-renders the list in "Most agent roles open" order and says so', () => {
    const doc = new JSDOM(readFileSync('out/companies/index.html', 'utf-8')).window.document;
    const names = [...doc.querySelectorAll('#companies-list > li')].map((li) => li.querySelector('a').textContent);
    expect(names).toEqual(expectedOpenOrder());
    expect(names).toHaveLength(new Set(data.jobs.map((j) => j.company)).size);
    expect(doc.querySelector('.meta').textContent).toContain('Sorted by most agent roles open.');

    // Every row links to its company page and shows the open/total counts.
    for (const li of [...doc.querySelectorAll('#companies-list > li')].slice(0, 12)) {
      const name = li.getAttribute('data-name');
      const open = Number(li.getAttribute('data-open'));
      const total = Number(li.getAttribute('data-total'));
      expect(li.querySelector('a').getAttribute('href')).toBe('/companies/' + companySlug(name) + '/');
      expect(li.textContent).toContain(open + ' of ' + total + ' open');
      expect(existsSync('out/companies/' + companySlug(name) + '/index.html')).toBe(true);
    }
  });

  it('ships the sort switch hidden without JS, with "Most agent roles open" pressed by default', () => {
    const raw = readFileSync('out/companies/index.html', 'utf-8');
    const doc = new JSDOM(raw).window.document;
    const bar = doc.querySelector('#companies-sort');
    expect(bar).toBeTruthy();
    expect(bar.hasAttribute('hidden')).toBe(true);
    const buttons = [...bar.querySelectorAll('[data-companies-sort]')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Most agent roles open', 'A\u2013Z']);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    expect(bar.querySelector('#companies-sort-status')?.getAttribute('role')).toBe('status');
    for (const file of ['out/companies.html', 'out/companies/index.html']) {
      expect(readFileSync(file, 'utf-8'), file).toContain('src="/companies.js"');
    }
    expect(existsSync('out/companies.js')).toBe(true);
    expect(v2Css).toMatch(/\.sort-bar\s*\{[^}]*display:\s*flex/);
    expect(v2Css).toMatch(/\.sort-opt\[aria-pressed="true"\]\s*\{[^}]*var\(--live-soft\)/);
  });

  it('companies.js reveals the switch, sorts A–Z on demand (URL ?sort=az) and restores the default', () => {
    const w = loadCompanies();
    const doc = w.document;
    const bar = doc.querySelector('#companies-sort');
    const [openBtn, azBtn] = bar.querySelectorAll('[data-companies-sort]');
    const status = doc.querySelector('#companies-sort-status');
    const list = doc.querySelector('#companies-list');
    const openOrder = expectedOpenOrder();

    expect(bar.hidden).toBe(false);
    expect(listedNames(w)).toEqual(openOrder);
    expect(list.getAttribute('data-sort')).toBe('open');
    expect(openBtn.getAttribute('aria-pressed')).toBe('true');
    expect(status.textContent).toBe('Sorted by most agent roles open');

    azBtn.click();
    const azOrder = [...openOrder].sort((a, b) => a.localeCompare(b));
    expect(listedNames(w)).toEqual(azOrder);
    expect(listedNames(w)).not.toEqual(openOrder);
    expect(azBtn.getAttribute('aria-pressed')).toBe('true');
    expect(openBtn.getAttribute('aria-pressed')).toBe('false');
    expect(azBtn.classList.contains('is-active')).toBe(true);
    expect(status.textContent).toBe('Sorted A\u2013Z');
    expect(list.getAttribute('data-sort')).toBe('az');
    expect(w.location.search).toBe('?sort=az');

    openBtn.click();
    expect(listedNames(w)).toEqual(openOrder);
    expect(list.getAttribute('data-sort')).toBe('open');
    expect(openBtn.getAttribute('aria-pressed')).toBe('true');
    expect(azBtn.getAttribute('aria-pressed')).toBe('false');
    expect(status.textContent).toBe('Sorted by most agent roles open');
    expect(w.location.search).toBe('');
  });

  it('honours a shared ?sort=az link on load', () => {
    const w = loadCompanies('?sort=az');
    const doc = w.document;
    const openOrder = expectedOpenOrder();
    const azOrder = [...openOrder].sort((a, b) => a.localeCompare(b));
    expect(listedNames(w)).toEqual(azOrder);
    expect(doc.querySelector('[data-companies-sort="az"]').getAttribute('aria-pressed')).toBe('true');
    expect(doc.querySelector('[data-companies-sort="open"]').getAttribute('aria-pressed')).toBe('false');
    expect(doc.querySelector('#companies-sort').hidden).toBe(false);
  });
});
