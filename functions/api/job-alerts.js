import { readJson } from '../../lib/read-request-json.mjs';

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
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
  const { email, consent, website } = input.message ?? {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (consent !== true || address.length > 254 ||
      !/^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(address)) {
    return reply(400, { code: 'invalid_email_or_consent' });
  }

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });
  if (!website) {
    try {
      await env.JOB_ALERTS_DB.prepare(
        'INSERT INTO job_alert_subscribers (email) VALUES (?) ON CONFLICT(email) DO NOTHING',
      ).bind(address).run();
    } catch {
      return reply(503, { code: 'storage_unavailable' });
    }
  }

  return reply(200, { subscribed: true });
}
