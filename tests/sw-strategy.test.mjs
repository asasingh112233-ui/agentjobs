import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

describe('service worker cache strategy', () => {
  it('bumps cache version so old cached assets are dropped on activate', () => {
    expect(sw).toContain("var VERSION = 'aj-pwa-v2'");
  });

  it('serves app.js and /data/* network-first with cache fallback (fresh code and data on every visit)', () => {
    expect(sw).toContain("url.pathname === '/app.js' || url.pathname.indexOf('/data/') === 0");
    const freshBlock = sw.slice(sw.indexOf('isFreshCritical(url)'), sw.indexOf('event.respondWith(\n    caches.match(req)'));
    expect(freshBlock).toContain('fetch(req)');
    expect(freshBlock.indexOf('caches.match(req)')).toBeGreaterThan(freshBlock.indexOf('catch'));
  });

  it('keeps the conservative shell: same-origin GET only, /api/ never intercepted, navigations network-first', () => {
    expect(sw).toContain("url.pathname.indexOf('/api/') === 0");
    expect(sw).toContain("req.mode === 'navigate'");
    expect(sw).toContain('caches.open(VERSION)');
  });
});
