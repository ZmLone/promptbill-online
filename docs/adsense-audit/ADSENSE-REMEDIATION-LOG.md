# PromptBill Online — AdSense Compliance Remediation Log

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (from `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`)
- **Last Updated:** `2026-12-25`
- **Deployment State:** Batches 1–2 pushed to `origin/audit/adsense-compliance` @ `a16aa23`; Batch 3 commits are local only — **not** pushed, merged, or deployed.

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

## Batch 3 — Publisher Trust, Privacy, Consent & Content Compliance (Phases G–I)

### Commit 3A — `64e5cc0` (`ADS-P0-04` / `QUAL-02` & Cookie Hardening)
`fix(privacy): harden voter cookie security and remediate contact API PII logging and delivery handling`
- `src/lib/voterCookie.ts`, `src/lib/votesServer.ts`, `src/app/_api/votes/route.ts` — `promptbill_voter` now sets `Secure` on HTTPS (`false` on local HTTP), reduces retention `365d → 90d`, stops setting cookies on passive `GET /api/votes`, and keeps first-vote continuity via `fingerprintVoter(req, overrideVisitorId)`.
- `src/lib/contactDelivery.ts`, `src/app/_api/contact/route.ts`, `src/components/ContactForm.tsx`, `src/components/EnquiryForm.tsx` — zero-PII operational logging, honest `503 unconfigured` / `502 failed` / `200 partial` / `200 delivered`, CR/LF sanitization, hashed-IP rate limit (`5`/`10min` → `429`), standardized `contact@promptbill.online`, privacy notice beside submit buttons.
- `src/lib/__tests__/voterCookie.test.ts` (**3/3**), `src/lib/__tests__/contactDelivery.test.ts` (**5/5**).

### Commit 3B — `729670c` (`ADS-P0-02` / `POL-14` & `sameAs` Cleanup)
`feat(consent): implement Consent Mode v2 default-denied gating and privacy preferences manager`
- `src/lib/consent.ts` — pure Consent Mode v2 default-denied state, storage validation, `shouldLoadAnalytics`, and synchronous `<head>` inline bootstrap.
- `src/components/DeferredGtag.tsx` — gates GA4 behind explicit opt-in, prevents duplicate init (`window.__pbGtagConfigured`), sets `ga-disable-G-6RGR9C2389`, and expires `_ga`/`_gid`/`_ga_*` cookies on withdrawal.
- `src/components/ConsentManager.tsx` & `src/components/ConsentPreferencesButton.tsx` — `useSyncExternalStore` (zero hydration mismatch), equal-prominence reject/accept banner, accessible withdrawal modal, honest non-certified CMP disclaimer, non-fatal `window.googlefc` hook.
- `src/app/layout.tsx`, `src/lib/seoSchemas.ts`, `src/components/SiteShell.tsx`, `src/components/home/UnifiedHomeShell.tsx` — mounted `<ConsentManager />`, added footer trigger, removed generic `https://dev.to`, unverified `dev.to/zmlone`, and legacy `tokenledger` from `sameAs`.
- `src/lib/__tests__/consent.test.ts` (**2/2**).

### Commit 3C — `78ebe69` (`ADS-P0-01` / `POL-13`, Phases G & I)
`docs(trust): update Privacy Policy, About, Terms, Methodology, and content safeguards`
- `src/app/privacy-policy/page.tsx` — complete verified cookie/storage/processor inventory with `Active`/`Optional`/`Disabled`/`Planned` badges, Consent Mode v2 + interactive `<ConsentPreferencesButton />`, pseudonymous hashing disclosure, planned AdSense wording, GDPR/CCPA-CPRA/US states/LGPD disclosures.
- `src/app/about/page.tsx`, `src/app/methodology/page.tsx`, `src/app/terms/page.tsx`, `src/app/contact/page.tsx`, `src/app/advertise/page.tsx` — non-affiliation, automated validation & honest gap disclosure, corrections policy, open-source/font/CC BY 4.0 attributions, and commercial independence disclosures.
- `src/app/cost/[slug]/page.tsx` — amber **Historical free offer (`Superseded`)** banner and updated summary (retaining all 323 `/cost` pages per owner decision).
- `src/app/playground/page.tsx` — neutral **Data Processing & Acceptable Use** notice.
- `src/data/models.json` — cleaned leaked internal reviewer TODO in `gpt-5-6-cyber.notes`.

### Batch 3 Finding-by-Finding Status

| Finding ID | Applicable Official Policy | Initial Evidence | Implemented Fix | Verification Evidence | Source-Code Compliance Status | Live Production Compliance Status | Remaining Blockers | Required Owner Actions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `ADS-P0-01` / `POL-13` | Google Publisher Policies — Privacy Disclosures (`answer/10437794`) | `/privacy-policy` omitted `promptbill_voter`, `localStorage`/`sessionStorage` keys, Turnstile, Redis, Gemini/OpenRouter, Resend, consent gating, and "web beacons"/"IP addresses" wording. | Rewrote `/privacy-policy` (`78ebe69`) with effective date `December 25, 2026`, verified cookie/storage/processor tables (`Active`/`Optional`/`Disabled`/`Planned`), pseudonymous hash disclosure, Consent Mode v2 + `<ConsentPreferencesButton />`, planned AdSense wording, and preserved `#email-alert-privacy`. | `build:next` (`1,374/1,374`), `audit:search` (`0` issues), Playwright 5/5 scenarios + 55/55 responsive checks. | `PASS` | `FAIL` *(pre-Batch-3 live site)* | Deployment pending owner approval. | Optional legal review of regional disclosures and operator identity/address; approve merge & deploy. |
| `ADS-P0-02` / `POL-14` | EU User Consent Policy & Google-Certified IAB TCF CMP (`answer/13554116`) | `DeferredGtag.tsx` loaded GA4 without pre-tag Consent Mode v2 defaults or opt-in/withdrawal controls. | Added `src/lib/consent.ts`, synchronous pre-tag `<head>` default-denied script, GA4 opt-in gating & cookie expiry on withdrawal in `DeferredGtag.tsx`, and `ConsentManager.tsx` / `ConsentPreferencesButton.tsx` (`729670c`). Ad signals remain `'denied'`; explicit non-certified CMP disclaimer shown. | `consent.test.ts` (**2/2**), Playwright **5/5** scenarios (`firstVisitNoConsent`, `consentRejectedAndReload`, `consentAccepted`, `returningVisitorAccepted`, `consentWithdrawn`). | `PARTIAL` *(GA4 gating `PASS`; certified IAB TCF CMP pending)* | `FAIL` *(pre-Batch-3 live site)* | Google-certified IAB TCF CMP cannot be enabled in source code alone. | Enable Google Privacy & Messaging CMP (TCF ID 300) in AdSense before ever turning on live ads. |
| `ADS-P0-04` / `QUAL-02` | Contact Mechanism, PII Logging & Corrections Workflow (`answer/7299563`) | `_api/contact/route.ts` logged full contact submissions and raw Resend error bodies, returned fake `ok: true` when unconfigured/failed, and mixed `support@`/`contact@`. | Added `src/lib/contactDelivery.ts` (`64e5cc0`): zero-PII operational logs, honest `503`/`502`/`200 partial`/`200 delivered`, CR/LF sanitization, hashed-IP `5`/`10min` rate limit (`429`), honeypot silent `200 accepted`, `contact@promptbill.online` standardization, privacy notices in `ContactForm`/`EnquiryForm`, and Corrections Policy (`78ebe69`). | `contactDelivery.test.ts` (**5/5** incl. strict PII & API-key redaction assertions). | `PASS` | `FAIL` *(pre-Batch-3)* / `UNVERIFIED` *(inbox delivery)* | Real Resend / inbox delivery cannot be verified locally with mocks. | Verify `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_NOTIFY_EMAIL`, `ADVERTISE_NOTIFY_EMAIL`, and receipt at `contact@`/`privacy@`/`advertise@`. |
| Voter Cookie Hardening | Privacy / Cookie Security (`POL-13` / `ENGINEERING_RECOMMENDATION`) | `promptbill_voter` lacked `Secure` on HTTPS, used 365-day retention, and was issued on passive `GET /api/votes`. | Added `src/lib/voterCookie.ts`, updated `votesServer.ts` & `_api/votes/route.ts` (`64e5cc0`): `Secure` on HTTPS (`false` on local HTTP), `HttpOnly`, `SameSite=Lax`, `Path=/`, `90d` (`7,776,000s`), `POST`-only issuance, first-vote fingerprint continuity. | `voterCookie.test.ts` (**3/3**). | `PASS` | `PARTIAL` *(pre-Batch-3 live site)* | Live Worker secret verification pending. | Confirm `PROMPTBILL_VOTE_SECRET` is configured in Cloudflare Worker secrets (avoiding `'promptbill-community'` fallback). |
| `POL-15` | Regional Privacy Laws (CCPA/CPRA, US States incl. GPC, LGPD) (`answer/9560818`, `answer/9928203`) | Missing explicit US-state/GPC/LGPD sections and opt-in control documentation. | Added regional privacy sections and withdrawal control to `/privacy-policy` (`78ebe69`); default-denied opt-in automatically honors GPC with zero analytics tracking before explicit opt-in (`729670c`). | `consent.test.ts` (**2/2**), Playwright **5/5** consent scenarios. | `PASS` *(code)* / `UNVERIFIED` *(legal review & future ad messaging)* | `PARTIAL` *(pre-Batch-3)* | Ad-tier US States messaging requires AdSense dashboard. | Enable US States regulations message in AdSense before serving live ads; optional legal review. |
| `POL-16` | Identifying Users (No PII to Google) & COPPA (`answer/10502938`) | Needed code-level check that share URLs, BYOK keys, and APIs never forward PII to Google tags. | Verified share URLs are numeric/slug-only, BYOK stays in tab `sessionStorage`, contact logs strip PII (`64e5cc0`), and GA4 is opt-in default-denied (`729670c`). | Code review, `contactDelivery.test.ts` (**5/5**), Playwright `firstVisitNoConsent` (`0` GA requests). | `PASS` | `UNVERIFIED` *(live network)* | Live post-deploy network inspection pending. | Re-check live network requests after deployment. |
| `POL-18` / `SRCH-03` | Misrepresentation & E-E-A-T (`answer/10502938`, `creating-helpful-content`) | Generic `https://dev.to`, unverified `dev.to/zmlone`, and legacy `tokenledger` in `Organization.sameAs`; sparse `/about`, `/methodology`, `/terms`. | Cleaned `sameAs` in `layout.tsx` & `seoSchemas.ts` to verified `https://github.com/ZmLone/promptbill-online` (`729670c`); expanded `/about`, `/methodology`, `/terms`, `/contact`, `/advertise` (`78ebe69`) with zero fabricated entities/staff/addresses. | Playwright 55/55 sweep confirmed `0` `https://dev.to` entries in JSON-LD; `trust-legal-commercial` median `288 → 447` words. | `PARTIAL` *(optional legal operator identity open)* | `PARTIAL` *(pre-Batch-3)* | Optional legal entity/jurisdiction/address decision is owner-only. | Decide whether to publish legal operator/entity name, jurisdiction, and mailing address. |
| `QUAL-01` | Direct Sponsorship / Advertising Disclosure (`answer/9728`) | `/advertise` lacked explicit programmatic-ads-disabled and editorial-independence disclosures. | Added **Advertising & Editorial Independence Disclosure** on `/advertise`, plus disclosures on `/about` and `/terms` (`78ebe69`). | `build:next`, Playwright 55/55 responsive checks. | `PASS` | `PARTIAL` *(pre-Batch-3)* | Deployment pending owner approval. | Confirm whether any active paid sponsorships currently exist. |
| `POL-19` | Dishonest Declarations — Superseded Free Offer (`answer/10502938`) | `nano-gpt-arnict-sillying-beta` (`Superseded`, `$0.00 / $0.00`) risked appearing as a live free offer. | Retained route per owner's Batch 2 decision; added amber **Historical free offer (`Superseded`)** warning banner and updated `summaryText` in `src/app/cost/[slug]/page.tsx` (`78ebe69`). | `build:next` (`1,374/1,374`), `modelCostAnalysis.test.ts` (**5/5**). | `PARTIAL` *(`/api/og/race` `512×512` vs `1200×630` deferred to Batch 4)* | `FAIL` *(pre-Batch-2/3)* | OG dimension mismatch remains for Batch 4. | Approve deployment; review Batch 4 OG image fix. |
| `POL-22` | User-Generated Content Moderation (`answer/1355699`) | `/playground` lacked explicit data-processing & acceptable-use notice. | Verified votes are numeric-only and playground outputs stay private; added **Data Processing & Acceptable Use** notice on `/playground` (`78ebe69`). | `build:next`, route inventory (`playground` `209 → 275` words), Playwright 55/55 checks. | `PASS` | `PASS` | None for current private architecture. | Keep playground private/non-indexed. |
| `RES-01` | Google Publisher Restrictions — Sensitive Content (`answer/10437795`) | `8` initial + expanded scan found `10` active entries containing `uncensored`/`abliterated`/`exploit`; `gpt-5-6-cyber.notes` had a leaked internal reviewer TODO. | Reviewed all 10 entries in `src/data/models.json`: `0` prohibited content; cleaned `gpt-5-6-cyber.notes` (`78ebe69`). Retained accurate technical model names/descriptions. | `data:build`, `audit:catalog` (`323` models, `0` errors), [ADSENSE-CONTENT-COMPLIANCE-REPORT.md](ADSENSE-CONTENT-COMPLIANCE-REPORT.md). | `PARTIAL` *(demand-restriction note only; not a violation)* | `PARTIAL` *(demand-restriction note)* | Automated ad-demand filters may limit bidding on 9 keyword pages. | Monitor demand after approval; no censorship required. |
| IP & Licensing Attribution | Intellectual Property (`POL-18` / `answer/10502938`) | Missing consolidated attribution of bundled icons, fonts, and CC BY 4.0 compilation license scope; nominative trademark non-affiliation unstated. | Verified licenses in `node_modules`/repo (`@lobehub/icons` MIT, `lucide-react` ISC, Inter SIL OFL 1.1, JSON-LD CC BY 4.0) and disclosed them + nominative non-affiliation in `/terms` & `/about` (`78ebe69`). | Verified license files on disk; `build:next`; Playwright 55/55 checks. | `PASS` *(with ongoing citation backfill tracked separately)* | `PARTIAL` *(pre-Batch-3)* | Ongoing primary citation backfill (`204` benchmark / `234` speed `Estimated`). | Optional legal review; backfill primary URLs as sources are confirmed. |

### Batch 3 Verification Summary
- `npm run data:build`: **PASS** (`323` models, `101` aliases across `37` keepers)
- `npm run type-check`: **PASS**
- `npm run lint`: **PASS** (`0` errors; pre-existing warnings only)
- `npm run test:pricing` / `test:dedupe` / `test:dedupe-verdict` / `test:name-cleanup`: **PASS**
- `npm run test:timeline`: **PASS** (`4/4`)
- `npm run test:design-system`: **PASS** (`9/9`)
- Node unit suite (excl. standalone `updateTimeline.test.ts`): **PASS** (`184/184`)
- `npm run audit:catalog`: **PASS** (`323` models, `0` errors, `3` ambiguous Gemma `tpdLimit` warnings)
- `npm run build:next`: **PASS** (`1,374/1,374` static pages; `out/` `340 MB`)
- `npm run audit:search`: **PASS** (`1,356` sitemap URLs, `0` issues)
- Route inventory re-audit: **PASS** (`brokenLinkPages: 0`, `zeroInboundCount: 3`, `low_main_content_words: 5`)
- Playwright (`verify-batch3.py`): **5/5** privacy/consent/network scenarios PASS + **55/55** 5-viewport checks PASS (`issueCount: 0`)

---

## Remaining Open Findings (Batches 4–6 & Owner Actions)

| Finding / Item | Category | Deferred To | Notes |
| --- | --- | --- | --- |
| `POL-14` Google-certified IAB TCF CMP activation (EEA/UK/CH) | `MANDATORY_POLICY` / `PRIVACY_LAW` | Owner Action | Required *before* enabling live personalized ads; built-in panel is not Google-certified. |
| `POL-07`/`POL-09`/`POL-11` `src/lib/ads.ts` route-level ad exclusion wiring | `MANDATORY_POLICY` | Batch 4 | No live ad scripts rendered yet. |
| `POL-20` HTTP-200 `/deals` & `/calculator` stubs, initial `/` votes/Turnstile error states | `MANDATORY_POLICY` | Batch 4 | Real Worker 301s & non-error initial UI states. |
| `POL-19` `/api/og/race` `512×512` PNG vs `1200×630` metadata | `MANDATORY_POLICY` | Batch 4 | Metadata dimension alignment. |
| `POL-21` Stray `/news` rule in `src/app/robots.ts` | `MANDATORY_POLICY` | Batch 4 | Remove dead rule; owner checks Cloudflare WAF. |
| `POL-23` HTTP security headers (`CSP`, `HSTS`, etc.) | `ENGINEERING_RECOMMENDATION` | Batch 4 | Reclassified; not an automatic AdSense violation. |
| `SRCH-02` `www.promptbill.online` DNS/redirect | `SEARCH_GUIDANCE` | Owner Action / Batch 4 | Cloudflare DNS / redirect rule. |
| `POL-18`/`POL-02`/`POL-24` Operator legal identity, AdSense eligibility, inbox delivery, `PROMPTBILL_VOTE_SECRET` | External / Owner | Owner Action | See `ADSENSE-OWNER-ACTION-CHECKLIST.md`. |
| `EnquiryForm` `sr-only` accessibility labels | `ENGINEERING_RECOMMENDATION` | Batch 4 | UX/a11y polish. |
- `3` ambiguous Gemma `tpdLimit: "14400"` records + `4` top-level `pricingProvenance.sourceUrl: null` rows | Data hygiene | Owner / future catalog pass | Tracked unresolved; never fabricated. |

---

## Batch 4 — Advertising Architecture, Technical Compliance & Crawler Accessibility (Phases J–M)

### Commit 4A — `fbd4f7d` (`POL-07`, `POL-08`, `POL-09`, `POL-11`)
`feat(ads): implement centralized route eligibility, placement rules, and strict consent gating`
- `src/lib/ads.ts` — `LIVE_ADS_ENABLED = false`, `ADSENSE_VERIFICATION_META_NAME`, 19 `AD_BLOCKED_PREFIXES`, `AD_PLACEMENT_POLICY`, `evaluateAdEligibility()`, `canInitializeAdvertising()` (never infers ad consent from `analyticsConsentGranted`).
- `src/app/layout.tsx` — references centralized verification constants (`<meta name="google-adsense-account">`, verification only, not ad serving).
- `src/lib/__tests__/ads.test.ts` (**5/5**).

### Commit 4B — `48ed0c3` (`POL-09`, `POL-19`, `POL-20`, `POL-21`, `POL-23`, `SRCH-02`)
`feat(seo,security): add 301 redirects, workspace noindex, 1200x630 OG card, CSP/headers, and robots cleanup`
- `worker/redirects.ts`, `worker/index.ts`, `wrangler.jsonc` — real server-side HTTP `301` redirects for `/deals`, `/calculator`, `/enquiry` (with query preservation & loop guard); deleted stub pages `src/app/{deals,calculator,enquiry}/page.tsx`.
- `worker/securityHeaders.ts`, `public/_headers`, `next.config.ts` — enforced CSP (no Vercel domains, no `unsafe-eval`), base security headers, HTTPS-only HSTS in Worker helper, `/admin/*` `X-Robots-Tag: noindex, nofollow`; removed unused `cspHeader`.
- `public/og-card.png` (`1200×630`, `52,938` bytes) — `/api/og/race` updated from `icon-512.png` to `/og-card.png`.
- `src/app/dashboard/page.tsx`, `watchlist/page.tsx`, `alerts/page.tsx`, `workloads/page.tsx` — `robotsIndex: false`; `src/app/updates/page.tsx` — kept indexable with `WebPage` JSON-LD & added to `sitemap.xml`.
- `src/app/robots.ts` — removed obsolete `/news` rule for `Google-Display-Ads-Bot`; aligned with `Mediapartners-Google` & `AdsBot-Google`.
- `src/app/sitemap.ts`, `llms.txt/route.ts`, `llms-full.txt/route.ts`, `appNavigation.ts`, `designSystem.test.ts` (`53 → 50`), `privacy-policy/page.tsx`.
- `worker/__tests__/workerCompliance.test.ts` (**4/4**).

### Commit 4C — `5cad5ee` (`POL-14`, `POL-20`, `QUAL-02`, Batch 3 Follow-Up & A11y)
`fix(ux,privacy): harden vote/Turnstile states, consent re-accept/storage fallback, Redis contact rate limit, and EnquiryForm a11y`
- `src/components/HomeCommunityPlayground.tsx` — explicit `loading`/`ready`/`unavailable`/`error` states with calm initial unavailable copy + **Retry**.
- `src/components/LLMPlayground.tsx` — calm Turnstile unavailable messages noting BYOK availability.
- `src/lib/consent.ts`, `src/components/DeferredGtag.tsx`, `src/components/ConsentManager.tsx` — `getSafeLocalStorage()`, in-memory fallback, `loadTriggered` reset for withdraw→re-accept without reload, hardened `expireGaCookies()` (`expires` + host/apex domains), dialog focus management/restoration.
- `src/lib/contactDelivery.ts`, `src/app/_api/contact/route.ts` — optional Upstash Redis fixed-window rate limiting (`INCR` + `PEXPIRE`) with automatic in-memory fallback.
- `src/components/EnquiryForm.tsx` — visible compact `<label>` elements, client-side validation, `aria-invalid`, inline errors.
- Expanded `src/lib/__tests__/consent.test.ts` (**3/3**) & `contactDelivery.test.ts` (**6/6**).

### Batch 4 Verification Summary
- `rm -rf .next/types && npm run build:next`: **PASS** (`1,371/1,371` static pages — exact `-3` delta for deleted stubs)
- `npm run type-check`: **PASS**
- `npm run lint`: **PASS** (`0` errors; 5 pre-existing warnings)
- `npm run test:pricing` / `test:dedupe` / `test:dedupe-verdict` / `test:name-cleanup`: **PASS**
- `npm run test:timeline`: **PASS** (`4/4`)
- `npm run test:design-system`: **PASS** (`9/9`)
- `npm run test:alert-email`: **PASS** (`15/15`)
- `npm run test:alert-webhook`: **PASS** (`12/12`)
- Node unit suite (`src/lib/__tests__/*.test.ts` excl. standalone `updateTimeline.test.ts` + `worker/__tests__/workerCompliance.test.ts`): **PASS** (**`195/195`**, `15` suites)
- `npm run audit:catalog`: **PASS** (`323` models, `0` errors, `3` ambiguous Gemma `tpdLimit` warnings)
- `npm run audit:search`: **PASS** (`1,356` sitemap URLs, `0` issues)
- Route inventory (`ADSENSE-ROUTE-INVENTORY.json`): **`sourcePageFiles: 50`**, **`brokenLinkPages: 0`**, **`zeroInboundCount: 1`** (Yandex verification file only), **`workspace noindex: 4/5`**
- Local Cloudflare Worker (`wrangler dev --local` @ `127.0.0.1:8788`): **PASS** (`/deals`, `/calculator?x=1`, `/enquiry?ref=smoke` all `301` with exact `Location`; `/api/og/race` `200 image/png 1200×630 52,938 B`; `/pricing`, `/ads.txt`, `/robots.txt` verified with CSP/headers)
- Playwright (`verify-batch4.py`): **PASS** (`16/16` static artifact checks, `consentWithdrawReacceptNoReload` PASS, `blockedLocalStorageFallback` PASS, `homepageVoteState` PASS, **`40/40`** 5-viewport checks PASS with **`0` issues** and **`0` CSP violations**)

---

## Remaining Open Findings (Batches 5–6 & Owner Actions)

| Finding / Item | Category | Deferred To | Notes |
| --- | --- | --- | --- |
| `POL-14` Google-certified IAB TCF CMP activation (EEA/UK/CH) | `MANDATORY_POLICY` / `PRIVACY_LAW` | Owner Action | Required *before* enabling live personalized ads; built-in panel is not Google-certified. |
| `SRCH-02` `www.promptbill.online` DNS/redirect & Always Use HTTPS | `SEARCH_GUIDANCE` | Owner Action | Cloudflare DNS / Redirect Rule. |
| `POL-21` Genuine Google crawler ASN/WAF check | `MANDATORY_POLICY` | Owner Action | Verify Cloudflare Bot Fight Mode does not challenge verified Google bots. |
| `POL-18`/`POL-02`/`POL-24` Operator legal identity, AdSense eligibility, inbox delivery, `PROMPTBILL_VOTE_SECRET`, `KV_REST_API_*` | External / Owner | Owner Action | See `ADSENSE-OWNER-ACTION-CHECKLIST.md`. |
| `3` ambiguous Gemma `tpdLimit: "14400"` records + `4` top-level `pricingProvenance.sourceUrl: null` rows | Data hygiene | Owner / future catalog pass | Tracked unresolved; never fabricated. |

---

## Batch 5 — Final Remediation, Comprehensive Regression & Readiness Synthesis

### Commit 5A — `91164b5` (Independent Review Hardening)
`fix(privacy,tests): omit ipHash from contact rate-limit logs and expand redirect edge-case tests`
- `src/lib/contactDelivery.ts` — removed unnecessary `ipHash` from `contact_rate_limited` log payload (rate limiting still keys on `ipHash`).
- `src/lib/__tests__/contactDelivery.test.ts` — asserts `event: 'contact_rate_limited'` and absence of `ipHash` key in logs (**6/6**).
- `worker/__tests__/workerCompliance.test.ts` — expanded coverage for encoded query params, uppercase paths, non-matching lookalikes, and `public/ads.txt` integrity (**5/5**).

### Batch 5 Verification Summary (All Exit `0`)
- `npm run build:next`: **`1,371/1,371`** static pages in **`119s`** (`out/` `340 MB`)
- `npm run type-check`: **PASS**
- `npm run lint`: **PASS** (`0` errors, `8` pre-existing warnings: `3` in `scripts/`, `5` in `src/`)
- `npm run test:pricing` / `test:dedupe` / `test:dedupe-verdict` / `test:name-cleanup`: **PASS**
- `npm run test:timeline` (`4/4`), `test:design-system` (`9/9`), `test:alert-email` (`15/15`), `test:alert-webhook` (`12/12`): **PASS**
- Node unit suite (`src/lib/__tests__/*.test.ts` excl. `updateTimeline.test.ts` + `worker/__tests__/workerCompliance.test.ts`): **`196/196` PASS** (`15` suites)
- `npm run audit:catalog`: **PASS** (`323` models, `0` errors, `3` ambiguous Gemma `tpdLimit` warnings)
- `npm run audit:search`: **PASS** (`1,356` sitemap URLs, `0` issues)
- Local `wrangler dev --local` (`127.0.0.1:8791`): **PASS** (`301` redirects + encoded params, `/deals-extra` `404`, `/api/og/race` `200 image/png 1200×630`, `/api/unknown` `404` w/ CSP, all static routes `200`)
- Playwright (`verify-batch5.py`): **PASS** (`9/9` artifacts, `27/27` functional routes, consent accept/withdraw/re-accept + blocked `localStorage`, **`50/50`** 5-viewport checks, **`0` issues**, **`0` CSP violations**)
- **Predeployment Verdict:** **`READY AFTER OWNER ACTIONS`** (see `ADSENSE-PREDEPLOYMENT-READINESS.md` & `ADSENSE-OWNER-ACTION-CHECKLIST.md`).

---

## Batch 6 — Independent Final Audit & Release Readiness

- **No new repository defects found.** All strict boundaries verified (`LIVE_ADS_ENABLED = false`, `0` `adsbygoogle` / `0` legacy redirect links / `0` `https://dev.to` across all `1,363` exported HTML files, `0` real secrets or enabled alert flags in `git diff 97ad91e..HEAD`).
- **Independent semantic `models.json` diff (`97ad91e..HEAD`):** EXIT `0`, `totalBase: 323`, `totalCurr: 323`, `added: []`, `removed: []`, `changedFields: { benchmarkProvenance: 204, speedProvenance: 234, notes: 1 }`, `unexpected: []`.
- **Fresh independent verification (all exit `0`):**
  - `data:build`, `type-check`, `lint` (`0` errors, `8` pre-existing warnings), `test:pricing`, `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:timeline` (`4/4`), `test:design-system` (`9/9`), `test:alert-email` (`15/15`), `test:alert-webhook` (`12/12`), Node unit suite (`196/196`, `15` suites), `audit:catalog` (`323` models, `0` errors, `3` Gemma warnings), `audit:search` (`1,356` URLs, `0` issues).
  - `npx wrangler deploy --dry-run`: EXIT `0` (`2,732.94 KiB` raw / **`289.68 KiB`** gzipped; `3,327` static asset files; `env.ASSETS` binding only).
  - Local `wrangler dev --local` (`127.0.0.1:8792`): PASS (`301` redirects, `/deals-extra` `404`, `/api/og/race` `200 image/png 1200×630 52,938 B`, `/api/unknown` `404` w/ CSP, `/pricing` `/ads.txt` `/robots.txt` `/llms.txt` `200`).
  - Playwright (`verify-batch5.py`): EXIT `0` (`9/9` artifacts, `27/27` functional routes, consent lifecycle + blocked `localStorage`, **`50/50`** 5-viewport checks, **`0` issues**, **`0` CSP violations**).
- **Deliverables added/updated:** `ADSENSE-INDEPENDENT-FINAL-AUDIT.md`, `ADSENSE-FINAL-READINESS-REPORT.md`, `ADSENSE-RELEASE-PLAN.md`, `ADSENSE-POSTDEPLOYMENT-CHECKLIST.md`, `ADSENSE-OWNER-ACTION-CHECKLIST.md` (A/B/C/D), `ADSENSE-POLICY-MATRIX.md`, `ADSENSE-PROGRESS.md`, `docs/PROGRESS.md`.
- **5 Final Verdicts:** Repository Implementation `PASS` · Merge `PASS` · Deployment `OWNER ACTION REQUIRED` · Live Production `UNVERIFIED` · AdSense Review `OWNER ACTION REQUIRED`.
