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

## Limitations

Firefox and WebKit are unavailable in this workspace. The Playwright browser downloads were denied by the workspace proxy. Cross-engine smoke remains unverified. The final export took 204.66 s while local checks were also running. The three paired clean builds required for a comparative build-duration verdict were not run. The local browser results measure this lab environment.

## Founder visual-review checklist

- [ ] Confirm the saved list and editor order on Workloads, then try Edit, Duplicate and the backup link.
- [ ] Read an input/output rate comparison in both themes. Review one changed snapshot and check removal focus.
- [ ] Confirm the distinction between in-app settings and email delivery availability. Check the threshold form, filter and dismiss action on mobile.
- [ ] Review chronology and source links on Updates, then open the saved snapshot anchor.
- [ ] Check the empty, unavailable and malformed-storage states at 390 px, and cross-route theme behavior at 1440 px.
- [ ] Review the performance results and any measured trade-offs before approving this draft.

Stage 8F.1 is the scope of this review. Earlier production smoke remains **UNVERIFIED** because of the workspace proxy.
