-- Weekly Top 10 digest opt-in (approved Sat Dec 26 2026). Adds a flag column to
-- the existing subscribers table; 0 keeps daily-only behaviour for legacy rows.
ALTER TABLE job_alert_subscribers ADD COLUMN weekly INTEGER NOT NULL DEFAULT 0;
