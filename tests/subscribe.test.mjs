import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { onRequestPost } from '../functions/api/subscribe.js';
import { subscribeBarHtml } from '../lib/subscribe-bar.mjs';

const ORIGIN = 'https://agent-jobs.pages.dev';
const clientJs = readFileSync('public/subscribe.js', 'utf-8');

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
          if (!subscribers.has(email)) subscribers.set(email, { email });
        }
        return { success: true };
      },
    };
    return statement;
  };

  return { db: { prepare }, subscribers, calls, rate };
}

function post(body, { headers = {}, db, rawBody } = {}) {
  const request = new Request(ORIGIN + '/api/subscribe', {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.9',
      'User-Agent': 'vitest-agentjobs',
      ...headers,
    },
    body: rawBody !== undefined ? rawBody : JSON.stringify(body),
  });
  return onRequestPost({ request, env: db ? { JOB_ALERTS_DB: db } : {} });
}

describe('/api/subscribe: validation, honeypot and JOB_ALERTS_DB storage', () => {
  it('is included in the Pages Functions route manifest', () => {
    for (const file of ['public/_routes.json', 'out/_routes.json']) {
      const routes = JSON.parse(readFileSync(file, 'utf-8'));
      expect(routes.include, file).toContain('/api/subscribe');
    }
  });

  it('uses the existing JOB_ALERTS_DB D1 binding and subscriber table', () => {
    const fn = readFileSync('functions/api/subscribe.js', 'utf-8');
    expect(fn).toContain('env.JOB_ALERTS_DB');
    expect(fn).toContain('INSERT INTO job_alert_subscribers');
    expect(fn).toContain('ON CONFLICT(email) DO NOTHING');
  });

  it('rejects malformed or missing emails without writing', async () => {
    const { db, subscribers } = fakeDb();
    for (const body of [
      { email: '' },
      { email: 'not-an-email' },
      { email: 'a@b' },
      { email: 'two@@example.com' },
      { email: 'spaces in@example.com' },
      { email: 42 },
      {},
    ]) {
      const res = await post(body, { db });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await res.json()).code).toBe('invalid_email_or_honeypot');
    }
    expect(subscribers.size).toBe(0);
  });

  it('stores a valid address normalised, with submission time and hashed IP', async () => {
    const { db, subscribers, calls } = fakeDb();
    const res = await post({ email: '  New.Reader@Example.COM ', website: '' }, { db });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ subscribed: true });
    expect([...subscribers.keys()]).toEqual(['new.reader@example.com']);
    const insert = calls.find((c) => /INSERT INTO job_alert_subscribers/i.test(c.sql));
    expect(insert.args[0]).toBe('new.reader@example.com');
    expect(insert.args[1]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(insert.args[2]).toMatch(/^[0-9a-f]{64}$/);
    expect(insert.args[2]).not.toContain('203.0.113.9');
    expect(insert.args[3]).toBe('vitest-agentjobs');
  });

  it('silently accepts the honeypot without storing or rate-limiting', async () => {
    const { db, subscribers, rate } = fakeDb();
    const res = await post({ email: 'bot@example.com', website: 'https://spam.example' }, { db });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ subscribed: true });
    expect(subscribers.size).toBe(0);
    expect(rate.size).toBe(0);
  });

  it('is idempotent for duplicate addresses', async () => {
    const { db, subscribers } = fakeDb();
    const first = await post({ email: 'dup@example.com' }, { db });
    const second = await post({ email: 'DUP@example.com ' }, { db });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(subscribers.size).toBe(1);
  });

  it('enforces the per-IP hourly rate limit', async () => {
    const { db, subscribers } = fakeDb();
    for (let i = 0; i < 5; i += 1) {
      const res = await post({ email: `person${i}@example.com` }, { db });
      expect(res.status).toBe(200);
    }
    const blocked = await post({ email: 'person6@example.com' }, { db });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).code).toBe('rate_limited');
    expect(subscribers.size).toBe(5);
  });

  it('refuses cross-origin and non-JSON requests', async () => {
    const { db, subscribers } = fakeDb();
    const cross = await post({ email: 'x@example.com' }, { db, headers: { Origin: 'https://evil.example' } });
    expect(cross.status).toBe(403);
    const formPost = await post(null, { db, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, rawBody: 'email=x%40example.com' });
    expect(formPost.status).toBe(415);
    expect(subscribers.size).toBe(0);
  });

  it('answers 503 storage_unavailable when the D1 binding is missing', async () => {
    const res = await post({ email: 'valid@example.com' }, {});
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('storage_unavailable');
  });

  it('falls back to the legacy email-only insert when newer columns are absent', async () => {
    const { db, subscribers } = fakeDb({ failHardenedInsert: true });
    const res = await post({ email: 'legacy@example.com' }, { db });
    expect(res.status).toBe(200);
    expect([...subscribers.keys()]).toEqual(['legacy@example.com']);
  });
});

describe('/jobs/ email capture bar: rendered placement and client behavior', () => {
  it('ships the bar between the board header and first card list on /jobs/ and paged variants', () => {
    for (const file of ['out/jobs.html', 'out/jobs/index.html', 'out/jobs/page/2.html', 'out/jobs/page/23.html']) {
      expect(existsSync(file), file).toBe(true);
      const html = readFileSync(file, 'utf-8');
      const bar = html.indexOf('id="jobs-subscribe-form"');
      const list = html.search(/<ul class="JobDiscovery_list/);
      expect(bar, file).toBeGreaterThan(0);
      expect(list, file).toBeGreaterThan(bar);
      expect(html, file).toContain('action="/api/subscribe"');
      expect(html, file).toContain('name="website"');
      expect(html, file).toContain('src="/subscribe.js"');
    }
  });

  it('exposes one shared minimal bar helper', () => {
    const html = subscribeBarHtml();
    expect(html).toContain('New verified agent roles, by email.');
    expect(html).toContain('type="email"');
    expect(html).toContain('>Subscribe</button>');
    expect(existsSync('out/subscribe.js')).toBe(true);
  });

  function loadBar() {
    const html = '<!doctype html><body>' + subscribeBarHtml() + '</body>';
    const dom = new JSDOM(html, { url: ORIGIN + '/jobs/', runScripts: 'outside-only' });
    dom.window.eval(clientJs);
    return dom.window;
  }

  it('validates the email client-side before calling the API', async () => {
    const window = loadBar();
    const { document } = window;
    let fetchCalls = 0;
    window.fetch = async () => { fetchCalls += 1; return { ok: true, status: 200, json: async () => ({ subscribed: true }) }; };
    const form = document.querySelector('#jobs-subscribe-form');
    const email = document.querySelector('#subscribe-email');
    const status = document.querySelector('[data-subscribe-status]');
    email.value = 'nope';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchCalls).toBe(0);
    expect(status.textContent).toContain('doesn’t look right');
    expect(status.dataset.state).toBe('error');
    expect(email.getAttribute('aria-invalid')).toBe('true');
  });

  it('posts the email and honeypot, then shows the stored success state', async () => {
    const window = loadBar();
    const { document } = window;
    let sent = null;
    window.fetch = async (url, options) => {
      sent = { url, method: options.method, json: JSON.parse(options.body) };
      return { ok: true, status: 200, json: async () => ({ subscribed: true }) };
    };
    document.querySelector('#subscribe-email').value = '  Reader@Example.com ';
    document.querySelector('#jobs-subscribe-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.url).toBe(ORIGIN + '/api/subscribe');
    expect(sent.method).toBe('POST');
    expect(sent.json).toEqual({ email: 'Reader@Example.com', website: '' });
    expect(document.querySelector('[data-subscribe-status]').dataset.state).toBe('success');
    expect(document.querySelector('[data-subscribe-status]').textContent).toContain('subscribed');
    expect(document.querySelector('#subscribe-email').value).toBe('');
  });

  it('explains storage outages and rate limits instead of claiming success', async () => {
    const window = loadBar();
    const { document } = window;
    const form = document.querySelector('#jobs-subscribe-form');
    const email = document.querySelector('#subscribe-email');
    const status = document.querySelector('[data-subscribe-status]');
    email.value = 'reader@example.com';
    window.fetch = async () => ({ ok: false, status: 503, json: async () => ({ code: 'storage_unavailable' }) });
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(status.textContent).toContain('unavailable right now');
    expect(status.dataset.state).toBe('error');
    window.fetch = async () => ({ ok: false, status: 429, json: async () => ({ code: 'rate_limited' }) });
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(status.textContent).toContain('Too many signups');
  });
});
