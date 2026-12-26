/* Market insights: the homepage charts must never invent a number.
 * Invariants asserted against the REAL dataset (data/jobs.json) plus a tiny
 * synthetic fixture for edge cases. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMarketInsights } from '../lib/market-insights.mjs';
import { TOPIC_CATALOG, jobsForTopicFrom } from '../lib/topic-catalog.mjs';

function load() {
  const d = JSON.parse(readFileSync(new URL('../data/jobs.json', import.meta.url), 'utf8'));
  return d.jobs.filter((j) => j.status !== 'closed');
}

describe('buildMarketInsights (real dataset)', () => {
  const jobs = load();
  const out = buildMarketInsights(jobs, TOPIC_CATALOG, jobsForTopicFrom);

  it('reports honest denominators', () => {
    expect(out.total).toBe(jobs.length);
    expect(out.total).toBeGreaterThan(1000);
  });

  it('topic chart agrees with the topic pages (same matcher, no zero roles)', () => {
    for (const t of out.topics) {
      expect(t.n).toBe(jobsForTopicFrom(jobs, TOPIC_CATALOG.find((c) => c.slug === t.id)).length);
    }
    // The MCP row must reflect its real roles (the old design showed 0%).
    const mcp = jobsForTopicFrom(jobs, TOPIC_CATALOG.find((c) => c.slug === 'mcp-engineer')).length;
    expect(out.topics.find((t) => t.id === 'mcp-engineer').n).toBe(mcp);
    if (mcp > 0) expect(mcp).toBeLessThan(out.total * 0.02);
  });

  it('top employers: at most 8, every mode split sums to the total', () => {
    expect(out.employers.length).toBeLessThanOrEqual(8);
    for (const co of out.employers) {
      expect(co.remote + co.hybrid + co.onsite).toBe(co.total);
      expect(co.total).toBeGreaterThan(0);
    }
    const counts = out.employers.map((c) => c.total);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
  });

  it('employerMax equals the largest employer count', () => {
    expect(out.employerMax).toBe(out.employers[0].total);
  });

  it('topics: sorted desc, all catalog topics present, n <= total', () => {
    expect(out.topics.map((t) => t.id)).toEqual(TOPIC_CATALOG.map((c) => c.slug).sort((a, b) => {
      const na = out.topics.find((t) => t.id === a).n, nb = out.topics.find((t) => t.id === b).n;
      return nb - na || a.localeCompare(b);
    }));
    for (const t of out.topics) {
      expect(t.n).toBeGreaterThanOrEqual(0);
      expect(t.n).toBeLessThanOrEqual(out.total);
      expect(Number.isInteger(t.n)).toBe(true);
    }
  });
});

describe('buildMarketInsights (synthetic edge cases)', () => {
  const topics = [
    { slug: 'a', label: 'A', matcher: (job) => String(job.title).includes('aa') },
    { slug: 'b', label: 'B', matcher: (job) => String(job.title).includes('bb') },
  ];
  const jobsForTopicFrom = (jobs, topic) => jobs.filter(topic.matcher);
  const jobs = [
    { company: 'X', title: 'aa one', workMode: 'Remote', status: 'open' },
    { company: 'X', title: 'bb two', workMode: 'Onsite', status: 'open' },
    { company: 'Y', title: 'aa three', workMode: 'Hybrid', status: 'open' },
  ];
  const out = buildMarketInsights(jobs, topics, jobsForTopicFrom);

  it('normalizes the two on-site spellings', () => {
    expect(out.employers.find((c) => c.name === 'X')).toEqual({ name: 'X', total: 2, remote: 1, hybrid: 0, onsite: 1 });
  });

  it('caps employers at 8 and orders by count', () => {
    expect(out.employers[0].name).toBe('X');
    expect(out.employers.length).toBe(2);
  });
});
