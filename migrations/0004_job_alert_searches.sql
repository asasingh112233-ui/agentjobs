-- Keyword job alerts, phase 1 (data model only; no email sending yet).
-- Saved searches live in the same free Cloudflare D1 database as P2's email
-- subscribers (binding JOB_ALERTS_DB). The endpoint also creates this table
-- lazily with CREATE TABLE IF NOT EXISTS, so applying this migration is
-- bookkeeping rather than a hard prerequisite.
CREATE TABLE IF NOT EXISTS job_alert_searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  keywords TEXT NOT NULL,
  remote INTEGER NOT NULL DEFAULT 0,
  specialty TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_digest_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS job_alert_searches_unique
  ON job_alert_searches (email, keywords, remote, specialty);

CREATE INDEX IF NOT EXISTS job_alert_searches_email_idx
  ON job_alert_searches (email);

CREATE INDEX IF NOT EXISTS job_alert_searches_digest_idx
  ON job_alert_searches (last_digest_at);
