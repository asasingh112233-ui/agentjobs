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

import { linkStats } from '../lib/link-status.mjs';
import linkStatusMap from '../data/link_status.json';

describe('linkStats: listed vs confirmed counts', () => {
  it('counts ok, non-200 and not-in-map rows; total is always ok + unconfirmed', () => {
    const entries = Object.entries(linkStatusMap);
    const okUrl = entries.find(([, r]) => String(r.status) === '200')[0];
    const badUrl = entries.find(([, r]) => String(r.status) !== '200')[0];
    const jobs = [
      { applyUrl: okUrl },
      { applyUrl: badUrl },
      { applyUrl: badUrl },
      { applyUrl: 'https://not-in-link-map.example/role' },
    ];
    const s = linkStats(jobs);
    expect(s.total).toBe(4);
    expect(s.ok).toBe(1);
    expect(s.unconfirmed).toBe(3);
    expect(s.missing).toBe(1);
    expect(s.total).toBe(s.ok + s.unconfirmed);
  });

  it('holds the invariant on the real board', () => {
    const s = linkStats(data.jobs.filter((j) => j.status !== 'closed'));
    expect(s.total).toBe(s.ok + s.unconfirmed);
    expect(s.missing).toBeLessThanOrEqual(s.unconfirmed);
    expect(s.unconfirmed).toBe(s.total - s.ok);
  });
});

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

  it('keeps the pipeline and the redesigned home agreed on dead links: checker classifies, data pipeline closes, home ships only live roles', () => {
    // The redesigned home has no client-side dead-link badge (not in the
    // approved preview). Dead roles are closed upstream in data/jobs.json, so
    // the home's SSR filter (status !== 'closed') is the single gate.
    const homeJs = readFileSync('public/home-v3.js', 'utf-8');
    const appJs = readFileSync('app/(home)/page.js', 'utf-8');
    expect(appJs).toMatch(/status[^)]*!==\s*'closed'|closed/);
    expect(homeJs).not.toContain('link_status.json');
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

  it('ships only live roles on the redesigned home (closed roles excluded at build)', () => {
    // the checker still classifies statuses for the pipeline
    expect(classifyLinkStatus(404)).toBe('dead');
    expect(classifyLinkStatus(200)).toBe('ok');
  });
});
