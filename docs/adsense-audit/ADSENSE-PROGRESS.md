# AdSense Compliance Audit — Progress Tracker

- **Repository:** `ZmLone/promptbill-online` *(master prompt cited legacy name `ZmLone/tokenledger`)*
- **Branch:** `audit/adsense-compliance` (created from clean `main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`)
- **Production URL:** `https://promptbill.online/`
- **Last Updated:** `2026-12-25`
- **Production Code Modified:** **YES (Batch 2, local branch only — NOT pushed, merged, or deployed)**

## Phase Status

| Phase | Scope | Batch | Status | Notes |
| --- | --- | --- | --- | --- |
| **A** | Official Google AdSense & Publisher Policy research + matrix | Batch 1 / Reclassified Batch 2 | `COMPLETE` | 5-category taxonomy (`MANDATORY_POLICY`, `PUBLISHER_RESTRICTION`, `PRIVACY_LAW`, `SEARCH_GUIDANCE`, `ENGINEERING_RECOMMENDATION`) & source-vs-live columns in [ADSENSE-POLICY-MATRIX.md](ADSENSE-POLICY-MATRIX.md). |
| **B** | Complete website inventory (source routes, `out/`, sitemap, live spot-checks, rendered templates) | Batch 1 / Updated Batch 2 | `COMPLETE` | Updated post-Batch-2 in [ADSENSE-ROUTE-INVENTORY.json](ADSENSE-ROUTE-INVENTORY.json) (`brokenLinkPages: 0`, `zeroInboundCount: 3`). |
| **C** | Originality & deep content quality audit (all clusters) | Batch 2 | `COMPLETE` | Saved in [ADSENSE-CONTENT-QUALITY-REPORT.md](ADSENSE-CONTENT-QUALITY-REPORT.md). All-pairs `/cost/[slug]` scan (52,003 pairs): max `0.9051`, `0` pairs ≥0.95. Separate consolidation proposal (54 non-active identical-rate + 1 non-active free stub) awaits owner approval. |
| **D** | Model & provider page improvements | Batch 2 | `COMPLETE` | Commits `8f907e6`, `ee35ee9`, `d5e4463`: provenance reclassification (204 benchmark + 234 speed), primary (52) vs secondary (271) pricing tiers, `/cost/[slug]` engine-backed scenarios, `/models/[slug]` attribution & `comparisonLink`, `/providers/[provider]` matchup links & KPI breakdown. |
| **E** | Comparison & leaderboard audit / improvements | Batch 2 | `COMPLETE` | Commits `8f907e6`, `d5e4463`: canonical `Score/$` unified, 300 `/compare/[slug]` enriched with 4-scenario 30d tables + balanced caveats, 15 `/compare/providers/[slug]` enriched with provenance/trade-offs, `<details>` full 300-link directory on `/compare` eliminates all 269+6 orphan comparison routes. |
| **F** | Calculator & interactive tool audit / improvements | Batch 2 | `COMPLETE` | Commit `2513282`: all 13 calculators under `/tools/*` now render `<CalculatorGuideSection />` with instructions, formulas, live-catalog worked examples, interpretation, limitations & related links. |
| **G** | Publisher transparency & trust pages | Batch 3 | `PENDING` | Needs owner identity details for `/about`, `/privacy-policy`, `/terms`. |
| **H** | Privacy, cookies, storage, CMP & Consent Mode compliance | Batch 3 | `PENDING` | P0 findings remain open (`promptbill_voter`, `localStorage`, GA4 gating, Resend/webhook/logging PII). |
| **I** | Prohibited & restricted content audit | Batch 4/5 | `PENDING` | 10 active keyword hits (`uncensored`/`abliterated`/`exploit`) noted strictly as `RES-01` demand note. |
| **J** | AdSense integration, `ads.txt`, placement safety & route exclusion | Batch 3/4 | `PENDING` | Note: `<meta name="google-adsense-account">` alone is site verification, NOT ad serving. Enforce `src/lib/ads.ts` before enabling live ads. |
| **K** | Technical SEO, crawler access & security headers | Batch 4 | `PENDING` | Remaining: HTTP-200 `/deals` & `/calculator` redirect stubs, `www` DNS/redirect, stray `/news` rule in `robots.ts`, `/api/og/race` `512×512` vs `1200×630` metadata, security headers (`ENGINEERING_RECOMMENDATION`). |
| **L** | UX, responsive & accessibility remediation | Batch 4 | `PENDING` | `EnquiryForm` `sr-only` labels; live `/` Turnstile & votes error banners. |
| **M** | Security & traffic integrity audit | Batch 3/4 | `PENDING` | Missing `Secure` cookie flag; fallback vote secret; contact API logs PII & returns fake `ok: true`. |
| **N** | Prioritized remediation implementation | Batches 2–5 | `IN PROGRESS` | Batch 2 complete; Batches 3–5 await owner approval. |
| **O** | Complete regression testing | Batch 2 / Final Batch 5 | `IN PROGRESS` | Batch 2 full suite + Playwright 48/48 passed locally; final full pass after Batches 3–4. |
| **P** | Remaining deliverables (`PRIVACY-AUDIT`, `TECHNICAL-AUDIT`, `REGRESSION-REPORT`, `OWNER-ACTION-CHECKLIST`, `FINAL-READINESS-REPORT`) | Batches 3–5 | `IN PROGRESS` | Created so far: `POLICY-MATRIX`, `INITIAL-AUDIT`, `CONTENT-QUALITY-REPORT`, `ROUTE-INVENTORY.json`, `REMEDIATION-LOG`, `PROGRESS`. |

## Batch Commits on `audit/adsense-compliance`

1. `8f1aee8` — `docs(audit): complete AdSense compliance audit Batch 1 (Phases A-B)`
2. `8f907e6` — `fix(data): align provenance status, primary/secondary counts, and canonical Score/$ metrics` (`ADS-P1-02`, `ADS-P1-05`)
3. `ee35ee9` — `feat(cost): add pricing-engine workload analysis, structured rates, and alternatives to /cost/[slug]` (`ADS-P1-01`)
4. `d5e4463` — `feat(templates): enrich comparisons, provider hubs, and fix broken/orphan internal links` (`ADS-P1-08`, `ADS-P1-09`)
5. `2513282` — `feat(tools): add formulas, worked catalog examples, and usage guides to all 13 calculators` (Phase F)
6. *(Batch 2E docs commit recorded in `git log`)*

## Post-Batch-2 Verified Metrics (Local Branch — NOT Yet Deployed)

- `npm run data:build`: PASS (`323` models, `101` canonical aliases across `37` keepers)
- `npm run type-check`: PASS (exit `0`)
- `npm run lint`: PASS (`0` errors, pre-existing warnings only)
- `npm run test:pricing` / `test:dedupe` / `test:dedupe-verdict` / `test:name-cleanup`: PASS
- `npm run test:timeline`: PASS (`4/4`)
- `npm run test:design-system`: PASS (`9/9`)
- Node unit suite (excl. standalone `updateTimeline.test.ts`): PASS (`174/174`)
- `npm run audit:catalog`: `323` models, `0` errors, **`3` warnings** (down from `441`; `missingSourceUrlByField` all `0`; `primary: 52` / `secondary: 271` pricing)
- `npm run build:next`: **`1,374/1,374`** static pages; `out/` = `334 MB`
- `npm run audit:search`: **`1,356`** sitemap URLs, `0` issues
- `ADSENSE-ROUTE-INVENTORY.json`: `brokenLinkPages: 0` (down from `3`), `zeroInboundCount: 3` (down from `278`)
- Playwright (`1440×900` & `390×844`, 24 routes): **`48/48` PASS**, `issueCount: 0`

## Exact Next Unfinished Action

Await owner review of the Batch 2 report (including explicit decision on the `/cost/[slug]` consolidation proposal: `54` non-active identical-rate siblings + `1` non-active free stub). When authorized, begin **Batch 3 (Privacy Policy, Consent Mode v2 / CMP integration guidance, contact API remediation, ad-exclusion enforcement, and operator transparency)**. Do **not** push, merge, deploy, or submit AdSense review without explicit approval.
