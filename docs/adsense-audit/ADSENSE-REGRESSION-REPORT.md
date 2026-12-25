# PromptBill Online — Comprehensive Regression Report (Batch 5)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (commit `91164b5` verified prior to docs commit)
- **Date:** `2026-12-25`
- **Environment Boundary:** All tests executed locally against `out/` and local `wrangler dev --local` (`127.0.0.1`). **Live production (`https://promptbill.online/`) remains pre-Batch-2/3/4/5 until approved deployment.**

---

## 1. Automated Build, Lint, Type-Check & Unit Test Matrix

| Command | Exit Code | Result / Exact Count |
| --- | --- | --- |
| `npm run build:next` (incl. `data:build`) | **`0`** | **`1,371/1,371`** static pages in **`119s`** (`12.5s` compile; `out/` `340 MB`) |
| `npm run type-check` (`tsc --noEmit`) | **`0`** | `0` errors |
| `npm run lint` (`eslint .`) | **`0`** | **`0` errors**, `8` pre-existing warnings (`3` in `scripts/`, `5` in `src/`) |
| `npm run test:pricing` | **`0`** | PASS |
| `npm run test:dedupe` | **`0`** | PASS |
| `npm run test:dedupe-verdict` | **`0`** | PASS |
| `npm run test:name-cleanup` | **`0`** | PASS |
| `npm run test:timeline` | **`0`** | **`4/4` pass**, `0` fail |
| `npm run test:design-system` | **`0`** | **`9/9` pass**, `0` fail |
| `npm run test:alert-email` | **`0`** | **`15/15` pass**, `0` fail *(feature remains disabled)* |
| `npm run test:alert-webhook` | **`0`** | **`12/12` pass**, `0` fail *(feature remains disabled)* |
| Node unit suite (`src/lib/__tests__/*.test.ts` excl. standalone `updateTimeline.test.ts` + `worker/__tests__/workerCompliance.test.ts`) | **`0`** | **`196/196` pass** (`15` suites, `0` fail; includes `ads` **5/5**, `workerCompliance` **5/5**, `consent` **3/3**, `contactDelivery` **6/6**, `voterCookie` **3/3**, `metricConsistency` **4/4**, `modelCostAnalysis` **5/5**, `calculatorGuides` **1/1**) |
| `npm run audit:catalog` | **`0`** | `323` models, **`0` errors**, `3` expected `ambiguous_unitless_tpd_limit` Gemma warnings |
| `npm run audit:search` | **`0`** | **`1,356`** sitemap URLs checked, **`0` issues** |

*Note on transient lint run:* An initial `eslint .` overlapped a temporary `.wrangler/tmp/` bundle created by `wrangler dev`, producing 1 error inside the generated bundle. Re-running cleanly after removing `.wrangler/` passed with exit `0` (`0` errors, `8` pre-existing warnings).

---

## 2. Route Inventory & Broken-Link Audit (`ADSENSE-ROUTE-INVENTORY.json`)

| Metric | Value | Notes |
| --- | --- | --- |
| `sourcePageFiles` | **`50`** | Down from `53` (`-3` removed stubs: `/deals`, `/calculator`, `/enquiry`) |
| `exportedHtmlFiles` | **`1,363`** | Down from `1,366` |
| `sitemapUrls` / `uniqueSitemapPaths` | **`1,356` / `1,356`** | `-/enquiry`, `+/updates` (net `0`) |
| `brokenLinkPages` | **`0`** | All `3` `/providers/router-meta` 404s fixed in Batch 2 |
| `zeroInboundCount` | **`1`** | Sole remaining file: `yandex_c258e7a184a6e3dc.html` (domain verification) |
| `selfComparePairs` / `reversedDuplicatePairs` | **`0` / `0`** | Verified across all `300` `/compare/[slug]` pages |
| `workspace` `noindex` | **`4 / 5`** | `/dashboard`, `/watchlist`, `/alerts`, `/workloads` = `noindex, follow`; `/updates` = indexed public changelog |

---

## 3. Local Cloudflare Worker Smoke Test (`wrangler dev --local` @ `127.0.0.1:8791`)

| Endpoint | HTTP Status | Verified Headers / Result |
| --- | --- | --- |
| `/deals` | **`301`** | `Location: http://127.0.0.1:8791/advertise`, `Cache-Control: public, max-age=3600`, CSP + `X-Content-Type-Options: nosniff` |
| `/deals/` | **`301`** | `Location: http://127.0.0.1:8791/advertise` |
| `/calculator?q=hello%20world` | **`301`** | `Location: http://127.0.0.1:8791/?q=hello%20world#estimator` |
| `/enquiry?ref=test%2F1` | **`301`** | `Location: http://127.0.0.1:8791/advertise?ref=test%2F1#advertise-enquiry-form` |
| `/deals-extra` | **`404`** | Non-matching lookalike safely returns `404` |
| `/api/og/race` | **`200`** | `Content-Type: image/png`, `Cache-Control: public, max-age=86400`, PNG **`(1200, 630)`**, **`52,938` B** |
| `/api/unknown` | **`404`** | JSON error + full CSP + `X-Content-Type-Options: nosniff` |
| `/pricing`, `/ads.txt`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`, `/dashboard`, `/updates` | **`200`** | All healthy; `/llms.txt` contains **`0`** `/calculator` references |

*Documented edge note:* Uppercase `/DEALS/` bypasses `wrangler.jsonc`'s case-sensitive `run_worker_first` array and returns `404` at the static asset layer (lowercase/canonical paths all return `301`).

---

## 4. Playwright Functional, Privacy/Consent, CSP & 5-Viewport Suite (`verify-batch5.py`)

External GA/Turnstile requests were mocked/aborted locally; enforced local CSP (matching `worker/securityHeaders.ts` minus `upgrade-insecure-requests` for local HTTP) was attached to every response.

- **Static Artifacts:** **`9/9` PASS** (`robotsOk`, `sitemapCount: 1356`, `sitemapHasUpdates`, `sitemapNoEnquiryDealsCalc`, `adsTxtExact`, `llmsNoCalculatorStub`, `headersExists`, `ogCard1200x630`, `noLegacyStubHtml`).
- **Functional Routes (`27/27` PASS, `0` failures):**
  - Core & discovery: `/`, `/models` *(search `"gpt"` verified)*, `/pricing`, `/compare`, `/compare/gpt-6-2-astra-vs-gpt-6-1-sol`, `/compare/providers/openai-vs-anthropic`, `/alternatives`, `/alternatives/gpt-6-2-astra`, `/leaderboard`.
  - Calculators: `/tools/token-counter`, `/tools/cache-batch-calculator`, `/tools/embeddings-calculator`, `/tools/image-cost-calculator`, `/tools/fine-tuning-calculator`.
  - Workspace: `/dashboard`, `/watchlist`, `/workloads`, `/alerts` *(all `noindex` verified)*, `/updates` *(indexed verified)*.
  - Trust/forms/playground: `/playground`, `/contact`, `/advertise` *(`EnquiryForm` validation `[aria-invalid="true"] >= 3` verified)*, `/privacy-policy`, `/terms`, `/about`, `/methodology`.
  - Historical free offer: `/cost/nano-gpt-arnict-sillying-beta` *(amber `"Historical free offer"` banner verified)*.
  - `gaRequestsWithoutConsent: 0`, `adsScript: false` on all 27 routes, `0` `pageerror`s, `0` CSP violations.
- **Privacy & Consent Lifecycle:** **PASS**
  - First visit: all 4 Consent Mode v2 signals `'denied'`, `0` GA requests, `0` cookies.
  - Accept → `gaDisable: false`, `loads: 1`, `hasGa: true`.
  - Preferences dialog → `focusInDialog: true`.
  - Withdraw (no reload) → `gaDisable: true`, `hasGa: false`.
  - Re-accept (no reload) → `gaDisable: false`, `configCalls: 1` (zero duplicate init), `adAlwaysDenied: true`, `gaRequestsTotal: 1`.
  - Blocked `localStorage` (`SecurityError`) → banner visible, Reject hides cleanly, `0` GA requests, `0` `pageerror`s.
- **5-Viewport Responsive & A11y (`320`, `390`, `768`, `1024`, `1440` × `10` routes):**
  - **`50/50` checks PASS**, **`issueCount: 0`**, **`cspViolations: 0`** (`0` overflow, `1` `<h1>`, `0` `adsbygoogle`, `0` `pageerror`s).

---

## 5. Explicitly Untested / External Items

- Real Resend inbox delivery to `contact@`, `privacy@`, and `advertise@promptbill.online`.
- Live Cloudflare Edge WAF / Bot Fight Mode behavior against genuine Google crawler ASNs.
- Live Google-certified IAB TCF CMP rendering & `window.googlefc.showRevocationMessage` flow.
- Live Upstash Redis persistence/TTL inspection and production `PROMPTBILL_VOTE_SECRET`.
- Real Core Web Vitals / Lighthouse field metrics (no scores fabricated).
