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
// payment_link.paid is the only event that records a payment. The provider's
// own terminal link states (payment_link.expired / payment_link.cancelled,
// per razorpay.com/docs/webhooks/payment-links) close an unpaid order so
// nothing can later pay a link the provider has ended; a paid order is never
// demoted and no payment row is touched. Per Razorpay's official
// payload for payment-link webhooks (razorpay.com/docs/webhooks/
// payment-links), the event carries payment_link, order and payment
// entities. Everything that matters is verified against OUR OWN stored order
// before anything is written:
//   - link status 'paid', amount 4900, currency USD and amount_paid exactly
//     4900 (required, not merely checked when present);
//   - reference_id and notes.order_ref must agree when both are present;
//   - payment entity present, status 'captured', amount 4900, currency USD
//     (the payment id comes from payment.entity.id, never from the link id);
//   - the order's stored provider_link_id must be nonempty and equal the
//     paying link id, AND the order reference must match;
//   - an order_id (payment.order_id or the order entity) is recorded on
//     first sight and must never contradict the stored one;
//   - if link.payments[] is present, at least one payment must be captured.
// Anything else is rejected and nothing is recorded.
//
// Recording is atomic and idempotent on the provider payment id: the payment
// insert and the order update run in one D1 batch, and the update is
// conditional on no existing payment row for the same payment id carrying a
// different order reference, mode or link id. A replay after a partial
// failure (payment recorded, order not yet updated) repairs the order on the
// next delivery; a duplicate delivery is answered idempotently; the same
// payment id claiming a DIFFERENT order is rejected (409) both up front and
// inside the batch guard, so one payment can never mark two orders even when
// deliveries race. A verified payment only marks the order paid in D1: the
// listing is never auto-published and never displayed as accepted until the
// maintainer's human review. A rejected Featured draft is refunded under the
// site's existing 7-day policy.
//
// No keys, secrets or signatures belong in code, commits or logs.

import { FEATURED_AMOUNT_MINOR, FEATURED_CURRENCY, ensureFeaturedSchema, reply } from './_featured-schema.js';
import { readText } from '../../lib/read-request-json.mjs';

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
  // Real payment-link deliveries are a few KB; refuse anything larger before
  // it is buffered, and before any signature work is spent on it.
  const rawRead = await readText(request, 65536);
  if (rawRead.tooLarge) return reply(413, { code: 'invalid_payload' });
  const rawBody = rawRead.text;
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
  if (event === 'payment_link.expired') return handleLinkClosed(env, body, 'expired', mode);
  if (event === 'payment_link.canceled' || event === 'payment_link.cancelled') {
    return handleLinkClosed(env, body, 'cancelled', mode);
  }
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
  if (amountPaid !== FEATURED_AMOUNT_MINOR) return reply(400, { code: 'amount_mismatch' });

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
  const noteRef = String(notes.order_ref || '');
  const refId = String(link.reference_id || '');
  if (noteRef && refId && noteRef !== refId) return reply(400, { code: 'reference_mismatch' });
  const orderRef = noteRef || refId;
  if (!orderRef) return reply(400, { code: 'missing_order_ref' });

  const linkId = String(link.id || '');
  const providerOrderId = String((payment && payment.order_id) || (orderEntity && orderEntity.id) || '');

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  try {
    await ensureFeaturedSchema(env.JOB_ALERTS_DB);
    const order = await env.JOB_ALERTS_DB.prepare(
      'SELECT order_ref, provider, mode, amount, currency, status, provider_link_id, provider_order_id FROM featured_orders WHERE order_ref = ?1',
    ).bind(orderRef).first();
    if (!order) return reply(400, { code: 'unknown_order' });
    if (String(order.provider) !== 'razorpay') return reply(400, { code: 'order_mismatch' });
    if (String(order.mode || '') !== mode) return reply(400, { code: 'order_mode_mismatch' });
    if (String(order.amount) !== String(FEATURED_AMOUNT_MINOR)) return reply(400, { code: 'order_mismatch' });
    if (String(order.currency).toUpperCase() !== FEATURED_CURRENCY) return reply(400, { code: 'order_mismatch' });
    // The stored immutable link id must be present and must match the link
    // that paid it.
    if (!String(order.provider_link_id || '') || String(order.provider_link_id) !== linkId) {
      return reply(400, { code: 'order_mismatch' });
    }
    // An order_id, once recorded, must never contradict the stored one.
    if (providerOrderId && String(order.provider_order_id || '') && String(order.provider_order_id) !== providerOrderId) {
      return reply(400, { code: 'order_mismatch' });
    }

    // Up-front duplicate guard: an existing payment row for this id that
    // names a different order, mode or link is a hard reject. The batch
    // guard below re-checks the same conditions, covering a race.
    let existed = false;
    const existing = await env.JOB_ALERTS_DB.prepare(
      'SELECT metadata FROM featured_payments WHERE payment_id = ?1',
    ).bind(paymentId).first();
    if (existing) {
      let meta = {};
      try { meta = JSON.parse(String(existing.metadata || '{}')) || {}; } catch { meta = {}; }
      if (String(meta.order_ref || '') !== orderRef
        || String(meta.mode || '') !== mode
        || String(meta.link_id || '') !== linkId) {
        return reply(409, { code: 'duplicate_payment_other_order' });
      }
      existed = true;
    }

    const email = String(payment.email || (link.customer && link.customer.email) || '');
    const occurredAt = isoFromUnix(payment.created_at)
      || isoFromUnix(link.updated_at)
      || new Date().toISOString();
    const meta = JSON.stringify({ provider: 'razorpay', mode, order_ref: orderRef, link_id: linkId, order_id: providerOrderId });

    // One atomic batch: record the payment (idempotent on its id) and update
    // the order, with the update refused when an existing payment row for
    // this payment id carries a different order reference, mode or link id.
    // Because the update runs on every delivery, a replay also repairs a
    // earlier partial failure (payment recorded, order not yet updated).
    await env.JOB_ALERTS_DB.batch([
      env.JOB_ALERTS_DB.prepare(
        `INSERT INTO featured_payments (payment_id, status, amount, currency, email, metadata, occurred_at)
         VALUES (?1, 'captured', ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(payment_id) DO NOTHING`,
      ).bind(paymentId, String(FEATURED_AMOUNT_MINOR), FEATURED_CURRENCY, email, meta, occurredAt),
      env.JOB_ALERTS_DB.prepare(
        `UPDATE featured_orders SET status = 'paid',
           paid_at = COALESCE(NULLIF(?2, ''), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
           provider_order_id = CASE WHEN provider_order_id = '' THEN ?3 ELSE provider_order_id END
         WHERE order_ref = ?1 AND status != 'paid'
           AND NOT EXISTS (SELECT 1 FROM featured_payments WHERE payment_id = ?4
             AND (json_extract(metadata, '$.order_ref') != ?5
               OR json_extract(metadata, '$.mode') != ?6
               OR json_extract(metadata, '$.link_id') != ?7))`,
      ).bind(orderRef, occurredAt, providerOrderId, paymentId, orderRef, mode, linkId),
    ]);

    if (existed) return reply(200, { idempotent: true, recorded: paymentId, order: orderRef });
    return reply(200, { recorded: paymentId, order: orderRef });
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }
}

// Provider-confirmed terminal state for a payment link: closes the matching
// order without touching any payment row. Guards mirror the paid path (the
// signature is already verified upstream): the order must exist, belong to
// Razorpay, be in the same mode, and carry the same immutable link id. Only
// a 'created' order moves, so a paid order can never be demoted even by a
// late or racing delivery. The order row itself is retained: it is the audit
// reference for a link the provider says can no longer be paid.
export async function handleLinkClosed(env, body, terminalStatus, mode) {
  const payload = (body && body.payload && typeof body.payload === 'object') ? body.payload : {};
  const link = payload.payment_link && payload.payment_link.entity;
  if (!link || typeof link !== 'object') return reply(400, { code: 'invalid_payload' });

  const notes = (link.notes && typeof link.notes === 'object') ? link.notes : {};
  const noteRef = String(notes.order_ref || '');
  const refId = String(link.reference_id || '');
  if (noteRef && refId && noteRef !== refId) return reply(400, { code: 'reference_mismatch' });
  const orderRef = noteRef || refId;
  const linkId = String(link.id || '');
  if (!orderRef || !linkId) return reply(400, { code: 'missing_order_ref' });

  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });
  try {
    await ensureFeaturedSchema(env.JOB_ALERTS_DB);
    const order = await env.JOB_ALERTS_DB.prepare(
      'SELECT order_ref, provider, mode, provider_link_id FROM featured_orders WHERE order_ref = ?1',
    ).bind(orderRef).first();
    if (!order) return reply(400, { code: 'unknown_order' });
    if (String(order.provider) !== 'razorpay') return reply(400, { code: 'order_mismatch' });
    if (String(order.mode || '') !== mode) return reply(400, { code: 'order_mode_mismatch' });
    if (!String(order.provider_link_id || '') || String(order.provider_link_id) !== linkId) {
      return reply(400, { code: 'order_mismatch' });
    }
    await env.JOB_ALERTS_DB.prepare(
      "UPDATE featured_orders SET status = ?2 WHERE order_ref = ?1 AND status = 'created'",
    ).bind(orderRef, terminalStatus).run();
    return reply(200, { recorded: linkId, order: orderRef, status: terminalStatus });
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }
}

export async function onRequestGet() {
  return reply(405, { code: 'method_not_allowed' });
}
