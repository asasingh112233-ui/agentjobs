import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { onRequestPost } from '../functions/api/job-alerts.js';

const ORIGIN = 'https://agent-jobs.pages.dev';
const apiJs = readFileSync('public/job-alerts.js', 'utf-8');

function fakeDb({ existing = [], failHardenedInsert = false } = {}) {
  const subscribers = new Map(existing.map((email) => [email, { email }]));
  const rate = new Map();
  const calls = [];

  const prepare = (sql) => {
    const statement = {
      args: [],
      bind(...args) { statement.args = args; calls.push({ sql, args }); return statement; },
      async first() {
        if (/SELECT COUNT\(\*\) AS n FROM job_alert_subscribers/i.test(sql)) return { n: subscribers.size };
        if (/INSERT INTO job_alert_rate/i.test(sql)) {
          const [key, windowStart] = statement.args;
          const prev = rate.get(key);
          const count = prev && prev.windowStart === windowStart ? prev.count + 1 : 1;
          rate.set(key, { windowStart, count });
          return { count };
        }
        return null;
      },
      async run() {
        if (/INSERT INTO job_alert_subscribers/i.test(sql)) {
          if (failHardenedInsert && /consent_recorded_at/i.test(sql)) throw new Error('no such column: consent_recorded_at');
          const email = statement.args[0];
          // Mirrors the real ON CONFLICT(email) DO NOTHING: a duplicate is a no-op.
          if (!subscribe