import { describe, it, expect, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { roleLastmod } from '../lib/role-lastmod.mjs';
import { makePayload, notify } from '../scripts/indexnow-after-deploy.mjs';
import { INDEXNOW_KEY } from '../lib/indexnow-key.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const sha = 'a'.repeat(40);
const sitemap = readFileSync('out/sitemap.xml', 'utf8');
const jobs = JSON.parse(readFileSync('data/jobs.json', 'utf8')).jobs;

describe('per-role sitemap dates and IndexNow deployment gate', () => {
  it('uses the newest real role date only, and omits unavailable dates', () => {
    expect(roleLastmod({ lastVerifiedAt: '2026-12-03T12:00:00Z', updatedAt: '2026-12-04', verifiedAt: '2026-12-01' })).toBe('2026-12-04');
    expect(roleLastmod({ verifiedAt: '2026-12-01', updatedAt: '2026-02-31' })).toBe('2026-12-01');
    expect(roleLastmod({})).toBeNull();
    const rows = new Map([...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map(([, url, date]) => [url, date]));
    for (const j of jobs.filter((j) => j.status !== 'closed')) {
      expect(rows.has(SITE + '/jobs/' + j.id), j.id).toBe(true);
      expect(rows.get(SITE + '/jobs/' + j.id), j.id).toBe(roleLastmod(j) || undefined);
    }
  });

  it('ships an ownership key and submits only real canonical role URLs', () => {
    expect(readFileSync('out/' + INDEXNOW_KEY + '.txt', 'utf8').trim()).toBe(INDEXNOW_KEY);
    const payload = makePayload(sitemap);
    expect(payload.urlList.length).toBe(jobs.filter(j => j.status !== 'closed').length);
    expect(new Set(payload.urlList).size).toBe(payload.urlList.length);
    expect(makePayload('<loc>https://example.com/jobs/x</loc><loc>' + SITE + '/walkin/</loc><loc>' + SITE + '/jobs/evals/</loc>').urlList).toEqual([]);
  });

  it('never pings before the exact production commit is live', async () => {
    const fetchImpl = vi.fn(async () => new Response('old'));
    await expect(notify({ sha, fetchImpl, wait: async () => {}, attempts: 1 })).rejects.toThrow('no IndexNow ping sent');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('posts after verifying the deployment, key and live sitemap', async () => {
    const calls = [];
    const fetchImpl = async (url, opts) => {
      calls.push([url, opts]);
      if (url.includes('deployment-sha')) return new Response(sha);
      if (url.endsWith(INDEXNOW_KEY + '.txt')) return new Response(INDEXNOW_KEY);
      if (url.includes('sitemap.xml')) return new Response('<loc>' + SITE + '/jobs/example</loc>');
      return new Response('', { status: 202 });
    };
    expect(await notify({ sha, fetchImpl, attempts: 1 })).toBe(1);
    const [url, opts] = calls.at(-1);
    expect(url).toBe('https://api.indexnow.org/indexnow');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body).urlList).toEqual([SITE + '/jobs/example']);
  });
});
