// Razorpay Payment Links checkout for AgentJobs Featured placements.
//
// Order creation is server-owned: the amount, currency and one-time terms are
// fixed here (USD 49.00 = 4900 minor units, non-recurring, 30 days) and are
// never read from the client. The immutable order reference is generated
// server-side (crypto.randomUUID) and carried to Razorpay as reference_id and
// notes.order_ref so the webhook can match a payment back to exactly one
// order and one Razorpay link id.
//
// Fail closed on three gates, in order:
//   1. validation - a malformed or incomplete submission is rejected;
//   2. explicit mode - RAZORPAY_MODE must be 'test' or 'live' and the key id
//      prefix must match it (rzp_test_ / rzp_live_). Without a configured
//      mode + matching keys this endpoint returns 503 checkout_disabled (or
//      503 config_mismatch on a mode/key mismatch) and writes nothing, so no
//      public paid flow exists and no production order is ever created from
//      test credentials until the merchant identity, bank settlement and
//      USD/international activation are genuinely confirmed on Razorpay;
//   3. abuse guard - the per-bucket and global hourly rate caps run BEFORE
//      any provider call (429 rate_limited), so repeated clicks or scripts
//      cannot mint payment links before live enablement. The order row is
//      written only after the provider link exists.
//
// Privacy: the client IP is never stored. A non-reversible hash bucket
// (HMAC-SHA256 of the IP keyed with the server's Razorpay key secret,
// truncated) goes into the client_ip column for the hourly rate limit. Order
// rows are never deleted: a Razorpay payment link stays payable long after
// creation (six months by default), so deleting an unconfirmed row would
// orphan its link (a customer could still pay it, and the webhook would find
// no order to match). Stale unpaid rows older than 30 days lose only their
// rate-limit bucket; the immutable order/payment reference stays until the
// provider itself confirms a terminal state via the webhook
// (payment_link.expired / cancelled). Paid rows are kept for the refund and
// audit trail.
//
// GET ?ref=<order-ref> is the minimal safe status lookup for the /post page:
// it answers with the order reference and a coarse status only ('paid' once
// the webhook has verified a captured USD 4900 payment, 'pending'
// otherwise). It never returns job details, emails or provider URLs. The
// order reference is a server-generated UUID and acts as the lookup secret.
//
// Fulfilment stays manual: a webhook-verified payment only marks the order
// paid in D1. Nothing is auto-published; a Featured draft that fails the same
// human review as every listing is refunded under the site's existing 7-day
// policy (never claim paid or accepted before the provider confirms).
//
// Test mode uses Razorpay test keys with this exact code path; only the key
// values differ. Keys and secrets stay out of code, commits and logs.

import { FEATURED_AMOUNT_MINOR, FEATURED_CURRENCY, ensureFeaturedSchema, reply } from './_featured-schema.js';
import { readJson } from '../../lib/read-request-json.mjs';

const FEATURED_PROVIDER = 'razorpay';
const RAZORPAY_API_URL = 'https://api.razorpay.com/v1/payment_links';
const KEY_PREFIX = { test: 'rzp_test_', live: 'rzp_live_' };
const MAX_ORDERS_PER_BUCKET_PER_HOUR = 5;
const MAX_ORDERS_PER_HOUR = 30;
const STALE_CREATED_DAYS = 30;
// Payment links expire 24h after creation, aligned with the /post page's
// checkout marker and resume window, so a stale link can never outlive the
// order's retry context. Razorpay refuses payment after expire_by.
const LINK_TTL_SECONDS = 24 * 3600;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function readText(value, max) {
  const s = String(value ?? '').trim();
  return s ? s.slice(0, max) : '';
}

// Explicit enablement + credentials check. Returns '' when checkout may run,
// otherwise the fail-closed error code to reply with.
export function checkCheckoutConfig(env) {
  const mode = String(env.RAZORPAY_MODE || '').trim().toLowerCase();
  if (mode !== 'test' && mode !== 'live') return 'checkout_disabled';
  const keyId = String(env.RAZORPAY_KEY_ID || '');
  const keySecret = String(env.RAZORPAY_KEY_SECRET || '');
  if (!keyId || !keySecret) return 'checkout_disabled';
  if (!keyId.startsWith(KEY_PREFIX[mode])) return 'config_mismatch';
  return '';
}

// Same rules as the /post form's client validation, re-checked here: the
// server never trusts the client. Any client-sent amount/currency/reference
// field is ignored by design; the price lives only in the schema module.
export function validateSubmission(body) {
  if (!body || typeof body !== 'object') return { error: 'invalid_payload' };
  const company = readText(body.company, 120);
  const title = readText(body.title, 160);
  const url = readText(body.url, 600);
  const mode = readText(body.mode, 40);
  const location = readText(body.location, 120);
  const email = readText(body.email, 200);
  const notes = readText(body.notes, 2000);
  if (!company) return { error: 'missing_company' };
  if (!title) return { error: 'missing_title' };
  let parsed;
  try { parsed = new URL(url); } catch { parsed = null; }
  if (!parsed || !/^https?:$/.test(parsed.protocol) || !parsed.hostname) return { error: 'invalid_url' };
  if (!['Remote', 'Hybrid', 'On-site'].includes(mode)) return { error: 'invalid_mode' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'invalid_email' };
  return { job: { company, title, url: parsed.href, mode, location, email, notes } };
}

export async function createPaymentLink(env, orderRef, job, origin) {
  const payload = {
    amount: FEATURED_AMOUNT_MINOR,
    currency: FEATURED_CURRENCY,
    accept_partial: false,
    reference_id: orderRef,
    description: 'AgentJobs Featured listing (30 days)',
    notes: { order_ref: orderRef, product: 'featured_listing_30d' },
    notify: { sms: false, email: false },
    reminder_enable: false,
    expire_by: Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS,
    callback_url: `${origin}/post`,
    callback_method: 'get',
  };
  if (job.email) payload.customer = { email: job.email };
  const res = await fetch(RAZORPAY_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('razorpay_create_failed');
  return res.json();
}

// Non-reversible keyed bucket for rate limiting: the raw IP is never stored.
export async function ipBucket(ip, secret) {
  if (!ip || !secret) return '';
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(ip)));
  return Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

async function countRecentOrders(db, cutoff, bucket) {
  const stmt = bucket
    ? db.prepare('SELECT COUNT(*) AS n FROM featured_orders WHERE created_at >= ?1 AND client_ip = ?2').bind(cutoff, bucket)
    : db.prepare('SELECT COUNT(*) AS n FROM featured_orders WHERE created_at >= ?1').bind(cutoff);
  const row = await stmt.first();
  return Number(row && row.n || 0);
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    // Bounded read: a real order submission is well under 4 KB; refuse
    // anything larger before it is buffered or parsed.
    const parsed = await readJson(request, 4096);
    if (parsed.tooLarge) return reply(413, { code: 'invalid_payload' });
    body = parsed.message;
  } catch {
    return reply(400, { code: 'invalid_payload' });
  }
  const checked = validateSubmission(body);
  if (checked.error) return reply(400, { code: checked.error });
  const configError = checkCheckoutConfig(env);
  if (configError) return reply(503, { code: configError });
  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });

  const ip = String(request.headers.get('cf-connecting-ip') || '').trim().slice(0, 64);
  const mode = String(env.RAZORPAY_MODE).trim().toLowerCase();
  const bucket = await ipBucket(ip, env.RAZORPAY_KEY_SECRET);

  try {
    await ensureFeaturedSchema(env.JOB_ALERTS_DB);
    // Retention: no order row is ever deleted (see the header note). A
    // status-created row keeps its immutable reference until the provider
    // confirms the link expired or was cancelled; only the stale rate-limit
    // bucket is redacted, and never inside the 1-hour rate window.
    const staleCutoff = new Date(Date.now() - STALE_CREATED_DAYS * 86400000).toISOString();
    await env.JOB_ALERTS_DB.prepare(
      "UPDATE featured_orders SET client_ip = '' WHERE status = 'created' AND created_at < ?1",
    ).bind(staleCutoff).run();
    const cutoff = new Date(Date.now() - 3600000).toISOString();
    // Rate caps run BEFORE any provider call.
    if (bucket && (await countRecentOrders(env.JOB_ALERTS_DB, cutoff, bucket)) >= MAX_ORDERS_PER_BUCKET_PER_HOUR) {
      return reply(429, { code: 'rate_limited' });
    }
    if ((await countRecentOrders(env.JOB_ALERTS_DB, cutoff, '')) >= MAX_ORDERS_PER_HOUR) {
      return reply(429, { code: 'rate_limited' });
    }
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }

  const orderRef = crypto.randomUUID();
  let link;
  try {
    link = await createPaymentLink(env, orderRef, checked.job, new URL(request.url).origin);
  } catch {
    return reply(502, { code: 'provider_unavailable' });
  }
  const checkoutUrl = String(link && link.short_url || '');
  if (!/^https:\/\//.test(checkoutUrl)) return reply(502, { code: 'provider_unavailable' });

  try {
    await env.JOB_ALERTS_DB.prepare(
      `INSERT INTO featured_orders (order_ref, provider, mode, amount, currency, status, job, provider_link_id, provider_order_id, provider_url, client_ip)
       VALUES (?1, ?2, ?3, ?4, ?5, 'created', ?6, ?7, ?8, ?9, ?10)`,
    ).bind(
      orderRef, FEATURED_PROVIDER, mode, String(FEATURED_AMOUNT_MINOR), FEATURED_CURRENCY,
      JSON.stringify(checked.job), String(link.id || ''), String(link.order_id || ''),
      checkoutUrl, bucket,
    ).run();
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }

  return reply(200, { orderRef, checkoutUrl, amount: FEATURED_AMOUNT_MINOR, currency: FEATURED_CURRENCY, mode });
}

// Minimal, safe status lookup for the /post page. The order reference is a
// server-generated UUID and the only input accepted; the response carries no
// private fields, only the reference and a coarse paid/pending status.
export async function onRequestGet({ request, env }) {
  const ref = String(new URL(request.url).searchParams.get('ref') || '').trim().toLowerCase();
  if (!UUID_RE.test(ref)) return reply(400, { code: 'invalid_ref' });
  if (!env.JOB_ALERTS_DB) return reply(503, { code: 'storage_unavailable' });
  try {
    await ensureFeaturedSchema(env.JOB_ALERTS_DB);
    const row = await env.JOB_ALERTS_DB.prepare(
      'SELECT status FROM featured_orders WHERE order_ref = ?1',
    ).bind(ref).first();
    if (!row) return reply(404, { code: 'unknown_ref' });
    const status = String(row.status) === 'paid' ? 'paid' : 'pending';
    return reply(200, { orderRef: ref, status });
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }
}
