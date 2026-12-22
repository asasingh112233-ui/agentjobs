-- Audit M-3 hardening for the job-alerts endpoint.
ALTER TABLE job_alert_subscribers ADD COLUMN consent_recorded_at TEXT;
ALTER TABLE job_alert_subscribers ADD COLUMN source_ip_hash TEXT;
ALTER TABLE job_alert_subscribers ADD COLUMN user_agent TEXT;
CREATE TABLE IF NOT EXISTS job_alert_rate (
  key TEXT PRIMARY KEY,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);
