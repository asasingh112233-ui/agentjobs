// Dodo Payments webhook receiver for AgentJobs Featured placements.
//
// Dodo delivers events signed with the standardwebhooks scheme:
//   headers: webhook-id, webhook-timestamp, webhook-signature
//   signed content: "<webhook-id>.<webhook-timestamp>.<raw-body>"
// The signing secret is configured as the DODO_WEBHOOK_SECRET Pages
// environment variable and must match the one shown in the Dodo dashboard
// (Developer -> Webhooks). Without it this endpoint fails closed.
//
// payment.succeeded events are recorded into the featured_payments table in
// the same D1 database the job alerts API already uses. Fulfilment (flagging
// the paid job as featured in data/jobs.json) is handled by the maintainer,
// using these rows and the Dodo dashboard as the source of truth.

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

function b64urlDecode(value) {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function constantTimeEquals(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verifySignature(rawBody, headers, secretRaw) {
  const messageId = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatureHeader = headers.get('webhook-signature');
  if (!messageId || !timestamp || !signatureHeader) return false;

  // Standardwebhooks keys are base64; Dodo secrets may carry a whsec_ prefix.
  const secret = String(secretRaw).replace(/^whsec_/, '');

  // Replay guard: reject deliveries older than 5 minutes.
  const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false;

  const signedContent = `${messageId}.${timestamp}.${rawBody}`;
  const key = await crypto.subtle.importKey(
    'raw',
    b64urlDecode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expected = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedContent)),
  );

  return String(signatureHeader)
    .split(' ')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .some((part) => constantTimeEquals(expected, b64urlDecode(part.slice(3))));
}

import { readText } from '../../lib/read-request-json.mjs';

export async function onRequestPost({ request, env }) {
  // Bounded read: refuse oversized deliveries before buffering or HMAC work.
  const rawRead = await readText(request, 65536);
  if (rawRead.tooLarge) return reply(413, { code: 'invalid_payload' });
  const rawBody = rawRead.text;
  const secret = env.DODO_WEBHOOK_SECRET;
  if (!secret) return reply(503, { code: 'webhook_not_configured' });

  const verified = await verifySignature(rawBody, request.headers, secret);
  if (!verified) return reply(401, { code: 'invalid_signature' });

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return reply(400, { code: 'invalid_payload' });
  }

  const type = String(event.type || '');
  if (type !== 'payment.succeeded') {
    return reply(200, { ignored: type || 'unknown_type' });
  }

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  const payload = event.data || {};
  const paymentId = String(payload.payment_id || payload.id || '');
  if (!paymentId) return reply(400, { code: 'missing_payment_id' });

  const row = {
    payment_id: paymentId,
    status: String(payload.status || 'succeeded'),
    amount: String(payload.total_amount ?? payload.amount ?? ''),
    currency: String(payload.currency || ''),
    email: String(payload.customer?.email || payload.email || ''),
    metadata: JSON.stringify(payload.metadata || {}),
    occurred_at: String(payload.created_at || new Date().toISOString()),
  };

  try {
    await env.JOB_ALERTS_DB.prepare(
      `CREATE TABLE IF NOT EXISTS featured_payments (
        payment_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        amount TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        metadata TEXT NOT NULL DEFAULT '{}',
        occurred_at TEXT NOT NULL DEFAULT '',
        recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    ).run();
    await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO featured_payments (payment_id, status, amount, currency, email, metadata, occurred_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(payment_id) DO NOTHING`,
    ).bind(
      row.payment_id, row.status, row.amount, row.currency,
      row.email, row.metadata, row.occurred_at,
    ).run();
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }

  return reply(200, { recorded: paymentId });
}

export async function onRequestGet() {
  return reply(405, { code: 'method_not_allowed' });
}
