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
