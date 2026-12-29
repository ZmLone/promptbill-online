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

The verified source checkpoint is `e36d6db`. The pinned baseline and candidate used the same catalog snapshot and an unavailable OpenRouter/Redis history fixture. Email, contact and Playground interactions were intercepted locally.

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

The paired cold Chromium run is in progress. The baseline and candidate use separate local Workers serving the pinned static exports.

## Limitations

Firefox and WebKit are unavailable in this workspace. The Playwright browser downloads were denied by the workspace proxy. Cross-engine smoke remains unverified.

## Founder visual-review checklist

- [ ] Confirm the saved list and editor order on Workloads, then try Edit, Duplicate and the backup link.
- [ ] Read an input/output rate comparison in both themes. Review one changed snapshot and check removal focus.
- [ ] Confirm the distinction between in-app settings and email delivery availability. Check the threshold form, filter and dismiss action on mobile.
- [ ] Review chronology and source links on Updates, then open the saved snapshot anchor.
- [ ] Check the empty, unavailable and malformed-storage states at 390 px, and cross-route theme behavior at 1440 px.
- [ ] Review the performance results and any measured trade-offs before approving this draft.

Stage 8F.1 is the scope of this review. Earlier production smoke remains **UNVERIFIED** because of the workspace proxy.
