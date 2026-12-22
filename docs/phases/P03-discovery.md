# P03 — Help users choose compatible models and validate alternatives.

Status PARTIAL. Dependencies — P01/P02.

## Tasks

- **P03-01 · PARTIAL** — Finder combines task, context, tools, structured output, speed, open weights and workload cost. Explain exclusions, task-specific benchmark evidence, coverage and trade-offs. Current presets and category filters are only part of this.

- **P03-02 · PARTIAL** — Up to six models, shareable comparison and workload handoff exist. Add saved comparisons, differences-only/hide-identical, metric priorities, context/capability/host/license/history and qualifying cost/speed/performance leaders. **CSV export increment (`aa17c86`, [PR #33](https://github.com/ZmLone/promptbill-online/pull/33), awaiting integration):** local export from `/compare` preserves selected model order, endpoint policy/hosts, exact current standard-rate estimates, token-volume or saved monthly workload totals, prices with billing units, metrics and catalog verification date. Uses `comparisonExport.ts`, shared `escapeCsvCell` and extracted `browserDownload.ts`. Raw prompts, keys, workspace names and arbitrary URL fields are excluded. Unknown data stays N/A; cross-modality scores do not imply equivalent quality. Endpoint choices still use a reference workload; workload-specific reselection remains P03-04.

- **P03-03 · PENDING** — Build /alternatives/[slug] with explicit cost, quality, speed, context, access and required-capability trade-offs. Never imply equivalent task success without evaluation.

- **P03-04 · PENDING** — Compare deployments of the same model by sourced price, speed, latency, availability and eligibility. Re-evaluate endpoints for the actual workload; existing serialized quotes are a known limitation.

## Acceptance and verification
Deep links reproduce models, endpoint policy and assumptions after reload. Missing/incompatible options are explained. Cheaper recommendations require the same workload and sufficient compatibility evidence. Verify mobile, selection, swap, reload and back navigation.

## Decisions and unresolved issues
The comparison query preserves monthly totals but existing endpoint quotes may have been selected using another reference workload. This is not a complete endpoint-aware comparison.

## Increment evidence

- Comparison CSV export: 4 targeted regression tests (precision/zero values/workload/source assumptions; six-model order and endpoint policy; unknowns/mixed units/modalities; formula escaping and private-field exclusion). 13 existing sharing/export tests also passed; targeted lint (0 warnings), full lint (0 errors, 13 existing warnings), full build with TypeScript validation and 983-page export (9 existing lint warnings), and 1440×900 / 390×844 Chromium checks passed. Browser coverage includes real downloads, numeric precision, endpoint switching, swap/reload/volume, six models, saved workload totals, failed download recovery, and calculator CSV/JSON downloads after helper extraction; 0 uncaught JS errors and 0px horizontal overflow. Visual screenshots reviewed. No math/endpoint-selection changes or live delivery activation; production unverified.
