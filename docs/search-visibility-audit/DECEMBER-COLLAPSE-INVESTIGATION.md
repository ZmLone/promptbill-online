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
  5. `207 / 350` `<Link>` tags omitted `prefetch={false}` on pages linking to high-fanout routes, causing real browsers to fire background `.txt?_rsc=...` prefetches (verified in headless Chrome: `13 → 1` on `/providers/alibaba`, `4 → 1` on `/compare/claude-fable-5-2-vs-claude-opus-5-5` after adding `prefetch={false}` to `87` links). **Unverified:** whether `.txt` RSC payloads explain GSC's `53%` "Other file type" share or whether disabling prefetch changes Googlebot's crawl volume.
  6. Conflicting provider alias mapping in `src/lib/slug-aliases.ts` (`alibaba-qwen` → `qwen` instead of canonical `alibaba`).
  7. Programmatic `/compare/[slug]` slot starvation (`getAutoComparisonPairs(300)`) heavily skewing the 300 pages toward same-provider non-active pairs and introducing `26` cross-modality mismatches (see Section 3 and [COMPARISON-ARCHITECTURE-PROPOSAL.md](COMPARISON-ARCHITECTURE-PROPOSAL.md)).
- **Strong correlations (NOT yet proven as sole cause):**
  1. **Timing of Dec 11–12 collapse** aligns tightly with the **Dec 8–9 Google Spam Update** (scaled content / low-value programmatic re-evaluation), **Dec 2–18 Core Update**, and **Dec 7–9 server connectivity/DNS failures**, compounded by pre-PR #48/#49 SSR/schema/HTML bloat.
  2. **Avg position rising `38 → 7`** strongly suggests tail-page demotion rather than sitewide penalty.
- **Unproven / pending external evidence:**
  - Exact queries and pages responsible for the `1,980` → `42` drop require GSC page-level and query-level CSV comparisons (before vs. after Dec 11).
  - Exact URLs causing the `2%` DNS errors and `53%` "Other" crawl share require GSC Crawl Stats export CSVs.
  - Whether `prefetch={false}` reduces Googlebot's crawl requests or "Other file type" percentage cannot be confirmed without post-deploy GSC Crawl Stats exports.
  - Note: Dec 13 `sitemap.ts` expansion (`120 → 300`) and Dec 19 Cloudflare migration (`a635d96`) happened **after** the Dec 11–12 drop started, so they cannot explain the *initial* Dec 11–12 drop, though they can contribute to current `621` discovered-not-indexed and `23` 404 counts.

---

## 3. Phase 2 — Comparison Page Quality Audit (`npm run audit:compare-quality`)

Measured across all **`300`** pre-rendered `/compare/[slug]` pages in `out/compare/` (zero deletions, zero deindexing, zero expansion performed):

| Metric | Value | Share |
| --- | ---: | ---: |
| Total static `/compare/[slug]` pages | `300` | `100.0%` |
| Reverse-order duplicates / canonical mismatches / invalid HTML | `0` / `0` / `0` | `0.0%` |
| Pairs with missing output rate (`missingPriceAny`, excluding input-only embeddings) | `10` | `3.3%` |
| **Cross-modality mismatches** (`text`↔`image`/`audio`, `audio_stt`↔`audio_tts`, etc.) | **`26`** | **`8.7%`** |
| Both Active | `82` | `27.3%` |
| One Active + one non-Active | `127` (`73` successor / `54` other) | `42.3%` |
| Both non-Active (`Deprecated`/`Retired`/`Superseded`/`Legacy`) | `91` (`33` successor / `58` non-successor) | `30.3%` |
| **Any non-Active model included** | **`218`** | **`72.7%`** |
| **Cross-provider vs. Same-provider** | **`27` vs. `273`** | **`9.0%` vs. `91.0%`** |
| Both scored / One missing / Both missing | `193` / `72` / `35` | `64.3%` / `24.0%` / `11.7%` |
| `<main>` visible word count | min `443`, p25 `559`, median `582`, p75 `611`, max `758` | — |
| 5-gram Jaccard overlap (24-page sample, 276 pairs) | median `0.191`, p75 `0.206`, max `0.297` | — |

*(Note: `text-embedding-3-large-vs-text-embedding-3-small` was initially flagged in the 11-pair count before the embeddings input-only pricing fix in `scripts/audit-compare-quality.mjs`; it is validly priced at `$0.13` vs. `$0.02` per 1M input tokens.)*

### Slot-Allocation Root Cause (`getAutoComparisonPairs(300)`)
Simulated exact stage consumption in `src/lib/catalog.ts`: `pinned: 25`, `successor: 109` (unbounded), `topPool: 16` (capped at `topCap = 150`, starved by `pinned + successor = 134`), `byProvider: 150` (`openai: 129`, `anthropic: 21`, **`28/30` providers get `0` slots**), `byScoreCost: 0` (dead code).

### Diagnostic Quality Tiers & Evidence-Based Tier C Subcategories
- **Tier A — `142` pages (`47.3%`):** Both Active & both scored, or Active vs. non-Active successor with verified prices.
- **Tier B — `79` pages (`26.3%`):** Partial active/scored pairs.
- **Tier C — `79` pages (`26.3%`):** Not assumed uniformly low quality; broken down into:
  - `crossModalityMismatch`: `13` (genuinely invalid pairings inside Tier C)
  - `sameModalityNonTextUnscored`: `6` (valid image/audio/embedding comparisons lacking text-LLM benchmarks)
  - `bothActiveTextUnscored`: `5` (valid Active pricing comparisons awaiting scores)
  - `bothNonActiveBothScored`: `32` (mixed: useful historical upgrades vs. identical dated-snapshot duplicates)
  - `bothNonActiveOneScored`: `14` (mixed: e.g. `gpt-4-vs-gpt-4-1` / `o3-vs-o3-pro` vs. retired variants)
  - `legacyOrMixedTextUnscored`: `9` (mixed: e.g. iconic `gpt-3-5-turbo-0613-vs-gpt-4` vs. dated snapshots)

### Notable Finding: Dropped Valid Cross-Provider Pairs
Both visible 404 `/compare/*` URLs are **Active, scored, priced, cross-provider** pairs that were pushed out of `getAutoComparisonPairs(300)` because `pinned + successor` starved `topPool`:
- `/compare/claude-haiku-5-5-vs-gemini-4-carbon`: `anthropic:Active (score 63.8, $0.10/$0.50)` vs. `google:Active (score 88.6, $4.00/$20.00)`
- `/compare/gemini-4-hydrogen-vs-qwen-3-7-flash`: `google:Active (score 78.7, $1.50/$7.50)` vs. `alibaba:Active (score 78.5, $0.03/$0.13)`

### Approval-Gated Proposal
See separate proposal: [COMPARISON-ARCHITECTURE-PROPOSAL.md](COMPARISON-ARCHITECTURE-PROPOSAL.md) (no mass removals, deindexing, or expansion executed).

---

## 4. Phase 3 — Historical URL Recovery (8 Visible 404s)

Remaining `15` of the `23` reported 404 URLs require the full GSC 404 CSV export.

| Reported 404 URL | Root Cause (Verified) | Live Status (Dec 26) | Action Taken |
| --- | --- | --- | --- |
| `/providers/alibaba-qwen` | Confirmed rename — `taxonomy.ts` canonical slug is `alibaba` (`slug-aliases.ts` erroneously mapped to `qwen`) | `404` (`/providers/alibaba` is `200`, `/providers/qwen` is `404`) | **301 → `/providers/alibaba`** in `worker/redirects.ts` + `wrangler.jsonc` + fixed `slug-aliases.ts` *(verified via `wrangler dev --local`)* |
| `/models/command-r7b` | Confirmed rename — `src/data/models.json` has `cohere-command-r7b` (`Command R7B`) | `404` | **301 → `/models/cohere-command-r7b`** in `worker/redirects.ts` + `wrangler.jsonc` + `MODEL_SLUG_ALIASES` *(verified via `wrangler dev --local`)* |
| `/news` | Deleted in `679bd22` (Dec 12); genuine hub replacement is `/updates` (launches, price moves, catalog changes) | `404` | **301 → `/updates`** in `worker/redirects.ts` + `wrangler.jsonc` *(verified via `wrangler dev --local`)* |
| `/news/deepseek-r1-0528-price-drop-2026-12-03` | Deleted article (`679bd22`); no exact replacement article exists | `404` | **Preserve HTTP 404** (never redirect to `/`) |
| `/news/minimax-m3-1-flash-new-model-2026-12-03` | Deleted article (`679bd22`); no exact replacement article exists | `404` | **Preserve HTTP 404** (never redirect to `/`) |
| `/models/muse-wonder-full` | Absent from `src/data/models.json` (only historical stub remains in unused `src/data/leaderboard.json:691`) | `404` | **Preserve HTTP 404** pending owner confirmation of whether model was intentionally removed or renamed |
| `/compare/claude-haiku-5-5-vs-gemini-4-carbon` | Valid Active cross-provider pair dropped out of `getAutoComparisonPairs(300)` cap | `404` | **Preserve HTTP 404** for now pending compare-lifecycle approval |
| `/compare/gemini-4-hydrogen-vs-qwen-3-7-flash` | Valid Active cross-provider pair dropped out of `getAutoComparisonPairs(300)` cap | `404` | **Preserve HTTP 404** for now pending compare-lifecycle approval |

---

## 5. Phase 4 — Canonical & Search URL Findings

- **`/models?q={search_term_string}`:** Verified root cause in `src/app/layout.tsx:144-151` (`WebSite.potentialAction` `SearchAction`) and `src/lib/seoSchemas.ts:25-28`. Live HTML on `https://promptbill.online/` emitted `SearchAction` twice. Google retired Sitelinks Search Box on Nov 21, 2024. **Removed** from both files; `WebSite` (`@id: #website`) and `Organization` (`@id: #organization`) remain intact for Site Names. Regression test added in `src/lib/__tests__/structuredData.test.ts`; verified `0` occurrences across `out/` (`.html`, `.txt`, `.json`, `.xml`, and `_next/static/` JS/CSS bundles).
- **Alternate-canonical comparison URLs:** `src/app/compare/[slug]/page.tsx` canonicalizes every pair to `${modelA.slug}-vs-${modelB.slug}` (higher rank first) and calls `permanentRedirect` on reversed slugs. In the current static export (`out/compare/`), `reverseDuplicates = 0` and `canonicalMismatches = 0`. Note that with `output: 'export'` + `dynamicParams = false`, reversed slugs are not statically emitted; historical/query-string variants (`/compare?a=...&b=...`) properly canonicalize to `/compare`. Full list of the `10` alternate-canonical URLs needs the GSC CSV export to confirm each URL.

---

## 6. Phase 5 — Crawl Reliability & File-Type Share

Exported `out/` file-type inventory (prior to this branch's build):

| Extension | File Count | Total Size | Notes |
| --- | ---: | ---: | --- |
| `.txt` (Next.js RSC flight payloads) | `1,367` | `101.04 MB` | Unverified hypothesis for GSC's `53%` "Other file type" share (live check: `/pricing.txt` and `/models/gpt-5.txt` return HTTP `200`, `text/plain`) |
| `.html` | `1,363` | `216.73 MB` | Static pages |
| `.json` | `345` | `4.12 MB` | Public catalog/model data |
| `.js` | `146` | `5.23 MB` | Next.js app chunks (`19%` JS crawl share is normal for Next.js WRS rendering) |
| `.css` / `.png` / `.woff2` / `.svg` / `.xml` / other | `20` | `0.59 MB` | Static assets & sitemap |

**Action taken:** Added `prefetch={false}` to **`87`** internal `<Link>` elements across 10 high-fanout public templates/components (`models/[slug]`, `cost/[slug]`, `compare/[slug]`, `compare/providers/[slug]`, `providers/[provider]`, `best/[category]`, `tiers/[tier]`, `CompareDetailWorkspace`, `ProviderHubClient`, `AlternativesDetailClient`). Shell components (`SiteShell`, `AppShellLayout`, `AppSidebar`) already had `prefetch={false}`.

- **Verified in headless Chrome (PR #50 local `wrangler dev` vs. live pre-PR #50 baseline):**
  - `/providers/alibaba`: automatic background `.txt?_rsc=...` prefetches dropped **`13 → 1`** (`0` JS errors).
  - `/compare/claude-fable-5-2-vs-claude-opus-5-5`: automatic background `.txt?_rsc=...` prefetches dropped **`4 → 1`** (`0` JS errors).
  - All 6 sampled PR #50 routes (`models`, `providers`, `compare`, `cost`, `best`, `tiers`) showed only **`1`** remaining background prefetch (`/privacy-policy.txt?_rsc=...` from the global footer/consent link) and `0` JS errors.
  - Client-side click navigation on `/providers/alibaba` → `/models/qwen3-7-plus` succeeded in **`263 ms`** with the correct title rendered.
- **Unverified (do NOT claim as proven):** Whether Next.js background `.txt?_rsc=...` prefetches account for GSC's `53%` "Other file type" share, or whether disabling viewport prefetch reduces **Googlebot** crawling, cannot be confirmed until post-deploy GSC Crawl Stats sample URLs are exported. Note also that CSP, Turnstile, Playground security, rate limits, and alert configs were not altered.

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
