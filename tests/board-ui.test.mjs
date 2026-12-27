import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';

const html = readFileSync('out/index.html', 'utf8');
const app = readFileSync('public/home-v3.js', 'utf8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf8'));

// The redesigned home server-renders its first cards, so the board is usable
// before any script or fetch resolves. These tests exercise the shipped
// script across both reduced-motion settings.
it.each([true, false])('keeps the board usable while counts load (reduced motion %s)', async (reduce) => {
  const { window } = new JSDOM(html, {
    url: 'https://agent-jobs.pages.dev/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { document } = window;
  const jobs = data.jobs.filter((j) => j.status !== 'closed').slice(0, 30).map((job, i) => ({ ...job, featured: i === 0 }));
  const cards = document.querySelector('[data-cards]');
  try {
    window.matchMedia = (query) => ({ matches: reduce && query.includes('reduced-motion') });
    window.scrollTo = () => {};
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.fetch = async (url) => {
      const u = String(url || '');
      if (u.includes('company-logos.json')) return { ok: true, status: 200, json: async () => ({}) };
      if (u.includes('topics.json')) return { ok: true, status: 200, json: async () => [] };
      return { ok: true, status: 200, json: async () => ({ ...data, jobs }) };
    };

    // Before any script runs, SSR cards are already on the page with real links.
    const ssrCards = cards.querySelectorAll('article.card');
    expect(ssrCards.length).toBeGreaterThan(0);
    const applyLink = ssrCards[0].querySelector('a[target="_blank"]');
    expect(applyLink && /^https?:\/\//.test(applyLink.getAttribute('href') || '')).toBe(true);

    window.eval(app);
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Once data lands, the client renders from the payload and the count line updates.
    const hydrated = cards.querySelectorAll('article.card');
    expect(hydrated.length).toBeGreaterThan(0);
    expect(hydrated[0].getAttribute('data-id')).toBeTruthy();
    expect(hydrated[0].querySelector('a[target="_blank"]').getAttribute('href')).toMatch(/^https?:\/\//);
    const shownEl = document.querySelector('[data-shown]');
    expect(shownEl && shownEl.textContent).toBeTruthy();
    expect(hydrated[0].querySelector('.co').textContent.length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[data-nav-saved]')).toHaveLength(1);
  } finally {
    window.close();
  }
});
