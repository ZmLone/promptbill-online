# PromptBill Online — AdSense Compliance Remediation Log

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (from `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`)
- **Last Updated:** `2026-12-25`
- **Deployment State:** Local branch commits only — **not** pushed, merged, or deployed.

---

## Batch 1 — Baseline Audit (Phases A–B)

- **Commit:** `8f1aee80c0223f6490a6e2e7b68dffc11f797ab0` (`docs(audit): complete AdSense compliance audit Batch 1 (Phases A-B)`)
- **Production code modified:** None (strictly read-only baseline).
- **Outputs:** `ADSENSE-POLICY-MATRIX.md`, `ADSENSE-INITIAL-AUDIT.md`, `ADSENSE-ROUTE-INVENTORY.json`, `ADSENSE-PROGRESS.md`.

---

## Batch 2 — Content Quality, Originality & Data Integrity (Phases C–F)

### Commit 2A — `8f907e6` (`ADS-P1-02`, `ADS-P1-05`)
`fix(data): align provenance status, primary/secondary counts, and canonical Score/$ metrics`
- **Changed files:**
  - `src/data/models.json` — reclassified `204` uncited `benchmarkProvenance` and `234` uncited `speedProvenance` records `Verified → Estimated` (zero invented URLs; `4` cited benchmarks retained).
  - `src/lib/evidenceProvenance.ts` — enforced `verified` + missing HTTPS URL → `estimated` normalization invariant in `buildFieldEvidence()`.
  - `src/lib/freshness.ts` — added `primaryVerifiedPricingCount` (`52`), `secondaryVerifiedPricingCount` (`271`), `verifiedBenchmarkCount` (`4`), `estimatedBenchmarkCount` (`204`), `verifiedSpeedCount` (`0`), `estimatedSpeedCount` (`234`).
  - `src/components/models/ModelChartsSuite.tsx` — replaced inline `m.score / blended` with canonical `workloadValue(...)` and labeled `Score/$ (1K std reqs):`.
  - `src/app/methodology/page.tsx`, `src/components/home/MethodologySection.tsx`, `src/app/page.tsx`, `src/app/pricing/page.tsx`, `src/lib/leaderboardData.ts`, `src/app/leaderboard/page.tsx`, `src/app/llms.txt/route.ts` — aligned primary vs secondary pricing counts and canonical `Score/$` vs `3:1 Blended Price`.
  - `src/lib/__tests__/metricConsistency.test.ts` — added 4 regression tests.

### Commit 2B — `ee35ee9` (`ADS-P1-01`)
`feat(cost): add pricing-engine workload analysis, structured rates, and alternatives to /cost/[slug]`
- **Changed files:**
  - `src/lib/modelCostAnalysis.ts` — shared pricing analysis module covering 5 pricing modes (`token_generative`, `token_single_pass`, `token_free`, `structured_multimodal`, `unpriced`), 4 generative 30-day scenarios, 3 single-pass corpus tiers, structured multimodal unit tables (100/1K/10K units), cache/batch/long-context/multi-host levers, limitations, and consolidation-candidacy flags (reporting only).
  - `src/app/cost/[slug]/page.tsx` — upgraded all 323 `/cost/[slug]` pages with mode-appropriate metadata/hero, pricing-engine tables, alternative model comparisons (using `comparisonLink`), primary vs secondary provenance panel, guarded provider links (`ProviderSummary.providerSlug`), and enriched FAQ JSON-LD.
  - `src/lib/__tests__/modelCostAnalysis.test.ts` — 5 unit tests covering generative, structured multimodal, single-pass, free, and sibling consolidation logic.

### Commit 2C — `d5e4463` (`ADS-P1-08`, `ADS-P1-09`, Template Enrichments)
`feat(templates): enrich comparisons, provider hubs, and fix broken/orphan internal links`
- **Changed files:**
  - `src/app/alternatives/[slug]/page.tsx` & `src/components/AlternativesDetailClient.tsx` — guarded `target.providerSlug` and `cand.providerSlug` via `validProviderSlugs` from `getUniqueProviders()`; eliminated all 3 broken `/providers/router-meta` 404 links.
  - `src/app/compare/Reports.tsx` — added accessible `<details>` directory listing all 300 `/compare/[slug]` links in static HTML (using CSS `<div>` grid so `.reports ul`/`.reports li a` card rules don't inflate compact links).
  - `src/app/compare/page.tsx` — added **Provider-vs-Provider Comparisons** section linking all 15 `getProviderMatchups()` entries.
  - `src/app/models/[slug]/page.tsx` — switched peer comparison links to `comparisonLink(reportSlugSet, model.slug, peer.slug)` and enriched Source Attribution cards with primary/secondary pricing tiers and `Estimated — no external citation URL` wording.
  - `src/app/providers/[provider]/page.tsx` — added primary/secondary pricing & historical lifecycle breakdown to KPI strip and added **Compare {Provider} vs. Other Labs** section.
  - `src/app/compare/[slug]/page.tsx` — renamed `"Verified Comparison Summary"` → `"Comparison Summary & Pricing Specs"`, added 4-scenario engine-calculated **30-Day Workload Cost Scenarios** table, balanced **When to Choose Each Model & Comparability Caveats** block (no universal winner), provenance tiers, and `/cost` + `/alternatives` links.
  - `src/app/compare/providers/[slug]/page.tsx` — added **Lineup Scope, Provenance & Trade-Offs** card (active/historical split, primary vs secondary pricing sources, modalities).

### Commit 2D — `2513282` (Phase F — Calculator Guides)
`feat(tools): add formulas, worked catalog examples, and usage guides to all 13 calculators`
- **Changed files:**
  - `src/lib/calculatorGuides.ts` & `src/lib/calculatorGuidesServer.ts` — live-catalog guide generator (instructions, formulas, worked examples, interpretation, limitations, related links) across all 13 tools.
  - `src/components/CalculatorGuideSection.tsx` — reusable server-compatible guide component (`<h2>`/`<h3>` only).
  - `src/lib/__tests__/calculatorGuides.test.ts` — validates all 13 guides return complete data without `NaN` or `undefined`.
  - All 13 `src/app/tools/*/page.tsx` files + 12 tool `*Client.tsx` files (`guideSlot?: React.ReactNode` rendered right before `</SiteShell>`).

---

## Batch 2E Verification Summary

- `npm run data:build`: **PASS** (`323` models, `101` canonical aliases across `37` keepers)
- `npm run type-check`: **PASS** (`tsc --noEmit`, exit `0`)
- `npm run lint`: **PASS** (`0` errors; pre-existing warnings only — e.g. `FULL_TITLE` unused in 2 tool pages, `cspHeader` in `next.config.ts`)
- `npm run test:pricing`: **PASS**
- `npm run test:timeline`: **PASS** (**4/4**)
- `npm run test:dedupe`: **PASS**
- `npm run test:dedupe-verdict`: **PASS**
- `npm run test:name-cleanup`: **PASS**
- `npm run test:design-system`: **PASS** (**9/9**)
- Node unit test suite (`src/lib/__tests__/*.test.ts` excl. standalone `updateTimeline.test.ts`): **PASS** (**174/174**, including `metricConsistency` 4/4, `modelCostAnalysis` 5/5, `calculatorGuides` 1/1)
- `npm run audit:catalog`: **PASS** (`323` models, `0` errors, `3` ambiguous Gemma `tpdLimit` warnings; `missingSourceUrlByField` all `0`)
- `npm run build:next`: **PASS** (`1,374/1,374` static pages; `out/` = `334 MB`)
- `npm run audit:search`: **PASS** (`1,356` sitemap URLs, `0` issues)
- Route inventory re-audit (`ADSENSE-ROUTE-INVENTORY.json`): **PASS** (`brokenLinkPages: 0`, `zeroInboundCount: 3`, `0` self/reversed compare pairs)
- Playwright responsive checks (`1440×900` & `390×844`): **PASS** (**48/48** checks across 24 routes incl. `/compare/claude-fable-5-1-vs-claude-opus-5`: `0` overflows, `0` `pageerror`s, `0` non-API failures, `1` `<h1>`, `1` `<main>`, `0` `<section>` outside `<main>` on tools, `0` `/providers/router-meta` links)

---

## Deferred Findings (Outside Batch 2 Scope — Batches 3–6)

| Finding / Item | Category | Deferred To | Notes |
| --- | --- | --- | --- |
| `POL-13` Privacy Policy omissions (`promptbill_voter`, `localStorage`, `sessionStorage`, Turnstile, Redis, Resend) | `MANDATORY_POLICY` / `PRIVACY_LAW` | Batch 3 | Untouched per Batch 2 scope restriction. |
| `POL-14` Unconditional GA4 loading & certified TCF CMP | `MANDATORY_POLICY` / `PRIVACY_LAW` | Batch 3 | Requires Consent Mode v2 + Google Privacy & Messaging CMP (owner dashboard). |
| `QUAL-02` `_api/contact/route.ts` PII logging & fake `ok: true` | `ENGINEERING_RECOMMENDATION` / privacy | Batch 3 | Untouched per Batch 2 scope restriction. |
| `POL-07`/`POL-09`/`POL-11` `src/lib/ads.ts` route-level ad exclusion wiring | `MANDATORY_POLICY` | Batch 3/4 | No live ad scripts rendered yet; wire before enabling ad serving. |
| `POL-20` HTTP-200 `/deals` & `/calculator` stubs, initial votes/Turnstile error states | `MANDATORY_POLICY` | Batch 4 | Untouched per Batch 2 scope restriction. |
| `POL-19` `/api/og/race` `512×512` PNG vs `1200×630` metadata | `MANDATORY_POLICY` | Batch 4 | Untouched per Batch 2 scope restriction. |
| `POL-21` Stray `/news` rule in `src/app/robots.ts` | `MANDATORY_POLICY` | Batch 4 | Untouched per Batch 2 scope restriction. |
| `POL-23` Missing HTTP security headers (`CSP`, `HSTS`, etc.) | `ENGINEERING_RECOMMENDATION` | Batch 4 | Reclassified; not an automatic AdSense violation. |
| `SRCH-02` `www.promptbill.online` DNS/redirect | `SEARCH_GUIDANCE` | Batch 4 | Live infra / DNS config. |
| `POL-18` Generic `https://dev.to` in `Organization.sameAs` + `/about` operator identity | `MANDATORY_POLICY` | Batch 3/4 | Needs real owner details. |
| `/cost/[slug]` consolidation candidates (54 non-active identical-rate + 1 non-active free stub) | `POL-01` / `SRCH-01` | Owner Decision | Proposal documented in `ADSENSE-CONTENT-QUALITY-REPORT.md`; zero deletions performed. |
| 3 ambiguous Gemma `tpdLimit: "14400"` records + 4 top-level `pricingProvenance.sourceUrl: null` rows | Data hygiene | Future catalog pass | Documented transparently; never fabricated. |
