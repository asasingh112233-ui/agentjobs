import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';

const html = readFileSync('out/index.html', 'utf8');
const app = readFileSync('out/app.js', 'utf8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf8'));

// Exercise the shipped script, including the discovery filters added at export.
it.each([true, false])('keeps the board usable while counts load (reduced motion %s)', async (reduce) => {
  const { window } = new JSDOM(html, {
    url: 'https://agent-jobs.pages.dev/#/?view=all',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { document } = window;
  const jobs = data.jobs.slice(0, 3).map((job, i) => ({ ...job, featured: i === 0 }));
  const list = document.querySelector('#list');
  try {
    window.matchMedia = (query) => ({ matches: reduce && query.includes('reduced-motion') });
    window.scrollTo = () => {};
    window.fetch = async () => ({ ok: true, json: async () => ({ ...data, jobs }) });
    window.eval(app);
    expect(list.getAttribute('aria-busy')).toBe('true');
    expect(list.querySelector('.job-link').getAttribute('href')).toMatch(/^\/jobs\//);
    expect(document.querySelectorAll('.pcnt:empty')).toHaveLength(8);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(list.getAttribute('aria-busy')).toBe('false');
    expect(document.querySelectorAll('.pcnt:empty')).toHaveLength(0);
    expect(document.querySelector('#stat-roles').textContent).toBe(String(jobs.length));
    expect(Boolean(document.querySelector('#stat-roles .count-roll'))).toBe(!reduce);
    expect(document.querySelectorAll('.featured-card .border-trail[aria-hidden="true"]')).toHaveLength(1);
    expect(list.querySelectorAll('.ledger-row')).toHaveLength(jobs.length - 1);

    expect(document.querySelectorAll('.top-nav a[href="/jobs/remote/"]')).toHaveLength(1);
    expect(document.querySelectorAll('#fcategory')).toHaveLength(1);
    const category = document.querySelector('#fcategory');
    category.selectedIndex = 1;
    category.dispatchEvent(new window.Event('change'));
    expect(window.location.hash).toContain('category=' + category.value);
    document.querySelector('#clear').click();
    expect(category.value).toBe('');
  } finally {
    window.close();
  }
});
