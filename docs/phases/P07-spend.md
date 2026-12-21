# P07 — Track observed usage, forecasts and actionable optimizations.

Status PENDING. Dependencies — P04 plus reliable pricing.

## Tasks

- **P07-01 · PENDING** — /spend starts with local CSV/JSON import and manual entry. Validate dates, units, per-model usage and unknown rows. Reconcile actual billed amounts separately from estimates; support privacy and import errors.

- **P07-02 · PENDING** — Daily/weekly/monthly provider/model/application spend, requests/tokens, budget pace, month-end forecast, cost per request and unusual spending. Add read-only provider integrations after demand is validated.

- **P07-03 · PENDING** — Suggest eligible cache/batch use, excess context/output, routing improvements and less expensive models. Distinguish projected from verified savings and require task quality checks.

## Acceptance and verification
Imported totals reconcile against source invoices; unmatched data remains visible. Forecasts explain assumptions. Static saved workloads cannot detect real traffic spikes. No write-capable billing credentials.

## Decisions and unresolved issues
No integration provider, import schema, anomaly threshold or recurring data backend has been selected.
