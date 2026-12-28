// Weekly digest subscriber feed for the GitHub Actions send step.
// GET /api/weekly-subscribers with `Authorization: Bearer <WEEKLY_DIGEST_TOKEN>`
// (a Pages env var) returns the addresses that opted into the weekly edition.
// A wrong or missing token answers 403, so the endpoint stays silent to scanners.
function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0'));
}

const MAX_SUBSCRIBERS = 2000;

export async function onRequestGet({ request, env }) {
  if (!env.WEEKLY_DIGEST_TOKEN) return reply(503, { code: 'sender_not_configured' });
  const provided = String(request.headers.get('Authorization') || '');
  const expected = 'Bearer ' + env.WEEKLY_DIGEST_TOKEN;
  const [a, b] = await Promise.all([sha256Hex(provided), sha256Hex(expected)]);
  if (a !== b) return reply(403, { code: 'invalid_token' });

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });
  const { results } = await env.JOB_ALERTS_DB.prepare(
    'SELECT email FROM job_alert_subscribers WHERE weekly = 1 LIMIT ?1',
  ).bind(MAX_SUBSCRIBERS).all();
  const subscribers = (results || []).map((r) => String(r.email || '').trim()).filter(Boolean);
  return reply(200, { count: subscribers.length, subscribers });
}
