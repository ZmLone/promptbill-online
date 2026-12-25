# PromptBill Online — Independent Final Audit Report (Batch 6)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (from `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`; `main` unchanged — **0** conflicts)
- **Audited Commit:** `e00620b2e9f17aa4e4cec9907e02ad60c1d993ab`
- **Date:** `2026-12-25`
- **Reviewer Stance:** Skeptical independent review of actual source code, exported HTML (`1,363` files), Worker bundle dry-run, live-simulated local Worker, and Playwright runtime behavior.

---

## 1. Full Exported HTML & Diff Safety Scan (`97ad91e..HEAD`, `119` files)

| Scan Check | Scope | Result | Verdict |
| --- | --- | --- | --- |
| Legacy redirect links (`href="/deals"`, `href="/calculator"`, `href="/enquiry"`) | All **`1,363`** exported HTML files | **`0`** hits | `PASS` |
| Live AdSense ad script (`adsbygoogle`) | All **`1,363`** exported HTML files | **`0`** hits | `PASS` |
| Generic `https://dev.to` social link | All **`1,363`** exported HTML files | **`0`** hits | `PASS` |
| Secrets / live API keys / enabled flags (`re_live`, `sk-`, `ghp_`, `AIza`, `LIVE_ADS_ENABLED=true`, `ALERT_*_ENABLED`) | Complete `git diff 97ad91e..HEAD` across `src/`, `worker/`, `public/`, `wrangler.jsonc`, `next.config.ts` | **`0`** real secrets or flags *(only synthetic test fixture `SAMPLE_SECRET = 're_live_SUPER_SECRET_KEY_12345'` in `contactDelivery.test.ts` and code comments)* | `PASS` |
| Cloudflare Worker bundle dry-run | `npx wrangler deploy --dry-run` | **`2,732.94 KiB`** raw / **`289.68 KiB`** gzipped; `3,327` static asset files; `env.ASSETS` binding only (zero D1/Cron) | `PASS` |

---

## 2. Independent Semantic `src/data/models.json` Verification (`97ad91e` → `HEAD`)

Independently re-ran programmatic JSON diff comparing `97ad91e:src/data/models.json` vs `HEAD:src/data/models.json` (exit `0`):
- `totalBase`: **`323`**, `totalCurr`: **`323`**
- `added`: **`[]`**, `removed`: **`[]`**
- `changedFields`: **`{ "benchmarkProvenance": 204, "speedProvenance": 234, "notes": 1 }`**
- `unexpected`: **`[]`** *(zero changes to pricing, IDs, capabilities, context windows, aliases, lifecycle statuses, or historical records)*

**Preserved Transparent Uncertainty:**
- `3` ambiguous Gemma `tpdLimit: "14400"` records (`gemma-4-26b-a4b-it`, `gemma-3-27b-it`, `nano-gpt-tee-gemma4-31b-heretic`) remain marked `Estimated`, `sourceUrl: null`, and excluded from RPD/TPD calculations.
- `4` missing top-level `pricingProvenance.sourceUrl: null` rows (`gpt-6-2-astra`, `gpt-6-2-sol`, `liquid-d1-3-ultra`, `gpt-6-3-astra`) remain honestly documented without fabricated URLs.

---

## 3. Content Quality Spot Checks Across Major Templates

| Exported HTML | Main Words | Robots | Canonical | Quality Finding |
| --- | --- | --- | --- | --- |
| `/` (`index.html`) | `1,479` | `index, follow` | `https://promptbill.online` | Full estimator, methodology, telemetry, no scary initial error banner. |
| `/cost/gpt-6-2-astra` | `724` | `index, follow` | `.../cost/gpt-6-2-astra` | Engine-calculated workload scenarios, structured rates, alternatives, provenance. |
| `/cost/nano-gpt-arnict-sillying-beta` | `662` | `index, follow` | `.../cost/nano-gpt-arnict-sillying-beta` | Retains historical page with amber **Historical free offer (`Superseded`)** warning banner. |
| `/models/gpt-6-2-astra` | `828` | `index, follow` | `.../models/gpt-6-2-astra` | Stage 8B analytical layout, pricing history, source attribution. |
| `/compare/gpt-6-2-astra-vs-gpt-6-1-sol` | `585` | `index, follow` | `.../compare/gpt-6-2-astra-vs-gpt-6-1-sol` | 30-day scenario table & balanced caveats (no universal winner). |
| `/compare/providers/openai-vs-anthropic` | `359` | `index, follow` | `.../compare/providers/openai-vs-anthropic` | Lineup scope, lifecycle split, provenance & trade-offs. |
| `/alternatives/gpt-6-2-astra` | `1,374` | `index, follow` | `.../alternatives/gpt-6-2-astra` | Verified guarded provider links (`0` `/providers/router-meta` 404s). |
| `/tools/token-counter` | `619` | `index, follow` | `.../tools/token-counter` | Live counter + guide, formula, worked example, limitations. |
| `/tools/fine-tuning-calculator` | `1,071` | `index, follow` | `.../tools/fine-tuning-calculator` | Training vs hosting separation, unknown ≠ `$0`, guide & examples. |
| `/privacy-policy` | `1,470` | `index, follow` | `.../privacy-policy` | Complete cookie/storage/processor inventory, Consent Mode v2, Redis RL, regional sections. |
| `/about` | `410` | `index, follow` | `.../about` | Truthful overview, non-affiliation, corrections, zero fabricated entity/staff. |
| `/methodology` | `611` | `index, follow` | `.../methodology` | Automated validation, `Estimated` ≠ verified, honest gap disclosures. |
| `/terms` | `457` | `index, follow` | `.../terms` | Playground/BYOK rules, MIT/ISC/OFL/CC BY 4.0 attribution, non-affiliation. |
| `/advertise` | `675` | `index, follow` | `.../advertise` | Consolidated enquiry form + explicit ads-disabled & editorial independence disclosure. |
| `/contact` | `186` | `index, follow` | `.../contact` | Corrections Policy box, privacy disclosure, honest delivery feedback. |
| `/admin` | `2` | `noindex, nofollow` | *(none)* | Properly excluded from sitemap, `robots.txt`, and ads; `X-Robots-Tag` in `_headers`. |

*Note:* Word counts above are descriptive context only — never used as the sole measure of quality.

---

## 4. Independent Security, Privacy & Regression Verification

Fresh independent execution results (all exit **`0`**):
- `npm run data:build`: **`0`**
- `npm run type-check`: **`0`** (`0` errors)
- `npm run lint`: **`0`** (`0` errors, `8` pre-existing warnings)
- `test:pricing`, `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`: **`0`**
- `test:timeline`: **`4/4`** (`0`)
- `test:design-system`: **`9/9`** (`0`)
- `test:alert-email` *(disabled)*: **`15/15`** (`0`)
- `test:alert-webhook` *(disabled)*: **`12/12`** (`0`)
- Node unit suite (`src/lib/__tests__/*.test.ts` excl. `updateTimeline.test.ts` + `worker/__tests__/workerCompliance.test.ts`): **`196/196`** (`15` suites, `0` fail)
- `npm run audit:catalog`: **`0`** (`323` models, `0` errors, `3` Gemma warnings)
- `npm run audit:search`: **`0`** (`1,356` sitemap URLs, `0` issues)
- `wrangler deploy --dry-run`: **`0`** (`2,732.94 KiB` / **`289.68 KiB`** gzipped)
- Local `wrangler dev --local` (`127.0.0.1:8792`): **`0`** (`/deals`, `/calculator?q=hello%20world`, `/enquiry?ref=test%2F1` → `301`; `/deals-extra` → `404`; `/api/og/race` → `200 image/png 1200×630 52,938 B`; `/api/unknown` → `404` w/ CSP; `/pricing`, `/ads.txt`, `/robots.txt`, `/llms.txt` → `200`)
- Playwright (`verify-batch5.py`): **`0`** (`9/9` artifacts, `27/27` functional routes, `gaRequestsWithoutConsent: 0`, consent accept/withdraw/re-accept + blocked `localStorage`, **`50/50`** 5-viewport checks, **`0` issues**, **`0` CSP violations**)

**Critical Honest Caveats (No New Repository Defects Found):**
1. Case-sensitive `wrangler.jsonc` `run_worker_first` only intercepts lowercase `/deals`, `/calculator`, `/enquiry` (with/without trailing slash); rare uppercase `/DEALS/` returns `404`.
2. `public/_headers` emits `upgrade-insecure-requests` and HSTS on static assets even in local HTTP `wrangler dev` (expected on prod HTTPS).
3. Local Worker verification does **not** prove Cloudflare Edge WAF behavior toward real Google crawler ASNs, live Resend/Upstash secrets, live Turnstile rendering under CSP, or live CMP revocation (`window.googlefc.showRevocationMessage`).
4. Passing repository checks does **not** guarantee Google AdSense approval.
