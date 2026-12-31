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
//   3. abuse guard - new orders are capped per client IP and globally per
//      hour (429 rate_limited), so repeated clicks or scripts cannot mint
//      payment links before live enablement.
//
// Fulfilment stays manual: a webhook-verified payment only marks the order
// paid in D1. Nothing is auto-published; a Featured draft that fails the same
// human review as every listing is refunded under the site's existing 7-day
// policy (never claim paid or accepted before the provider confirms).
//
// Test mode uses Razorpay test keys with this exact code path; only the key
// values differ. Keys and secrets stay out of code, commits and logs.

const FEATURED_AMOUNT_MINOR = 4900; // USD 49.00, one-time, 30 days
const FEATURED_CURRENCY = 'USD';
const FEATURED_PROVIDER = 'razorpay';
const RAZORPAY_API_URL = 'https://api.razorpay.com/v1/payment_links';
const KEY_PREFIX = { test: 'rzp_test_', live: 'rzp_live_' };
const MAX_ORDERS_PER_IP_PER_HOUR = 5;
const MAX_ORDERS_PER_HOUR = 30;

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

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
// field is ignored by design; the price lives only in the constants above.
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

async function ensureTables(db) {
  await db.prepare(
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
}

async function countRecentOrders(db, cutoff, ip) {
  const stmt = ip
    ? db.prepare('SELECT COUNT(*) AS n FROM featured_orders WHERE created_at >= ?1 AND client_ip = ?2').bind(cutoff, ip)
    : db.prepare('SELECT COUNT(*) AS n FROM featured_orders WHERE created_at >= ?1').bind(cutoff);
  const row = await stmt.first();
  return Number(row && row.n || 0);
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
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

  try {
    await ensureTables(env.JOB_ALERTS_DB);
    const cutoff = new Date(Date.now() - 3600000).toISOString();
    if (ip && (await countRecentOrders(env.JOB_ALERTS_DB, cutoff, ip)) >= MAX_ORDERS_PER_IP_PER_HOUR) {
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
      checkoutUrl, ip,
    ).run();
  } catch {
    return reply(503, { code: 'storage_unavailable' });
  }

  return reply(200, { orderRef, checkoutUrl, amount: FEATURED_AMOUNT_MINOR, currency: FEATURED_CURRENCY, mode });
}

export async function onRequestGet() {
  return reply(405, { code: 'method_not_allowed' });
}
