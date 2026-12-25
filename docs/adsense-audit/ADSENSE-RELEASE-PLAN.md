# PromptBill Online — Release Plan (NOT Executed)

- **Repository:** `ZmLone/promptbill-online`
- **Source Branch:** `audit/adsense-compliance` (based on `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`; `0` commits ahead on `main` — zero merge conflicts)
- **Target Branch:** `main`
- **Date:** `2026-12-25`
- **Execution Status:** **PLAN ONLY** — no PR opened, no merge, no deployment, no live ads enabled, no AdSense review submitted.

---

## 1. Proposed Pull Request Title & Description

**Title:** `feat(compliance): Google AdSense policy audit, privacy/consent gating, trust pages, 301 redirects & security headers`

**Description Summary:**
> Completes the 6-batch AdSense policy audit and remediation on `audit/adsense-compliance` (`97ad91e..HEAD`, zero divergence from `main`):
> - **Data & Content Integrity (Batch 2):** Reclassified `204` uncited benchmark & `234` uncited speed records `Verified → Estimated` (zero fabricated citations); unified canonical `Score/$` via `workloadValue`; separated `52` primary vs `271` secondary pricing citations; enriched all `323` `/cost/[slug]`, `300` `/compare/[slug]`, `15` provider matchups, `28` provider hubs, and `13` calculators; fixed all `3` broken `/providers/router-meta` 404 links and eliminated unintended orphan pages (`278 → 1` Yandex verification file).
> - **Publisher Trust, Privacy, Consent & Content Compliance (Batch 3):** Hardened `promptbill_voter` cookie (`Secure` on HTTPS, `90d`, `POST`-only); remediated `/api/contact` PII logging and fake `ok: true` responses (honest `503`/`502`/`200 partial`/`200 delivered`, CRLF sanitization, honeypot, rate limiting); implemented Consent Mode v2 default-denied gating + accessible `ConsentManager` (`ad_*` signals permanently `'denied'` until certified CMP); updated `/privacy-policy`, `/about`, `/methodology`, `/terms`, `/contact`, `/advertise`; cleaned `Organization.sameAs`; audited all `10` keyword-flagged catalog entries (`0` prohibited; cleaned `gpt-5-6-cyber.notes`); added amber superseded banner on `nano-gpt-arnict-sillying-beta` and `/playground` acceptable-use notice.
> - **Ad Architecture, Technical SEO & Security (Batch 4):** Upgraded `src/lib/ads.ts` (`LIVE_ADS_ENABLED = false`, `19` blocked prefixes, UI state guards, strict analytics ≠ ad consent isolation); replaced `/deals`, `/calculator`, `/enquiry` HTTP-200 stubs with real Worker HTTP `301` redirects; set `noindex, follow` on 4 private workspace pages and indexed `/updates` with `WebPage` JSON-LD; added branded `1200×630` `public/og-card.png` for `/api/og/race`; enforced CSP (no Vercel/`unsafe-eval`), base security headers, and HTTPS HSTS via `worker/securityHeaders.ts` & `public/_headers`; removed obsolete `/news` rule from `src/app/robots.ts`; improved calm vote/Turnstile status states, withdraw→re-accept without reload, blocked `localStorage` fallback, Upstash Redis distributed contact RL, and `EnquiryForm` visible labels & validation.
> - **Final Hardening & Independent Audit (Batches 5–6):** Removed unnecessary `ipHash` from `contact_rate_limited` logs; expanded redirect/lookalike/`ads.txt` tests; verified full regression suite, `wrangler deploy --dry-run` (`289.68 KiB` gzipped), local `wrangler dev`, and Playwright `50/50` 5-viewport checks.
> - **Live ads remain OFF (`LIVE_ADS_ENABLED = false`).** No D1 migrations, no Cron Triggers, no paid services, no disabled alert features enabled.

---

## 2. Batch Summary (`97ad91e..HEAD`)

| Batch | Commits | Focus |
| --- | --- | --- |
| **Batch 1** | `8f1aee8` | Official policy research, matrix & full route baseline inventory (Phases A–B). |
| **Batch 2** | `8f907e6`, `ee35ee9`, `d5e4463`, `2513282`, `a16aa23` | Provenance honesty, canonical `Score/$`, `/cost` & `/compare` & 13-tool enrichments, broken/orphan link fixes (Phases C–F). |
| **Batch 3** | `64e5cc0`, `729670c`, `78ebe69`, `7c7b0b8` | Cookie hardening, Contact API remediation, Consent Mode v2 gating, trust/legal pages, content/IP audit (Phases G–I). |
| **Batch 4** | `fbd4f7d`, `48ed0c3`, `5cad5ee`, `7063c87` | `src/lib/ads.ts` architecture, Worker `301` redirects, workspace `noindex`, `1200×630` OG card, CSP/headers, `robots.ts`, UX/a11y & Batch 3 follow-up (Phases J–M). |
| **Batch 5** | `91164b5`, `e00620b` | `ipHash` log removal, redirect edge-case tests, semantic `models.json` diff, performance & readiness synthesis (Phases N–P). |
| **Batch 6** | *(final commit)* | Skeptical independent audit, full `1,363`-HTML scan, `wrangler deploy --dry-run`, release plan, post-deploy checklist, 5-verdict report. |

---

## 3. Complete Changed-File Summary (`119` files vs `97ad91e`, excluding Batch 6 docs)

- **Worker & Cloudflare Config (`6`):** `wrangler.jsonc`, `worker/index.ts`, `worker/redirects.ts` *(new)*, `worker/securityHeaders.ts` *(new)*, `worker/__tests__/workerCompliance.test.ts` *(new)*, `public/_headers` *(new)*.
- **Public Assets (`1`):** `public/og-card.png` *(new, `1200×630`, `52,938` B)*.
- **Next.js Config & API Routes (`4`):** `next.config.ts`, `src/app/_api/contact/route.ts`, `src/app/_api/votes/route.ts`, `src/app/llms.txt/route.ts` + `src/app/llms-full.txt/route.ts`.
- **Deleted Stub Routes (`3`):** `src/app/deals/page.tsx`, `src/app/calculator/page.tsx`, `src/app/enquiry/page.tsx`.
- **Trust, Legal, SEO, Workspace & Template Pages (`30+`):** `layout.tsx`, `page.tsx`, `robots.ts`, `sitemap.ts`, `about`, `advertise`, `contact`, `methodology`, `privacy-policy`, `terms`, `playground`, `pricing`, `leaderboard`, `compare`, `compare/Reports.tsx`, `compare/[slug]`, `compare/providers/[slug]`, `alternatives/[slug]`, `cost/[slug]`, `models/[slug]`, `providers/[provider]`, `dashboard`, `watchlist`, `alerts`, `workloads`, `updates`, and all `13` `src/app/tools/*/page.tsx`.
- **Components (`24`):** `ConsentManager.tsx` *(new)*, `ConsentPreferencesButton.tsx` *(new)*, `CalculatorGuideSection.tsx` *(new)*, `DeferredGtag.tsx`, `ContactForm.tsx`, `EnquiryForm.tsx`, `HomeCommunityPlayground.tsx`, `LLMPlayground.tsx`, `SiteShell.tsx`, `UnifiedHomeShell.tsx`, `MethodologySection.tsx`, `ModelChartsSuite.tsx`, `AlternativesDetailClient.tsx`, and `12` tool `*Client.tsx` files.
- **Libraries & Data (`10`):** `ads.ts`, `consent.ts` *(new)*, `contactDelivery.ts` *(new)*, `voterCookie.ts` *(new)*, `votesServer.ts`, `evidenceProvenance.ts`, `freshness.ts`, `leaderboardData.ts`, `modelCostAnalysis.ts` *(new)*, `calculatorGuides.ts` *(new)*, `calculatorGuidesServer.ts` *(new)*, `seoSchemas.ts`, `src/data/models.json`.
- **Design System & Tests (`9`):** `appNavigation.ts`, `designSystem.test.ts`, `ads.test.ts` *(new)*, `calculatorGuides.test.ts` *(new)*, `consent.test.ts` *(new)*, `contactDelivery.test.ts` *(new)*, `metricConsistency.test.ts` *(new)*, `modelCostAnalysis.test.ts` *(new)*, `voterCookie.test.ts` *(new)*.
- **Shared Memory & Audit Docs:** `docs/PROGRESS.md` + `docs/adsense-audit/*`.

---

## 4. Database, Worker Config & Environment Variable Impact

- **Database (D1 / Turso):** **ZERO** schema changes, migrations, or new bindings.
- **Disabled Features:** `worker/alertEmail.ts` and `worker/alertWebhook.ts` remain **disabled** (no enable flags, no D1 bindings, no Cron Triggers in `wrangler.jsonc`).
- **Paid Services:** **NONE** introduced.
- **Worker Config (`wrangler.jsonc`):** `assets.run_worker_first` updated to `["/api/*", "/deals", "/deals/", "/calculator", "/calculator/", "/enquiry", "/enquiry/"]`. Bundle dry-run: `2,732.94 KiB` raw / **`289.68 KiB` gzipped** (`3,327` static asset files).
- **Environment Variables / Secrets (Review Before Deploy — Do NOT Print/Paste):**
  - Required for real `/api/contact` email delivery: `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_NOTIFY_EMAIL`, `ADVERTISE_NOTIFY_EMAIL` (optional: `CONTACT_WEBHOOK_URL`).
  - Recommended for persistent vote deduplication: `PROMPTBILL_VOTE_SECRET` (prevents fallback to `'promptbill-community'`).
  - Recommended for cross-instance contact rate limiting & votes/playground limits: `KV_REST_API_URL`, `KV_REST_API_TOKEN` (contact RL falls back safely to in-memory per isolate if unset).
  - Existing Playground bot check: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`.

---

## 5. Cloudflare Deployment Risk Assessment

> **Important:** Local `wrangler dev` behavior does **not** guarantee identical Cloudflare Edge behavior (WAF, Bot Fight Mode, DNS, SSL/TLS, Redirect Rules, and live Upstash/Resend/Turnstile connectivity only run in production).

- **Potential breakages to check immediately after deploy:**
  1. **Enforced CSP (`public/_headers` + `worker/securityHeaders.ts`):** Could block unexpected third-party scripts if Cloudflare injects Zaraz/Rocket Loader/Web Analytics or if Turnstile loads from an alternate subdomain. Test live `/playground` & opted-in GA4 right after deploy.
  2. **Legacy `/api/contact` callers:** Any caller expecting fake `ok: true` when `RESEND_API_KEY` is missing will now receive honest HTTP `503 unconfigured`.
  3. **Uppercase legacy URLs (`/DEALS/`, `/Calculator/`):** Case-sensitive `run_worker_first` routes lowercase paths only; add an optional Cloudflare Redirect Rule if edge normalization is wanted.

---

## 6. Recommended Merge Strategy, Post-Deploy Smoke Tests & Rollback

- **Merge strategy:** After owner reviews PR from `audit/adsense-compliance` → `main` and confirms mandatory pre-deploy checklist items, merge via **standard merge commit** (preserving logical batch history) or **squash merge** per repo preference. Never force-push or bypass branch protections.
- **Post-deploy smoke tests:** Execute [ADSENSE-POSTDEPLOYMENT-CHECKLIST.md](ADSENSE-POSTDEPLOYMENT-CHECKLIST.md).
- **Rollback strategy:**
  1. **Instant edge rollback:** Cloudflare Dashboard → *Workers & Pages → `promptbill-online` → Deployments* → promote prior deployment (`97ad91e`).
  2. **Git rollback:** `git revert -m 1 <merge-commit>` on `main`, push, and trigger normal deploy. Zero DB rollback required.
