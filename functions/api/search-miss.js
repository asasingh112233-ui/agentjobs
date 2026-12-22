import { readJson } from '../../lib/read-request-json.mjs';

// Zero-result search beacon (search mining). The board posts here when a
// search returns nothing; the weekly top misses feed new topic pages. No IP
// or identity is stored, only the query text and a per-day hit count. The
// per-IP rate limit reuses the existing job_alert_rate table (hour buckets,
// one-way IP hash) so no new migration is needed.
const MAX_PER_IP_PER_HOUR = 30;
const MAX_QUERY_LEN = 120;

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
    input = await readJson(request, 512);
  } catch {
    return reply(400, { code: 'invalid_request' });
  }
  if (input.tooLarge) return reply(413, { code: 'request_too_large' });
  const raw = typeof input.query === 'string' ? input.query.trim() : '';
  const query = raw.replace(/\s+/g, ' ').slice(0, MAX_QUERY_LEN);
  if (!query) return reply(400, { code: 'invalid_query' });

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ipHash = ip ? await sha256Hex('searchmiss:' + ip) : 'unknown';
  const hour = new Date().toISOString().slice(0, 13);
  try {
    const row = await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO job_alert_rate (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
         window_start = excluded.window_start
       RETURNING count`,
    ).bind('searchmiss:' + ipHash, hour).first();
    if (row && Number(row.count) > MAX_PER_IP_PER_HOUR) return reply(429, { code: 'rate_limited' });
  } catch {
    // Missing rate table must never block logging.
  }

  const day = new Date().toISOString().slice(0, 10);
  try {
    await env.JOB_ALERTS_DB.prepare(
      `CREATE TABLE IF NOT EXISTS search_misses (
         query TEXT NOT NULL,
         day TEXT NOT NULL,
         hits INTEGER NOT NULL DEFAULT 1,
         last_seen TEXT NOT NULL,
         PRIMARY KEY (query, day)
       )`,
    ).run();
    await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO search_misses (query, day, hits, last_seen) VALUES (?1, ?2, 1, ?3)
       ON CONFLICT(query, day) DO UPDATE SET hits = hits + 1, last_seen = excluded.last_seen`,
    ).bind(query, day, new Date().toISOString()).run();
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }

  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
