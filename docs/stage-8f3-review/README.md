# Stage 8F.3 — Generated Cost & Tier Pages (Reconciled Summary)

- **Branch / PR:** `design/stage-8f3-generated-pages` ([PR #61](https://github.com/ZmLone/promptbill-online/pull/61))
- **Reconciled baseline (`origin/main`):** `a77896f06596636e0bd36fba9436923255aaa9b1` (Stage 9E PR #60 + Stage 9F PR #62)
- **Scope:** **`332` generated pages** — `/cost/[slug]` (`329` models) and `/tiers/[tier]` (`3` hubs: `under-1-dollar-per-1m`, `flagship-reasoning`, `high-throughput-speed`).

## Architecture & Stage 9E/9F Reconciliation

- **Shell:** Lightweight server-rendered [`GeneratedPageShell`](../../src/components/shell/GeneratedPageShell.tsx) (`GeneratedSurfaceTheme.tsx`, `generated-shell.css`), sharing `tokens.css`, `primitives.css`, and `pricing.css` without `ProductionAppShell` client overhead. Includes native no-JS `<details>` mobile menu, scoped reduced-motion rule (leaving `tokens.css:298` for Stage 8F.4), and WCAG 2.2 AA `min-h-6` target sizing on tier table links.
- **No-JS visibility:** Removed `src/app/cost/[slug]/loading.tsx` so static SSG cost pages emit immediately visible content with zero hidden Suspense skeletons (`id="B:0"` / `id="S:0"`).
- **Modular Server Components:** `CostHeroHeader.tsx`, `CostBreakdownTables.tsx`, `CostAlternativesSection.tsx`, `CostEvidenceAndActions.tsx` — zero per-slug client modules and zero serialized profile payloads.
- **Stage 9E/9F alignment:**
  - `modelCostAnalysis.ts` exposes `thresholdInclusive` so inclusive boundaries (`grok-4-7`) render *"Prompts at or above"* instead of *"Prompts exceeding"*.
  - `src/app/cost/[slug]/page.tsx` uses server-only `getModelIntelligenceProfile(slug)` to resolve authoritative `successor` (`shutdown.replacementId` / `redirect.replacementId`, falling back to `getSuccessorModel`), distinguish **confirmed retirement** from **earliest possible retirement** guarantees, and surface **scheduled pricing changes** (from direct `scheduledQuotes` or future-dated `structuredRates`).

## Cleanup

- Removed 76 stale pre-Stage-9E/9F `.webp` screenshots, the stale 323-model `PARITY.json`, and stale `PERFORMANCE.csv` (`~4.2 MB` removed from repository).
- All 10 deferred minor polish items from Stages 8F.1 and 8F.2 remain queued for Stage 8F.4.

## Verification

- `npm run build:next`: **`1,383`** exported HTML files (`329` `/cost/[slug]`, `3` `/tiers/[tier]`, `0` Suspense skeletons `id="B:0"`/`id="S:0"`, `0` internal-path leaks).
- Bundle size: `/cost/[slug]` **`2.21 kB` / `120 kB` First Load JS**, `/tiers/[tier]` **`2.21 kB` / `120 kB` First Load JS**, `/models/[slug]` `16.3 kB / 159 kB`, shared JS `104 kB`, `models-index.json` unchanged at `365,285` B.
- `npm run type-check`: `0` errors. `npm run lint`: `0` errors (`8` pre-existing warnings).
- Audits: `audit:catalog` PASS, `audit:compare-registry` (`302` published / `0` retired / `329` catalog models), `audit:search` (`1,376` sitemap URLs / `0` issues), `audit:structured-data` (`1,383` scanned / `0` schema errors / `14` informational notes), `audit:visibility` (`1,383` scanned / `0` orphans / `0` errors).
- Tests: `test:pricing`, `test:pricing-table`, `test:design-system` (`9/9`), `modelCostAnalysis.test.ts` (`6/6`, incl. `329`-model sweep & `grok-4-7` `thresholdInclusive`), `pricingDisplay.test.ts` (`4/4`), `structuredData.test.ts` (`7/7`), `modelProfileServer.test.ts` (`4/4`).
- Playwright (`out/` local static server): **`41/41` checks PASS, `0` errors** (`12` `/cost/[slug]` + `3` `/tiers/[tier]` × `1440×900` & `390×844` light + `4` dark, theme toggle `light → dark`, and `3` mobile no-JS checks verifying visible `<h1>` & working `<details>` menu).
