# PromptBill Online — Internal Search Visibility Audit, Recovery & Optimization Report

**Date:** 2026-12-25  
**Target:** `https://promptbill.online/`  
**Branch:** `feat/search-visibility-audit-recovery` (branched from `fix/structured-data-audit-remediation` @ `3640df8`, preserving PR #48 structured data fixes)  
**Classification:** Internal engineering & search-operations report (strictly outside `public/` and `out/`)  
**Deployment status:** Not merged to `main`, not deployed to Cloudflare.

---

## 1. Executive Summary

A full technical SEO, static-export rendering, internal-linking, structured-data, payload, and public-content cleanliness audit was completed across all **1,363 exported HTML files** (`1,356` sitemap URLs + `5` intentionally noindexed workspace/admin pages + `404.html` + `yandex_c258e7a184a6e3dc.html`), complemented by live HTTP probes against `https://promptbill.online/` and Playwright headless Chromium verification at `390px` and `1440px`.

Key remediation outcomes achieved on this branch (combined with PR #48 structured data fixes):
- **Structured data errors:** `2,125` across `666` pages → **`0` across `0` pages** (`14` legitimate free-tool rich-result notes remain on `/playground` + 13 `/tools/*` calculators lacking `aggregateRating`/`review`).
- **SSR content & payload bloat resolved on core pricing hubs:**
  - `/pricing`: `1,503.3 KB` → **`538.9 KB`** (−64.2%); RSC `1,361.4 KB` → **`409.0 KB`** (−70.0%); SSR `<tr>` rows `0` → **`26`** (`177` → `692` words).
  - `/pricing/cheapest-models`: `647.9 KB` → **`269.6 KB`** (−58.4%); RSC `547.8 KB` → **`182.0 KB`** (−66.8%); SSR `<tr>` rows `0` → **`26`** (`163` → `659` words).
  - `/pricing/price-history`: `1,884.6 KB` → **`479.5 KB`** (−74.6%); RSC `1,579.3 KB` → **`177.0 KB`** (−88.8%); SSR `<tr>` rows `0` → **`151`** (`273` → `2,028` words).
  - `/updates`: SSR words `85` → **`655`** (`20` catalog timeline items rendered in initial HTML; `"Loading catalog updates…"` skeleton removed).
- **Orphaned indexable hub pages:** `7` → **`0`** (`/best/*` and `/tiers/*` linked contextually from `/leaderboard`, `/models`, and `/pricing`).
- **Missing OG/Twitter cards:** `323` (`/alternatives/[slug]`) → **`0`**.
- **Titles & identifiers:** Removed boilerplate suffixes where needed while keeping full canonical model identifiers intact (`0` unbalanced parentheses, `0` truncated `vs` pairs, `0` duplicate titles/descriptions/H1s; non-entity titles `<= 65` chars, entity titles `<= 110` chars).
- **Pre-merge review fix (`UpdatesTimeline.tsx`):** Ensured `filterTimeline` (including `event.date <= today`) always runs post-hydration even when `period === 'all' && !watchedOnly`.
- **Sitemap & crawler directives:** Added missing `<lastmod>` on `/tools`, added `X-Robots-Tag: noindex, nofollow` on `/admin` (`public/_headers`) and JSON `/api/*` (`worker/index.ts`, excluding `/api/og/race`).
- **Public-content hygiene:** `data-geo-summary` / `data-geo-facts` removed across 19 source files (975 exported pages → **`0`**), verified **`0` SEO/GEO/AEO/optimization-term leaks** across HTML, `llms*.txt`, `robots.txt`, and `public/data/*.json`.

---

## 2. Confirmed Reasons for Low / Missing Search Visibility

Confirmed from static-export inspection, live HTTP probes (`2026-12-25`), and external web lookup:

1. **Zero indexed pages observed in public web search (`site:promptbill.online` returned 0 results during session check)** — note that third-party search tool results are not equivalent to Google Search Console index coverage; GSC confirmation is required.
2. **Severe SSR empty-shell rendering on primary commercial hubs (`/pricing`, `/pricing/cheapest-models`, `/pricing/price-history`, `/updates`)**: Primary tables/events were hidden behind `next/dynamic` loading skeletons (`Loading pricing table...`, `Loading price history...`, `Loading catalog updates…`), forcing crawlers to execute heavy JS hydration to see actual pricing data.
3. **Massive RSC/HTML payloads (`1.28–1.88 MB` raw HTML)** on `/pricing/price-history`, `/pricing`, `/tools/llm-selector`, and `/compare` — increasing crawl/render cost and delaying LCP/INP.
4. **Sitewide Schema.org violations (fixed in PR #48 / `3640df8`)**: `2,125` validation errors across `666` pages (invalid `UpvoteAction`, invalid `additionalProperty` on `SoftwareApplication`, invalid `speakable` on homepage `WebApplication`, invalid `provider` on 13 `/tools/*` `WebApplication` nodes, and 226 errors on `/leaderboard`).
5. **7 completely orphaned indexable hub pages** (`/best/*` and `/tiers/*`) present in `sitemap.xml` with `0` crawlable inbound links from `/`.
6. **Live `/admin` missing `X-Robots-Tag` header** (returns HTTP `200`, only protected by client/meta noindex) and JSON `/api/*` endpoints missing `X-Robots-Tag: noindex, nofollow`.
7. **Live trailing-slash redirects return HTTP `307` (temporary)** instead of `301` (Cloudflare Assets default behavior on `/pricing/`, `/models/gpt-6-2-astra-pro/`).

---

## 3. Suspected Causes Requiring Additional Evidence (GSC Unavailable)

Google Search Console access is **not available** in this environment. Do not claim these as confirmed root causes without GSC data:
- **Authority & age / competition:** Newly launched domains competing against established references (OpenRouter, Artificial Analysis, official provider pricing docs, AIMultiple, IntuitionLabs).
- **December 2026 ranking volatility:** Google ran the November 2026 Core Update (Nov 10–24) and December 2026 Core Update (Dec 2–18, 2026), with another announced for January 2027.
- **Programmatic overlap / consolidation pressure:** `323` models × 3 templates (`/models/[slug]`, `/cost/[slug]`, `/alternatives/[slug]`) + `300` `/compare/[slug]` pairs + overlapping ranking hubs (`/best/coding-llms` vs `/best-llms-for-coding`, `/tiers/under-1-dollar-per-1m` vs `/pricing/cheapest-models`, `/tiers/high-throughput-speed` vs `/fastest-llms-tokens-per-second`). No pages were removed, consolidated, or noindexed pending owner approval and GSC data.
- **Unverified benchmark/speed citations:** Per `audit:catalog`, only `4` benchmark records and `0` speed records currently carry direct external citation URLs (`204` benchmark / `234` speed records remain `Estimated`, accurately labeled).

### Exact GSC Exports / Screenshots Needed from Owner
1. **Performance (Search results):** 7d, 28d, 90d charts + CSV exports for Queries, Pages, Countries, Devices, Search Appearance.
2. **Pages (Indexing):** Full summary table showing Indexed vs. Not indexed breakdown (`Discovered - currently not indexed`, `Crawled - currently not indexed`, `Duplicate without user-selected canonical`, `Alternate page with proper canonical tag`, `Soft 404`, `Excluded by noindex`).
3. **Sitemaps:** Status, last read date, discovered URL count for `https://promptbill.online/sitemap.xml`.
4. **Crawl stats (Settings → Crawl stats):** Requests, response time, crawl responses (200/301/307/404), purpose (discovery vs refresh).
5. **URL Inspection** (both Google Index & Live Test) for: `/`, `/pricing`, `/leaderboard`, `/models/gpt-6-2-astra-pro`, `/compare/gpt-6-2-astra-vs-gpt-6-1-sol`, `/alternatives/gpt-6-2-astra-pro`.
6. **Manual actions & Security issues:** Screenshots confirming zero actions.
7. **Core Web Vitals report:** Mobile & Desktop field status (or note "Not enough usage data").

---

## 4. Official Guidelines & Documentation Researched

| Source | URL | Date / Notes | Applicability |
| --- | --- | --- | --- |
| Google Search Essentials | https://developers.google.com/search/docs/essentials | Dec 10, 2025 | Baseline technical, spam, and people-first requirements. |
| Helpful, Reliable, People-First Content | https://developers.google.com/search/docs/fundamentals/creating-helpful-content | Oct 5, 2026 | Primary guidance for evaluating programmatic `/models`, `/cost`, `/alternatives`, `/compare` value. |
| Spam Policies for Google Web Search | https://developers.google.com/search/docs/essentials/spam-policies | Nov 23, 2026 | Scaled content abuse, doorway abuse, scraping, hidden text, link spam, back-button hijacking (enforced June 15, 2026). |
| Optimizing for Generative AI Features | https://developers.google.com/search/docs/fundamentals/ai-optimization-guide | Official 2026 guide | Confirms **standard SEO fundamentals govern AI Overviews & AI Mode**; **`llms.txt` is NOT required or used by Google Search**; no special chunking/markup required. |
| Google Search's Core Updates | https://developers.google.com/search/docs/ranking/core-updates | Dec 1, 2026 | Wait at least 1 week post-rollout before comparing before/after data. |
| Google Search Status Dashboard | https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history | Checked Dec 25, 2026 | Documents Nov 2026 and Dec 2026 core updates. |
| Simplifying the Search Results Page | https://developers.google.com/search/blog/2025/06/simplifying-search-results | Sep 8, 2025 | Retired Book Actions, Course Info, Claim Review, Estimated Salary, Learning Video, Special Announcement, Vehicle Listing (no ranking impact). |
| Changes to HowTo and FAQ Rich Results | https://developers.google.com/search/blog/2023/08/howto-faq-changes | Aug–Sep 2023 | FAQ rich results restricted primarily to authoritative government/health sites; valid `FAQPage` markup does not harm Search. |
| Google-Extended Product Token | https://developers.google.com/crawling/docs/google-extended | Nov 24, 2026 | Controls Gemini training only; separate from `Googlebot`, Search rankings, AI Overviews, and AI Mode. |
| Core Web Vitals Thresholds | https://web.dev/articles/defining-core-web-vitals-thresholds | Official thresholds (75th pct field) | **LCP ≤ 2.5 s**, **INP ≤ 200 ms**, **CLS ≤ 0.1** (`Poor`: LCP > 4.0 s, INP > 500 ms, CLS > 0.25). |
| OpenAI Crawlers Documentation | https://developers.openai.com/api/docs/bots | Checked Dec 25, 2026 | `OAI-SearchBot` (ChatGPT Search), `ChatGPT-User` (user fetch), `GPTBot` (training) are independent tokens. |
| Perplexity Crawlers Documentation | https://docs.perplexity.ai/docs/resources/perplexity-crawlers | Checked Dec 25, 2026 | `PerplexityBot` (search indexing; respects `robots.txt`) vs `Perplexity-User` (live user fetch). |

**Existing `robots.txt` (`src/app/robots.ts`)**: Left untouched (no AI training permissions modified). Allows `Googlebot`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User`, `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `Mediapartners-Google`, `AdsBot-Google`, and `Google-Display-Ads-Bot` on `/` and `/api/og/` while disallowing `/admin`, `/admin/`, `/api/admin/`, `/api/`.

---

## 5. Complete Issue Inventory & Severity

| ID | Severity | Issue | Evidence | Status |
| --- | --- | --- | --- | --- |
| SD-01 | Critical | `2,125` Schema.org errors (`SoftwareApplication` for LLMs, `UpvoteAction`, `additionalProperty`, `speakable` on homepage `WebApplication`, `provider` on tool `WebApplication`) | `audit:structured-data` on `main` @ `1193042` | **Fixed** (PR #48 / `3640df8`) |
| SSR-01 | Critical | `/pricing` & `/pricing/cheapest-models` served `0` `<tr>` rows behind `"Loading pricing table..."` with `1,503 KB` / `648 KB` HTML | Static export HTML & RSC profiling | **Fixed** (slim `PricingTableModel` + direct SSR) |
| SSR-02 | Critical | `/pricing/price-history` serialized `1,461.9 KB` unused `CatalogModel[]` (with inline base64 JPEGs) and served `0` `<tr>` rows | RSC chunk profiling (`1,884.6 KB` HTML) | **Fixed** (dropped unused `models` prop + direct SSR) |
| SSR-03 | High | `/updates` served `85` words behind `"Loading catalog updates…"` | Static export HTML inspection | **Fixed** (immediate SSR for default `all` view) |
| IA-01 | High | `7` indexable hubs (`/best/*`, `/tiers/*`) completely orphaned (`0` inbound links from `/`) | BFS crawl graph in `audit:visibility` | **Fixed** (contextual links on `/leaderboard`, `/models`, `/pricing`) |
| META-01 | High | `323` `/alternatives/[slug]` pages missing `og:image`, `twitter:*`, and `max-video-preview: -1` | Static export scan | **Fixed** |
| META-02 | Medium | `108` indexable pages had oversized boilerplate suffixes in decoded `<title>` (and initial clamping truncated 12 long entity names/parens) | Static export scan (`/compare`: 51, `/cost`: 36, `/models`: 21) | **Fixed** (suffix-only shortening; full model names preserved, `0` unbalanced parens, `0` truncated `vs` pairs) |
| HDR-01 | Medium | Live `/admin` returned `200` without `X-Robots-Tag`; JSON `/api/*` endpoints lacked `X-Robots-Tag` | Live `curl -I` + `public/_headers` + `worker/index.ts` | **Fixed** (takes effect after deploy) |
| SM-01 | Medium | `/tools` missing `<lastmod>` in `sitemap.xml` | `sitemap.xml` inspection | **Fixed** |
| HYG-01 | Medium | `data-geo-summary` / `data-geo-facts` attributes exposed on `975` exported pages | `rg` + HTML scan | **Fixed** (renamed to `data-page-summary` / `data-key-facts`) |
| LIVE-01 | Low | Trailing slashes (`/pricing/`, `/models/.../`) return Cloudflare `307` instead of `301` | Live `curl -I` (`2026-12-25`) | **Open** (Cloudflare config/Worker follow-up; zero internal trailing-slash links exist) |
| PERF-01 | Medium | `/compare` (`1,278.8 KB`) and `/tools/llm-selector` (`1,302.3 KB`) still carry large RSC payloads; 2 models in `src/data/models.json` embed `29.6 KB` base64 JPEG `logoUrl`s | `audit:visibility` payload table + `rg` | **Open** (follow-up optimization; did not mutate `src/data/models.json`) |
| IA-02 | Low | `216` pages have `<= 1` inbound link (mostly deep `/compare/[slug]` pairs) | BFS crawl graph | **Open** (monitor post-GSC before altering link topology) |
| CNT-01 | Medium | Overlapping hub pairs (`/best/coding-llms` vs `/best-llms-for-coding`, `/tiers/under-1-dollar-per-1m` vs `/pricing/cheapest-models`, `/tiers/high-throughput-speed` vs `/fastest-llms-tokens-per-second`) | Direct HTML inspection | **Open — gated on owner approval + GSC data** |
| DATA-01 | Medium | `204` benchmark & `234` speed records lack direct external citation URLs (`Estimated`); 3 Gemma `tpdLimit` warnings | `audit:catalog` | **Open** (ongoing P02-05 provenance backfill) |

---

## 6. Before-and-After Measurements

| Metric | Before | After | Delta |
| --- | ---: | ---: | ---: |
| Schema.org errors (all 1,363 HTML files) | 2,125 (666 pages) | **0 (0 pages)** | −100% |
| Rich Result eligibility notes | 1,368 (667 pages) | **14 (14 free-tool pages)** | −99.0% |
| `/pricing` HTML / RSC / words / `<tr>` | 1,503.3 KB / 1,361.4 KB / 177 / 0 | **538.9 KB / 409.0 KB / 692 / 26** | −64.2% HTML / −70.0% RSC |
| `/pricing/cheapest-models` HTML / RSC / words / `<tr>` | 647.9 KB / 547.8 KB / 163 / 0 | **269.6 KB / 182.0 KB / 659 / 26** | −58.4% HTML / −66.8% RSC |
| `/pricing/price-history` HTML / RSC / words / `<tr>` | 1,884.6 KB / 1,579.3 KB / 273 / 0 | **479.5 KB / 177.0 KB / 2,028 / 151** | −74.6% HTML / −88.8% RSC |
| `/updates` SSR words / initial events | 85 / 0 | **655 / 20** | +670% words |
| `/leaderboard` JSON-LD payload | 85.61 KiB | **65.75 KiB** | −23.2% |
| Unreachable orphan indexable pages | 7 | **0** | −100% |
| Pages missing OG / Twitter cards | 323 | **0** | −100% |
| Non-entity `<title>` > 65 / broken entity titles | 108 oversized suffixes | **0 unbalanced / 0 broken / 0 dup** | Intact model names |
| Pages with `data-geo-*` attributes | 975 | **0** | −100% |
| Missing sitemap `<lastmod>` | 1 | **0** | −100% |
| Broken / trailing-slash internal links | 0 / 0 | **0 / 0** | Clean |
| Duplicate titles / descriptions / H1s | 0 / 0 / 0 | **0 / 0 / 0** | Clean |
| Static export page count | 1,371 | **1,371** | Exact match |

---

## 7. Competitor & Search Intent Landscape (Qualitative, No Fabricated Traffic)

Key publicly observable references in LLM API pricing, comparison, and benchmarks:
- **Official provider docs** (OpenAI, Anthropic, Google Gemini/Vertex): authoritative primary sources, weak cross-provider normalization.
- **OpenRouter**: live multi-endpoint availability and routing data, strong developer discovery.
- **IntuitionLabs / AIMultiple / iTernal**: editorial pricing guides and narrative selection frameworks with clear date stamps and caveats.

**PromptBill's legitimate differentiation**: shared deterministic pricing engines (cache hit, batch discount, long-context multipliers, multimodal units), explicit `Verified` vs `Estimated` vs `N/A` provenance, interactive cost calculators tied to live catalog records, and side-by-side endpoint comparison across `323` models.

---

## 8. E-E-A-T, Trust & Content Quality Notes

Verified existing trust pages (`/about`, `/methodology`, `/contact`, `/privacy-policy`, `/terms`) already document:
- Independent, non-affiliated operation with GitHub source transparency (`github.com/ZmLone/promptbill-online`).
- Explicit separation of primary official docs (`52`) vs secondary feeds (`271`) vs `Estimated` (`204` benchmark, `234` speed) vs `N/A`.
- Transparent disclosure of unresolved data gaps (3 Gemma `tpdLimit` records, null top-level `sourceUrl` on 4 endpoint-cited records).
- Corrections policy (`contact@promptbill.online` and `/contact`) and non-enabled AdSense / sponsorship independence disclosure.
- Zero invented team members, credentials, testimonials, awards, or ratings.

---

## 9. Verification Executed

| Check | Result |
| --- | --- |
| `npm run build:next` | **PASS** (`1,371/1,371` static pages exported) |
| `npm run audit:visibility` | **PASS** (`0` errors across `1,363` HTML files, `1,356` sitemap URLs, `llms*.txt`, `robots.txt`, `public/data/*.json`) |
| `npm run audit:structured-data` | **PASS** (`0` errors across `1,363` HTML files; `14` legitimate free-tool rich-result notes) |
| `npm run audit:search` | **PASS** (`1,356` sitemap URLs, `0` issues) |
| `npm run audit:catalog` | **PASS** (`323` models, `0` errors, `3` pre-existing Gemma `ambiguous_unitless_tpd_limit` warnings) |
| `npm run type-check` | **PASS** (`0` errors) |
| `npm run lint` | **PASS** (`0` errors, `8` pre-existing warnings, `0` new) |
| `npm run test:pricing-table` | **PASS** (exact quote parity across all `279` text-token models, heavy fields stripped) |
| `structuredData.test.ts` | **PASS** (`6/6`) |
| `test:pricing`, `test:timeline` (4/4), `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:design-system` (9/9) | **PASS** |
| Playwright headless Chrome (`390px` & `1440px`) on `/`, `/pricing`, `/pricing/cheapest-models`, `/pricing/price-history`, `/updates`, `/leaderboard`, `/models`, `/alternatives/gpt-6-2-astra-pro` | **PASS** (all HTTP `200`, `0` horizontal overflow, `0` console/page/hydration errors; verified SSR/hydrated tables `tr: 25` on `/pricing` & `/pricing/cheapest-models`, `tr: 150` on `/pricing/price-history`, `tr: 20` on `/models`, `olLi: 20` on `/updates`, `loading: False` everywhere) |
| Protected files check | `src/data/models.json`, `wrangler.jsonc`, `src/app/robots.ts` **untouched** |
| Public leakage check | `0` occurrences of `data-geo-*`, `seo-geo`, `SEO`, `GEO`, `AEO`, or internal optimization text across exported HTML, `llms*.txt`, `robots.txt`, and `public/data/*.json`; no `out/docs` |

---

## 10. Live Production Limitations & Manual Follow-Ups

- **Not merged or deployed.** Live headers (`X-Robots-Tag` on `/admin` and `/api/*`), SSR tables, structured data fixes, and orphan hub links will take effect only after owner approval, merge to `main`, and Cloudflare Worker deployment.
- **Laboratory vs. field CWV:** Real-user CrUX/GSC Core Web Vitals field data cannot be measured from this sandbox. Confirm in GSC & PageSpeed Insights after deployment.
- **Cloudflare trailing-slash `307` → `301`:** Optional Worker middleware or Cloudflare Redirect Rule if desired (no internal trailing-slash links exist).
- **Remaining heavy RSC payloads:** `/compare` (`1,278.8 KB`) and `/tools/llm-selector` (`1,302.3 KB`) can be slimmed further in a dedicated follow-up, and the two inline `29.6 KB` base64 JPEG `logoUrl`s in `src/data/models.json` can be moved to static image assets with owner approval.

---

## 11. 7 / 14 / 30 / 60 / 90-Day Monitoring Plan

- **Day 0 (Post-Deploy):** Re-verify live HTTP headers (`/admin`, `/api/health`, `/pricing`, `/sitemap.xml`), re-submit `sitemap.xml` in GSC, inspect top 6 URLs via URL Inspection, run Google Rich Results Test + Schema Markup Validator on `/`, `/leaderboard`, `/models/gpt-6-2-astra-pro`, `/models/gpt-oss-safeguard-20b`, `/playground`, and one `/tools/*` page.
- **Day 7:** Confirm zero new 4xx/5xx/soft-404/Schema errors in GSC & Ahrefs Site Audit; verify `/pricing`, `/pricing/price-history`, `/updates`, `/best/*`, `/tiers/*` transition out of `Discovered - currently not indexed`.
- **Day 14:** Review crawl stats (response time, HTML bytes downloaded, discovery vs. refresh balance) and compare indexed URL ratio against baseline.
- **Day 30:** Review 28d GSC queries/pages/positions; evaluate whether overlapping hub pairs (`CNT-01`) show cannibalization and decide on consolidation vs. differentiation; continue P02-05 benchmark/speed citation backfill (`DATA-01`).
- **Day 60:** Check CrUX/GSC Core Web Vitals field data (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1) and revisit `/compare` & `/tools/llm-selector` RSC payload trimming (`PERF-01`).
- **Day 90:** Compare 90d impressions, clicks, CTR, and indexed-page efficiency (impressions per indexable template); prune or deepen low-performing programmatic templates only with evidence and owner approval.
