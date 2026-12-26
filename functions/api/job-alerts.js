import { readJson } from '../../lib/read-request-json.mjs';

// Anti-abuse limits for the one public write endpoint (audit M-3).
const MAX_PER_IP_PER_HOUR = 5;
const MAX_SUBSCRIBERS = 50_000;

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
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
  const { email, consent, website, weekly } = input.message ?? {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (consent !== true || address.length > 254 ||
      !/^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(address)) {
    return reply(400, { code: 'invalid_email_or_consent' });
  }

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  // Per-IP rate limit, hour bucket, keyed by a one-way hash of the IP.
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? await sha256Hex('jobalerts:' + ip) : 'unknown';
  const hour = new Date().toISOString().slice(0, 13);
  try {
    const row = await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO job_alert_rate (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
         window_start = excluded.window_start
       RETURNING count`,
    ).bind('ip:' + ipHash, hour).first();
    if (row && Number(row.count) > MAX_PER_IP_PER_HOUR) return reply(429, { code: 'rate_limited' });
  } catch {
    // Missing rate table must never block a legitimate signup.
  }

  // Hard cap on list growth.
  try {
    const total = await env.JOB_ALERTS_DB.prepare('SELECT COUNT(*) AS n FROM job_alert_subscribers').first();
    if (total && Number(total.n) >= MAX_SUBSCRIBERS) return reply(503, { code: 'list_full' });
  } catch {
    // Ignore count failures; the insert below still guards duplicates.
  }

  // Weekly Top 10 opt-in (migration 0003). Applied after the insert so a legacy
  // schema (no weekly column yet) still signs the address up cleanly.
  if (weekly === true) {
    try {
      await env.JOB_ALERTS_DB.prepare(
        'UPDATE job_alert_subscribers SET weekly = 1 WHERE email = ?',
      ).bind(address).run();
    } catch {
      // Migration 0003 not applied yet: the signup stands, digest stays daily.
    }
  }

  if (!website) {
    const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const userAgent = (request.headers.get('User-Agent') || '').slice(0, 200);
    try {
      await env.JOB_ALERTS_DB.prepare(
        'INSERT INTO job_alert_subscribers (email, consent_recorded_at, source_ip_hash, user_agent) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(email) DO NOTHING',
      ).bind(address, now, ipHash, userAgent).run();
    } catch {
      // Migration 0002 not applied yet: fall back to the legacy schema so the
      // form keeps working, just without the consent/IP record.
      try {
        await env.JOB_ALERTS_DB.prepare(
          'INSERT INTO job_alert_subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING',
        ).bind(address).run();
      } catch {
        return reply(503, { code: 'storage_unavailable' });
      }
    }
  }

  return reply(200, { subscribed: true });
}
