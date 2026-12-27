# Stage 8D performance review

**PASS.** Deferring the root 404 chrome reduced cold JavaScript transfer on all three routes and improved median time to an interactive input by 75–538 ms across the six viewport/route cases compared with the visual-review draft. The remaining 1.72–5.12 kB of document-referenced gzip JavaScript above main is justified by the shared Precision shell. The measurements support proceeding to founder visual review without further performance work.

This review compares main `96e2f9e`, the visual-review draft at `6a94936`, and the updated draft with the root 404 split at `12272fd`. All three use production static exports from the same Next.js 15.5.31 dependency lock.

## What caused the original increase

The browser receives the root not-found component in the React Server Component payload of successful App Router pages. In main, the three routes and the fallback all use the legacy `SiteShell`. Their HTML can reuse many of the same chunks. The Stage 8D draft adds the Precision shell to the three routes and still serializes the legacy fallback, so fresh loads can pull in both shells.

| Draft chunk or group | Gzipped size | Import or reference |
| --- | ---: | --- |
| `1982-cd2275dd59c51899.js` | 13.74 kB | `ToolWorkspace → ProductionAppShell → ProductionAppShellClient → AppShellLayout`. Precision navigation, theme, drawer, preferences and command search. The shell code already ships on other main routes. |
| `9019-572ee5de5bc8d249.js` | 2.53 kB | `tools` and `playground` loading/error boundaries import `AppShellStates`. These are existing Precision states. |
| `7219-dacbb830f297fe2b.js`, `7472-d340f7d141742ee0.js`, `4520-8f972d11fd243577.js`, `app/not-found-efa466e42c6afeb3.js` | 17.74 kB combined | The legacy root `not-found.tsx → SiteShell` reference includes `BrandMark → next/image`, `NavLink`, `SiteShellIslands`, `PlaygroundNavButton`, `SiteBottomNav` and consent controls. Some of these modules already shipped on the three routes in main. |
| `4512-3d0640053c599807.js`, `4799-acd41b2f99a976c7.js`, `3390-dcedb1a25ff068b2.js`, `app/page-386028dab341e39c.js` | 45.99 kB combined | On Playground, the root fallback’s server-rendered `next/link` Flight reference resolves to the home-page chunk group. It carries provider icons and home modules including `UnifiedHomeShell`, `InteractiveCostEstimator` and `IntelligenceShowcase`. Playground does not import those widgets. The Flight import for module `52619` points to that group. The HTML includes it even though the fallback is hidden. |
| `3879-fd4bebb55fc00816.js` | 35.99 kB | Shared tool dependencies on LLM Selector and Image Cost. Main serves the corresponding large shared group in `7418-afab641516cf09b3.js` (36.69 kB). The regrouped chunk is 0.71 kB smaller. |

Sizes are per-file gzip sizes. Groups may share dependencies and their sizes do not sum to incremental route cost. The framework chunks changed names after rebundling. The React chunk remained 54.36 kB and the other large framework chunk decreased from 47.01 to 46.51 kB. No package, model data, pricing engine, provider or Playground feature was added in this pass.

The browser trace also shows why the original HTML delta was larger than the real Playground transfer penalty. The actual Playground widget was already deferred through `QuerySelection → LazyLLMPlayground` in main (`2259.734be7c9d152969e.js`) and remains deferred in the draft and updated build (`1867.a24c9d6b294a6efd.js`). Model cards use `LazyProviderLogo`. Main downloads the provider icons in `9981-e76b7797cbe21ba2.js` during the session, and the updated draft still loads their counterpart, `4512-3d0640053c599807.js`, when the cards need it. The original draft also forced that icon chunk into the document. The home page entry and its unrelated widget code are absent from the updated Playground trace.

The optimization keeps the root fallback behind an SSR-enabled dynamic client boundary. Valid pages serialize a reference to the small boundary while the actual 404 still renders its existing content, navigation and metadata on the server. The existing Precision command search and workspace preferences do not need a separate interaction-time download. The command search already fetches the catalog when opened. Splitting either UI would add a cold interaction and focus handoff to remove much less eager code than the fallback fix.

## Static export after the fix

| Route | Main | Original draft | Updated draft | Change from original draft |
| --- | ---: | ---: | ---: | ---: |
| Playground | 138.19 kB | 205.62 kB | 143.31 kB | −62.31 kB |
| LLM Selector | 187.86 kB | 208.59 kB | 192.27 kB | −16.32 kB |
| Image Cost | 183.98 kB | 202.03 kB | 185.70 kB | −16.32 kB |

These are the gzip totals for scripts referenced by the document, excluding the `nomodule` polyfill. The home-page script group disappears from Playground. A 1.31 kB `app/not-found-15a71a34fd7bfa12.js` boundary remains on all three routes. Next.js’s own First Load JS estimates on these routes are unchanged by the fix at 130, 179 and 173 kB respectively. The original report’s estimates are therefore insufficient to measure the 404 split.

## Measurements

Chromium 156 uses fresh light-mode contexts with the HTTP cache disabled, 2× CPU throttling, 60 ms of emulated network latency and a 200 kB/s download cap. A local server gzip-compresses text assets identically for the three builds, and the harness blocks external requests. Measurements rotate build order at 390 and 1440 px. Each route, viewport, and build has five timing runs and two separate coverage runs.

The timing runs record first and largest contentful paint, layout shift, time to a hydrated route input, and Chrome’s script CPU time. The hydrated-input measure stops when the route’s enabled primary control has its React change handler. It includes network and framework startup. Chrome’s script CPU time covers both inline and external scripts. A separate V8 precise-coverage pass counts external JavaScript source bytes in executed ranges without putting coverage overhead into the timing results. The measurement window ends 1.2 s after load and input readiness.


Entries below are medians in main → original draft → updated draft order. The 126 completed navigations include 90 timing and 36 coverage samples. One coverage navigation timed out. Its sample was discarded and the remaining runs resumed in a fresh browser with the same throttle and capture window.

### Transfer and execution

| Route | Width | Gzip JS body (kB) | Executed JS source (kB) | All same-origin transfer (kB) | Script CPU (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/playground` | 390 | 226.5 → 238.8 → 197.9 | 263.6 → 286.8 → 262.2 | 465.2 → 436.5 → 388.3 | 515 → 669 → 537 |
| `/playground` | 1440 | 210.6 → 238.8 → 197.9 | 256.8 → 286.8 → 262.2 | 423.3 → 452.3 → 401.2 | 493 → 566 → 490 |
| `/tools/llm-selector` | 390 | 271.3 → 274.6 → 258.3 | 315.3 → 314.1 → 301.0 | 581.5 → 582.5 → 542.7 | 683 → 670 → 705 |
| `/tools/llm-selector` | 1440 | 260.9 → 264.8 → 252.0 | 288.9 → 311.4 → 298.5 | 551.7 → 556.0 → 560.8 | 790 → 612 → 593 |
| `/tools/image-cost-calculator` | 390 | 246.4 → 233.6 → 217.4 | 306.5 → 300.7 → 287.5 | 449.4 → 400.2 → 368.6 | 489 → 534 → 516 |
| `/tools/image-cost-calculator` | 1440 | 210.8 → 233.6 → 217.4 | 277.5 → 298.0 → 284.8 | 362.7 → 400.2 → 368.6 | 498 → 441 → 475 |

### Render and interaction readiness

| Route | Width | Hydrated input (ms) | FCP (ms) | LCP (ms) | CLS | Long-task blocking (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/playground` | 390 | 2328 → 3008 → 2470 | 952 → 1012 → 1016 | 952 → 1012 → 1016 | 0.140 → 0.153 → 0.153 | 241 → 341 → 196 |
| `/playground` | 1440 | 2289 → 2781 → 2301 | 1072 → 1180 → 1024 | 1072 → 1180 → 1024 | 0.058 → 0.077 → 0.077 | 369 → 408 → 322 |
| `/tools/llm-selector` | 390 | 2676 → 2842 → 2720 | 1296 → 1372 → 1280 | 1296 → 1372 → 1324 | 0.001 → 0.000 → 0.000 | 643 → 849 → 732 |
| `/tools/llm-selector` | 1440 | 2767 → 2834 → 2759 | 1408 → 1576 → 1448 | 1408 → 1576 → 1448 | 0.001 → 0.018 → 0.018 | 873 → 920 → 796 |
| `/tools/image-cost-calculator` | 390 | 2192 → 2575 → 2374 | 1244 → 1308 → 1176 | 1244 → 1308 → 1176 | 0.000 → 0.014 → 0.014 | 681 → 619 → 576 |
| `/tools/image-cost-calculator` | 1440 | 2239 → 2514 → 2385 | 1276 → 1428 → 1396 | 1276 → 1428 → 1396 | 0.000 → 0.003 → 0.003 | 703 → 801 → 653 |

The updated draft transferred and executed less JavaScript than the original draft in all six cases. Playground’s compressed JS fell by 40.9 kB at both widths. LLM Selector saved 12.9–16.2 kB and Image Cost saved 16.2 kB. Script CPU rose by about 35 ms in mobile LLM Selector and desktop Image Cost relative to the original draft. Time to a hydrated input and long-task blocking both improved in those cases. Desktop LLM Selector’s total resource transfer rose 4.8 kB while its JavaScript transfer fell 12.9 kB.

The largest remaining input-readiness difference from main was Image Cost at 390 px (2,192 ms on main, 2,374 ms in the updated draft). At 1440 px it was 2,239 ms on main and 2,385 ms in the updated draft. Both are faster than the original visual-review draft. Playground’s mobile layout shift remains 0.153, the same as the original draft. These are controlled lab measurements.

As a check outside the three measured routes, document-referenced JS fell by 12–16 kB on Home, Pricing, Dashboard, Models and Compare relative to the original draft. The legacy About page added 1.73 kB in the same static check. The actual 404 document fell from 184.46 to 116.71 kB.

## Verification

- Both 404 views retained the same content, navigation and robots metadata at 390 and 1440 px with JavaScript enabled or disabled. The hydrated 404 navigates to Tools.
- All 12 affected viewport/theme checks passed, including skip links, command-search model results, focus trapping and Escape focus restoration. Eleven of the 12 screenshot pairs were pixel-identical after theme initialization. The remaining Playground pair differed by 14 antialiasing pixels around provider marks.
- All 19 Stage 8D workflows and 259 repository tests passed. Playground calls used local fixtures. The production export, TypeScript, ESLint and seven audits passed. SEO fields and existing comparison links match across 1,365 HTML files and all 302 published comparison routes. Sitemap, robots, ads.txt and static security headers match main.
