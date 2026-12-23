# P03 — Help users choose compatible models and validate alternatives.

Status COMPLETE (Batch 5, branch `feat/p03-discovery-rankings-comparison`; pending PR review/merge). Dependencies — P01/P02.

## Tasks

- **P03-01 · COMPLETE** — Finder combines task, context, tools, structured output, speed, open weights and workload cost. Explain exclusions, task-specific benchmark evidence, coverage and trade-offs. Current presets and category filters are only part of this.

- **P03-02 · COMPLETE** — Up to six models, shareable comparison and workload handoff exist. Add saved comparisons, differences-only/hide-identical, metric priorities, CSV export, context/capability/host/license/history and qualifying cost/speed/performance leaders.

- **P03-03 · COMPLETE** — Build /alternatives/[slug] with explicit cost, quality, speed, context, access and required-capability trade-offs. Never imply equivalent task success without evaluation.

- **P03-04 · COMPLETE** — Compare deployments of the same model by sourced price, speed, latency, availability and eligibility. Re-evaluate endpoints for the actual workload; existing serialized quotes are a known limitation.

## Acceptance and verification
Deep links reproduce models, endpoint policy and assumptions after reload. Missing/incompatible options are explained. Cheaper recommendations require the same workload and sufficient compatibility evidence. Verify mobile, selection, swap, reload and back navigation.

## Decisions and unresolved issues
The comparison query preserves monthly totals but existing endpoint quotes may have been selected using another reference workload. This is not a complete endpoint-aware comparison.

## Batch 5 delivery and evidence
- **P03-01** `src/lib/llmSelectorEngine.ts`, `/tools/llm-selector`: hard eligibility vs soft ranking, deterministic order, per-model reasons/trade-offs, "Why were models excluded?" panel; unknown capability never counts as support, missing price never free; inactive lifecycle only on opt-in with warnings. Legacy params (`task`, `maxPrice`, `minScore`, `openWeight`, `sort`, `budget`, `mix`) preserved.
- **P03-02** `/compare`: up to six models, workload/cache/batch assumptions, Hide identical, metric priority, browser-local Saved comparisons, Share, CSV (formula-injection safe, matches displayed rows), winners suppressed across incompatible modality/billing units. `/models` directory: URL-state filters (`src/lib/discoveryDirectory.ts`), malformed params ignored, legacy `provider`/`access` kept.
- **P03-03** `/alternatives` + `/alternatives/[slug]` (323 routes, in sitemap) with explicit trade-offs; no equivalence claims.
- **P03-04** every endpoint re-evaluated for the actual workload (`evaluateModelForCompareWorkload`), same-model deployment table.
- **Rankings/providers:** missing benchmark never substituted with 0; `/best/*` rank by their own metric; classification ranking uses documented 500/100 workload.
- **Payload (measured):** `out/` 983 MB -> 303 MB; `out/compare` 828 MB -> 64 MB; compare HTML avg 1,515.8 -> 146.5 KiB; build 195 s -> 125 s; pages 1,050 -> 1,374 (+323 alternatives).
- **Verification:** 8/8 `p03Discovery.test.ts`, pricing tests, catalog audit (323), search audit (1,356 URLs, 0 issues), lint/type-check clean. Playwright (system Chrome) against static `out/`: 16 routes x (1440 px, 390 px) HTTP 200, no page errors, no horizontal overflow; `/models` URL filters (46 for `q=gpt`, 43 with `status=active`, malformed params ignored, empty state), selector legacy params and exclusion panel, compare Saved/Export CSV (download)/Share/Hide identical, pair-page swap + deployment sections.
- **Not verified / limitations:** live production; true touch-device testing and screen-reader audit; saved-comparison reload on mobile Safari. Hub pages (`/compare`, `/models`, `/tools/llm-selector`) grew to ~1.2/0.8/1.28 MB HTML because they embed projections for all 323 models (deferred to P11). P02 evidence gaps unchanged (204 benchmark, 234 speed citations; 3 Gemma `tpdLimit`).
