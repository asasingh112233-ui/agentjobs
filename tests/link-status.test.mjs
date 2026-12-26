import { describe, it, expect } from 'vitest';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import {
  classifyLinkStatus,
  isDeadLinkStatus,
  checkApplyLinks,
  DEFAULT_USER_AGENT,
} from '../scripts/check_apply_links.mjs';

const appJs = readFileSync('public/app.js', 'utf-8');
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const domData = { ...data, jobs: data.jobs.slice(0, 20) };

function loadDom(url = 'https://agent-jobs.pages.dev/') {
  if (url && !url.includes('#')) url += '#/?view=all'; // legacy board assertions run under the reversible all-jobs view
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(appJs);
  return window;
}

describe('apply-link status classifier', () => {
  it('classifies ok, dead (404/410/5xx/timeout), and unknown statuses accurately', () => {
    for (const s of [200, 204, 301, 302, 308]) {
      expect(classifyLinkStatus(s), String(s)).toBe('ok');
      expect(isDeadLinkStatus(s), String(s)).toBe(false);
    }
    for (const s of [404, 410, 500, 502, 503, 504, '404', '503', 'timeout', 'Timeout']) {
      expect(classifyLinkStatus(s), String(s)).toBe('dead');
      expect(isDeadLinkStatus(s), String(s)).toBe(true);
    }
    for (const s of [401, 403, 429, 400, 'error', 'error:ENOTFOUND', null, undefined, '']) {
      expect(classifyLinkStatus(s), String(s)).toBe('unknown');
      expect(isDeadLinkStatus(s), String(s)).toBe(false);
    }
  });

  it('keeps public/app.js classifier in sync with scripts/check_apply_links.mjs', () => {
    const w = loadDom();
    const cases = [200, 301, 401, 403, 404, 410, 429, 500, 503, 'timeout', 'error', null];
    for (const s of cases) {
      expect(w.classifyLinkStatus(s), String(s)).toBe(classifyLinkStatus(s));
    }
  });

  it('checks URLs via GET with a browser-like UA, handles timeouts, and outputs {status, checked_at}', async () => {
    const seen = [];
    const server = createServer((req, res) => {
      seen.push({ method: req.method, url: req.url, ua: req.headers['user-agent'] });
      if (req.url === '/ok') { res.writeHead(200); res.end('ok'); return; }
      if (req.url === '/gone') { res.writeHead(410); res.end('gone'); return; }
      if (req.url === '/err') { res.writeHead(502); res.end('bad gateway'); return; }
      if (req.url === '/slow') { setTimeout(() => { if (!res.writableEnded) { res.writeHead(200); res.end('late'); } }, 1500); return; }
      res.writeHead(404); res.end('not found');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    try {
      const results = await checkApplyLinks(
        [`${base}/ok`, `${base}/missing`, `${base}/gone`, `${base}/err`, `${base}/slow`],
        { concurrency: 3, timeoutMs: 500, now: () => '2026-12-22T01:45:00Z' },
      );
      expect(results[`${base}/ok`]).toEqual({ status: 200, checked_at: '2026-12-22T01:45:00Z' });
      expect(results[`${base}/missing`]).toEqual({ status: 404, checked_at: '2026-12-22T01:45:00Z' });
      expect(results[`${base}/gone`]).toEqual({ status: 410, checked_at: '2026-12-22T01:45:00Z' });
      expect(results[`${base}/err`]).toEqual({ status: 502, checked_at: '2026-12-22T01:45:00Z' });
      expect(results[`${base}/slow`]).toEqual({ status: 'timeout', checked_at: '2026-12-22T01:45:00Z' });
      expect(seen.every((r) => r.method === 'GET')).toBe(true);
      expect(seen.every((r) => r.ua === DEFAULT_USER_AGENT && /Mozilla\/5\.0/.test(r.ua))).toBe(true);
    } finally {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('hides dead links from the default board and reveals them flagged under ?show-all', () => {
    const statusMap = {
      [domData.jobs[0].applyUrl]: { status: 200, checked_at: '2026-12-22T01:45:00Z' },
      [domData.jobs[1].applyUrl]: { status: 404, checked_at: '2026-12-22T01:45:00Z' },
      [domData.jobs[2].applyUrl]: { status: 200, checkedAt: '2026-12-19T03:01:22Z' },
    };

    // ?show-all reveals the dead link, flagged with its badge, not dropped.
    const all = loadDom('https://agent-jobs.pages.dev/?show-all=1');
    all.applyData(domData);
    all.applyLinkStatus(statusMap);
    expect(all.visible().length).toBe(domData.jobs.filter((j) => j.status !== 'closed').length);
    expect(all.visible().some((j) => j.id === domData.jobs[1].id)).toBe(true);

    const deadCard = all.document.querySelector('[data-link-dead="true"]');
    expect(deadCard).toBeTruthy();
    expect(deadCard.querySelector('.link-status-badge.is-dead')?.textContent).toContain('Dead link (404)');
    expect(deadCard.querySelector('.verified-inline')).toBeNull();

    const badges = [...all.document.querySelectorAll('.link-status-badge.is-ok')].map((el) => el.textContent);
    expect(badges.some((t) => t.includes('link checked Dec 22, 2026'))).toBe(true);
    expect(badges.some((t) => t.includes('link checked Dec 19, 2026'))).toBe(true);

    // The default board hides the dead apply link the way it hides expired roles.
    const def = loadDom('https://agent-jobs.pages.dev/');
    def.applyData(domData);
    def.applyLinkStatus(statusMap);
    expect(def.visible().some((j) => j.id === domData.jobs[1].id)).toBe(false);
  });
});
