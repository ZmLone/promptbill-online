# December 2026 Search Visibility Collapse — Internal Investigation Report

> **INTERNAL ONLY.** Stored under `docs/search-visibility-audit/`, strictly outside `public/` and `out/`. Do not expose findings, optimization terminology, or internal audit prose on the public website.

**Date:** December 26, 2026
**Branch:** `fix/december-search-visibility-recovery` (from `origin/main` @ `37b29e6`, which includes merged PR #48 `84e6c71` and PR #49 `37b29e6`)
**Target:** `https://promptbill.online/`

---

## 1. Verified Search Console Baseline (as of Dec 26, 2026)

| Metric | Value | Interpretation |
| --- | ---: | --- |
| 28-day impressions / clicks / avg pos | `1,980` / `3` / `38` | Broad low-ranking tail visibility prior to Dec 11–12 |
| 7-day impressions / clicks / avg pos | `42` / `0` / `7` | **-97.9% vs. 28-day weekly avg (~495/wk)** while avg position **improved from 38 → 7** |
| Collapse window | **Dec 11–12, 2026** | Sharp step-down across long-tail URLs |
| Indexed / Non-indexed URLs | `~1,100` / `687` | `621` discovered not indexed, `27` crawled not indexed, `23` HTTP 404, `10` alternate canonical, `3` intentional `noindex`, `3` redirected |
| Crawl requests (total) | `13,400` | `88%` refresh / `12%` discovery |
| Crawl response mix | `96%` HTTP 200 | `2%` DNS errors, `<1%` HTTP 5xx, `226 ms` avg response |
| Crawl file-type mix | `53%` Other, `19%` JS | Historical server connectivity failures around **Dec 7–9** |
| Homepage / Manual actions | Healthy / **None** | Homepage indexed, crawlable, canonicalized; no manual penalty |

### Why avg position jumped `38 → 7` during the collapse
A simultaneous drop in impressions (`1,980` → `42`) and sharp *improvement* in average position (`38` → `7`) is mathematically consistent with **loss of impressions across the lower-ranking programmatic tail (positions 20–80)**, leaving only a small set of stronger/navigational pages (ranking around position 7) still generating impressions. This matches an algorithmic re-evaluation of lower-value programmatic URLs rather than a homepage outage or manual action.

---

## 2. Phase 1 — Chronological Timeline (Dec 2–26, 2026)

### Official Google Search Status Dashboard (verified primary sources)
- **Nov 10–24, 2026 — November 2026 Core Update** (`https://status.search.google.com/incidents/WLxcJyC6jMWMfryxsKMc`).
- **Dec 2–18, 2026 — December 2026 Core Update** (`https://status.search.google.com/incidents/AXrqxXXdtSjj3672ux7X`; pre-announced Nov 24, completed Dec 18 02:10 PT).
- **Dec 8–9, 2026 — December 2026 Spam Update** (`https://status.search.google.com/incidents/heo3hA3QQ3rnMjqxFW5z`; released Dec 8 00:29 PT, completed Dec 9 04:45 PT — global, all languages, 1d 4h rollout enforcing spam policies including scaled content abuse).
- **Dec 16, 2026 — January 2027 Core Update pre-announced** (`https://status.search.google.com/incidents/fU879N8NogSGvAqh2dqp`; focus on freshness & complex questions).
- **Crawling / Indexing outage:** **None** reported on `https://status.search.google.com/summary`.
- **Sitelinks Search Box retirement:** Officially retired **Nov 21, 2024** (`https://developers.google.com/search/blog/2024/10/sitelinks-search-box`, published Oct 21, 2024); Google explicitly notes removing `SearchAction` is safe and does not affect `WebSite` Site Names.

### Repository & Infrastructure Timeline
| Date (UTC) | Commit / Event | Verified Change | Search Visibility Relevance |
| --- | --- | --- | --- |
| Dec 7–9 | GSC Crawl Stats | Server connectivity failures / 2% DNS errors | Concurrent with Dec 8–9 Spam Update |
| Dec 10 06:19 | `ad75f3b` | Modified `layout.tsx`, `robots.ts`, `sitemap.ts` (added optional `lastmod` guards) | Minor metadata/sitemap churn |
| Dec 10 08:26 | `cd16481` | Removed `/news` and `/news/*` from `sitemap.ts`; gutted `src/app/news/page.tsx` | Immediate URL drop for news section |
| Dec 10 08:30 | `35be52e` | Added `Google-Display-Ads-Bot` disallow `/news` | Ad-bot rule only |
| **Dec 11–12** | **GSC Collapse** | **Sharp impression drop across tail URLs** | **2–3 days after Dec 8–9 Spam Update & Dec 7–9 DNS/connectivity issues; inside Dec 2–18 Core Update** |
| Dec 12 10:17 | `679bd22` | Deleted `src/app/news/[slug]/page.tsx`, `src/app/news/page.tsx`, `news/rss.xml`, `src/data/news.json` | Confirms 404s for `/news` and individual `/news/*` URLs |
| Dec 12 12:15 | `e032ba4` | Added `scripts/build-split-data.mjs` (`models.json` split) | Large catalog data refactor |
| Dec 12 16:10 | `f75e0d2` | Switched `sitemap.ts` to `getIncludedCatalogModels()` (`189` models) | Temporary sitemap shrinkage |
| Dec 12 16:40 | `9fefe5c` | Enabled `experimental.inlineCss: true` in `next.config.ts` | Later reverted (`a635d96`); briefly inflated HTML by ~110 KB/page |
| Dec 13 13:03 | `7b0a8b1` | Updated `robots.ts` `DISALLOWED_PATHS` to add `/api/admin/` | Safe hardening |
| Dec 13 15:43 | `7b27ddc` | Switched `sitemap.ts` back to `ALL_MODELS` **AND expanded `/compare/[slug]` cap `120 → 300`** | **Major programmatic expansion (`+180` templated compare URLs)** |
| Dec 13 19:47 | `48307b9` | Fixed IndexNow to diff-based submission (stopped full-sitemap dumps) | Reduced unnecessary churn pings |
| Dec 16–19 | `02c3e24`, `a635d96` | Added `wrangler.jsonc`; migrated from standalone/ISR (`dynamicParams = true`) to Cloudflare Static Assets (`output: 'export'`, `dynamicParams = false`) | Any `/compare/[slug]` outside the 300 static pairs began returning HTTP 404 immediately |
| Dec 25 18:48 | PR #48 (`84e6c71`) | Fixed `2,125` Schema.org errors across `666` pages | Deployed & verified live (`/`: `WebPage`, no `WebApplication`) |
| Dec 26 03:32 | PR #49 (`37b29e6`) | Fixed SSR empty pricing/history/updates tables, slashed HTML/RSC bloat (`1.5–1.9 MB` → `270–539 KB`), fixed 7 orphan hubs, 323 OG/Twitter tags, title truncation, `/admin` + `/api/*` `X-Robots-Tag`, cleaned `data-geo-*` | Deployed & verified live (`/deals` 301, `/calculator` 301, `/admin` `X-Robots-Tag: noindex, nofollow`) |

### Root-Cause Classification

- **Confirmed technical defects (fixed in PR #48, PR #49, and this branch):**
  1. `2,125` Schema.org validation errors across `666` pages (fixed in PR #48).
  2. Empty SSR pricing/price-history/updates tables & `1.5–1.9 MB` HTML/RSC payloads (fixed in PR #49).
  3. `/news`, `/news/*`, `/providers/alibaba-qwen`, `/models/command-r7b`, and out-of-cap `/compare/*` returning HTTP 404 after Dec 10–19 removals/migrations (confirmed live via `curl`).
  4. Obsolete `SearchAction` emitting literal `/models?q={search_term_string}` in `src/app/layout.tsx` and `src/lib/seoSchemas.ts` (confirmed live; removed in this branch).
  5. `207 / 350` `<Link>` tags missing `prefetch={false}`, amplifying Next.js App Router `.txt` RSC flight payload prefetch traffic (`1,367` `.txt` files / `101.04 MB` in `out/`).
  6. Conflicting provider alias mapping in `src/lib/slug-aliases.ts` (`alibaba-qwen` → `qwen` instead of canonical `alibaba`).
  7. Programmatic `/compare/[slug]` mix heavily skewed toward non-active and same-provider pairs (see Section 3).
- **Strong correlations (NOT yet proven as sole cause):**
  1. **Timing of Dec 11–12 collapse** aligns tightly with the **Dec 8–9 Google Spam Update** (scaled content / low-value programmatic re-evaluation), **Dec 2–18 Core Update**, and **Dec 7–9 server connectivity/DNS failures**, compounded by pre-PR #48/#49 SSR/schema/HTML bloat.
  2. **Avg position rising `38 → 7`** strongly suggests tail-page demotion rather than sitewide penalty.
- **Unproven / pending external evidence:**
  - Exact queries and pages responsible for the `1,980` → `42` drop require GSC page-level and query-level CSV comparisons (before vs. after Dec 11).
  - Exact URLs causing the `2%` DNS errors and `53%` "Other" crawl share require GSC Crawl Stats export CSVs.
  - Note: Dec 13 `sitemap.ts` expansion (`120 → 300`) and Dec 19 Cloudflare migration (`a635d96`) happened **after** the Dec 11–12 drop started, so they cannot explain the *initial* Dec 11–12 drop, though they can contribute to current `621` discovered-not-indexed and `23` 404 counts.

---

## 3. Phase 2 — Comparison Page Quality Audit (`npm run audit:compare-quality`)

Measured across all **`300`** pre-rendered `/compare/[slug]` pages in `out/compare/` (zero deletions, zero deindexing, zero expansion performed):

| Metric | Value | Share |
| --- | ---: | ---: |
| Total static `/compare/[slug]` pages | `300` | `100.0%` |
| Reverse-order duplicates / canonical mismatches / invalid HTML | `0` / `0` / `0` | `0.0%` |
| Pairs missing price on at least one model (`missingPriceAny`) | `11` | `3.7%` |
| Both Active | `82` | `27.3%` |
| One Active + one non-Active | `127` (`73` successor / `54` other) | `42.3%` |
| Both non-Active (`Deprecated`/`Retired`/`Superseded`/`Legacy`) | `91` (`33` successor / `58` non-successor) | `30.3%` |
| **Any non-Active model included** | **`218`** | **`72.7%`** |
| **Cross-provider vs. Same-provider** | **`27` vs. `273`** | **`9.0%` vs. `91.0%`** |
| Both scored / One missing / Both missing | `193` / `72` / `35` | `64.3%` / `24.0%` / `11.7%` |
| `<main>` visible word count | min `443`, p25 `559`, median `582`, p75 `611`, max `758` | — |
| 5-gram Jaccard overlap (24-page sample, 276 pairs) | median `0.191`, p75 `0.206`, max `0.297` | — |

### Diagnostic Quality Tiers
- **Tier A — `142` pages (`47.3%`):** Both Active & both scored, or Active vs. non-Active successor with verified prices.
- **Tier B — `79` pages (`26.3%`):** Partial active/scored pairs.
- **Tier C — `79` pages (`26.3%`):** Both non-Active non-successor pairs OR both missing benchmark scores (e.g., `gpt-3-5-turbo-0613-vs-gpt-3-5-turbo-16k` [Retired vs Retired, null scores], `claude-fable-5-1-vs-claude-opus-5` [Legacy vs Legacy], `gemini-2-5-flash-image-vs-gemini-3-1-flash-lite-image` [Active vs Active, null scores]).

### Notable Finding: Dropped Valid Cross-Provider Pairs
Both visible 404 `/compare/*` URLs are **Active, scored, priced, cross-provider** pairs that were pushed out of `getAutoComparisonPairs(300)` because `src/lib/catalog.ts` fills up to `limit` with same-provider and non-active pairs:
- `/compare/claude-haiku-5-5-vs-gemini-4-carbon`: `anthropic:Active (score 63.8, $0.10/$0.50)` vs. `google:Active (score 88.6, $4.00/$20.00)`
- `/compare/gemini-4-hydrogen-vs-qwen-3-7-flash`: `google:Active (score 78.7, $1.50/$7.50)` vs. `alibaba:Active (score 78.5, $0.03/$0.13)`

### Approval-Gated Recommendation (NOT Executed)
Before changing `/compare/[slug]` indexability or selection logic, owner approval is requested for:
1. Rebalancing `getAutoComparisonPairs` (keeping cap ≤ 300, or shrinking to ~150–200 high-value pairs) to **prioritize Tier A Active cross-provider pairs + Active-to-successor migrations** instead of same-provider Retired/Legacy pairs (`Tier C`).
2. Deciding whether dropped previously-indexed pairs should be **restored by rebalancing** OR **301 redirected** to `/compare?a=<slugA>&b=<slugB>`.
3. Auditing the `11` pre-rendered pairs where at least one model lacks pricing data.

---

## 4. Phase 3 — Historical URL Recovery (8 Visible 404s)

Remaining `15` of the `23` reported 404 URLs require the full GSC 404 CSV export.

| Reported 404 URL | Root Cause (Verified) | Live Status (Dec 26) | Action Taken |
| --- | --- | --- | --- |
| `/providers/alibaba-qwen` | Confirmed rename — `taxonomy.ts` canonical slug is `alibaba` (`slug-aliases.ts` erroneously mapped to `qwen`) | `404` (`/providers/alibaba` is `200`, `/providers/qwen` is `404`) | **301 → `/providers/alibaba`** in `worker/redirects.ts` + `wrangler.jsonc` + fixed `slug-aliases.ts` |
| `/models/command-r7b` | Confirmed rename — `src/data/models.json` has `cohere-command-r7b` (`Command R7B`) | `404` | **301 → `/models/cohere-command-r7b`** in `worker/redirects.ts` + `wrangler.jsonc` + `MODEL_SLUG_ALIASES` |
| `/news` | Deleted in `679bd22` (Dec 12); genuine hub replacement is `/updates` (launches, price moves, catalog changes) | `404` | **301 → `/updates`** in `worker/redirects.ts` + `wrangler.jsonc` |
| `/news/deepseek-r1-0528-price-drop-2026-12-03` | Deleted article (`679bd22`); no exact replacement article exists | `404` | **Preserve HTTP 404** (never redirect to `/`) |
| `/news/minimax-m3-1-flash-new-model-2026-12-03` | Deleted article (`679bd22`); no exact replacement article exists | `404` | **Preserve HTTP 404** (never redirect to `/`) |
| `/models/muse-wonder-full` | Absent from `src/data/models.json` (only historical stub remains in unused `src/data/leaderboard.json:691`) | `404` | **Preserve HTTP 404** pending owner confirmation of whether model was intentionally removed or renamed |
| `/compare/claude-haiku-5-5-vs-gemini-4-carbon` | Valid Active cross-provider pair dropped out of `getAutoComparisonPairs(300)` cap | `404` | **Preserve HTTP 404** for now pending compare-rebalancing approval (Section 3) |
| `/compare/gemini-4-hydrogen-vs-qwen-3-7-flash` | Valid Active cross-provider pair dropped out of `getAutoComparisonPairs(300)` cap | `404` | **Preserve HTTP 404** for now pending compare-rebalancing approval (Section 3) |

---

## 5. Phase 4 — Canonical & Search URL Findings

- **`/models?q={search_term_string}`:** Verified root cause in `src/app/layout.tsx:144-151` (`WebSite.potentialAction` `SearchAction`) and `src/lib/seoSchemas.ts:25-28`. Live HTML on `https://promptbill.online/` emitted `SearchAction` twice. Google retired Sitelinks Search Box on Nov 21, 2024. **Removed** from both files; `WebSite` (`@id: #website`) and `Organization` (`@id: #organization`) remain intact for Site Names. Regression test added in `src/lib/__tests__/structuredData.test.ts`.
- **Alternate-canonical comparison URLs:** `src/app/compare/[slug]/page.tsx` canonicalizes every pair to `${modelA.slug}-vs-${modelB.slug}` (higher rank first) and calls `permanentRedirect` on reversed slugs. In the current static export (`out/compare/`), `reverseDuplicates = 0` and `canonicalMismatches = 0`. Note that with `output: 'export'` + `dynamicParams = false`, reversed slugs are not statically emitted; historical/query-string variants (`/compare?a=...&b=...`) properly canonicalize to `/compare`. Full list of the `10` alternate-canonical URLs needs the GSC CSV export to confirm each URL.

---

## 6. Phase 5 — Crawl Reliability & File-Type Share

Exported `out/` file-type inventory (prior to this branch's build):

| Extension | File Count | Total Size | Notes |
| --- | ---: | ---: | --- |
| `.txt` (Next.js RSC flight payloads) | `1,367` | `101.04 MB` | **Likely major driver of `53%` "Other file type" crawl share** (live check: `/pricing.txt` and `/models/gpt-5.txt` return HTTP `200`, `text/plain`) |
| `.html` | `1,363` | `216.73 MB` | Static pages |
| `.json` | `345` | `4.12 MB` | Public catalog/model data |
| `.js` | `146` | `5.23 MB` | Next.js app chunks (`19%` JS crawl share is normal for Next.js WRS rendering) |
| `.css` / `.png` / `.woff2` / `.svg` / `.xml` / other | `20` | `0.59 MB` | Static assets & sitemap |

**Action taken:** Added `prefetch={false}` to **`87`** internal `<Link>` elements across 10 high-fanout public templates/components (`models/[slug]`, `cost/[slug]`, `compare/[slug]`, `compare/providers/[slug]`, `providers/[provider]`, `best/[category]`, `tiers/[tier]`, `CompareDetailWorkspace`, `ProviderHubClient`, `AlternativesDetailClient`). Shell components (`SiteShell`, `AppShellLayout`, `AppSidebar`) already had `prefetch={false}`. This prevents Next.js App Router (and Googlebot's headless renderer) from auto-fetching background `.txt` RSC payloads when links enter the viewport, while keeping normal client-side navigation intact on click and without blocking any crawler or modifying CSP, Turnstile, Playground security, rate limits, or alert configs.

---

## 7. Additional GSC Exports Needed from Owner

To close all remaining unknowns, export these CSVs from Google Search Console:
1. **Pages → Not found (404):** all `23` URLs (we have 8 visible examples; 15 remaining).
2. **Pages → Discovered - currently not indexed:** full CSV (`621` URLs) to quantify exact share of `/compare/[slug]` vs. `/models/*` vs. `/alternatives/*` vs. `/cost/*`.
3. **Pages → Crawled - currently not indexed:** full CSV (`27` URLs).
4. **Pages → Alternate page with proper canonical tag:** full CSV (`10` URLs).
5. **Performance → Search results:** compare **Nov 15 – Dec 10** vs. **Dec 12 – Dec 26** exported by **Pages** and **Queries** (to pinpoint exact lost queries/URLs).
6. **Settings → Crawl stats:** sample URLs for **By response → Server error (5xx)**, **DNS errors (2%)**, and **By file type → Other file type (53%)**.
7. **Cloudflare Dashboard:** confirm Dec 7–9 DNS/origin/WAF events (not accessible from this repo).
