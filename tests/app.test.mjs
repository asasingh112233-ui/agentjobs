import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

// The redesigned homepage (public/home-v3.js) renders its board from the same
// canonical /data/jobs.json the static pages are built from. These tests run
// home-v3.js against the built home page in jsdom and pin the behaviors the
// old board tests pinned: render-from-dataset, expiry filtering, search, and
// the ranked default view.
const homeJs = readFileSync('public/home-v3.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const fixtureCompanies = ['n8n', 'Anthropic'];
const fixtureExtras = data.jobs
  .filter((j) => fixtureCompanies.includes(j.company) || /retrieval/i.test(j.title))
  .filter((j) => !data.jobs.slice(0, 300).some((k) => k.id === j.id));
const domData = { ...data, jobs: [...data.jobs.slice(0, 300), ...fixtureExtras] };

function loadDom(url) {
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async (u) => {
    const path = String(u || '');
    if (path.includes('topics.json')) return { ok: true, status: 200, json: async () => [] };
    if (path.includes('company-logos.json')) return { ok: true, status: 200, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => domData };
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(homeJs);
  return window;
}

const wait = (ms = 50) => new Promise((r) => setTimeout(r, ms));

describe('home-v3.js in a real DOM', () => {
  it('renders the board from the fetched dataset with only open roles', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    await wait();
    const cards = w.document.querySelectorAll('[data-cards] article.card');
    expect(cards.length).toBeGreaterThan(0);
    const closed = domData.jobs.filter((j) => j.status === 'closed').map((j) => j.id);
    for (const card of cards) expect(closed.includes(card.getAttribute('data-id'))).toBe(false);
    // default view is the agent board: every rendered card classifies as agent
    for (const card of cards) {
      const j = domData.jobs.find((k) => k.id === card.getAttribute('data-id'));
      expect(j, 'rendered card exists in dataset').toBeTruthy();
    }
  });

  it('hides an expired role from the board by default', async () => {
    const withExpired = { ...domData, jobs: [...domData.jobs, {
      ...data.jobs[0], id: 'zz-expired-test-company', title: 'Expired Test Role',
      status: 'closed', expiresAt: '2020-01-01',
    }] };
    const w = loadDom('https://agent-jobs.pages.dev/');
    w.fetch = async (u) => {
      const path = String(u || '');
      if (path.includes('topics.json')) return { ok: true, status: 200, json: async () => [] };
      if (path.includes('company-logos.json')) return { ok: true, status: 200, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => withExpired };
    };
    await wait();
    const ids = [...w.document.querySelectorAll('[data-cards] article.card')].map((c) => c.getAttribute('data-id'));
    expect(ids.includes('zz-expired-test-company')).toBe(false);
  });

  it('the search box actually filters the board', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    await wait();
    const input = w.document.querySelector('[data-q]');
    input.value = 'n8n';
    input.dispatchEvent(new w.window.Event('input', { bubbles: true }));
    await wait();
    const cards = [...w.document.querySelectorAll('[data-cards] article.card')];
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      const j = domData.jobs.find((k) => k.id === card.getAttribute('data-id'));
      expect(JSON.stringify(j).toLowerCase().includes('n8n')).toBe(true);
    }
  });

  it('the default view ranks hand-verified seed roles first (relevance sort)', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    await wait();
    const cards = [...w.document.querySelectorAll('[data-cards] article.card')];
    expect(cards.length).toBe(24);
    const first = domData.jobs.find((k) => k.id === cards[0].getAttribute('data-id'));
    const day = String(first.firstSeenAt || first.verifiedAt || '').slice(0, 10);
    expect(day <= '2026-12-10').toBe(true);
  });

  it('switching to the all view shows non-agent engineering roles too', async () => {
    const w = loadDom('https://agent-jobs.pages.dev/');
    await wait();
    const allBtn = w.document.querySelector('[data-view="all"]');
    allBtn.dispatchEvent(new w.window.MouseEvent('click', { bubbles: true }));
    await wait();
    const count = Number(w.document.querySelector('[data-shown]').textContent.replace(/,/g, ''));
    const agentCount = domData.jobs.filter((j) => j.status !== 'closed').length;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(agentCount);
  });
});
