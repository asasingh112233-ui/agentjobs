// Razorpay webhook receiver for AgentJobs Featured placements.
//
// Razorpay signs each delivery with HMAC-SHA256 over the RAW request body,
// hex-encoded, in the x-razorpay-signature header. The shared secret is
// configured as the RAZORPAY_WEBHOOK_SECRET Pages variable and must match the
// one set in the Razorpay dashboard (Settings -> Webhooks). Without it this
// endpoint fails closed. RAZORPAY_MODE must also be set ('test' or 'live');
// a delivery is only ever applied to orders recorded in the SAME mode, so
// test-mode payments can never mark production orders paid.
//
// Only payment_link.paid events are recorded. Per Razorpay's official
// payload for payment-link webhooks, the event carries payment_link, order
// and payment entities. Everything that matters is verified against OUR OWN
// stored order before anything is written:
//   - link status 'paid', amount 4900, currency USD, amount_paid 4900;
//   - payment entity present, status 'captured', amount 4900, currency USD
//     (the payment id comes from payment.entity.id, never from the link id);
//   - the payment link id must equal the order's stored provider_link_id AND
//     the order reference (notes.order_ref / reference_id) must match;
//   - when an order_id is present (payment.order_id or the order entity), it
//     is recorded on first sight and must never contradict the stored one;
//   - if link.payments[] is present, at least one payment must be captured.
// Anything else is rejected and nothing is recorded.
//
// Recording is idempotent on the provider payment id. A duplicate delivery of
// the same payment is answered idempotently; the same payment id claiming a
// DIFFERENT order is rejected (409), so one payment can never mark two
// orders. A verified payment only marks the order paid in D1: the listing is
// never auto-published and never displayed as accepted until the maintainer's
// human review. A rejected Featured draft is refunded under the site's
// existing 7-day policy.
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

function isoFromUnix(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : '';
}

export async function onRequestPost({ request, env }) {
  const rawBody = await request.text();
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return reply(503, { code: 'webhook_not_configured' });
  const mode = String(env.RAZORPAY_MODE || '').trim().toLowerCase();
  if (mode !== 'test' && mode !== 'live') return reply(503, { code: 'mode_not_configured' });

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

  const payload = (body && body.payload && typeof body.payload === 'object') ? body.payload : {};
  const link = payload.payment_link && payload.payment_link.entity;
  const payment = payload.payment && payload.payment.entity;
  const orderEntity = payload.order && payload.order.entity;
  if (!link || typeof link !== 'object') return reply(400, { code: 'invalid_payload' });

  if (String(link.status || '') !== 'paid') return reply(400, { code: 'unexpected_status' });

  const amount = Number(link.amount);
  if (amount !== FEATURED_AMOUNT_MINOR) return reply(400, { code: 'amount_mismatch' });
  if (String(link.currency || '').toUpperCase() !== FEATURED_CURRENCY) return reply(400, { code: 'currency_mismatch' });
  const amountPaid = Number(link.amount_paid);
  if (Number.isFinite(amountPaid) && amountPaid !== FEATURED_AMOUNT_MINOR) return reply(400, { code: 'amount_mismatch' });

  const payments = Array.isArray(link.payments) ? link.payments : [];
  if (payments.length && !payments.some((p) => p && String(p.status || '') === 'captured')) {
    return reply(400, { code: 'payment_not_captured' });
  }

  // The payment entity is the proof of capture (official payload shape).
  if (!payment || typeof payment !== 'object') return reply(400, { code: 'missing_payment_entity' });
  if (String(payment.status || '') !== 'captured') return reply(400, { code: 'payment_not_captured' });
  const paymentId = String(payment.id || '');
  if (!paymentId) return reply(400, { code: 'missing_payment_id' });
  if (Number(payment.amount) !== FEATURED_AMOUNT_MINOR) return reply(400, { code: 'amount_mismatch' });
  if (String(payment.currency || '').toUpperCase() !== FEATURED_CURRENCY) return reply(400, { code: 'currency_mismatch' });

  const notes = (link.notes && typeof link.notes === 'object') ? link.notes : {};
  const orderRef = String(notes.order_ref || link.reference_id || '');
  if (!orderRef) return reply(400, { code: 'missing_order_ref' });

  const providerOrderId = String((payment && payment.order_id) || (orderEntity && orderEntity.id) || '');

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  try {
    await env.JOB_ALERTS_DB.prepare(
      `CREATE TABLE IF NOT EXISTS featured_orders (
        order_ref TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT '',
        amount TEXT NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'created',
        job TEXT NOT NULL DEFAULT '{}',
        provider_link_id TEXT NOT NULL DEFAULT '',
        provider_order_id TEXT NOT NULL DEFAULT '',
        provider_url TEXT NOT NULL DEFAULT '',
        client_ip TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        paid_at TEXT NOT NULL DEFAULT ''
      )`,
    ).run();
    const order = await env.JOB_ALERTS_DB.prepare(
      'SELECT order_ref, provider, mode, amount, currency, status, provider_link_id, provider_order_id FROM featured_orders WHERE order_ref = ?1',
    ).bind(orderRef).first();
    if (!order) return reply(400, { code: 'unknown_order' });
    if (String(order.provider) !== 'razorpay') return reply(400, { code: 'order_mismatch' });
    if (String(order.mode || '') !== mode) return reply(400, { code: 'order_mode_mismatch' });
    if (String(order.amount) !== String(FEATURED_AMOUNT_MINOR)) return reply(400, { code: 'order_mismatch' });
    if (String(order.currency).toUpperCase() !== FEATURED_CURRENCY) return reply(400, { code: 'order_mismatch' });
    // The stored immutable link id must match the link that paid it.
    if (String(order.provider_link_id || '') !== String(link.id || '')) {
      return reply(400, { code: 'order_mismatch' });
    }
    // An order_id, once recorded, must never contradict the stored one.
    if (providerOrderId && String(order.provider_order_id || '') && String(order.provider_order_id) !== providerOrderId) {
      return reply(400, { code: 'order_mismatch' });
    }

    // One payment id can never mark two orders: an existing row for this
    // payment that names a different order is a hard reject.
    const existing = await env.JOB_ALERTS_DB.prepare(
      'SELECT metadata FROM featured_payments WHERE payment_id = ?1',
    ).bind(paymentId).first();
    if (existing) {
      let existingOrder = '';
      try { existingOrder = String((JSON.parse(String(existing.metadata || '{}')) || {}).order_ref || ''); } catch { existingOrder = ''; }
      if (existingOrder && existingOrder !== orderRef) return reply(409, { code: 'duplicate_payment_other_order' });
    }

    const email = String(payment.email || (link.customer && link.customer.email) || '');
    const occurredAt = isoFromUnix(payment.created_at)
      || isoFromUnix(link.updated_at)
      || new Date().toISOString();
    const inserted = await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO featured_payments (payment_id, status, amount, currency, email, metadata, occurred_at)
       VALUES (?1, 'captured', ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(payment_id) DO NOTHING`,
    ).bind(
      paymentId, String(FEATURED_AMOUNT_MINOR), FEATURED_CURRENCY, email,
      JSON.stringify({ provider: 'razorpay', mode, order_ref: orderRef, link_id: String(link.id || ''), order_id: providerOrderId }),
      occurredAt,
    ).run();
    const fresh = inserted && inserted.meta && typeof inserted.meta.changes === 'number'
      ? inserted.meta.changes > 0
      : null;

    if (fresh !== false) {
      await env.JOB_ALERTS_DB.prepare(
        `UPDATE featured_orders SET status = 'paid',
           paid_at = COALESCE(NULLIF(?2, ''), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
           provider_order_id = CASE WHEN provider_order_id = '' THEN ?3 ELSE provider_order_id END
         WHERE order_ref = ?1 AND status != 'paid'`,
      ).bind(orderRef, occurredAt, providerOrderId).run();
    }

    if (fresh === false) return reply(200, { idempotent: true, recorded: paymentId, order: orderRef });
    return reply(200, { recorded: paymentId, order: orderRef });
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }
}

export async function onRequestGet() {
  return reply(405, { code: 'method_not_allowed' });
}
