import { readJson } from '../../lib/read-request-json.mjs';

// Phase-1 keyword job alerts: save a search (keywords + optional remote /
// specialty) against an email in the P2 subscriber store. Stored in the same
// free Cloudflare D1 database (binding JOB_ALERTS_DB). NO email is sent here.
const MAX_PER_IP_PER_HOUR = 10;
const EMAIL_RE = /^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function ensureSchema(db) {
  try {
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS job_alert_subscribers (email TEXT PRIMARY KEY, subscribed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))",
    ).run();
  } catch { /* existing table or DDL not permitted */ }
  try {
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS job_alert_rate (key TEXT PRIMARY KEY, window_start TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0)",
    ).run();
  } catch { /* missing rate table must not block a save */ }
  try {
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS job_alert_searches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        keywords TEXT NOT NULL,
        remote INTEGER NOT NULL DEFAULT 0,
        specialty TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        last_digest_at TEXT
      )`,
    ).run();
    await db.prepare(
      'CREATE UNIQUE INDEX IF NOT EXISTS job_alert_searches_unique ON job_alert_searches (email, keywords, remote, specialty)',
    ).run();
  } catch { /* if this fails the insert below reports storage_unavailable */ }
}

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') !== origin) return reply(403, { code: 'invalid_origin' });
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415, { code: 'unsupported_content_type' });
  }

  let input;
  try {
    input = await readJson(request, 4096);
  } catch {
    return reply(400, { code: 'invalid_request' });
  }
  if (input.tooLarge) return reply(413, { code: 'request_too_large' });

  const { email, keywords, remote, specialty, website } = input.message ?? {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanKeywords = typeof keywords === 'string' ? keywords.trim().replace(/\s+/g, ' ') : '';
  const cleanSpecialty = typeof specialty === 'string' ? specialty.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  if (address.length === 0 || address.length > 254 || !EMAIL_RE.test(address)) {
    return reply(400, { code: 'invalid_email' });
  }
  if (cleanKeywords.length === 0 || cleanKeywords.length > 160 || !/[a-z0-9]/i.test(cleanKeywords)) {
    return reply(400, { code: 'invalid_keywords' });
  }
  if (remote !== undefined && typeof remote !== 'boolean') {
    return reply(400, { code: 'invalid_remote' });
  }
  if (specialty !== undefined && typeof specialty !== 'string') {
    return reply(400, { code: 'invalid_specialty' });
  }

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });
  const db = env.JOB_ALERTS_DB;

  // Honeypot: claim success without writing anything.
  if (typeof website === 'string' && website.length > 0) {
    return reply(200, { saved: true });
  }

  await ensureSchema(db);

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? await sha256Hex('alertsearch:' + ip) : 'unknown';
  const hour = new Date().toISOString().slice(0, 13);
  try {
    const row = await db.prepare(
      `INSERT INTO job_alert_rate (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
         window_start = excluded.window_start
       RETURNING count`,
    ).bind('alertsearch:ip:' + ipHash, hour).first();
    if (row && Number(row.count) > MAX_PER_IP_PER_HOUR) return reply(429, { code: 'rate_limited' });
  } catch { /* missing rate table must not block a legitimate save */ }

  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const userAgent = (request.headers.get('User-Agent') || '').slice(0, 200);
  const remoteFlag = remote === true ? 1 : 0;

  // Ensure the email exists in the P2 subscriber store too (same database).
  try {
    await db.prepare(
      'INSERT INTO job_alert_subscribers (email, consent_recorded_at, source_ip_hash, user_agent) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(email) DO NOTHING',
    ).bind(address, now, ipHash, userAgent).run();
  } catch {
    try {
      await db.prepare(
        'INSERT INTO job_alert_subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING',
      ).bind(address).run();
    } catch { /* the saved search row below is still the source of truth */ }
  }

  try {
    const row = await db.prepare(
      `INSERT INTO job_alert_searches (email, keywords, remote, specialty, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(email, keywords, remote, specialty) DO UPDATE SET created_at = excluded.created_at
       RETURNING id`,
    ).bind(address, cleanKeywords, remoteFlag, cleanSpecialty, now).first();
    return reply(200, { saved: true, id: row ? row.id : null });
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }
}
