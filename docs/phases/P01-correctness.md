# P01 — Make existing decisions and cost estimates dependable.

Status PARTIAL. Dependencies — P00 findings.

## Tasks

- **P01-01 · COMPLETED** — Routing compares identical simple/complex workloads; cost increases remain visible. Pricing links preserve model selection. Missing scores fail positive thresholds. Shipped 5e42a31.

- **P01-02 · COMPLETED** — Shared weight classification, category voting isolation, workload-aware selector value, endpoint token mix correction and paid filtering. Shipped 1080c28. Category counts start independently; historical overall votes were not reassigned.

- **P01-03 · COMPLETED** — Directory combines capabilities/access; task rankings use task metrics, missing metrics sort last, highlights respect filters, comparison ties/missing metrics have no winner. Fake trend lines and fallback race speeds removed. Shipped 5983116.

- **P01-04 · PARTIAL** — Audit remaining calculator and comparison variants for shared engine consistency, duplicate output-only value logic, stale claims, null-rate fallbacks and pricing provenance. Shared engine supports reasoning tokens, cache reads/writes, batch, context tiers, calls and retries; confirm every relevant surface uses it correctly.

- **P01-05 · PARTIAL** — Tokenizer encodings and Playground usage provenance shipped fac27c0/3dfdaa5. Verify pending browser/production behavior and billing limitations in P05/P06.

## Acceptance and verification
Identical endpoint/workload produces identical estimates across relevant tools. Test zero usage, missing rates, equal models, negative savings, unknown metrics, cache/batch eligibility, long-context thresholds and stale selections. Preserve honest unknowns.

## Decisions and unresolved issues
Prior test/build passes apply to specific commits, not future edits. Phase-wide security, runtime reliability and comprehensive coverage remain open.
