# P03 — Help users choose compatible models and validate alternatives.

Status PARTIAL. Dependencies — P01/P02.

## Tasks

- **P03-01 · PARTIAL** — Finder combines task, context, tools, structured output, speed, open weights and workload cost. Explain exclusions, task-specific benchmark evidence, coverage and trade-offs. Current presets and category filters are only part of this.

- **P03-02 · PARTIAL** — Up to six models, shareable comparison and workload handoff exist. Add saved comparisons, differences-only/hide-identical, metric priorities, CSV export, context/capability/host/license/history and qualifying cost/speed/performance leaders.

- **P03-03 · PENDING** — Build /alternatives/[slug] with explicit cost, quality, speed, context, access and required-capability trade-offs. Never imply equivalent task success without evaluation.

- **P03-04 · PENDING** — Compare deployments of the same model by sourced price, speed, latency, availability and eligibility. Re-evaluate endpoints for the actual workload; existing serialized quotes are a known limitation.

## Acceptance and verification
Deep links reproduce models, endpoint policy and assumptions after reload. Missing/incompatible options are explained. Cheaper recommendations require the same workload and sufficient compatibility evidence. Verify mobile, selection, swap, reload and back navigation.

## Decisions and unresolved issues
The comparison query preserves monthly totals but existing endpoint quotes may have been selected using another reference workload. This is not a complete endpoint-aware comparison.
