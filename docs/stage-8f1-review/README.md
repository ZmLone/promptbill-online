# Stage 8F.1 Workspace Review

Scope covers four existing routes. Baseline `13c68fe81e65d084139f3f62cd19ee5a782be8c5` was verified against remote `main`. This branch includes planning commit `7593f2b` and its 335-URL manifest. This packet is for founder visual review. [Approved plan](../stage-8f-plan/README.md) · [URL manifest](../stage-8f-plan/STAGE-8F-ROUTES.csv)

## Design and workflows

| Route | Implementation |
| --- | --- |
| `/workloads` | Saved applications come first, with search by name or model, model filtering, original order, and optional date, name or comparable USD cost sorting. The editor groups traffic, billing, currency and budget assumptions. Duplicating a workload opens a new draft with copied inputs and creates a separate baseline on save. Editing preserves the original baseline. Workspace backup links to the existing Dashboard import/export control. |
| `/watchlist` | Model finder and saved-model filters are separate. Each saved model has an accessible rate table with saved and current input/output prices, modification status, and date. Missing entries remain removable. Explicit review advances a snapshot. Pricing remains catalog-sourced and displayed in USD per 1M tokens. |
| `/alerts` | In-app state, threshold and inbox are grouped separately from email availability. The inbox uses the current types, observed dates, source links and dismissal logic. It can filter to deprecations, successor changes, price changes or budget crossings. Email enrollment uses the existing contract and was exercised with fixtures. |
| `/updates` | The dated, server-rendered timeline retains its default newest-first order, source links and model identities. Search, date and change filters, watched-only and optional ascending sort are in view state. The saved snapshot anchor remains available. |

The four routes reuse the existing Precision app shell, CSS tokens and native form controls. Saved-rate tables scroll inside their labeled region when needed. Screen-reader statuses describe pending storage, empty searches, local write failures and inbox state. The Dashboard still owns version-1 workspace backup and confirmation. The Watchlist and Updates pages receive a smaller model projection with the same eligibility and rate values.

## Visual evidence

Fixtures use three stored workloads, three saved models, one dated catalog deprecation, and a prior timeline visit. The screenshots use 1440 × 900 and 390 × 844 CSS px. The local browser is seeded with optional analytics declined. The Stage 8E baseline intentionally renders these four legacy routes light under both stored theme choices.

| Populated route | Desktop light | Desktop dark | Mobile light | Mobile dark |
| --- | --- | --- | --- | --- |
| Workloads | [Before](screenshots/workloads-desktop-light-populated-before.webp) · [After](screenshots/workloads-desktop-light-populated-after.webp) | [Before](screenshots/workloads-desktop-dark-populated-before.webp) · [After](screenshots/workloads-desktop-dark-populated-after.webp) | [Before](screenshots/workloads-mobile-light-populated-before.webp) · [After](screenshots/workloads-mobile-light-populated-after.webp) | [Before](screenshots/workloads-mobile-dark-populated-before.webp) · [After](screenshots/workloads-mobile-dark-populated-after.webp) |
| Watchlist | [Before](screenshots/watchlist-desktop-light-populated-before.webp) · [After](screenshots/watchlist-desktop-light-populated-after.webp) | [Before](screenshots/watchlist-desktop-dark-populated-before.webp) · [After](screenshots/watchlist-desktop-dark-populated-after.webp) | [Before](screenshots/watchlist-mobile-light-populated-before.webp) · [After](screenshots/watchlist-mobile-light-populated-after.webp) | [Before](screenshots/watchlist-mobile-dark-populated-before.webp) · [After](screenshots/watchlist-mobile-dark-populated-after.webp) |
| Alerts | [Before](screenshots/alerts-desktop-light-populated-before.webp) · [After](screenshots/alerts-desktop-light-populated-after.webp) | [Before](screenshots/alerts-desktop-dark-populated-before.webp) · [After](screenshots/alerts-desktop-dark-populated-after.webp) | [Before](screenshots/alerts-mobile-light-populated-before.webp) · [After](screenshots/alerts-mobile-light-populated-after.webp) | [Before](screenshots/alerts-mobile-dark-populated-before.webp) · [After](screenshots/alerts-mobile-dark-populated-after.webp) |
| Updates | [Before](screenshots/updates-desktop-light-populated-before.webp) · [After](screenshots/updates-desktop-light-populated-after.webp) | [Before](screenshots/updates-desktop-dark-populated-before.webp) · [After](screenshots/updates-desktop-dark-populated-after.webp) | [Before](screenshots/updates-mobile-light-populated-before.webp) · [After](screenshots/updates-mobile-light-populated-after.webp) | [Before](screenshots/updates-mobile-dark-populated-before.webp) · [After](screenshots/updates-mobile-dark-populated-after.webp) |

| State samples | Mobile empty or no matches | Mobile storage error |
| --- | --- | --- |
| Workloads | [Before](screenshots/workloads-mobile-dark-empty-before.webp) · [After](screenshots/workloads-mobile-dark-empty-after.webp) | [Before](screenshots/workloads-mobile-dark-error-before.webp) · [After](screenshots/workloads-mobile-dark-error-after.webp) |
| Watchlist | [Before](screenshots/watchlist-mobile-dark-empty-before.webp) · [After](screenshots/watchlist-mobile-dark-empty-after.webp) | [Before](screenshots/watchlist-mobile-dark-error-before.webp) · [After](screenshots/watchlist-mobile-dark-error-after.webp) |
| Alerts | [Before](screenshots/alerts-mobile-dark-empty-before.webp) · [After](screenshots/alerts-mobile-dark-empty-after.webp) | [Before](screenshots/alerts-mobile-dark-error-before.webp) · [After](screenshots/alerts-mobile-dark-error-after.webp) |
| Updates | [Before](screenshots/updates-mobile-dark-empty-before.webp) · [After](screenshots/updates-mobile-dark-empty-after.webp) | [Before](screenshots/updates-mobile-dark-error-before.webp) · [After](screenshots/updates-mobile-dark-error-after.webp) |

The Updates empty state applies the watched-only filter. The error state uses damaged watch data while the public timeline remains readable. The Alerts empty state has in-app alerts enabled on an empty workspace.

## Verification

The full browser matrix ran on `e36d6db`. The final Alerts change `00aa521` passed its scoped browser matrix, and the final export and local Worker were rechecked. The pinned baseline and candidate used the same catalog snapshot and an unavailable OpenRouter/Redis history fixture. Email, contact and Playground interactions were intercepted locally.

| Gate | Observed result |
| --- | --- |
| Build and tests | Production static export completed all 1,373 prerender entries. Standalone TypeScript passed. ESLint reported 8 existing warnings and zero errors. All 259 repository regression checks passed, including pricing, timeline, local data, email/webhook mocks, consent, advertising and Worker compliance. |
| Workspace and regression flows | 17 Chromium check groups passed. Coverage includes v1 and v2 storage, backup download/import/cancel, a corrupt sibling collection, a simulated quota failure, cross-tab edits and refresh, workload duplication and baseline math, watch review, alerts and calendar rollover in two time zones. Regression flows exercised calculator JSON/CSV, comparison save/CSV, directory and provider pages, Dashboard, consent, and mocked contact, enquiry and Playground. The snapshot fragment was rechecked after the first harness asserted the URL before the App Router updated it. |
| Layout and access | 64 populated route/width/theme cases at 320–1920 CSS px, a landscape large-text check, keyboard skip/drawer/table navigation, and 16 populated or error WCAG A/AA axe checks passed. Updates and the root 404 were readable with JavaScript disabled. |
| Static and SEO | All 1,365 HTML paths match the baseline, including the 302 comparisons. Titles, H1s, descriptions, robots, canonicals, social metadata and JSON-LD match. The two Pricing History date fields resolve to the same UTC day. Unchanged routes retain their links, and the workspace retains existing content evidence links. The app shell changes the four routes’ navigation links to its workspace and research structure. Sitemap (1,358 URLs), robots.txt, ads.txt, `_headers` and both LLM discovery files match byte for byte. |
| Local Worker | All 632 sampled canonical URLs returned 200 with expected headers. This includes four workspace routes, 326 cost/tier pages and 302 comparisons. All six compatibility redirects passed bare, slash and query checks. Admin and health noindex, custom 404, pending-registry isolation and disabled email availability were verified. |
| Audits | Seven commands passed. Search and visibility reported zero errors. Structured data reported zero schema errors, with 14 informational eligibility notes. The comparison audit retains the 10 pre-existing missing-price and 26 historical cross-modality pairs. The sole blocking pending entry remains the staged exact `qwen-plus` duplicate, outside the published catalog. |

The change adds no package or runtime dependency. The local axe tool was used from scratch storage. The catalog, pricing engines, Worker, consent, and advertising configuration match the baseline.

## Cold browser performance

The baseline and candidate ran as separate local Workers with the same Chromium version, catalog, browser fixtures, and build settings. The cold runs alternate revision order, create fresh browser contexts with cache disabled, and preserve the same fixture state on each side. Desktop uses 1440 CSS px without throttling. Mobile uses 390 CSS px with 4× CPU slowdown, 40 ms latency and simulated 10 Mbps down / 5 Mbps up. Each of the 16 route, width and theme profiles runs five times per revision.

Cold transfer counts same-origin encoded browser transfers before the scripted interaction, including prefetched requests. The compressed JavaScript column sums gzip sizes of scripts the browser actually requested. The separate HTML-referenced gzip inventory includes declared scripts such as module fallbacks. Time-to-ready waits for the designated local control to become operable. Interaction timing uses Chromium Event Timing for the common edit, snapshot review, pause or show-more action. A zero interaction sample means Chromium emitted no event at its 16 ms recording threshold.

| Route | HTML-linked gzip JS, KiB | Cold gzip JS delta, KiB | Cold transfer delta, KiB | Candidate peak p75 CLS |
| --- | ---: | ---: | ---: | ---: |
| `/workloads` | 177.6 → 182.1 | -28.5 to -28.3 | -95.4 to -57.3 | 0.0000 |
| `/watchlist` | 181.9 → 183.3 | -85.6 to -69.7 | -238.2 to -180.9 | 0.0005 |
| `/alerts` | 180.9 → 185.0 | -84.9 to -69.3 | -217.1 to -161.1 | 0.0005 |
| `/updates` | 181.9 → 183.3 | -69.7 to -1.4 | -157.6 to +2.9 | 0.0000 |

The 160 runs met the HTML-linked and cold JavaScript, cold transfer, and CLS budgets. The candidate showed zero speculative route requests. The overall static export size changed by -0.09%.

Paired timing exceptions requiring founder review

| Route | Profile | Check | Main → candidate, ms |
| --- | --- | --- | ---: |
| `/workloads` | 390 px dark | Median LCP drift | 1276 → 1988 |
| `/workloads` | 390 px dark | p75 interaction above 200 ms | 160 → 232 |
| `/workloads` | 1440 px dark | Median LCP drift | 712 → 888 |
| `/workloads` | 1440 px dark | Median readiness drift | 1406 → 1554 |
| `/watchlist` | 390 px light | Median LCP drift | 1176 → 1468 |
| `/updates` | 390 px light | p75 interaction above 200 ms | 192 → 208 |
| `/alerts` | 390 px light | Median LCP drift | 1080 → 2084 |
| `/alerts` | 390 px dark | Median LCP drift | 1076 → 2212 |

The original workload trace showed mobile CLS around 0.32 as the saved list loaded above the editor. The implementation keeps the editor gated on the same storage read as the saved list. Final workload CLS is below the 0.10 cap at every profile.

The Alerts introduction now renders with the static page while personalized content waits for storage. Alerts was rerun in all four profiles. The median LCP change from the earlier candidate was -508.0 to -172.0 ms. The three other route entries and stylesheets were identical across this rebuild. Their only changed HTML-linked asset was the generated Webpack runtime manifest. The desktop Alerts LCP drift cleared. On mobile, the trace shows the threshold guidance appearing after preferences load as the candidate’s LCP element, while the baseline paints the introductory paragraph. The candidate’s median mobile controls became operable 711 ms sooner in light mode and 535 ms sooner in dark mode.

A separate 390 px dark workload run reported median LCP of 968 → 976 ms. The recorded LCP element types were `P` on main and `P` on the candidate. The diagnostic rerun did not reproduce the original large LCP difference. Both groups are retained.

A separate desktop pass captured executed JavaScript ranges for the four routes. Its profiling overhead is excluded from the timing totals. [Diagnostic and coverage traces](performance-diagnostics.jsonl.gz)

[Full profile medians and p75s](PERFORMANCE.csv) · [Cold request traces](performance-trace.jsonl.gz)

## Independent review and verification (Antigravity)

Reviewed on `design/stage-8f1-workspace-experience` starting from `03611340b22b4164b996d0ccf1c55a6f72a972ed` (source checkpoint `00aa521`, baseline `main` `13c68fe81e65d084139f3f62cd19ee5a782be8c5`). Zero source edits were required.

### Performance investigation verdict: PASS (no genuine regressions)

Two paired cold-Chromium (`159.0.8154.6`) suites ran against local Workers (`8788` baseline, `8789` candidate, both `/api/alert-email` `{"available":false}`, cache disabled, alternating revision order, mobile 390 px with 4× CPU slowdown and 40 ms / 10 Mbps / 5 Mbps throttling): 196 load runs (`lcpHistory`, FCP, DOM geometry, network transfers) plus 58 real-pointer `locator.click()` runs (pre-click LCP/CLS separated from trusted Event Timing).

| Priority / profile | n (paired) | FCP, ms | Pre-click LCP, ms (p75) | Ready, ms | Pre-click CLS p75 | Real-pointer Event Timing med / p75, ms | Cold total transfer, KiB | Prefetch, KiB | Finding |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/alerts` 390 light | 7 (load) / 5 (evt) | 384 → 356 | 384 → 1428 (402 → 1492) | 1942 → 1477 | 0.1478 → 0.0000 | 48 / 48 → 72 / 80 | 484.3 → 266.7 | 108.6 → 0.0 | **LCP-element-switch artifact** |
| `/alerts` 390 dark | 7 (load) | 380 → 324 | 380 → 1424 (398 → 1436) | 1797 → 1456 | 0.1775 → 0.0150* | — | 484.3 → 266.7 | 108.6 → 0.0 | **LCP-element-switch artifact** |
| `/alerts` 1440 light | 5 (load) | 200 → 160 | 200 → 160 (204 → 180) | 385 → 350 | 0.1172 → 0.0328* | — | 428.2 → 266.7 | 70.5 → 0.0 | Faster |
| `/alerts` 1440 dark | 5 (load) | 184 → 180 | 184 → 188 (196 → 204) | 408 → 362 | 0.1172 → 0.0328* | — | 428.2 → 266.7 | 70.5 → 0.0 | Parity |
| `/workloads` 390 dark | 9 (load) / 9 (evt) | 492 → 364 | 440 → 388 (load: 492 → 376) | 2076 → 1762 | 0.0000 → 0.0000 | 88 / 96 → 136 / 136 | 383.9 → 267.4 | 52.2 → 0.0 | **Prior drift did not reproduce** |
| `/workloads` 1440 dark | 7 (load) | 184 → 196 | 184 → 196 (204 → 206) | 429 → 427 | 0.0000 → 0.0000 | — | 325.0 → 267.4 | 14.1 → 0.0 | **Prior drift did not reproduce** |
| `/workloads` 390 light | 5 (load) | 420 → 364 | 428 → 384 (432 → 428) | 2097 → 1692 | 0.0000 → 0.0000 | — | 383.9 → 267.4 | 52.2 → 0.0 | Faster |
| `/workloads` 1440 light | 5 (load) | 176 → 172 | 176 → 192 (180 → 224) | 434 → 441 | 0.0000 → 0.0000 | — | 325.0 → 267.3 | 14.1 → 0.0 | Parity |
| `/watchlist` 390 light | 7 (load) / 5 (evt) | 408 → 364 | 424 → 396 (424 → 428) | 2014 → 1624 | 0.2322 → 0.0000 | 32 / 32 → 64 / 64 | 494.7 → 268.0 | 115.2 → 0.0 | **Prior drift did not reproduce** |
| `/watchlist` 390 dark | 7 (load) | 420 → 384 | 432 → 436 (478 → 450) | 2296 → 1873 | 0.2379 → 0.0003* | — | 496.0 → 268.0 | 115.2 → 0.0 | Faster ready, CLS fixed |
| `/updates` 390 light | 7 (load) / 7 (evt) | 512 → 456 | 516 → 428 | 1377 → 1357 | 0.0000 → 0.0000 | 128 / 140 → 152 / 160 | 284.1 → 272.6 | 14.1 → 0.0 | **Prior >200 ms p75 did not reproduce** |
| `/updates` 1440 light | 3 (evt) | — | 520 → 236 | — | 0.0000 → 0.0000 | 40 / 40 → 64 / 68 | — | — | Zero pre-click CLS, faster |

*\*Load-suite CLS columns included post-action shifts triggered by programmatic `btn.click()`; pre-click CLS in the real-pointer Event Timing suite was `0.0000` across `/alerts`, `/workloads`, `/watchlist` (max `0.0005`), and `/updates` (max `0.0000`).*

- **Alerts 390 px LCP root cause:** On baseline, the intro `<p>` (`343×91 px`, area `31,213 px²`, LCP size `26,180`) is larger than `#price-threshold-help` (`343×60 px`, `20,580 px²`), so LCP locks at FCP (`~380–400 ms`). On candidate, the shortened intro `<p>` (`309×60.4 px`, area `18,670 px²`, LCP size `16,632`) paints **faster** (`356–376 ms`), while `#price-threshold-help` (`273×80.6 px`, area `21,994 px²`, LCP size `20,405`) renders **341–465 ms sooner** than baseline controls and only replaces the intro `<p>` as the LCP element because `20,405 > 16,632`. On 1440 px, the intro `<p>` (`27,069 px²`) stays larger than `#price-threshold-help` (`20,765 px²`), so desktop LCP is `160–188 ms`. No copy or code manipulation was applied.
- **Workloads, Watchlist and Updates:** None of the earlier timing exceptions reproduced under controlled paired runs. Real-pointer Event Timing maxes were `152 ms` (`/workloads` 390 dark, 9/9 runs `<200 ms`) and `168 ms` (`/updates` 390 light, 7/7 runs `<200 ms`).

### Additional verification completed in Antigravity

- **Visual and functional matrix (Chromium `159.0.8154.6`):** `62/62` checks passed across populated, empty, unavailable-model and malformed-storage states at 390/1440 px in both themes, covering workload duplicate/edit/delete focus/independent baselines/compare URL privacy, watchlist non-mutation on visit/review/remove focus/corrupt sibling survival, alerts preferences/threshold/filter/dismiss focus/email-unavailable distinction, updates search/chronology/since-last-visit/watched-only/evidence links/`#saved-snapshot`, cross-route theme persistence, keyboard mobile drawer Escape and `ws-scroll`, and Dashboard backup export/cancel/malformed reject. Independent visual browser review reported zero defects, zero overflow, and crisp contrast in both themes. Non-blocking polish notes: mobile `Updates` tab wraps to a second row flush against the hairline; initial desktop cookie banner overlaps sidebar footer links before dismissal; Watchlist `Follow` buttons vary width by model name and desktop `Remove` sits on its own lower line; Updates category badges share uniform blue styling; Workloads `Budget and currency` uses 2 of 3 grid columns on desktop.
- **Cross-engine smoke (local Worker `8789`):**
  - **Firefox `159.0`:** **`25/25` PASS** (5 routes × 2 viewports × 2 themes + 5 core interactive flows; zero console/page errors, zero overflow).
  - **WebKit `27.2`:** **`25/25` PASS** (same matrix; test harness stripped only `Strict-Transport-Security` and `upgrade-insecure-requests` so plain-HTTP `127.0.0.1:8789` would not trigger local TLS upgrades; all other CSP directives preserved).
- **Comparative clean-build duration (`npm run build:next`, 3 sequential clean builds each, `.next`/`out`/`public/data` cleared before each run):**
  - Baseline `13c68fe`: `169.85 s`, `159.42 s`, `160.75 s` → median **`160.76 s`** (`out/`: `293,482,901` bytes, `1,365` HTML, `3,271` files).
  - Candidate `0361134`: `170.09 s`, `161.49 s`, `162.95 s` → median **`162.95 s`** (`out/`: `293,321,559` bytes, `1,365` HTML, `3,277` files).
  - Delta: **`+2.19 s` (`+1.36%`)**, well inside the `<= +10%` budget (`-0.05%` total `out/` size).
- **Read-only live production smoke (Stages 8D and 8E on `https://promptbill.online`, `2026-12-29T11:55:25Z`):** **`11/11` sampled public GET probes PASS** — `/pricing`, `/dashboard`, `/tools`, `/tools/image-cost-calculator`, `/playground` returned HTTP `200` (`data-pb-surface="app"`); `/about`, `/methodology`, `/best-llms-for-coding`, `/privacy-policy`, `/advertise` returned HTTP `200` (`data-pb-surface="editorial"`); `/enquiry` returned HTTP `301` → `https://promptbill.online/advertise#advertise-enquiry-form`. Those sampled probes confirmed HSTS, CSP, `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, single `<h1>`, exact canonicals, and zero internal leaks on the fetched HTML/headers. This smoke check does **not** cover exhaustive crawling, POST/write paths, interactive client flows, or authenticated routes.

## Limitations

Prior Codex workspace limitations (Firefox/WebKit proxy blocks, comparative clean-build duration, and Stage 8D/8E read-only GET probes) were resolved in Antigravity above. Remaining limitations preserved for post-deploy observation: WebKit `27.2` ran against plain HTTP `127.0.0.1` with only HSTS and `upgrade-insecure-requests` stripped in the test harness; **real-device Safari over HTTPS** and **post-deploy production field performance (CrUX INP/LCP)** remain unverified until after release. All browser timings reflect this local lab environment.

## Founder approval and final release gate

- **Approval date:** 2026-12-29.
- **Approved scope:** Stage 8F.1 visual implementation across `/workloads`, `/watchlist`, `/alerts`, and `/updates` (source checkpoint `00aa521`, independent review head `76aed8c4c5aeb171acea72325fa47ce9d818192a`).
- **Accepted trade-offs:** Founder accepted the documented Alerts mobile LCP-element-switch trade-off, the remaining non-blocking timing differences, and the independent technical/performance verification.
- **Accepted minor polish items deferred to Stage 8F.4:**
  1. **(Priority)** Initial desktop cookie banner (`Privacy & Analytics Preferences`) overlapping sidebar footer links and the left edge of `/workloads` inputs before dismissal.
  2. Mobile `Updates` workspace tab wrapping onto a second row flush against the tab bar's bottom hairline.
  3. Watchlist `Follow` buttons varying in width by model name length, and desktop `Remove` button wrapping onto its own lower line.
  4. Workloads desktop `Budget and currency` section using 2 of 3 grid columns, leaving an open right-third gap.
  5. Updates category badges sharing uniform blue pill styling across change categories.
- **Remote `main` reconciliation & diff audit:** Pinned Stage 8F baseline is `13c68fe81e65d084139f3f62cd19ee5a782be8c5`; latest fetched `origin/main` is `d26b6bfc9ce0c39ae439349fcffab4c800c533a2` (one automated commit updating only `src/data/pending-registry.json`, which also cleared the staged `qwen-plus` entry on `main`). PR #57 touches zero files in `package.json`, `package-lock.json`, `wrangler.jsonc`, `worker/`, or `src/data/`, and merges conflict-free (`MERGEABLE` / `CLEAN`).
- **Cloudflare Workers preview on `76aed8c4c5aeb171acea72325fa47ce9d818192a`:** **`Workers Builds: promptbill-online` — PASS** (`3m16s`, completed `2026-12-29T12:41:24Z`, build `6627cbf3-6203-484f-9036-8f75a8069479`).

## Founder visual-review checklist

- [x] Confirm the saved list and editor order on Workloads, then try Edit, Duplicate and the backup link.
- [x] Read an input/output rate comparison in both themes. Review one changed snapshot and check removal focus.
- [x] Confirm the distinction between in-app settings and email delivery availability. Check the threshold form, filter and dismiss action on mobile.
- [x] Review chronology and source links on Updates, then open the saved snapshot anchor.
- [x] Check the empty, unavailable and malformed-storage states at 390 px, and cross-route theme behavior at 1440 px.
- [x] Review the performance results and any measured trade-offs before approving this draft.

Stage 8F.1 is **founder-approved** and PR #57 is **ready for review** (merge, production deployment, and Stage 8F.2 require separate authorization).


