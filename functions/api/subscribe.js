import { readJson } from '../../lib/read-request-json.mjs';

// Above-the-fold email capture used by /jobs/ and /jobs/page/[page].
// Stores in the existing free, account-free Cloudflare D1 binding
// JOB_ALERTS_DB (same subscriber list as /api/job-alerts and phase-1 keyword
// alerts). Missing binding answers 503 storage_unavailable so the UI can say
// signup is unavailable instead of pretending to save.
const MAX_PER_IP_PER_HOUR = 5;
const MAX_SUBSCRIBERS = 50_000;
const EMAIL_RE = /^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Create the base schema lazily so a fresh D1 database works without a manual
// migration step. Existing production tables make these no-ops; failures are
// non-fatal because the inserts below still run against the provisioned schema.
async function ensureBaseSchema(db) {
  try {
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS job_alert_subscribers (email TEXT PRIMARY KEY, subscribed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))",
    ).run();
  } catch {
    // Existing table or DDL not permitted; continue to the insert.
  }
  try {
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS job_alert_rate (key TEXT PRIMARY KEY, window_start TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0)",
    ).run();
  } catch {
    // Missing rate table must never block a legitimate signup.
  }
}

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') !== origin) return reply(403, { code: 'invalid_origin' });
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415, { code: 'unsupported_content_type' });
  }

  let input;
  try {
    input = await readJson(request, 2048);
  } catch {
    return reply(400, { code: 'invalid_request' });
  }
  if (input.tooLarge) return reply(413, { code: 'request_too_large' });

  const { email, website } = input.message ?? {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (address.length === 0 || address.length > 254 || !EMAIL_RE.test(address)) {
    return reply(400, { code: 'invalid_email_or_honeypot' });
  }

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });
  const db = env.JOB_ALERTS_DB;

  // Honeypot: report success to the bot but never store or rate-limit.
  if (typeof website === 'string' && website.length > 0) {
    return reply(200, { subscribed: true });
  }

  await ensureBaseSchema(db);

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? await sha256Hex('subscribe:' + ip) : 'unknown';
  const hour = new Date().toISOString().slice(0, 13);
  try {
    const row = await db.prepare(
      `INSERT INTO job_alert_rate (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
         window_start = excluded.window_start
       RETURNING count`,
    ).bind('subscribe:ip:' + ipHash, hour).first();
    if (row && Number(row.count) > MAX_PER_IP_PER_HOUR) return reply(429, { code: 'rate_limited' });
  } catch {
    // Missing rate table must never block a legitimate signup.
  }

  try {
    const total = await db.prepare('SELECT COUNT(*) AS n FROM job_alert_subscribers').first();
    if (total && Number(total.n) >= MAX_SUBSCRIBERS) return reply(503, { code: 'list_full' });
  } catch {
    // Ignore count failures; the insert below still guards duplicates.
  }

  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const userAgent = (request.headers.get('User-Agent') || '').slice(0, 200);
  try {
    await db.prepare(
      'INSERT INTO job_alert_subscribers (email, consent_recorded_at, source_ip_hash, user_agent) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(email) DO NOTHING',
    ).bind(address, now, ipHash, userAgent).run();
  } catch {
    // Migration 0002 columns absent on an older database: fall back to the
    // legacy schema so the subscribe bar keeps working.
    try {
      await db.prepare(
        'INSERT INTO job_alert_subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING',
      ).bind(address).run();
    } catch {
      return reply(503, { code: 'storage_unavailable' });
    }
  }

  return reply(200, { subscribed: true });
}
