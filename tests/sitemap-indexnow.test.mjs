import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { roleLastmod } from '../lib/sitemap-lastmod.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const sitemap = readFileSync('out/sitemap.xml', 'utf-8');
const entries = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]*)<\/lastmod>)?<\/url>/g)]
  .map((m) => ({ loc: m[1], lastmod: m[2] || '' }));

describe('sitemap per-role lastmod', () => {
  it('gives every role its own verified/updated date, never a global date', () => {
    const byLoc = new Map(entries.map((e) => [e.loc, e.lastmod]));
    const failures = [];
    for (const job of data.jobs) {
      if (job.status === 'closed') continue;
      const loc = SITE + '/jobs/' + job.id;
      const expected = roleLastmod(job);
      if (!byLoc.has(loc)) { failures.push(job.id + ': missing'); continue; }
      if (byLoc.get(loc) !== expected) failures.push(`${job.id}: ${byLoc.get(loc)} != ${expected}`);
    }
    expect(failures).toEqual([]);
    const distinct = new Set(data.jobs.map((j) => roleLastmod(j)).filter(Boolean));
    expect(distinct.size).toBeGreaterThan(1);
  });

  it('roleLastmod never invents today for a dated or undated role', () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(roleLastmod({ verifiedAt: '2025-03-04T10:00:00Z' })).toBe('2025-03-04');
    expect(roleLastmod({ verifiedAt: '', updatedAt: '2025-02-01', firstSeenAt: '2025-01-01' })).toBe('2025-02-01');
    expect(roleLastmod({ verifiedAt: '', updatedAt: '', firstSeenAt: '2025-01-01' })).toBe('2025-01-01');
    expect(roleLastmod({ verifiedAt: '', updatedAt: '', firstSeenAt: '' })).toBe('');
    expect(roleLastmod({})).not.toBe(today);
  });
});

describe('IndexNow', () => {
  const keyFile = readdirSync('out').find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
  it('ships a root key file matching the key used by the ping script', () => {
    expect(keyFile).toBeTruthy();
    expect(existsSync('public/' + keyFile)).toBe(true);
    const key = readFileSync('out/' + keyFile, 'utf-8').trim();
    expect(keyFile).toBe(key + '.txt');
    const script = readFileSync('scripts/ping-indexnow.mjs', 'utf-8');
    expect(script).toContain("KEY = '" + key + "'");
    expect(script).toContain('https://api.indexnow.org/indexnow');
    expect(script).toContain("KEY_PATH = 'public/' + KEY + '.txt'");
  });

  it('has a post-deploy workflow on next that waits for the commit then pings changed URLs', () => {
    const workflow = readFileSync('.github/workflows/indexnow.yml', 'utf-8');
    expect(workflow).toMatch(/branches:\s*\[next\]/);
    expect(workflow).toContain('build-info.json');
    expect(workflow).toContain('scripts/ping-indexnow.mjs');
    expect(workflow).toContain('merge-base --is-ancestor');
    const info = JSON.parse(readFileSync('out/build-info.json', 'utf-8'));
    expect(typeof info.commit).toBe('string');
    expect(info.commit.length).toBeGreaterThan(0);
    const headers = readFileSync('out/_headers', 'utf-8');
    expect(headers).toContain('/build-info.json');
    expect(headers).toContain('no-store');
  });
});
