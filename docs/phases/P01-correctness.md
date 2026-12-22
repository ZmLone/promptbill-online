# P01 — Make existing decisions and cost estimates dependable.

Status PARTIAL. Dependencies — P00 findings.

## Tasks

- **P01-01 · COMPLETED** — Routing compares identical simple/complex workloads; cost increases remain visible. Pricing links preserve model selection. Missing scores fail positive thresholds. Shipped 5e42a31.

- **P01-02 · COMPLETED** — Shared weight classification, category voting isolation, workload-aware selector value, endpoint token mix correction and paid filtering. Shipped 1080c28. Category counts start independently; historical overall votes were not reassigned.

- **P01-03 · COMPLETED** — Directory combines capabilities/access; task rankings use task metrics, missing metrics sort last, highlights respect filters, comparison ties/missing metrics have no winner. Fake trend lines and fallback race speeds removed. Shipped 5983116.

- **P01-04 · COMPLETED** — Remaining calculator, comparison, homepage, provider, model, and Playground API surfaces audited. Replaced remaining output-only `score / outputPer1M` value logic in `src/app/page.tsx`, `src/lib/modelRegistry.ts`, `src/app/providers/[provider]/page.tsx`, and `src/app/models/[slug]/page.tsx` with shared `workloadValue` (`src/lib/ranking.ts`), and fixed null-rate `$0` fallback in `src/app/_api/playground/route.ts` (`costFor`).

- **P01-05 · PARTIAL** — Tokenizer encodings (Token Counter verified in PR #32 `387b7e6`, preserved untouched) and Playground usage provenance (`provider` / `mixed` / `estimated` + null-rate guard) verified locally. Production-only verification (live Gemini/OpenRouter upstream responses, Turnstile tokens, and live Upstash Redis rate limiting) remains pending production approval.

## Acceptance and verification
Identical endpoint/workload produces identical estimates across relevant tools. Test zero usage, missing rates, equal models, negative savings, unknown metrics, cache/batch eligibility, long-context thresholds and stale selections. Preserve honest unknowns.

## Decisions and unresolved issues
Prior test/build passes apply to specific commits, not future edits. Phase-wide security, runtime reliability and comprehensive coverage remain open.
