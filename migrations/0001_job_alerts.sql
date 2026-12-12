CREATE TABLE IF NOT EXISTS job_alert_subscribers (
  email TEXT PRIMARY KEY,
  subscribed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
