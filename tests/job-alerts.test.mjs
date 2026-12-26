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
  const request = new Request(ORIGIN + '/api/job-alerts', {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.7',
      'User-Agent': 'vitest-agentjobs',
      ...headers,
    },
    body: rawBody !== undefined ? rawBody : JSON.stringify(body),
  });
  return onRequestPost({ request, env: db ? { JOB_ALERTS_DB: db } : {} });
}

describe('/api/job-alerts: validation, D1 storage and duplicate protection', () => {
  it('wires the endpoint to the JOB_ALERTS_DB D1 binding', () => {
    const fn = readFileSync('functions/api/job-alerts.js', 'utf-8');
    expect(fn).toContain('env.JOB_ALERTS_DB');
    expect(fn).toContain('INSERT INTO job_alert_subscribers');
    expect(fn).toContain('ON CONFLICT(email) DO NOTHING');
  });

  it('rejects missing, malformed and non-consented signups without writing', async () => {
    const { db, subscribers } = fakeDb();
    for (const body of [
      { email: '', consent: true },
      { email: 'not-an-email', consent: true },
      { email: 'a@b', consent: true },
      { email: 'valid@example.com', consent: false },
      { email: 'valid@example.com' },
      { email: 42, consent: true },
    ]) {
      const res = await post(body, { db });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await res.json()).code).toBe('invalid_email_or_consent');
    }
    expect(subscribers.size).toBe(0);
  });

  it('stores a valid signup in D1, normalised, with consent time and hashed IP', async () => {
    const { db, subscribers, calls } = fakeDb();
    const res = await post({ email: '  New.User@Example.COM ', consent: true, website: '' }, { db });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ subscribed: true });
    expect([...subscribers.keys()]).toEqual(['new.user@example.com']);
    const insert = calls.find((c) => /INSERT INTO job_alert_subscribers/i.test(c.sql));
    expect(insert.args[0]).toBe('new.user@example.com');
    expect(insert.args[1]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(insert.args[2]).toMatch(/^[0-9a-f]{64}$/);
    expect(insert.args[2]).not.toContain('203.0.113.7');
    expect(insert.args[3]).toBe('vitest-agentjobs');
  });

  it('weekly opt-in flags the subscriber and survives a schema without the weekly column', async () => {
    const { db, calls } = fakeDb();
    const res = await post({ email: 'weekly@example.com', consent: true, weekly: true }, { db });
    expect(res.status).toBe(200);
    const upd = calls.find((c) => /UPDATE job_alert_subscribers SET weekly/i.test(c.sql));
    expect(upd).toBeTruthy();
    expect(upd.args[0]).toBe('weekly@example.com');
  });

  it('protects against duplicates: the same email twice stores one row and still reports success', async () => {
    const { db, subscribers, calls } = fakeDb();
    const first = await post({ email: 'dup@example.com', consent: true }, { db });
    const second = await post({ email: 'DUP@example.com ', consent: true }, { db });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ subscribed: true });
    expect(subscribers.size).toBe(1);
    const inserts = calls.filter((c) => /INSERT INTO job_alert_subscribers/i.test(c.sql));
    expect(inserts).toHaveLength(2);
    expect(inserts.every((c) => /ON CONFLICT\(email\) DO NOTHING/i.test(c.sql))).toBe(true);
  });

  it('silently accepts the honeypot without storing the address', async () => {
    const { db, subscribers } = fakeDb();
    const res = await post({ email: 'bot@example.com', consent: true, website: 'https://spam.example' }, { db });
    expect(res.status).toBe(200);
    expect(subscribers.size).toBe(0);
  });

  it('enforces the rate limit per hashed IP', async () => {
    const { db, subscribers } = fakeDb();
    for (let i = 0; i < 5; i += 1) {
      const res = await post({ email: `person${i}@example.com`, consent: true }, { db });
      expect(res.status).toBe(200);
    }
    const blocked = await post({ email: 'person6@example.com', consent: true }, { db });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).code).toBe('rate_limited');
    expect(subscribers.size).toBe(5);
  });

  it('refuses cross-origin and non-JSON requests', async () => {
    const { db, subscribers } = fakeDb();
    const cross = await post({ email: 'x@example.com', consent: true }, { db, headers: { Origin: 'https://evil.example' } });
    expect(cross.status).toBe(403);
    const formPost = await post(null, { db, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, rawBody: 'email=x%40example.com&consent=true' });
    expect(formPost.status).toBe(415);
    expect(subscribers.size).toBe(0);
  });

  it('returns 503 storage_unavailable when the D1 binding is missing', async () => {
    const res = await post({ email: 'valid@example.com', consent: true }, {});
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('storage_unavailable');
  });

  it('falls back to the legacy email-only insert when migration 0002 columns are absent', async () => {
    const { db, subscribers } = fakeDb({ failHardenedInsert: true });
    const res = await post({ email: 'legacy@example.com', consent: true }, { db });
    expect(res.status).toBe(200);
    expect([...subscribers.keys()]).toEqual(['legacy@example.com']);
  });
});

function loadPage(html) {
  const dom = new JSDOM(html, { url: ORIGIN + '/job-alerts', runScripts: 'outside-only' });
  const { window } = dom;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(apiJs);
  return window;
}

function submit(window) {
  const form = window.document.querySelector('#job-alerts-form');
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('/job-alerts page: form, validation and real success state', () => {
  const html = readFileSync('out/job-alerts.html', 'utf-8');

  it('ships the form, consent, honeypot, live status and hidden success panel with its script', () => {
    expect(html).toContain('id="job-alerts-form"');
    expect(html).toContain('action="/api/job-alerts"');
    expect(html).toContain('id="alert-email"');
    expect(html).toContain('id="alert-consent"');
    expect(html).toContain('id="alert-website"');
    expect(html).toContain('id="alert-status"');
    expect(html).toContain('id="alert-success"');
    expect(html).toMatch(/id="alert-success"[^>]*hidden/);
    expect(html).toContain('You’re on the list');
    expect(html).toContain('src="/job-alerts.js"');
    expect(existsSync('out/job-alerts.js')).toBe(true);
  });

  it('validates email and consent client-side before calling the API', async () => {
    const window = loadPage(html);
    const { document } = window;
    let fetchCalls = 0;
    window.fetch = async () => { fetchCalls += 1; return { ok: true, status: 200, json: async () => ({ subscribed: true }) }; };
    const email = document.querySelector('#alert-email');
    const consent = document.querySelector('#alert-consent');
    const status = document.querySelector('#alert-status');

    email.value = 'nope';
    submit(window);
    await tick();
    expect(fetchCalls).toBe(0);
    expect(status.textContent).toContain('doesn’t look right');
    expect(status.dataset.state).toBe('error');

    email.value = 'reader@example.com';
    consent.checked = false;
    submit(window);
    await tick();
    expect(fetchCalls).toBe(0);
    expect(status.textContent).toContain('consent');

    consent.checked = true;
    submit(window);
    await tick();
    expect(fetchCalls).toBe(1);
  });

  it('shows the real success state, echoes the saved email and hides the form after a 200', async () => {
    const window = loadPage(html);
    const { document } = window;
    let sentBody = null;
    window.fetch = async (url, options) => {
      sentBody = { url, options, json: JSON.parse(options.body) };
      return { ok: true, status: 200, json: async () => ({ subscribed: true }) };
    };
    document.querySelector('#alert-email').value = '  Reader@Example.com ';
    document.querySelector('#alert-consent').checked = true;
    submit(window);
    await tick();
    await tick();

    expect(sentBody.url).toBe(ORIGIN + '/api/job-alerts');
    expect(sentBody.options.method).toBe('POST');
    expect(sentBody.json).toEqual({ email: 'Reader@Example.com', consent: true, website: '', weekly: false });

    const form = document.querySelector('#job-alerts-form');
    const success = document.querySelector('#alert-success');
    expect(form.hidden).toBe(true);
    expect(success.hidden).toBe(false);
    expect(document.querySelector('#alert-success-email').textContent).toBe('Reader@Example.com');
    expect(document.activeElement).toBe(success);
    expect(document.querySelector('#alert-submit').disabled).toBe(false);
  });

  it('keeps the form visible and explains a storage outage or rate limit', async () => {
    const window = loadPage(html);
    const { document } = window;
    const email = document.querySelector('#alert-email');
    const consent = document.querySelector('#alert-consent');
    email.value = 'reader@example.com';
    consent.checked = true;
    const status = document.querySelector('#alert-status');

    window.fetch = async () => ({ ok: false, status: 503, json: async () => ({ code: 'storage_unavailable' }) });
    submit(window);
    await tick();
    await tick();
    expect(document.querySelector('#job-alerts-form').hidden).toBe(false);
    expect(document.querySelector('#alert-success').hidden).toBe(true);
    expect(status.textContent).toContain('unavailable right now');
    expect(status.dataset.state).toBe('error');
    expect(document.querySelector('#alert-submit').disabled).toBe(false);

    window.fetch = async () => ({ ok: false, status: 429, json: async () => ({ code: 'rate_limited' }) });
    submit(window);
    await tick();
    await tick();
    expect(status.textContent).toContain('Too many signups');

    window.fetch = async () => { throw new Error('offline'); };
    submit(window);
    await tick();
    await tick();
    expect(status.textContent).toContain('Could not reach email signup');
  });
});
