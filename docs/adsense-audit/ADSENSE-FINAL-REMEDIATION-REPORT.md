# PromptBill Online — Final Remediation & Audit Synthesis (Batches 1–5)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (from `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`; `main` has `0` new commits since branch creation — zero merge conflicts)
- **Date:** `2026-12-25`
- **Live Site:** `https://promptbill.online/` *(currently pre-Batch-2/3/4/5 until approved deployment)*
- **Verdict:** **`READY AFTER OWNER ACTIONS`** *(does not guarantee Google AdSense approval)*

---

## 1. Consolidated Findings Status (Batches 1–5)

| Finding ID | Scope | Resolution Summary | Commit(s) | Status (Repo) | Live Prod |
| --- | --- | --- | --- | --- | --- |
| **`ADS-P0-01` / `POL-13`** | Privacy Policy accuracy | Complete verified cookie, `localStorage`/`sessionStorage`, and processor tables (`Active`/`Optional`/`Disabled`/`Planned`), pseudonymous hash disclosure, Consent Mode v2 + withdrawal button, Redis/in-memory contact RL, GDPR/UK/CH, CCPA/CPRA/GPC, LGPD. | `78ebe69`, `48ed0c3` | **`PASS`** | Pre-Batch-3 (`FAIL`) |
| **`ADS-P0-02` / `POL-14`** | Consent Mode v2 & Certified CMP | Default-denied `<head>` script, GA4 opt-in gating, withdraw→re-accept without reload, blocked `localStorage` fallback, host/apex cookie expiry, focus-managed preferences dialog. Built-in panel explicitly **not** a Google-certified CMP; ad signals permanently `'denied'`. | `729670c`, `5cad5ee` | **`PARTIAL`** *(code `PASS`; certified CMP required before ads)* | Pre-Batch-3 (`FAIL`) |
| **`ADS-P0-04` / `QUAL-02`** | Contact API PII logs & reliability | Eliminated full-message & raw-error logging, **removed unnecessary `ipHash` from `contact_rate_limited` logs** (Batch 5 `91164b5`), eliminated fake `ok: true`, honest `503`/`502`/`200 partial`/`200 delivered`, CRLF sanitization, Upstash Redis distributed RL + in-memory fallback, standardized `contact@`. | `64e5cc0`, `5cad5ee`, `91164b5` | **`PASS`** | `UNVERIFIED` (inbox/secrets) |
| **Voter Cookie Hardening** | `promptbill_voter` security | `Secure` on HTTPS (`false` on local HTTP), `HttpOnly`, `SameSite=Lax`, `Path=/`, `90d` retention (down from `365d`), `POST`-only issuance, first-vote continuity. | `64e5cc0` | **`PASS`** | Pre-Batch-3 (`PARTIAL`) |
| **`ADS-P1-01` / `POL-10`** | 323 `/cost/[slug]` pages | Engine-calculated 30-day workload scenarios, structured multimodal unit tables, cache/batch/long-context levers, alternatives, primary vs secondary provenance. All 323 retained per owner decision. | `ee35ee9` | **`PARTIAL`** *(owner retained all 323)* | Pre-Batch-2 |
| **`ADS-P1-02`** | Catalog provenance | Reclassified `204` uncited benchmark & `234` uncited speed records `Verified → Estimated` (never fabricated URLs; reclassification ≠ verification). Disclosed `3` ambiguous Gemma `tpdLimit` + `4` missing top-level `pricingProvenance.sourceUrl`. | `8f907e6` | **`PARTIAL`** *(honest labels; citations open)* | Pre-Batch-2 |
| **`ADS-P1-05` / `POL-19`** | Canonical `Score/$` & metadata | Unified `Score/$` via `workloadValue`, separated `52` primary vs `271` secondary pricing citations, amber **Historical free offer (`Superseded`)** banner, fixed `/api/og/race` to genuine `1200×630` `public/og-card.png`. | `8f907e6`, `78ebe69`, `48ed0c3` | **`PASS`** | Pre-Batch-2/4 |
| **`ADS-P1-08` / `ADS-P1-09` / `POL-20`** | Internal links, stubs & orphans | Fixed all `3` broken `/providers/router-meta` 404s, reduced `zeroInboundCount` `278 → 3 → 1` (Yandex verification file only), replaced `/deals`, `/calculator`, `/enquiry` HTTP-200 stubs with real Worker `301` redirects, calm vote/Turnstile states, `EnquiryForm` visible labels & validation. | `d5e4463`, `48ed0c3`, `5cad5ee` | **`PASS`** | Pre-Batch-2/4 |
| **Phase F** | 13 calculators & tools | Added formulas, live-catalog worked examples, assumptions, limitations, and related links to all 13 tools. | `2513282` | **`PASS`** | Pre-Batch-2 |
| **Phase G / `POL-18` / `QUAL-01`** | Publisher trust & `sameAs` | Expanded `/about`, `/methodology`, `/terms`, `/contact`, `/advertise`; cleaned generic `dev.to` & legacy `tokenledger` from `sameAs`; zero fabricated entities/staff/addresses; IP licenses verified (`MIT`, `ISC`, `SIL OFL 1.1`, `CC BY 4.0`). | `729670c`, `78ebe69` | **`PARTIAL`** *(optional legal entity open)* | Pre-Batch-3 |
| **Phase I / `RES-01` / `POL-22`** | Content & UGC compliance | Reviewed all `10` active keyword-flagged entries (`0` prohibited; cleaned `gpt-5-6-cyber.notes`); added `/playground` data-processing & acceptable-use notice. | `78ebe69` | **`PASS`** (`POL-22`) / **`PARTIAL`** (`RES-01` demand note) | Pre-Batch-3 |
| **Phase J / `POL-07,08,09,11`** | Advertising architecture | `LIVE_ADS_ENABLED = false`, `19` blocked prefixes, UI state guards, `AD_PLACEMENT_POLICY`, `canInitializeAdvertising` strictly isolated from analytics consent. | `fbd4f7d` | **`PASS`** | No live ads |
| **Phase K / `POL-21,23` / `SRCH-02`** | Crawler access & headers | Removed obsolete `/news` rule in `robots.ts`; `4/5` private workspace pages `noindex, follow`; `/updates` indexed with JSON-LD; enforced CSP (no Vercel/`unsafe-eval`), base headers, HTTPS HSTS via `worker/securityHeaders.ts` & `public/_headers`. | `48ed0c3` | **`PASS`** | Pre-Batch-4 (`www`/WAF owner action) |
| **Batch 5 Hardening** | Independent review fixes | Removed unnecessary `ipHash` from `contact_rate_limited` log; expanded redirect edge-case tests (`DEALS/`, encoded query params, non-matching lookalikes, `ads.txt` integrity). | `91164b5` | **`PASS`** | Pre-Batch-5 |

---

## 2. Independent Review Findings (Batch 5)

1. **Unnecessary pseudonymous identifier in rate-limit logs (`FIXED` in `91164b5`):** `contactDelivery.ts` logged `{ event: 'contact_rate_limited', ipHash }`. Even hashed IPs are unnecessary in rate-limit event logs; removed `ipHash` from the log call and added an explicit regression assertion in `contactDelivery.test.ts`.
2. **Case-sensitive `run_worker_first` note (`DOCUMENTED`):** `wrangler.jsonc` routes lowercase `/deals`, `/calculator`, `/enquiry` (with/without trailing slash) through `worker/redirects.ts`. Uppercase hits like `/DEALS/` bypass the Worker at the asset layer and return `404` (tested in `wrangler dev`). All internal links and canonical URLs are lowercase; optional Cloudflare Redirect Rule can normalize uppercase legacy hits at the edge if ever needed.
3. **Static `_headers` on local HTTP (`DOCUMENTED`):** `public/_headers` emits `upgrade-insecure-requests` and `Strict-Transport-Security` on static assets even in local HTTP `wrangler dev` (expected and desirable for live HTTPS `promptbill.online`).
4. **No live ad scripts or disabled-feature regressions (`VERIFIED`):** `LIVE_ADS_ENABLED = false`, `adsbygoogle.js` absent across all `out/` routes, and `worker/alertEmail.ts` / `worker/alertWebhook.ts` remain disabled with no D1 bindings or Cron Triggers in `wrangler.jsonc`.

---

## 3. Semantic `src/data/models.json` Diff (`97ad91e` Baseline → `HEAD`)

Programmatic JSON comparison across all `323` model records:
- **Models added:** `0`
- **Models removed:** `0`
- **Pricing rates, capabilities, context windows, identifiers, aliases, or historical lifecycle fields modified:** **`0`**
- **All modified fields:**
  1. `benchmarkProvenance`: **`204`** records (`Verified → Estimated` where `sourceUrl` was missing — `4` externally cited records kept `Verified`).
  2. `speedProvenance`: **`234`** records (`Verified → Estimated` where `sourceUrl` was missing — `0` externally cited records).
  3. `notes`: **`1`** record (`gpt-5-6-cyber` — replaced leaked internal reviewer TODO `"review official API pricing and benchmarks before publishing"` with neutral factual text).

### Unresolved Catalog Records (Accurately Documented, Never Fabricated)
- **3 ambiguous Gemma `tpdLimit: "14400"` records:** `gemma-4-26b-a4b-it`, `gemma-3-27b-it`, `nano-gpt-tee-gemma4-31b-heretic` — all carry `rateLimitProvenance.status = "Estimated"`, `sourceUrl = null`, and explicit notes explaining exclusion from RPD/TPD calculations until official provider units are confirmed.
- **4 missing top-level `pricingProvenance.sourceUrl: null` records:**
  - `gpt-6-2-astra` (OpenAI — `"Pricing imported via PromptBill Admin Bulk Importer"`)
  - `gpt-6-2-sol` (OpenAI — `"Pricing imported via PromptBill Admin Bulk Importer"`)
  - `liquid-d1-3-ultra` (Liquid AI — `"Pricing imported via PromptBill Admin Bulk Importer"`)
  - `gpt-6-3-astra` (OpenAI — `"Official pricing verified from OpenAI docs ($8/$40 up to 272K input; $16/$60 above 272K)..."`, no URL stored in `sourceUrl` yet)

---

## 4. Content Quality & Similarity Review Summary

- **Highest-similarity `/cost` clusters** (`ADSENSE-ROUTE-INVENTORY.json`, 30-page sample): median Jaccard `0.4115`, p90 `0.5045`, max `0.8859` (vs Batch 2 all-pairs max `0.9051`, `0` pairs ≥0.95). Similarity reflects shared tabular schema/scenario structure across distinct models — word count/similarity alone is not treated as proof of quality or policy compliance.
- **All 24 route categories** verified in static HTML: `model-detail` (median `671` words), `cost-page` (`624`), `alternatives-detail` (`1,121`), `model-comparison` (`543`), `provider-comparison` (`320`), `provider-hub` (`663`), `calculator-tool` (`1,027`), `trust-legal-commercial` (`447`), `guide-curated` (`2,161`).
- Historical/non-active models remain published with accurate lifecycle badges (`nano-gpt-arnict-sillying-beta` displays the amber **Historical free offer (`Superseded`)** warning banner).
