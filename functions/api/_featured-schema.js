// Shared schema bring-up for the Featured payment endpoints
// (functions/api/featured-order.js and functions/api/razorpay-webhook.js).
//
// Both endpoints create the tables they need lazily, so a clean D1 database
// never sees a "no such table" error and applying the migrations stays
// optional bookkeeping. For an orders table that was already created with an
// OLDER shape, newer columns are added additively with ALTER TABLE; nothing
// is ever dropped, rewritten or deleted here, so no production data can be
// lost. The client_ip column stores a secret-keyed hash bucket of the client
// IP (see ipBucket in featured-order.js), never the raw address.

export const FEATURED_AMOUNT_MINOR = 4900; // USD 49.00, one-time, 30 days
export const FEATURED_CURRENCY = 'USD';

const ORDERS_DDL = `CREATE TABLE IF NOT EXISTS featured_orders (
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
)`;

const PAYMENTS_DDL = `CREATE TABLE IF NOT EXISTS featured_payments (
  payment_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  amount TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  metadata TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
)`;

function reply(status, payload) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function ensureFeaturedSchema(db) {
  await db.prepare(ORDERS_DDL).run();
  for (const col of ['mode', 'provider_order_id', 'client_ip']) {
    try {
      await db.prepare(`SELECT ${col} FROM featured_orders LIMIT 1`).first();
    } catch {
      try {
        await db.prepare(`ALTER TABLE featured_orders ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`).run();
      } catch { /* column already exists or cannot be added; the runtime shape stays the union */ }
    }
  }
  await db.prepare(PAYMENTS_DDL).run();
}

export { reply };
