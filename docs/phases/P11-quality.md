# P11 — Maintain reliable fast accessible mobile and desktop workflows.

Status PARTIAL. Dependencies — All releases.

## Tasks

- **P11-01 · PARTIAL** — Lazy-load large data/JS, prevent duplicate preload/render work, cache appropriately and optimize large tables. Responsive touch controls and mobile navigation are ongoing.

- **P11-02 · PARTIAL** — Calculation/identity/ranking tests exist; extended with permanent targeted regression coverage for canonical license/lifecycle handling (`src/lib/__tests__/modelLicense.test.ts`) and shared `workloadValue` consistency (`src/lib/__tests__/batchRegression.test.ts`). Ongoing per release; do not describe disposable browser scripts as a permanent suite.

- **P11-03 · PENDING** — Establish field p75 targets LCP <2.5s, INP <200ms, CLS <0.1, Lighthouse accessibility/SEO 95+, zero broken internal links and all critical calculation tests passing. Measure affected workflows on mobile and desktop before release.

## Acceptance and verification
Report device/test conditions, production versus local evidence and known warnings. Check real behavior without unnecessary live writes or charges. Complete memory updates with code.

## Decisions and unresolved issues
No current field performance/retention baseline exists. Previous local resource-size reductions do not prove real-user speed.

## Batch 5 payload findings (from P03)
Cause of the 828 MB `out/compare`: each pair page serialized all 323 full catalog models plus 300 report slugs. Fixed with slim two-model projections, server-computed related matchups/swap candidates and lazy catalog index (`out/compare` 64 MB; total 303 MB). Remaining for P11: lazy-load per-model projections from `public/data` for `/compare`, `/models`, `/tools/llm-selector` hubs (~1.2/0.8/1.28 MB HTML) and slim `/alternatives/[slug]` (~170 KiB each, 81 MB total). Local size reductions are not field-performance evidence.

Post-merge P03 corrective build retains 303 MB total output, 64 MB comparison output and 146.45 KiB average pair HTML. The hub optimization remains deferred. See P03 corrective verification for browser limitations.
