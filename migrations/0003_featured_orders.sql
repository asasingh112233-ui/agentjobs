-- Featured placement orders created by the Razorpay checkout endpoint
-- (functions/api/featured-order.js). One row per checkout, amount/currency
-- frozen server-side; the Razorpay webhook (functions/api/razorpay-webhook.js)
-- flips status to 'paid' only after signature, amount, currency and order
-- match all check out. The table is also created lazily, so applying the
-- migration is optional bookkeeping.
CREATE TABLE IF NOT EXISTS featured_orders (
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
);
