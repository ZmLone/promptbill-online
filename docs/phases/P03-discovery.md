# P03 — Help users choose compatible models and validate alternatives.

Status MERGED (Batch 5, PR #39 at `67bc6bd`, original head `ec84cd1`; corrective PR #40 at `11133f166b2d9c8a01d27924374f83ad724761c3`). Dependencies — P01/P02.

## Tasks

- **P03-01 · COMPLETE** — Finder combines task, context, tools, structured output, speed, open weights and workload cost. Explain exclusions, task-specific benchmark evidence, coverage and trade-offs. Current presets and category filters are only part of this.

- **P03-02 · COMPLETE** — Up to six models, shareable comparison and workload handoff exist. Add saved comparisons, differences-only/hide-identical, metric priorities, CSV export, context/capability/host/license/history and qualifying cost/speed/performance leaders.

- **P03-03 · COMPLETE** — Build /alternatives/[slug] with explicit cost, quality, speed, context, access and required-capability trade-offs. Never imply equivalent task success without evaluation.

- **P03-04 · COMPLETE** — Compare deployments of the same model by sourced price, speed, latency, availability and eligibility. Re-evaluate endpoints for the actual workload; existing serialized quotes are a known limitation.

## Acceptance and verification
Deep links reproduce models, endpoint policy and assumptions after reload. Missing/incompatible options are explained. Cheaper recommendations require the same workload and sufficient compatibility evidence. Verify mobile, selection, swap, reload and back navigation.

## Decisions and unresolved issues
Comparison endpoints are re-evaluated for the supplied workload. When per-call counts are absent, a reference request of at most 4,000 tokens retains the monthly input/output ratio. This reference cannot establish the real request context length. Hub payload optimization remains a separate P11 follow-up.

## Batch 5 delivery and evidence
- **P03-01** `src/lib/llmSelectorEngine.ts`, `/tools/llm-selector`: hard eligibility vs soft ranking, deterministic order, per-model reasons/trade-offs, "Why were models excluded?" panel; unknown capability never counts as support, missing price never free; inactive lifecycle only on opt-in with warnings. Legacy params (`task`, `maxPrice`, `minScore`, `openWeight`, `sort`, `budget`, `mix`) preserved.
- **P03-02** `/compare`: up to six models, workload/cache/batch assumptions, Hide identical, metric priority, browser-local Saved comparisons, Share, CSV (formula-injection safe, matches displayed rows), winners suppressed across incompatible modality/billing units. `/models` directory: URL-state filters (`src/lib/discoveryDirectory.ts`), malformed params ignored, legacy `provider`/`access` kept.
- **P03-03** `/alternatives` + `/alternatives/[slug]` (323 routes, in sitemap) with explicit trade-offs; no equivalence claims.
- **P03-04** every endpoint re-evaluated for the actual workload (`evaluateModelForCompareWorkload`), same-model deployment table.
- **Rankings/providers:** missing benchmark never substituted with 0; `/best/*` rank by their own metric; classification ranking uses documented 500/100 workload.
- **Payload (measured):** `out/` 983 MB -> 303 MB; `out/compare` 828 MB -> 64 MB; compare HTML avg 1,515.8 -> 146.5 KiB; build 195 s -> 125 s; pages 1,050 -> 1,374 (+323 alternatives).
- **Verification:** 8/8 `p03Discovery.test.ts`, pricing tests, catalog audit (323), search audit (1,356 URLs, 0 issues), lint/type-check clean. Playwright (system Chrome) against static `out/`: 16 routes x (1440 px, 390 px) HTTP 200, no page errors, no horizontal overflow; `/models` URL filters (46 for `q=gpt`, 43 with `status=active`, malformed params ignored, empty state), selector legacy params and exclusion panel, compare Saved/Export CSV (download)/Share/Hide identical, pair-page swap + deployment sections.
- **Not verified / limitations:** live production; true touch-device testing and screen-reader audit; saved-comparison reload on mobile Safari. Hub pages (`/compare`, `/models`, `/tools/llm-selector`) grew to ~1.2/0.8/1.28 MB HTML because they embed projections for all 323 models (deferred to P11). P02 evidence gaps unchanged (204 benchmark, 234 speed citations; 3 Gemma `tpdLimit`).


## Post-merge corrective review

All three review findings at PR #39 head `ec84cd1` were reproduced in merged `67bc6bd`.
- P1 monthly pricing corrected in Compare and ProvidersAndEndpoints through shared `monthlyWorkloadShape`. Fixture rates remain test-only. 750,000 input plus 250,000 output at $2.50/$10 per million now costs $4.375, replacing the incorrect $3.4375 (875,000/125,000 mix).
- P2 Finder navigation now serializes cache and batch percentages alongside selections, endpoint mode and monthly totals, including zero traffic.
- P2 saved comparison loading navigates to the validated saved href, restoring workload and controls together. Existing saved URLs and legacy query parameters remain accepted.
- Related confirmed defects corrected. Missing endpoint rates no longer inherit a model quote. Cheapest selection excludes endpoints known to fail context fit. Arbitrary restored cache/batch percentages are included in dropdown options so visible controls match the pricing assumptions.
- Corrected the P03 test fixture's pre-existing extra argument to `normalizeModelPricingUnit`, exposed by current type checking.
- Targeted coverage passes 12/12 across P03 (9 tests, including original 8) and comparison navigation (3 tests). Pricing tests pass. Affected ESLint checks pass without warnings. Final verification evidence is recorded below.
- Timeline baseline investigation used detached worktree `/workspace/p03-baseline` at `6c1f9c9`. `node --test src/lib/__tests__/updateTimeline.test.ts` fails with `ERR_MODULE_NOT_FOUND ../catalogUpdates` there and at `67bc6bd`. This is a pre-existing Node module-resolution problem involving extensionless imports and JSON loading. The scoped correction adds `npm run test:timeline` using existing esbuild, matching the alert test runner pattern. All 4 timeline tests pass. Direct unbundled Node execution remains unsupported.
- P11 large hub payload work is deferred. P02 gaps remain 204 benchmark citations, 234 speed citations, 3 Gemma daily-token limits and narrow verified fine-tuning coverage.
- Batch 6 remains unstarted. It can proceed after corrective review acceptance, subject to the existing roadmap and production gates.

### Corrective verification results

- `node --test src/lib/__tests__/p03Discovery.test.ts src/lib/__tests__/comparisonNavigation.test.ts` passes 12/12. `npm run test:pricing` and `npm run test:timeline` pass (timeline 4/4).
- Affected ESLint checks pass with zero warnings. `npm run type-check` passes after the final build. The production build exports 1,374/1,374 pages successfully, retaining six existing lint warnings. An additional build was required after browser inspection identified the arbitrary-percentage dropdown defect.
- Final output uses 303 MB total and 64 MB for comparisons by `du -sh`. Exact file bytes are 309,498,355 total and 65,422,265 comparison bytes. The 300 pair HTML files average 146.45 KiB. No pair payload regression observed.
- Targeted local Chrome checking verified default GPT-4o cost $4.375, URL initialization, save then change workload then load saved comparison. Restored state showed 1.2M input/0 output, first-party mode, 60% cache, 35% batch, differences-only and cost priority.
- Browser inspection exposed dropdowns displaying 0% for non-preset values, subsequently fixed. A browser security-policy denial blocked the final reload check. Final dropdown behavior, sharing interaction and mobile viewport checks remain unverified in the browser. URL serialization and legacy saved href retention have automated coverage. No final screenshot was captured.
- The preview server was stopped. Catalog pricing, package lock and `wrangler.jsonc` are unchanged. No production deployment or external polling verification was performed.
- Ready for corrective PR review. Merge acceptance should account for the remaining browser verification. Batch 6 remains unstarted pending acceptance.


## Final acceptance check of 5010bec

Latest GitHub review summary reports no findings on implementation commit fda64d9. Workers Builds passed at head 5010bec. GitHub reports no required checks configured and merge state CLEAN. No application changes were needed. Existing successful tests and final 1,374-page build are reused.

Local browser confirmed selected 60% cache and 35% batch options, retained monthly workload and controls after reload, and loading the existing saved comparison into its complete URL. Share interaction displayed “Comparison share URL copied.” The browser clipboard API returned empty text, so opening the actual copied URL remains unverified.

Responsive emulation reached an observed innerWidth of 390 with no document horizontal overflow. Percentage interaction passed at 400px during setup. At 390px the Share click failed with Input.dispatchMouseEvent timed out, so full 390px interaction acceptance remains incomplete. This is a browser automation limitation, with no confirmed application defect. The preview server was stopped.

Manual acceptance still required
1. At 390px, open Compare with workloadInput=1200000, workloadOutput=0, cache=60, batch=35, mode=first-party and two valid models. Confirm both selected percentages, then change a dropdown and reload.
2. Save, open a different workload, and load the saved comparison. Confirm models, monthly totals, endpoint mode, percentages, differences-only and priority.
3. Click Share, paste the copied URL into a new tab, and confirm the same state and costs after reload.

Merge readiness remains conditional on the copied-URL restoration and full 390px interaction checks. Batch 6 remains unstarted.

## Batch 6A reconciliation

Fetched remote main at `11133f166b2d9c8a01d27924374f83ad724761c3`, confirming PR #40 is merged and includes PR #39. Earlier pending-review/Batch-6-blocked statements above describe historical checkpoints, not current Git state. The recorded clipboard and full 390px browser acceptance limitations remain unverified; merging does not establish those checks passed. P12 Batch 6A now establishes an isolated competitive design foundation; no production redesign or prototype is implemented.
