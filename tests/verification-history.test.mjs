import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { linkRecord } from '../lib/link-status.mjs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function shortDay(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return MONTHS[m - 1] + ' ' + d;
}

describe('verification history trail', () => {
  it('ships a real, newest-first history of at most five checks on every role', () => {
    expect(data.jobs.length).toBeGreaterThan(0);
    for (const job of data.jobs) {
      const history = job.verificationHistory;
      expect(Array.isArray(history), `${job.id} history array`).toBe(true);
      expect(history.length, `${job.id} history length`).toBeGreaterThanOrEqual(1);
      expect(history.length, `${job.id} history cap`).toBeLessThanOrEqual(5);
      expect(history[0], `${job.id} starts at verifiedAt`).toBe(job.verifiedAt.slice(0, 10));
      expect(new Set(history).size, `${job.id} distinct dates`).toBe(history.length);
      for (let i = 0; i < history.length; i++) {
        expect(DATE_RE.test(history[i]), `${job.id} ${history[i]}`).toBe(true);
        if (i > 0) expect(history[i - 1] > history[i], `${job.id} newest first`).toBe(true);
      }
    }
  });

  // The nightly verification refresh legitimately prepends each real check
  // date (newest first, capped at five). Once five checks have accrued, the
  // commit-era backfill dates (2026-12-20 to 2026-12-25) rotate out of the
  // five-slot trail, so instead of pinning a list every refresh eventually
  // evicts, this asserts the trail's floor: only real trail-era dates, and
  // a still multi-day trail on the roles refreshed nightly.
  it('keeps only real trail-era check dates in the refreshed roles', () => {
    const byId = new Map(data.jobs.map((j) => [j.id, j]));
    const TRAIL_ERA_START = '2026-12-20';
    for (const id of ['stripe-8144196', 'robinhood-8477674', 'coinbase-8175471']) {
      const history = byId.get(id).verificationHistory;
      expect(history.length, `${id} still has a trail`).toBeGreaterThanOrEqual(1);
      for (const day of history) {
        expect(day >= TRAIL_ERA_START, `${id} ${day} is a real trail-era date`).toBe(true);
      }
    }
    expect(
      new Set(byId.get('stripe-8144196').verificationHistory).size,
      'stripe trail stays multi-day',
    ).toBeGreaterThanOrEqual(3);
  });

  it('renders the quiet trail inside the verified line, with real <time> dates', () => {
    const job = data.jobs.find((j) => j.id === 'stripe-8144196');
    const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
    const block = html.match(/<p class="verified">([\s\S]*?)<\/p>/)?.[1] || '';
    const latestDay = (linkRecord(job.applyUrl)?.checkedAt || job.verifiedAt).slice(0, 10);
    expect(block).toContain('Latest check ' + latestDay);
    expect(block).toContain('class="verified-trail"');
    expect(block).toContain('recent checks');
    for (const day of job.verificationHistory) {
      expect(block).toContain(`<time datetime="${day}">${shortDay(day)}</time>`);
    }
    if (latestDay !== job.verifiedAt.slice(0, 10)) {
      expect(block).toContain('Source verified ' + job.verifiedAt.slice(0, 10));
    }
    expect(block).toContain('Original posting');
  });

  // Picked dynamically: the nightly refresh legitimately promotes any role to
  // a two-check trail (Dec 31 promoted coinbase-8175471), so pinning one
  // single-check id breaks a day after it is refreshed. The dataset always
  // holds single-check roles (freshly ingested roles get exactly one), so
  // assert the no-trail contract on whichever one ships today.
  it('omits the trail when only one check exists', () => {
    const job = data.jobs.find((j) => j.verificationHistory.length === 1);
    expect(job, 'a single-check role exists in the dataset').toBeTruthy();
    const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
    const block = html.match(/<p class="verified">([\s\S]*?)<\/p>/)?.[1] || '';
    const latestDay = (linkRecord(job.applyUrl)?.checkedAt || job.verifiedAt).slice(0, 10);
    expect(block).toContain('Latest check ' + latestDay);
    expect(block).not.toContain('verified-trail');
    expect(block).not.toContain('<time');
  });

  it('refresh helper prepends today, dedupes same-day runs, drops invalid dates and keeps five newest', () => {
    const py = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('refresh_verified', 'scripts/refresh_verified.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
job = {
  'verifiedAt': '2026-12-24',
  'verificationHistory': ['2026-12-24', '2026-12-23', '2026-12-22', '2026-12-20', '2026-12-10', 'not-a-date'],
}
changed = m.record_verification(job, '2026-12-25')
assert changed is True
assert job['verificationHistory'] == ['2026-12-25', '2026-12-24', '2026-12-23', '2026-12-22', '2026-12-20'], job
assert m.record_verification(job, '2026-12-25') is False
assert job['verificationHistory'] == ['2026-12-25', '2026-12-24', '2026-12-23', '2026-12-22', '2026-12-20'], job
legacy = {'verifiedAt': '2026-12-20'}
m.record_verification(legacy, '2026-12-24')
assert legacy['verificationHistory'] == ['2026-12-24', '2026-12-20'], legacy
print(json.dumps(job['verificationHistory']))
`;
    const out = execFileSync('python3', ['-c', py], { encoding: 'utf-8' }).trim();
    expect(JSON.parse(out)).toEqual([
      '2026-12-25', '2026-12-24', '2026-12-23', '2026-12-22', '2026-12-20',
    ]);
  });
});
