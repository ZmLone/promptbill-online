# P06 — Make testing useful for real model selection.

Status PARTIAL. Dependencies — P01/P02.

## Tasks

- **P06-01 · PARTIAL** — Existing embedded/standalone multi-model chat, real provider execution, prompts, sessions and controls require audit. Verify streaming, system prompts, temperature/output limits, regenerate, history, Markdown/code, templates and exports.

- **P06-02 · PARTIAL** — 3dfdaa5 labels provider/mixed/estimated token usage; costs remain catalog estimates. Still reconcile serving endpoint, reported cost, cache/reasoning token billing, retries, TTFT, throughput and latency.

- **P06-03 · PENDING** — Saved test collections, reusable criteria/expected outputs, blind comparison, JSON validation, pass/fail samples, cost per successful task and regression comparisons. Execute only on explicit request with expected-charge disclosure.

## Acceptance and verification
Test API contracts with mocked missing/partial/provider usage and failed/cancelled runs. Never fabricate provider usage or confuse elapsed latency with TTFT. Keep prompts/keys private with explicit persistence. Test UI before optional authorized provider smoke tests.

## Decisions and unresolved issues
Live provider billing reconciliation is not verified. No account-backed evaluation store is implemented.
