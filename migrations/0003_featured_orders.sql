-- Featured placement orders created by the Razorpay checkout endpoint
-- (functions/api/featured-order.js). One row per checkout; amount, currency
-- and mode are frozen server-side. The Razorpay webhook
-- (functions/api/razorpay-webhook.js) flips status to 'paid' only after the
-- signature, amount, currency, amount_paid, order reference, stored link id
-- and mode all check out, atomically with the payment row (one D1 batch,
-- conditional update). The table is also created lazily, and newer columns
-- are added additively at runtime for older shapes, so applying the
-- migration is optional bookkeeping and never deletes production data.
-- client_ip holds a secret-keyed hash bucket of the client IP for the hourly
-- order cap; the raw IP address is never stored. Unpaid rows older than 30
-- days are dropped by the order endpoint; paid rows are kept for refunds.
CREATE TABLE IF NOT EXISTS featured_orders (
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
);
