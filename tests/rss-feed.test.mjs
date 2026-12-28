// RSS feed selection contract (Dec 28, 2026): a feed is a what's-new
// stream. Order follows job-board discovery (firstSeenAt), never the daily
// re-verification pass; pubDate carries the discovery date and is omitted
// when unknown; only roles whose link map shows a plain HTTP 200 ship;
// relevance and a per-company cap break ties.
import { describe, it, expect } from 'vitest';
import {
  makeStatusFor,
  rfc822FromIso,
  rssItemXml,
  selectFeedJobs,
} from '../lib/job-rss.mjs';

const base = (id, over = {}) => ({
  id,
  title: 'Engineer',
  company: 'Acme',
  firstSeenAt: '2026-12-28',
  verifiedAt: '2026-12-28',
  applyUrl: 'https://jobs.example.com/' + id,
  sourceUrl: 'https://jobs.example.com/' + id,
  location: 'Remote',
  tags: [],
  ...over,
});

describe('rfc822FromIso', () => {
  it('formats known dates as RFC822 and returns nothing for unknown ones', () => {
    expect(rfc822FromIso('2026-12-28')).toBe(new Date('2026-12-28').toUTCString());
    expect(rfc822FromIso('')).toBe('');
    expect(rfc822FromIso(undefined)).toBe('');
    expect(rfc822FromIso('not-a-date')).toBe('');
  });
});

describe('makeStatusFor', () => {
  it('passes only plain HTTP 200 entries and fails missing/redirect/blocked ones', () => {
    const statusFor = makeStatusFor({
      'https://ok.example.com/a': { status: 200 },
      'https://moved.example.com/a': { status: 302 },
      'https://blocked.example.com/a': { status: 403 },
      'https://rate.example.com/a': { status: 429 },
      'https://gone.example.com/a': { status: 404 },
    });
    expect(statusFor(base('a', { applyUrl: 'https://ok.example.com/a' }))).toBe(true);
    expect(statusFor(base('b', { applyUrl: 'https://blocked.example.com/a' }))).toBe(false);
    expect(statusFor(base('c', { applyUrl: 'https://rate.example.com/a' }))).toBe(false);
    expect(statusFor(base('d', { applyUrl: 'https://gone.example.com/a' }))).toBe(false);
    expect(statusFor(base('e', { applyUrl: 'https://moved.example.com/a' }))).toBe(false);
    expect(statusFor(base('f', { applyUrl: 'https://unmapped.example.com/a' }))).toBe(false);
  });

  it('strips the #app fragment when matching the canonical link map', () => {
    const statusFor = makeStatusFor({
      'https://ats.example.com/role/1': { status: 200 },
    });
    expect(statusFor(base('g', { applyUrl: 'https://ats.example.com/role/1#app' }))).toBe(true);
  });

  it('accepts any of canonical/apply/source showing a positive status', () => {
    const statusFor = makeStatusFor({
      'https://src.example.com/h': { status: 200 },
    });
    expect(statusFor(base('h', {
      canonicalUrl: 'https://src.example.com/h',
      applyUrl: 'https://blocked.example.com/h',
    }))).toBe(true);
  });
});

describe('selectFeedJobs', () => {
  const statusFor = makeStatusFor({
    'https://ok.example.com/x': { status: 200 },
  });
  const live = (id, over) => base(id, { applyUrl: 'https://ok.example.com/x', ...over });

  it('orders by discovery date, so a same-day re-verification never outranks genuinely new roles', () => {
    const jobs = [
      live('reverified', { firstSeenAt: '2026-12-01', verifiedAt: '2026-12-28' }),
      live('fresh', { firstSeenAt: '2026-12-28', verifiedAt: '2026-12-27' }),
    ];
    expect(selectFeedJobs(jobs, { limit: 10, statusFor }).map((j) => j.id)).toEqual(['fresh', 'reverified']);
  });

  it('breaks date ties by relevance, then stable id', () => {
    const jobs = [
      live('b-on-topic', { tags: ['agents', 'evals', 'mcp'], company: 'B' }),
      live('z-broader', { tags: ['support'], company: 'Z' }),
      live('a-on-topic', { tags: ['agents', 'evals'], company: 'A' }),
    ];
    const relevance = (job) => (job.tags || []).length;
    expect(selectFeedJobs(jobs, { limit: 10, statusFor, relevance }).map((j) => j.id))
      .toEqual(['b-on-topic', 'a-on-topic', 'z-broader']);
  });

  it('drops roles the link gate rejects before ordering or limiting', () => {
    const jobs = [
      base('blocked', { applyUrl: 'https://blocked.example.com/a', firstSeenAt: '2026-12-28' }),
      live('live', { firstSeenAt: '2026-12-27' }),
    ];
    expect(selectFeedJobs(jobs, { limit: 10, statusFor }).map((j) => j.id)).toEqual(['live']);
  });

  it('caps one company so a single hiring spurt cannot fill the feed', () => {
    const jobs = [];
    for (let i = 0; i < 6; i++) jobs.push(live('openai-' + i, { company: 'OpenAI', firstSeenAt: '2026-12-28' }));
    jobs.push(live('other', { company: 'Other', firstSeenAt: '2026-12-28' }));
    const picked = selectFeedJobs(jobs, { limit: 10, statusFor, maxPerCompany: 3 });
    expect(picked.filter((j) => j.company === 'OpenAI').length).toBe(3);
    expect(picked.map((j) => j.id)).toContain('other');
  });

  it('respects the limit and stays stable across runs', () => {
    const jobs = [];
    for (let i = 0; i < 40; i++) jobs.push(live('j' + String(i).padStart(2, '0'), { company: 'C' + (i % 20) }));
    const once = selectFeedJobs(jobs, { limit: 25, statusFor });
    const twice = selectFeedJobs(jobs, { limit: 25, statusFor });
    expect(once.length).toBe(25);
    expect(once.map((j) => j.id)).toEqual(twice.map((j) => j.id));
  });
});

describe('rssItemXml', () => {
  it('emits a stable permalink guid and an RFC822 pubDate from discovery date', () => {
    const xml = rssItemXml(base('stable-id', { title: 'Agent Engineer' }), {
      pubDate: rfc822FromIso('2026-12-28'),
    });
    expect(xml).toContain('<guid isPermaLink="true">https://agent-jobs.pages.dev/jobs/stable-id</guid>');
    expect(xml).toContain('<pubDate>' + new Date('2026-12-28').toUTCString() + '</pubDate>');
  });

  it('omits pubDate when the discovery date is unknown', () => {
    const xml = rssItemXml(base('no-date', { firstSeenAt: '' }));
    expect(xml).not.toContain('<pubDate>');
  });
});
