import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { onRequestPost } from '../functions/api/job-alert-searches.js';
import {
  jobMatchesSearch,
  newVerifiedJobs,
  matchSavedSearch,
  buildDigests,
  renderDigestEmailHtml,
  SPECIALTY_OPTIONS,
} from '../lib/job-alert-matcher.mjs';

const ORIGIN = 'https://agent-jobs.pages.dev';
const clientJs = readFileSync('public/job-alerts.js', 'utf-8');
const pageJs = readFileSync('app/(candidate-tools)/job-alerts/page.js', 'utf-8');

function fakeDb({ existingSubscribers = [] } = {}) {
  const subscribers = new Map(existingSubscribers.map((email) => [email, { email }]));
  const searches = new Map();
  const rate = new Map();
  const calls = [];
  let nextId = 1;

  const prepare = (sql) => {
    const statement = {
      args: [],
      bind(...args) { statement.args = args; calls.push({ sql, args }); return statement; },
      async first() {
        if (/INSERT INTO job_alert_rate/i.test(sql)) {
          const [key, windowStart] = statement.args;
          const prev = rate.get(key);
          const count = prev && prev.windowStart === windowStart ? prev.count + 1 : 1;
          rate.set(key, { windowStart, count });
          return { count };
        }
        if (/INSERT INTO job_alert_searches/i.test(sql)) {
          const [email, keywords, remote, specialty, createdAt] = statement.args;
          const key = [email, keywords, remote, specialty].join('|');
          let row = searches.get(key);
          if (!row) {
            row = { id: nextId++, email, keywords, remote, specialty, created_at: createdAt, last_digest_at: null };
            searches.set(key, row);
          } else {
            row.created_at = createdAt;
          }
          return { id: row.id };
        }
        return null;
      },
      async run() {
        if (/INSERT INTO job_alert_subscribers/i.test(sql)) {
          const email = statement.args[0];
          if (!subscribers.has(email)) subscribers.set(email, { email });
        }
        return { success: true };
      },
    };
    return statement;
  };

  return { db: { prepare }, subscribers, searches, rate, calls };
}

function post(body, { headers = {}, db, rawBody } = {}) {
  const request = new Request(ORIGIN + '/api/job-alert-searches', {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.11',
      'User-Agent': 'vitest-agentjobs',
      ...headers,
    },
    body: rawBody !== undefined ? rawBody : JSON.stringify(body),
  });
  return onRequestPost({ request, env: db ? { JOB_ALERTS_DB: db } : {} });
}

function job(overrides = {}) {
  return {
    id: 'acme-evals-engineer',
    title: 'Evals Engineer',
    company: 'Acme Labs',
    location: 'Remote (US)',
    workMode: 'Remote',
    seniority: 'Senior',
    employmentType: 'Full-time',
    salary: '$180K - $240K',
    tags: ['evals', 'Python', 'agents'],
    summary: 'Build evaluation harnesses for LLM agents.',
    verifiedAt: '2026-12-30',
    status: 'open',
    ...overrides,
  };
}

describe('keyword alerts phase 1: shared D1 storage and migration', () => {
  it('ships a migration and endpoint using the same JOB_ALERTS_DB binding as P2', () => {
    expect(existsSync('migrations/0004_job_alert_searches.sql')).toBe(true);
    const sql = readFileSync('migrations/0004_job_alert_searches.sql', 'utf-8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS job_alert_searches');
    for (const col of ['email', 'keywords', 'remote', 'specialty', 'created_at', 'last_digest_at']) {
      expect(sql).toContain(col);
    }
    for (const file of ['public/_routes.json', 'out/_routes.json']) {
      const routes = JSON.parse(readFileSync(file, 'utf-8'));
      expect(routes.include, file).toContain('/api/job-alert-searches');
    }
    const fn = readFileSync('functions/api/job-alert-searches.js', 'utf-8');
    expect(fn).toContain('env.JOB_ALERTS_DB');
    expect(fn).toContain('CREATE TABLE IF NOT EXISTS job_alert_searches');
    expect(fn).toContain('INSERT INTO job_alert_subscribers');
    expect(fn).not.toMatch(/sendgrid|resend|mailgun|postmark|smtp/i);
  });

  it('saves a keyword + email search in the same store and returns its id', async () => {
    const { db, subscribers, searches, calls } = fakeDb();
    const res = await post({ email: '  Reader@Example.com ', keywords: '  evals    Python ', remote: true, specialty: 'evals', website: '' }, { db });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.saved).toBe(true);
    expect(typeof body.id).toBe('number');
    expect([...subscribers.keys()]).toEqual(['reader@example.com']);
    expect(searches.size).toBe(1);
    const row = [...searches.values()][0];
    expect(row).toMatchObject({ email: 'reader@example.com', keywords: 'evals Python', remote: 1, specialty: 'evals' });
    const searchInsert = calls.find((c) => /INSERT INTO job_alert_searches/i.test(c.sql));
    expect(searchInsert.sql).toContain('ON CONFLICT(email, keywords, remote, specialty)');
    expect(searchInsert.args[0]).toBe('reader@example.com');
    expect(searchInsert.args[2]).toBe(1);
    expect(searchInsert.args[3]).toBe('evals');
  });

  it('defaults remote to 0 and specialty to empty string', async () => {
    const { db, searches } = fakeDb();
    const res = await post({ email: 'reader@example.com', keywords: 'voice agents' }, { db });
    expect(res.status).toBe(200);
    const row = [...searches.values()][0];
    expect(row).toMatchObject({ keywords: 'voice agents', remote: 0, specialty: '' });
  });

  it('is idempotent for the same email + search', async () => {
    const { db, searches } = fakeDb();
    const first = await post({ email: 'reader@example.com', keywords: 'evals', remote: false, specialty: '' }, { db });
    const second = await post({ email: 'READER@example.com', keywords: 'evals', remote: false, specialty: '' }, { db });
    expect((await first.json()).id).toBe((await second.json()).id);
    expect(searches.size).toBe(1);
  });

  it('rejects bad input without writing', async () => {
    const { db, subscribers, searches } = fakeDb();
    for (const body of [
      { email: '', keywords: 'evals' },
      { email: 'not-an-email', keywords: 'evals' },
      { email: 'reader@example.com', keywords: '' },
      { email: 'reader@example.com', keywords: '   ---   ' },
      { email: 'reader@example.com', keywords: 'x'.repeat(161) },
      { email: 'reader@example.com', keywords: 'evals', remote: 'yes' },
      { email: 'reader@example.com', keywords: 'evals', specialty: 42 },
    ]) {
      const res = await post(body, { db });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(subscribers.size).toBe(0);
    expect(searches.size).toBe(0);
  });

  it('honeypot answers success without storing or rate-limiting', async () => {
    const { db, subscribers, searches, rate } = fakeDb();
    const res = await post({ email: 'bot@example.com', keywords: 'evals', website: 'https://spam.example' }, { db });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: true });
    expect(subscribers.size).toBe(0);
    expect(searches.size).toBe(0);
    expect(rate.size).toBe(0);
  });

  it('enforces origin, content type, rate limit and missing binding', async () => {
    const { db } = fakeDb();
    const cross = await post({ email: 'x@example.com', keywords: 'evals' }, { db, headers: { Origin: 'https://evil.example' } });
    expect(cross.status).toBe(403);
    const form = await post(null, { db, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, rawBody: 'email=x' });
    expect(form.status).toBe(415);
    const missing = await post({ email: 'x@example.com', keywords: 'evals' }, {});
    expect(missing.status).toBe(503);
    expect((await missing.json()).code).toBe('storage_unavailable');
    for (let i = 0; i < 10; i += 1) {
      const ok = await post({ email: `person${i}@example.com`, keywords: 'evals' }, { db });
      expect(ok.status).toBe(200);
    }
    const blocked = await post({ email: 'person11@example.com', keywords: 'evals' }, { db });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).code).toBe('rate_limited');
  });
});

describe('keyword matcher: new verified jobs since last digest', () => {
  it('matches all keywords case-insensitively across title, tags, summary and location', () => {
    expect(jobMatchesSearch(job(), { keywords: 'evals python' })).toBe(true);
    expect(jobMatchesSearch(job(), { keywords: 'EVALS' })).toBe(true);
    expect(jobMatchesSearch(job(), { keywords: 'evals rust' })).toBe(false);
    expect(jobMatchesSearch(job({ summary: 'Kubernetes sandbox runtime' }), { keywords: 'sandbox' })).toBe(true);
    expect(jobMatchesSearch(job(), { keywords: '' })).toBe(false);
  });

  it('respects the optional remote-only flag', () => {
    const remote = job();
    const onsite = job({ id: 'onsite', workMode: 'On-site', location: 'New York, NY' });
    expect(jobMatchesSearch(remote, { keywords: 'evals', remote: true })).toBe(true);
    expect(jobMatchesSearch(onsite, { keywords: 'evals', remote: true })).toBe(false);
    expect(jobMatchesSearch(onsite, { keywords: 'evals', remote: false })).toBe(true);
  });

  it('matches specialty slugs using the same taxonomy as topic pages', () => {
    expect(SPECIALTY_OPTIONS.map((o) => o.slug)).toContain('evals');
    expect(SPECIALTY_OPTIONS.map((o) => o.slug)).toContain('mcp-engineer');
    expect(jobMatchesSearch(job(), { keywords: 'agents', specialty: 'evals' })).toBe(true);
    expect(jobMatchesSearch(job({ title: 'Voice Engineer', tags: ['voice'], summary: 'Streaming voice' }), { keywords: 'engineer', specialty: 'evals' })).toBe(false);
    expect(jobMatchesSearch(job({ tags: ['mcp', 'typescript'] }), { keywords: 'typescript', specialty: 'mcp-engineer' })).toBe(true);
  });

  it('only includes verified jobs strictly newer than the last digest date', () => {
    const jobs = [
      job({ id: 'old', verifiedAt: '2026-12-29' }),
      job({ id: 'same-day', verifiedAt: '2026-12-30' }),
      job({ id: 'new', verifiedAt: '2026-12-31' }),
      job({ id: 'closed', verifiedAt: '2026-12-31', status: 'closed' }),
      job({ id: 'nodate', verifiedAt: '' }),
    ];
    expect(newVerifiedJobs(jobs, { lastDigestAt: '2026-12-29T08:00:00Z' }).map((j) => j.id)).toEqual(['same-day', 'new']);
    expect(newVerifiedJobs(jobs, { lastDigestAt: '2026-12-30T08:00:00Z' }).map((j) => j.id)).toEqual(['new']);
    expect(newVerifiedJobs(jobs, { since: '2026-12-29' }).map((j) => j.id)).toEqual(['same-day', 'new']);
    expect(newVerifiedJobs(jobs, {}).map((j) => j.id)).toEqual(['old', 'same-day', 'new']);
  });

  it('combines keywords, remote, specialty and digest cutoff, newest first', () => {
    const jobs = [
      job({ id: 'a', verifiedAt: '2026-12-30' }),
      job({ id: 'b', verifiedAt: '2026-12-31' }),
      job({ id: 'c', verifiedAt: '2026-12-31', workMode: 'Hybrid', location: 'Austin, TX' }),
    ];
    const matched = matchSavedSearch({ keywords: 'evals', remote: true, last_digest_at: '2026-12-29' }, jobs);
    expect(matched.map((j) => j.id)).toEqual(['b', 'a']);
  });

  it('buildDigests skips searches with no email or no new matches', () => {
    const jobs = [job({ id: 'a', verifiedAt: '2026-12-31' })];
    const digests = buildDigests([
      { id: 1, email: 'reader@example.com', keywords: 'evals', last_digest_at: '2026-12-29' },
      { id: 2, email: 'reader@example.com', keywords: 'evals', last_digest_at: '2026-12-31' },
      { id: 3, email: '', keywords: 'evals' },
      { id: 4, email: 'other@example.com', keywords: 'cobol' },
    ], jobs, { digestAt: '2027-01-01T00:00:00Z' });
    expect(digests).toHaveLength(1);
    expect(digests[0].email).toBe('reader@example.com');
    expect(digests[0].jobs.map((j) => j.id)).toEqual(['a']);
  });
});

describe('plain HTML digest email template', () => {
  const base = {
    search: { keywords: 'evals', remote: true, specialty: 'evals' },
    jobs: [job()],
    digestAt: '2026-12-30T12:00:00Z',
  };

  it('renders plain inline-styled HTML with matched roles and unsubscribe link, no scripts or tracking', () => {
    const html = renderDigestEmailHtml(base);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('Evals Engineer');
    expect(html).toContain('Acme Labs');
    expect(html).toContain('https://agent-jobs.pages.dev/jobs/acme-evals-engineer');
    expect(html).toContain('Manage or stop your alerts');
    expect(html).toContain('/job-alerts');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<link/i);
    expect(html).toContain('evals');
  });

  it('escapes user keywords and job fields', () => {
    const html = renderDigestEmailHtml({
      ...base,
      search: { keywords: '<script>alert("x")</script>', remote: false, specialty: '' },
      jobs: [job({ title: 'Engineer <b>&</b>', company: 'A "B" <C>', summary: '<img src=x onerror=alert(1)>' })],
    });
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &quot;B&quot; &lt;C&gt;');
  });

  it('rejects non-http unsubscribe URLs', () => {
    const html = renderDigestEmailHtml({ ...base, unsubscribeUrl: 'javascript:alert(1)' });
    expect(html).not.toContain('javascript:alert');
    expect(html).toContain('agent-jobs.pages.dev/job-alerts');
  });
});

describe('/job-alerts page and client: keyword form beside the legacy signup', () => {
  it('renders the keyword form and preserves the legacy signup markup', () => {
    const html = readFileSync('out/job-alerts.html', 'utf-8');
    for (const needle of [
      'id="job-alerts-form"', 'action="/api/job-alerts"', 'id="alert-email"', 'id="alert-consent"',
      'id="alert-weekly"', 'id="alert-status"', 'id="alert-success"', 'src="/job-alerts.js"',
      'id="keyword-alerts-form"', 'action="/api/job-alert-searches"', 'id="keyword-alerts-email"',
      'name="keywords"', 'name="remote"', 'name="specialty"', 'id="keyword-alerts-website"',
      'id="keyword-alerts-status"', 'id="keyword-alerts-success"', 'value="evals"', 'value="mcp-engineer"',
    ]) {
      expect(html, needle).toContain(needle);
    }
    expect(pageJs).toContain('SPECIALTY_OPTIONS');
    expect(existsSync('out/job-alerts.js')).toBe(true);
  });

  function loadPage() {
    const html = readFileSync('out/job-alerts.html', 'utf-8');
    const dom = new JSDOM(html, { url: ORIGIN + '/job-alerts', runScripts: 'outside-only' });
    dom.window.eval(clientJs);
    return dom.window;
  }

  it('validates keywords client-side before posting', async () => {
    const window = loadPage();
    const { document } = window;
    let fetchCalls = 0;
    window.fetch = async () => { fetchCalls += 1; return { ok: true, status: 200, json: async () => ({ saved: true, id: 1 }) }; };
    document.querySelector('#keyword-alerts-email').value = 'reader@example.com';
    document.querySelector('#keyword-alerts-keywords').value = '   ';
    document.querySelector('#keyword-alerts-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchCalls).toBe(0);
    expect(document.querySelector('#keyword-alerts-status').dataset.state).toBe('error');
  });

  it('posts the saved search as JSON and shows the saved state', async () => {
    const window = loadPage();
    const { document } = window;
    let sent = null;
    window.fetch = async (url, options) => {
      sent = { url, method: options.method, json: JSON.parse(options.body) };
      return { ok: true, status: 200, json: async () => ({ saved: true, id: 7 }) };
    };
    document.querySelector('#keyword-alerts-email').value = ' Reader@Example.com ';
    document.querySelector('#keyword-alerts-keywords').value = ' evals  Python ';
    document.querySelector('#keyword-alerts-specialty').value = 'evals';
    document.querySelector('#keyword-alerts-remote').checked = true;
    document.querySelector('#keyword-alerts-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.url).toBe(ORIGIN + '/api/job-alert-searches');
    expect(sent.method).toBe('POST');
    expect(sent.json).toEqual({
      email: 'Reader@Example.com',
      keywords: 'evals Python',
      remote: true,
      specialty: 'evals',
      website: '',
    });
    expect(document.querySelector('#keyword-alerts-success').hidden).toBe(false);
    expect(document.querySelector('#keyword-alerts-success-email').textContent).toBe('Reader@Example.com');
    expect(document.querySelector('#keyword-alerts-success-summary').textContent).toContain('evals Python');
    expect(document.querySelector('#keyword-alerts-success-summary').textContent).toContain('remote only');
  });

  it('reports rate limits and outages instead of pretending to save', async () => {
    const window = loadPage();
    const { document } = window;
    const form = document.querySelector('#keyword-alerts-form');
    const status = document.querySelector('#keyword-alerts-status');
    document.querySelector('#keyword-alerts-email').value = 'reader@example.com';
    document.querySelector('#keyword-alerts-keywords').value = 'evals';
    window.fetch = async () => ({ ok: false, status: 429, json: async () => ({ code: 'rate_limited' }) });
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(status.textContent).toContain('Too many saved searches');
    window.fetch = async () => ({ ok: false, status: 503, json: async () => ({ code: 'storage_unavailable' }) });
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(status.textContent).toContain('unavailable right now');
    expect(document.querySelector('#keyword-alerts-success').hidden).toBe(true);
  });
});
