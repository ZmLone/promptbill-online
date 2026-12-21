-- Apply once after alert-email.sql, including on databases with existing subscriptions.
ALTER TABLE alert_email_preferences ADD COLUMN price_threshold_percent REAL
  CHECK (price_threshold_percent IS NULL OR price_threshold_percent >= 0);
