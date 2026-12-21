-- Apply only to the dedicated alert email database, followed by db/alert-email-price-threshold.sql once.
CREATE TABLE IF NOT EXISTS alert_email_preferences (
  id TEXT PRIMARY KEY,
  email_key TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  model_slug TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  verified_at INTEGER,
  eligible_after TEXT,
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1))
);

CREATE INDEX IF NOT EXISTS alert_email_model ON alert_email_preferences(model_slug, eligible_after);

CREATE TABLE IF NOT EXISTS alert_email_requests (
  id TEXT PRIMARY KEY,
  email_key TEXT NOT NULL,
  network_key TEXT NOT NULL,
  requested_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS alert_email_recent_requests ON alert_email_requests(requested_at);

CREATE TABLE IF NOT EXISTS alert_email_attempts (
  email_key TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_day TEXT NOT NULL,
  PRIMARY KEY (email_key, event_id)
);
