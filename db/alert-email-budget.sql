-- Apply once after alert-email-price-threshold.sql, including on databases with existing subscriptions.
ALTER TABLE alert_email_preferences ADD COLUMN budget_inputs TEXT
  CHECK (budget_inputs IS NULL OR json_valid(budget_inputs));
