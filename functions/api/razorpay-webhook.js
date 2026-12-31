// Razorpay webhook receiver for AgentJobs Featured placements.
//
// Razorpay signs each delivery with HMAC-SHA256 over the RAW request body,
// hex-encoded, in the x-razorpay-signature header. The shared secret is
// configured as the RAZORPAY_WEBHOOK_SECRET Pages variable and must match the
// one set in the Razorpay dashboard (Settings -> Webhooks). Without it this
// endpoint fails closed.
//
// Only payment_link.paid events are recorded (the non-recurring $49 USD
// Featured order is created as a payment link; this is the single event that
// proves capture). Every value that matters is checked against our own order
// record: matching order reference, amount 4900, currency USD, link status
// paid, and - when the entity carries the payments array - at least one
// captured payment. Anything else is rejected, never recorded.
//
// Recording is idempotent on the provider payment id. A verified payment only
// marks the order paid in D1; the listing is never auto-published and never
// displayed as accepted until the maintainer's human review. A rejected
// Featured draft is refunded under the site's existing 7-day policy.
//
// No keys, secrets or signatures belong in code, commits or logs.

const FEATURED_AMOUNT_MINOR = 4900;
const FEATURED_CURRENCY = 'USD';

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

function constantTimeEquals(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyRazorpaySignature(rawBody, signatureHeader, secretRaw) {
  if (!signatureHeader || !secretRaw) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(secretRaw)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(rawBody)));
  const expected = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return constantTimeEquals(expected, String(signatureHeader).trim().toLowerCase());
}

export async function onRequestPost({ request, env }) {
  const rawBody = await request.text();
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return reply(503, { code: 'webhook_not_configured' });

  const verified = await verifyRazorpaySignature(rawBody, request.headers.get('x-razorpay-signature'), secret);
  if (!verified) return reply(401, { code: 'invalid_signature' });

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return reply(400, { code: 'invalid_payload' });
  }

  const event = String(body && body.event || '');
  if (event !== 'payment_link.paid') return reply(200, { ignored: event || 'unknown_type' });

  const link = body && body.payload && body.payload.payment_link && body.payload.payment_link.entity;
  if (!link || typeof link !== 'object') return reply(400, { code: 'invalid_payload' });

  if (String(link.status || '') !== 'paid') return reply(400, { code: 'unexpected_status' });

  const amount = Number(link.amount);
  if (amount !== FEATURED_AMOUNT_MINOR) return reply(400, { code: 'amount_mismatch' });
  if (String(link.currency || '').toUpperCase() !== FEATURED_CURRENCY) return reply(400, { code: 'currency_mismatch' });

  const payments = Array.isArray(link.payments) ? link.payments : [];
  if (payments.length && !payments.some((p) => p && String(p.status || '') === 'captured')) {
    return reply(400, { code: 'payment_not_captured' });
  }

  const notes = (link.notes && typeof link.notes === 'object') ? link.notes : {};
  const orderRef = String(notes.order_ref || link.reference_id || '');
  if (!orderRef) return reply(400, { code: 'missing_order_ref' });

  const paymentId = String((payments[0] && payments[0].id) || link.id || '');
  if (!paymentId) return reply(400, { code: 'missing_payment_id' });

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  try {
    await env.JOB_ALERTS_DB.prepare(
      `CREATE TABLE IF NOT EXISTS featured_orders (
        order_ref TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        amount TEXT NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'created',
        job TEXT NOT NULL DEFAULT '{}',
        provider_link_id TEXT NOT NULL DEFAULT '',
        provider_url TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        paid_at TEXT NOT NULL DEFAULT ''
      )`,
    ).run();
    const order = await env.JOB_ALERTS_DB.prepare(
      'SELECT order_ref, provider, amount, currency, status FROM featured_orders WHERE order_ref = ?1',
    ).bind(orderRef).first();
    if (!order) return reply(400, { code: 'unknown_order' });
    if (String(order.provider) !== 'razorpay') return reply(400, { code: 'order_mismatch' });
    if (String(order.amount) !== String(FEATURED_AMOUNT_MINOR)) return reply(400, { code: 'order_mismatch' });
    if (String(order.currency).toUpperCase() !== FEATURED_CURRENCY) return reply(400, { code: 'order_mismatch' });

    const email = String((link.customer && link.customer.email) || (payments[0] && payments[0].email) || '');
    const occurredAt = String(link.updated_at || link.created_at || new Date().toISOString());
    const inserted = await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO featured_payments (payment_id, status, amount, currency, email, metadata, occurred_at)
       VALUES (?1, 'captured', ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(payment_id) DO NOTHING`,
    ).bind(
      paymentId, String(amount), FEATURED_CURRENCY, email,
      JSON.stringify({ provider: 'razorpay', order_ref: orderRef, link_id: String(link.id || '') }),
      occurredAt,
    ).run();
    const fresh = inserted && inserted.meta && typeof inserted.meta.changes === 'number'
      ? inserted.meta.changes > 0
      : null;

    await env.JOB_ALERTS_DB.prepare(
      `UPDATE featured_orders SET status = 'paid',
         paid_at = COALESCE(NULLIF(?2, ''), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       WHERE order_ref = ?1 AND status != 'paid'`,
    ).bind(orderRef, occurredAt).run();

    if (fresh === false) return reply(200, { idempotent: true, recorded: paymentId, order: orderRef });
    return reply(200, { recorded: paymentId, order: orderRef });
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }
}

export async function onRequestGet() {
  return reply(405, { code: 'method_not_allowed' });
}
