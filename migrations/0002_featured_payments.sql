-- Featured placement payments recorded by the Dodo Payments webhook
-- (functions/api/dodo-webhook.js). The webhook also creates this table lazily,
-- so applying the migration is optional bookkeeping.
CREATE TABLE IF NOT EXISTS featured_payments (
  payment_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  amount TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  metadata TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
