-- Apply to the dedicated webhook database before enabling delivery.
CREATE TABLE IF NOT EXISTS alert_webhook_attempts (
  receiver_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_day TEXT NOT NULL,
  PRIMARY KEY (receiver_id, event_id)
);

CREATE INDEX IF NOT EXISTS alert_webhook_attempt_day ON alert_webhook_attempts(event_day);

CREATE TABLE IF NOT EXISTS alert_webhook_opt_outs (
  receiver_id TEXT PRIMARY KEY
);
