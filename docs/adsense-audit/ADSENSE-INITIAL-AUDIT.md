# PromptBill Online — Google AdSense Compliance Initial Audit (Batch 1: Phases A–B)

- **Website:** `https://promptbill.online/`
- **Repository:** `ZmLone/promptbill-online` *(Note: The master prompt referenced `ZmLone/tokenledger`; the actual connected repository is `ZmLone/promptbill-online`.)*
- **Audit Branch:** `audit/adsense-compliance` (created from clean `main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`)
- **Audit Date:** `2026-12-25`
- **Production Code Modified:** **None** (Batch 1 strictly read-only on `src/`, `worker/`, `public/`, `scripts/`, `next.config.ts`, `wrangler.jsonc`, `package.json`)
- **Initial Readiness Verdict:** **`NOT READY`**
- **Companion Deliverables:**
  - [ADSENSE-POLICY-MATRIX.md](ADSENSE-POLICY-MATRIX.md) — Phase A official Google policy requirements matrix
  - [ADSENSE-ROUTE-INVENTORY.json](ADSENSE-ROUTE-INVENTORY.json) — Phase B machine-readable inventory for all 1,366 exported HTML files, 53 page routes, 15+ API routes, similarity metrics, and anomalies
  - [ADSENSE-PROGRESS.md](ADSENSE-PROGRESS.md) — Persistent checkpoint and next-batch handoff

> **Important Note on Rejection Reason:** The exact Google AdSense rejection notice/reason inside the AdSense Policy Center requires an authenticated publisher session and is **NOT accessible** to this agent. This audit therefore does **not** assume a single rejection cause; it documents all confirmed violations, serious approval risks, and external account checks backed by direct evidence.

---

## 1. Baseline State & Ongoing Redesign Coordination

- **Git baseline:** Clean working tree on `main` @ `97ad91e` (`Merge pull request #46 from ZmLone/design/stage-8b-model-intelligence`). Zero uncommitted user changes, zero stashes.
- **Ongoing redesign:** Phase P12 UI/UX Redesign Stage 8B (`/models`, `/models/[slug]`, `/providers/[provider]`) was just merged into `main` at `97ad91e` (`823bfdb`). Notice that **live `https://promptbill.online/models/claude-fable-5-2` still appears to serve the pre-Stage 8B layout** (`SiteShell` with `Model facts` and `2.3 Score/$`), indicating live production deployment may lag `main` or be mid-rollout. **All future remediation batches must preserve Stage 6B/7A/7B/8A/8B design-system work.**
- **Local static build baseline (`npm run build:next` on `97ad91e`):**
  - `Generating static pages (1374/1374)` succeeded cleanly; **1,366** `.html` files in `out/` (excluding `_next/`).
  - `npm run audit:catalog`: **323** models (`210` active, `53` deprecated, `31` superseded, `22` retired, `4` legacy, `3` preview), `0` hard errors, **`441` warnings** (`438` missing verified source URLs: `204` benchmark, `234` speed; `3` ambiguous unitless `tpdLimit` entries).
  - `npm run audit:search`: **1,356** sitemap URLs checked, **`0` issues**.
  - Live `https://promptbill.online/sitemap.xml`: **1,356** `<loc>` entries.

---

## 2. Phase B — Complete Website Inventory

### 2.1 Source-Level Counts
| Artifact Type | Count | Details |
| --- | ---: | --- |
| App Router `page.tsx` files | **53** | Static, workspace, guide, tool, trust/legal, redirect, admin, and dynamic templates |
| `src/app/_api/` route handlers | **15** | Bundled into Cloudflare Worker via `worker/index.ts` |
| Worker API endpoints (`worker/index.ts`) | **19** | Includes `/api/admin/registry` + 3 `/api/alert-email*` routes + 15 `_api` handlers |
| Special App files (`route.ts`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `global-error.tsx`, `robots.ts`, `sitemap.ts`) | **23** | Includes `llms.txt`, `llms-full.txt`, `.well-known/security.txt` |
| Static assets in `public/` (excluding `public/data/`) | **13** | Includes `ads.txt`, `manifest.json`, `manifest.webmanifest`, `yandex_c258e7a184a6e3dc.html`, favicons/logos |
| Exported HTML files in `out/` | **1,366** | Every file scanned by `adsense-inventory.mjs` |
| Sitemap URLs (`out/sitemap.xml`) | **1,356** | Matches live `https://promptbill.online/sitemap.xml` (1,356) |

### 2.2 Exported HTML Route Inventory by Category
*(Word counts reflect extracted `<main>` text excluding `<header>`, `<nav>`, `<footer>`, `<script>`, `<style>`, `<svg>`.)*

| Category | Pages | In Sitemap | `noindex` | AdSense `<meta>` | Median Words | Min–Max Words | Shell / Template |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `homepage` | 1 | 1 | 0 | 1 | 1,308 | 1,308–1,308 | `unified-home` (`src/app/page.tsx`) |
| `model-detail` | 323 | 323 | 0 | 323 | 668 | 446–883 | `app-shell` (`models/[slug]/page.tsx`) |
| `cost-page` | 323 | 323 | 0 | 323 | **134** | **106–161** | `site-shell` (`cost/[slug]/page.tsx`) |
| `alternatives-detail` | 323 | 323 | 0 | 323 | 1,121 | 205–1,389 | `site-shell` (`alternatives/[slug]/page.tsx`) |
| `model-comparison` | 300 | 300 | 0 | 300 | 291 | 241–413 | `model-detail-shell` (`compare/[slug]/page.tsx`) |
| `provider-hub` | 28 | 28 | 0 | 28 | 656 | 466–4,019 | `app-shell` (`providers/[provider]/page.tsx`) |
| `provider-comparison` | 15 | 15 | 0 | 15 | 247 | 221–259 | `site-shell` (`compare/providers/[slug]/page.tsx`) |
| `calculator-tool` | 13 | 13 | 0 | 13 | 850 | 263–2,861 | `site-shell` (`tools/*/page.tsx`) |
| `trust-legal-commercial` | 7 | 7 | 0 | 7 | 288 | **86–790** | `site-shell` (`/about`, `/contact`, `/privacy-policy`, `/terms`, `/methodology`, `/advertise`, `/enquiry`) |
| `pricing-subpage` | 5 | 5 | 0 | 5 | 258 | 152–1,383 | `site-shell` (`pricing/*/page.tsx`) |
| `workspace` | 5 | **0** | **0** | **5** | **85** | **45–605** | `app-shell` / `site-shell` (`/dashboard`, `/watchlist`, `/workloads`, `/alerts`, `/updates`) |
| `best-category` | 4 | 4 | 0 | 4 | 473 | 471–499 | `site-shell` (`best/[category]/page.tsx`) |
| `guide-curated` | 4 | 4 | 0 | 4 | 2,161 | 1,467–2,238 | `site-shell` (4 best-of guides) |
| `tier-hub` | 3 | 3 | 0 | 3 | 738 | 330–1,251 | `site-shell` (`tiers/[tier]/page.tsx`) |
| `model-directory` | 1 | 1 | 0 | 1 | 1,616 | 1,616–1,616 | `app-shell` (`/models`) |
| `pricing-hub` | 1 | 1 | 0 | 1 | 153 | 153–153 | `app-shell` (`/pricing`) |
| `leaderboard` | 1 | 1 | 0 | 1 | 1,690 | 1,690–1,690 | `site-shell` (`/leaderboard`) |
| `compare-hub` | 1 | 1 | 0 | 1 | 272 | 272–272 | `site-shell` (`/compare`) |
| `alternatives-hub` | 1 | 1 | 0 | 1 | 797 | 797–797 | `site-shell` (`/alternatives`) |
| `tools-hub` | 1 | 1 | 0 | 1 | 352 | 352–352 | `site-shell` (`/tools`) |
| `playground` | 1 | 1 | 0 | 1 | 209 | 209–209 | `site-shell` (`/playground`) |
| `redirect` | 2 | 0 | **0** | **2** | 0 | 0–0 | `redirect-stub` (`/deals`, `/calculator`) |
| `error` | 1 | 0 | 1 | **1** | 19 | 19–19 | `site-shell` (`/404`) |
| `admin` | 1 | 0 | 1 | **1** | 2 | 2–2 | `admin-layout` (`/admin`) |
| `verification-file` | 1 | 0 | 0 | 0 | 2 | 2–2 | `public/yandex_c258e7a184a6e3dc.html` |
| **TOTAL** | **1,366** | **1,356** | **2** | **1,365** | — | — | **100% scanned** |

*(Note: In `ADSENSE-ROUTE-INVENTORY.json`, `/yandex_c258e7a184a6e3dc` is categorized as `other` rather than `verification-file` because of route regex matching without `.html`; 1,365/1,366 HTML files carry `<meta name="google-adsense-account">`.)*

### 2.3 Similarity & Duplication Baseline (Excluding Shared Chrome)
Sampled using 5-word shingle Jaccard similarity on extracted `<main>` text (`header`/`nav`/`footer`/`script`/`style`/`svg` removed):

| Template Cluster | Sample Size | Pairs | Median | P90 | Max | Most Similar Pair |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `cost-page` | 30 | 435 | 0.2950 | 0.3632 | **1.0000** | `/cost/command-r-08-2024` vs `/cost/command-r-plus-08-2024` |
| `alternatives-detail` | 30 | 435 | 0.1913 | 0.3080 | **0.8545** | `/alternatives/claude-mythos-5-1` vs `/alternatives/claude-mythos-5` |
| `model-detail` | 30 | 435 | 0.1563 | 0.2559 | **0.6971** | `/models/auto-code` vs `/models/auto` |
| `provider-hub` | 28 | 378 | 0.1806 | 0.3239 | **0.5667** | `/providers/arnict` vs `/providers/recursive` |
| `model-comparison` | 30 | 435 | 0.1352 | 0.3464 | **0.5629** | `/compare/claude-opus-5-5-vs-claude-opus-4-5` vs `...-4-7` |
| `provider-comparison` | 15 | 105 | 0.2755 | 0.3498 | 0.3690 | `/compare/providers/google-vs-z-ai` vs `openai-vs-z-ai` |

- **Compare sanity checks:** `300` compare pair pages → **`0` self-comparisons**, **`0` reversed duplicate pairs** (PASS).
- **Exact full-page `<main>` hash duplicates:** `0` (titles/descriptions/model names differ across pages even where visible shingles match 1.0000).

### 2.4 Coverage & Unverified / Untested Areas
- **Verified directly in this session:**
  - Full source tree & config review (`src/`, `worker/`, `public/`, `next.config.ts`, `wrangler.jsonc`, `package.json`).
  - Static export `out/` (1,366 HTML files scanned 100%).
  - Live HTTP checks via `curl` against `https://promptbill.online/` (headers, `ads.txt`, `http://ads.txt`, `robots.txt`, `sitemap.xml`, `Mediapartners-Google` & `AdsBot-Google` UAs, `/404`, `/deals`, `/calculator`, `/admin`, `/api/og/race`, `/api/votes`, `/api/health`, 15 core routes).
  - Live rendered content extraction via `google:browse` across 12 key live pages (`/`, `/models`, `/pricing`, `/compare`, `/leaderboard`, `/playground`, `/tools`, `/about`, `/contact`, `/methodology`, `/advertise`, `/models/claude-fable-5-2`).
  - Local headless Chromium inspection (`playwright` against `127.0.0.1` serving `out/`) across **43 unique templates × 2 viewports (`1440×900`, `390×844`) = 86 checks**:
    - **`0` horizontal overflows** across all 86 checks.
    - **`0` page errors** and **`0` failed non-API requests**.
    - Expected static-preview console errors (`1` each on Worker-API-dependent routes: `/models/claude-fable-5-2`, `/models/mistral-nemo`, `/models/text-embedding-3-small`, `/leaderboard`, `/alerts`, `/admin` — Worker endpoints `/api/votes`, `/api/alert-email`, `/api/admin/*` are absent from static-only server).
    - Confirmed HTTP 200 client-side redirect behavior on `/deals → /advertise` and `/calculator → /` (not HTTP 301/308).
    - Lowest rendered body word counts (incl. nav/footer): `/admin` (`6` words, `0` H1s) and `/404` (`98` words).
- **Untested / Unverified / Blocked:**
  - **AdSense Account Policy Center** (authenticated Google UI — exact rejection reason, duplicate-account status, age/identity/tax verification, `ads.txt` dashboard status, Privacy & Messaging CMP configuration).
  - **Live Cloudflare WAF / Bot Fight rules** against real Google crawler IP/ASNs (`curl` UA spoofing returned 200, which does not prove real ASN bypass).
  - **Live `contact@`, `privacy@`, `support@`, `advertise@` email inbox deliverability & Resend runtime secrets** (`RESEND_API_KEY`, `CONTACT_WEBHOOK_URL`).
  - **Live `/privacy-policy`, `/terms`, `/enquiry`, `/dashboard` via `google:browse`** (tool declined those URLs; HTTP 200 confirmed via `curl` and source audited in repo).
  - **Full legal text of `google.com/about/company/user-consent-policy/` and `developers.google.com/search/docs/essentials/spam-policies`** (direct browse unavailable; verified via official AdSense Help Center equivalents and search snippets).
  - **Deep Phase C full-corpus (all-pairs) similarity clustering** — Batch 1 sampled 30 pages per large cluster; full 323×323 / 300×300 clustering belongs in Batch 2.

---

## 3. Initial Findings by Severity

### Confirmed Mandatory Policy Violations & Critical Blockers (`P0`)

| ID | Finding | Policy ID | Affected Files / Routes | Evidence | Root Cause | Proposed Fix | Risk / Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **ADS-P0-01** | **Privacy Policy materially omits actual cookies, storage, fingerprints & third-party processors** | `POL-13` | `src/app/privacy-policy/page.tsx`; `src/app/_api/votes/route.ts`; `src/lib/votesServer.ts`; `src/app/_api/contact/route.ts`; `src/app/_api/playground/route.ts`; `src/components/LLMPlayground.tsx`; `src/design-system/*` | Live `GET /api/votes` sets `promptbill_voter` 1-year cookie (`Max-Age=31536000; HttpOnly; SameSite=lax`, **no `Secure` flag**). `votesServer.ts:158-161` hashes `secret:ip:visitor:ua`. Undisclosed `localStorage` keys (`promptbill-workspace-v2`, `promptbill-watchlist-v1`, `promptbill-workloads-v1`, `promptbill-alerts-v1`, `promptbill-theme-v1`, `promptbill-shell-prefs-v1`, `promptbill_site_updates_dismissed_v1`, `promptbill-updates-visit-v1`, `promptbill-recent-comparisons-v1`, `promptbill-playground-sessions-v1`, `promptbill-community-votes-v1`, `promptbill-saved-comparisons-v1`, `promptbill_compare_slugs`), `sessionStorage` BYOK key, Cloudflare Turnstile, Upstash Redis, Gemini/OpenRouter inference calls, Resend (`_api/contact/route.ts:328`), optional `CONTACT_WEBHOOK_URL` (`_api/contact/route.ts:241`), and missing "web beacons" / "IP addresses" ad-serving phrasing. | Feature additions outpaced Privacy Policy updates. | Rewrite Privacy Policy sections accurately to list every real cookie, storage key, processor, IP/fingerprint use, retention window, and ad-serving web beacon/IP disclosure. Also add `Secure` flag to `promptbill_voter`. | Low regression risk; verify via source diff + live header/cookie test. |
| **ADS-P0-02** | **No Google-certified TCF CMP & unconditional GA4 loading contradicting Privacy Policy** | `POL-14` | `src/components/DeferredGtag.tsx`; `src/app/layout.tsx`; `src/app/privacy-policy/page.tsx` | Privacy Policy claims EEA/UK/CH users rely on **consent** for analytics/advertising cookies, yet `DeferredGtag.tsx:8-56` unconditionally injects `gtag/js?id=G-6RGR9C2389` after idle/interaction with **zero** Consent Mode v2 defaults and **no** certified CMP integration in repo. | GA4 added without Consent Mode / CMP gating. | Implement Google Consent Mode v2 default-denied gating for analytics/ad storage and coordinate with owner enabling **Google Privacy & Messaging CMP (TCF ID 300)** in AdSense dashboard. Never build a fake custom banner claiming Google certification. | Verify zero cookies/GA4 hits before consent in EEA mode; requires owner dashboard activation. |
| **ADS-P0-03** | **Global AdSense `<meta>` tag on non-content/error/admin/redirect/empty routes & dead `src/lib/ads.ts`** | `POL-09`, `POL-07`, `POL-11` | `src/app/layout.tsx:82-84`; `src/lib/ads.ts`; `src/components/SiteShell.tsx:100`; `/admin`, `/404`, `/deals`, `/calculator`, `/dashboard`, `/watchlist`, `/workloads`, `/alerts`, `/updates`, `/privacy-policy`, `/terms`, `/contact`, `/about`, `/advertise`, `/enquiry` | `<meta name="google-adsense-account" content="ca-pub-5043922092324792">` is emitted on **1,365/1,366** exported HTML files (including `/admin`, `/404`, `/deals`, `/calculator`, empty workspace screens, and `/privacy-policy`). `isAdSenseAllowedPath()` in `src/lib/ads.ts` has **zero callers** across the codebase! `SiteShell.tsx:100` sets `data-ads-suppressed="true"` **only** on `/privacy-policy`. | Verification meta tag placed in root layout without route-level ad-serving guardrails. | Wire `src/lib/ads.ts` to expand blocked prefixes (`/admin`, `/404`, `/deals`, `/calculator`, `/dashboard`, `/watchlist`, `/workloads`, `/alerts`, `/updates`, `/advertise`, `/enquiry`, `/playground` if excluded, legal/trust pages) and emit `data-ads-suppressed="true"` consistently; scope any future ad code strictly through `isAdSenseAllowedPath()`. *(Note: Keep `<meta>` or `ads.txt` verifiable on root/content pages as required by AdSense site verification.)* | Low risk if no live ad script is enabled yet; verify `out/` attributes across all 1,366 pages. |
| **ADS-P0-04** | **Contact API logs full unredacted PII and silently returns `ok: true` when unconfigured** | `POL-13`, `POL-19`, Security | `src/app/_api/contact/route.ts:241-364` | Line 355 logs `JSON.stringify(record)` (name, email, company, message, UA, pageUrl) unconditionally; lines 357-364 return `{ ok: true, id, deliveredTo: [] }` even if `RESEND_API_KEY` & `CONTACT_WEBHOOK_URL` are unset/failed, misleading visitors that their message was delivered. | Legacy Vercel logging pattern left in Worker handler. | Remove PII from `console.info` logs (log only `submissionId`, `formType`, delivery status); return honest error status (`503`) if zero delivery channels succeeded. | Verify via unit test with mocked env vars. |

---

### Serious Approval & Content Quality Risks (`P1`)

| ID | Finding | Policy ID | Affected Routes / Files | Evidence | Root Cause | Proposed Fix |
| --- | --- | --- | --- | --- | --- | --- |
| **ADS-P1-01** | **323 ultra-thin programmatic `/cost/[slug]` pages (incl. 100% identical pairs)** | `POL-01`, `POL-09`, `POL-10`, `SRCH-01` | `src/app/cost/[slug]/page.tsx` (323 sitemap URLs) | Median **`134` main words** (`min 106`, `max 161`). Pairwise 5-shingle Jaccard max **`1.0000`** (`/cost/command-r-08-2024` vs `/cost/command-r-plus-08-2024` render identical visible content because both have `$2.50 / $10.00` rates). Includes 110 non-active models (`deprecated`/`retired`/`superseded`/`legacy`). | Programmatic page multiplication duplicating data already on `/models/[slug]`. | Phase C/D decision: either enrich meaningfully with workload scenarios, cache/batch savings math, long-context rules & alternative cost comparisons calculated from `pricingEngine.ts`, **or** consolidate/redirect redundant pages to `/models/[slug]#pricing` with owner approval. |
| **ADS-P1-02** | **High programmatic scale (1,356 indexed URLs) with repetitive template clusters & 110 non-active models** | `POL-01`, `POL-10`, `SRCH-01`, `SRCH-03` | `models/[slug]` (323), `alternatives/[slug]` (323), `compare/[slug]` (300) | `alternatives-detail` max Jaccard **`0.8545`** (`claude-mythos-5-1` vs `claude-mythos-5`); `model-detail` max **`0.6971`** (`auto-code` vs `auto`); `model-comparison` max **`0.5629`**; `audit:catalog` reports **`204` benchmark & `234` speed** fields missing source URLs (`0` speed URLs verified). | Programmatic catalog expansion without unique editorial differentiation per model/pair. | Phase C/D/E: add distinct data-driven analysis (workload cost diffs, input vs output sensitivity, capability/limitation context, benchmark comparability caveats) and verify non-active model value. |
| **ADS-P1-03** | **5 local-first workspace pages are indexable empty-state shells** | `POL-09` | `/dashboard`, `/watchlist`, `/workloads`, `/alerts`, `/updates` | All 5 have `robots: index, follow` (not in sitemap, but linked internally), `adsMeta: true`, and thin static content when `localStorage` is empty (`/alerts` **45 words**, `/watchlist` **70**, `/updates` **85**, `/dashboard` **116**). | Default `layout.tsx` robots metadata inherited by utility workspace pages. | Set `robots: { index: false, follow: true }` on personal local-storage-only screens (`/alerts`, `/watchlist`, `/workloads`, `/dashboard` — keep `/updates` if enriched as public changelog) AND exclude them from ads (`src/lib/ads.ts`). |
| **ADS-P1-04** | **`/deals` and `/calculator` return HTTP 200 HTML error/redirect stubs; `llms.txt` links to `/calculator`** | `POL-09`, `POL-20`, `SRCH-02` | `src/app/deals/page.tsx`, `src/app/calculator/page.tsx`, `src/app/llms.txt/route.ts:22` | Live `curl` shows **HTTP/2 200** with `<html id="__next_error__">` (not HTTP 301/308!), because Next `output: 'export'` converts `permanentRedirect()` into an error/meta-refresh shell. `llms.txt` line 22 links directly to `/calculator`. | Static export incompatibility with `next/navigation` `permanentRedirect()`. | Add real **HTTP 301** redirects in `worker/index.ts` (or Cloudflare Bulk Redirects) for `/deals → /advertise` and `/calculator → /#estimator`, and update `llms.txt` to point to `/tools` or `/`. |
| **ADS-P1-05** | **Factual/numeric contradictions across `/methodology`, `/pricing`, `/leaderboard`, and `/models/[slug]`** | `POL-19`, `SRCH-03` | `src/lib/freshness.ts:34-49`; `src/app/methodology/page.tsx:70`; `src/lib/ranking.ts:3-19`; `src/components/models/ModelChartsSuite.tsx:100`; `src/app/models/[slug]/page.tsx:379` | (1) Live `/methodology` claims **`323 verified / 0 estimated`** (because `pricingProvenance.status === 'Verified'` even though **271/323 are secondary/router sources**), while `/pricing` labels rows `Estimated (Unverified)` and `/leaderboard` shows `114 of 188 active verified`. (2) `Score/$` shows **three different numbers** for Claude Fable 5.2: **`2.3`** (live `/models` prose: `score/outputPrice`), **`5.8`** (`ModelChartsSuite.tsx:100`: `score/blended3to1`), and **`1.9`** (`ranking.ts` `workloadValue` 3.5K/0.5K call). (3) `methodology/page.tsx:70` documents `Score / Output Price ($ per 1M)`, contradicting `ranking.ts` and `ModelChartsSuite.tsx`! | Multiple independently written formulas and provenance definitions across redesign waves. | Unify or explicitly label every `Score/$` formula (matching `methodology/page.tsx`) and distinguish **primary official (52)** vs **secondary/router (271)** pricing provenance on `/methodology` and model badges. |
| **ADS-P1-06** | **Live homepage shows broken-state error messages for Votes & Turnstile on initial capture** | `POL-20`, `POL-08` | `src/components/LLMPlayground.tsx:867-885`; `src/components/HomeCommunityPlayground.tsx` | Live `google:browse` of `https://promptbill.online/` rendered **"Unable to load votes. Refresh"** AND **"Verification failed. Check your connection and retry. Retry verification"** right on the homepage! | Client widgets surface aggressive failure strings when API/Turnstile fails in non-interactive or slow environments. | Use calm neutral loading/unavailable copy ("Community votes load interactively" / lazy-init Turnstile on user interaction) rather than prominent error banners on first paint. |
| **ADS-P1-07** | **Operator identity & publisher transparency gaps + generic `dev.to` in `Organization.sameAs`** | `POL-18`, `SRCH-03`, `QUAL-01` | `src/app/layout.tsx:126-129`; `src/app/about/page.tsx`; `src/app/methodology/page.tsx` | `layout.tsx:128` lists `'https://dev.to'` (bare homepage, not a PromptBill profile) as `Organization.sameAs`. `/about` (181 words) lacks real operator/publisher background, editorial/automation disclosure, non-affiliation statement regarding AI model trademarks, and Advertising/Sponsorship disclosure. | Minimal placeholder trust copy. | Remove generic `https://dev.to`; add truthful automation/data-sync disclosure, trademark non-affiliation notice, and Advertising Disclosure. Request real owner identity/bio details (never fabricate staff/addresses). |
| **ADS-P1-08** | **3 broken internal links to `/providers/router-meta` (404)** | `POL-20`, `SRCH-02` | `/alternatives/auto`, `/alternatives/free`, `/alternatives/pareto-code` | Full-site link scan confirmed all 3 pages link to `/providers/router-meta`, which does **not** exist in `out/providers/`. | Router/meta-listing provider slug generated into link without matching provider hub page. | Guard link rendering in `AlternativesDetailClient`/server template (link only when provider hub exists in `getUniqueProviders`). |
| **ADS-P1-09** | **278 zero-inbound orphan pages (269/300 comparisons, 6/15 provider matchups, `/enquiry`)** | `POL-20`, `SRCH-02` | `/compare/[slug]` (269), `/compare/providers/[slug]` (6), `/enquiry` (1) | Static HTML link graph shows `/compare` initially renders only 9 of 300 comparison links; `/enquiry` is unlinked from nav/footer (overlapping `/advertise`!). | Client-side pagination hides crawlable links; `/enquiry` duplicated by `/advertise`. | Render crawlable pagination/hub index links for comparisons & provider matchups; consolidate `/enquiry` into `/advertise` (redirect or cross-link cleanly). |
| **ADS-P1-10** | **`/enquiry` overlaps `/advertise`; both carry `adsMeta: true` and promote paid placements** | `POL-11` | `src/app/advertise/page.tsx`; `src/app/enquiry/page.tsx` | Both render `EnquiryForm` selling sponsorships; `/enquiry` has only **102 words**. | Legacy standalone enquiry route kept alongside richer `/advertise`. | Exclude both from AdSense (`src/lib/ads.ts`); consider redirecting `/enquiry → /advertise#advertise-enquiry-form` (with owner approval). |

---

### Technical, Privacy, Security & Usability Improvements (`P2`)

| ID | Finding | Policy ID | Affected Files / Routes | Evidence | Fix Summary |
| --- | --- | --- | --- | --- | --- |
| **ADS-P2-01** | **Zero live HTTP security headers & dead `cspHeader` in `next.config.ts`** | `POL-23` | `next.config.ts:3-15`; `wrangler.jsonc`; `worker/index.ts` | Live `curl -I https://promptbill.online/` returns **none** of `CSP`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`. `cspHeader` contains stale Vercel domains (`va.vercel-scripts.com`, `va.vercel-insights.com`, `vitals.vercel-insights.com`) and is never exported. | Add `public/_headers` (Cloudflare Assets) or Worker response header middleware with clean CSP (no stale Vercel origins), `HSTS`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`. |
| **ADS-P2-02** | **`promptbill_voter` cookie missing `Secure` flag & weak fallback secret** | `POL-13`, Security | `src/app/_api/votes/route.ts:18-23`; `src/lib/votesServer.ts:157` | Live `Set-Cookie` lacks `Secure`; `votesServer.ts:157` falls back to `'promptbill-community'` if `PROMPTBILL_VOTE_SECRET` unset; line 14 leaks example Upstash hostname in source comment. | Add `secure: true` on HTTPS requests; clean comment; verify `PROMPTBILL_VOTE_SECRET` set in Cloudflare Worker settings. |
| **ADS-P2-03** | **OG image `/api/og/race` serves 512×512 icon while metadata advertises 1200×630 on 1,361 pages** | `POL-19`, `SRCH-02` | `worker/index.ts:57-60`; `src/app/layout.tsx:32`; `cost/[slug]`; `compare/[slug]`; `tiers/[tier]` | Live `curl` + `file` confirms **512×512 RGBA PNG** returned for `1200×630` `og:image`. | Generate a real static `1200×630` OG image or update `width`/`height` metadata accurately. |
| **ADS-P2-04** | **Stray `Google-Display-Ads-Bot` rule in `robots.ts` referencing non-existent `/news`** | `POL-21` | `src/app/robots.ts:42-46` | Live `robots.txt` disallows `/news` & `/news/` (doesn't exist) while omitting `/admin` & `/api/` for that UA. | Remove `/news` rule and align `Google-Display-Ads-Bot` with `Mediapartners-Google`/`AdsBot-Google`. |
| **ADS-P2-05** | **`www.promptbill.online` unreachable & `http://` serves 200 without HTTPS redirect** | `SRCH-02`, `POL-04` | DNS / Cloudflare zone settings | `curl -I https://www.promptbill.online/` returned empty response; `http://promptbill.online/` and `http://promptbill.online/ads.txt` return HTTP 200 directly instead of 301 to HTTPS. | Owner action in Cloudflare Dashboard: add `www` CNAME/redirect rule to `https://promptbill.online` and enable Always Use HTTPS (verify `ads.txt` stays reachable). |
| **ADS-P2-06** | **Inconsistent support/contact email addresses across UI vs API** | `QUAL-02` | `src/app/_api/contact/route.ts:141,276,278,282`; `contact/page.tsx`; `privacy-policy/page.tsx` | UI uses `contact@promptbill.online` & `privacy@promptbill.online`; API uses `support@`, `advertise@`, and `noreply@promptbill.online`. | Standardize aliases & verify inbox delivery with owner. |
| **ADS-P2-07** | **Duplicate manifests (`manifest.json` references missing `/apple-touch-icon.svg`)** | `SRCH-02` | `public/manifest.json:21` vs `public/manifest.webmanifest` | `layout.tsx` links `/manifest.webmanifest`, while legacy `public/manifest.json` stays exposed and references non-existent `/apple-touch-icon.svg`. | Remove or align `public/manifest.json`. |
| **ADS-P2-08** | **Accessibility: `EnquiryForm` relies on `sr-only` labels; Contact/Enquiry lack inline privacy link** | `POL-13`, A11y | `src/components/EnquiryForm.tsx:146-200`; `src/components/ContactForm.tsx` | Placeholders vanish on typing; no privacy notice near data-collection submit button. | Add visible labels and a concise link to `/privacy-policy` below submit buttons. |
| **ADS-P2-09** | **No explicit "No Ads" protection inside `global-error.tsx` & `SiteShell` ignores `src/lib/ads.ts`** | `POL-09` | `src/app/global-error.tsx`; `src/components/SiteShell.tsx:100` | Only `/privacy-policy` sets `data-ads-suppressed="true"`. | Centralize route suppression via `isAdSenseAllowedPath()`. |
| **ADS-P2-10** | **`SiteUpdatesBanner` reserves `196px` offset at 320px** | `POL-08`, UX | `src/app/layout.tsx:165-171` | Large top reservation on narrow screens before dismissal could push main content down if ads also appeared. | Re-measure at `320px`/`390px` in Phase L and minimize vertical chrome. |
| **ADS-P2-11** | **US State Privacy Laws & LGPD gaps in Privacy Policy** | `POL-15` | `src/app/privacy-policy/page.tsx` | Covers CCPA/CPRA only; omits broader US state laws (2025–2027) and Brazil LGPD. | Update disclosures + owner configures Privacy & Messaging US States message. |

---

### Optional Enhancements & Demand Notes (`P3`)

| ID | Finding | Policy ID | Notes |
| --- | --- | --- | --- |
| **ADS-P3-01** | **8 catalog models contain `"uncensored"` / `"abliterated"` in names/slugs** | `RES-01` (`PUBLISHER_RESTRICTION`) | **Not a policy violation.** Examples visible on live `/` and `/pricing`: `Inkling 2 Mini Uncensored TEE`, `Amazon Ergo Abliterated (morph)`, plus 2 `uncensored-roleplay` NanoGPT entries. Keep descriptions factual and neutral; document as potential brand-safety demand limitation only. |
| **ADS-P3-02** | **3 ambiguous unitless `tpdLimit` entries (`14400`)** | `POL-19` | `gemma-4-26b-a4b-it`, `gemma-3-27b-it`, `nano-gpt-tee-gemma4-31b-heretic` flagged by `audit:catalog` — verify units (requests/day vs tokens/day) in catalog data. |
| **ADS-P3-03** | **Editorial/Corrections Policy & Data Sources anchor links** | `QUAL-01`, `QUAL-02` | Expand `/methodology` or link clearly to Corrections & Advertising Disclosure from footer. |
| **ADS-P3-04** | **`HEAD /api/votes` returns HTTP 405** | Technical | Minor — `worker/index.ts:64` only routes `GET`/`POST`. |

---

## 4. Owner Actions & External Blockers (Summary)

1. **AdSense Policy Center rejection reason:** Share the exact rejection message/screenshot from Google AdSense (e.g., "Low value content", "Site behavior: Navigation", "Under construction", etc.).
2. **Account eligibility & identity:** Confirm 18+ applicant eligibility, single AdSense account (no duplicate), payee/tax details, and OFAC sanctions compliance (`POL-02`, `POL-24`).
3. **Publisher identity disclosure:** Confirm truthful operator name/individual-or-organization wording you approve publishing on `/about`, `/privacy-policy`, and `/terms` (no fabrication).
4. **Google-certified CMP activation:** Enable Google's European regulations message (TCF CMP ID 300) and US states message inside AdSense → *Privacy & messaging* (`POL-14`, `POL-15`).
5. **Domain & HTTPS settings (Cloudflare):** Configure `www.promptbill.online` redirect → `https://promptbill.online`, enable *Always Use HTTPS*, and verify WAF/Bot Fight rules allow real Google crawler ASNs (`Mediapartners-Google`, `AdsBot-Google`, `Google-Display-Ads-Bot`).
6. **Email deliverability:** Confirm `contact@`, `privacy@`, `support@`, `advertise@` mailboxes/aliases actually deliver to your inbox and confirm `RESEND_API_KEY` / `PROMPTBILL_VOTE_SECRET` status in Cloudflare Worker settings.
7. **Traffic sources:** Confirm in GA4/Search Console there is no paid-to-click, autosurf, or bot traffic inflating visits (`POL-05`).
8. **Scope approval for Batch 2+:** Confirm whether thin `/cost/[slug]` pages should be **enriched** (keeping all 323 URLs) or **consolidated/redirected** into `/models/[slug]`, and confirm whether `/enquiry` should redirect to `/advertise`.
