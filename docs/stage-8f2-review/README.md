# Stage 8F.2 — Pricing Intelligence Review Packet

Scope covers the five approved Stage 8F.2 pricing intelligence routes confirmed in [STAGE-8F-ROUTES.csv](../stage-8f-plan/STAGE-8F-ROUTES.csv). Stage 8F.3 (`/cost/[slug]`, `/tiers/[tier]`) and Stage 8F.4 have not started. This packet is for founder visual review on the draft pull request.

## 1. Release Checkpoint and Baselines

| Reference | SHA / Evidence | Status |
| --- | --- | --- |
| PR #57 merge (`main` / pinned 8F.2 baseline) | `3655b54b2c205d33b9609f868139f79aee0b9e02` (PR head `c0252cefcd9a436edbdc03a6e80c7168efe12d37`, merged `2026-12-29T12:51:01Z`) | Verified |
| Cloudflare production build for PR #57 | [`f83ec526-3a79-4d7b-8af3-ccf81e555297`](https://dash.cloudflare.com/49c92e0771fc4c0e047fa5530b56bea3/workers/services/view/promptbill-online/production/builds/f83ec526-3a79-4d7b-8af3-ccf81e555297) (completed `2026-12-29T12:56:41Z`) | **SUCCESS** |
| Live production smoke (all 4 Stage 8F.1 routes) | Read-only GET probes on `https://promptbill.online` (`/workloads`, `/watchlist`, `/alerts`, `/updates`) | **4/4 PASS** (HTTP `200`, `data-pb-surface="app"`, `legacy_shell=False`, single `<h1>`, exact canonicals, all 5 security headers: `HSTS`, `CSP`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`) |
| Frozen Stage 8F integrated baseline | `13c68fe81e65d084139f3f62cd19ee5a782be8c5` (PR #56) | Recorded for traceability |
| Candidate branch & review pass | `design/stage-8f2-pricing-intelligence` (impl `ec16639`, polish/memo `d41e75f`, review packet `a808923`, plus final targeted Price History performance fix commit on Draft PR #58) | Ready for founder review |

**Build fixture:** Both baseline (`3655b54`) and candidate (`d41e75f`) built with identical deterministic settings: Redis environment variables unset and `openrouter.ai/api/v1/models` intercepted to return HTTP `503` via an external preload shim so both exports exercised the built-in catalog fallback identically.

## 2. Route-by-Route Implementation & Design Decisions

| Route | Component / Rendering | Key Improvements & Preserved Contracts |
| --- | --- | --- |
| `/pricing/cheapest-models` | `PricingFrame` (Server) + `LlmPricingTableClient` (Client) | Preserves exact `< $0.50 / 1M input` active text-token filter (`98` models), exact `$0.50` exclusion, metadata, `ItemList` order, and all controls/defaults. Adds explicit eligibility callout, sub-cent precision via `formatPricingRate`, distinct `Free` indicator on verified `$0.00` (when `paidOnly` unchecked), provider links (`/providers/[slug]`), cost breakdown links (`/cost/[slug]`), verification status/date/source links, `aria-sort`, blended-mix column label, deterministic tie-breaking, keyboard-focusable scroll region, and empty-state `Reset filters`. |
| `/pricing/price-history` | `PricingFrame` (Server) + `PriceHistoryClient` (Client) | Preserves exact `getInitialHistoryRecords()`, `buildProviderRateSummaries()`, JSON-LD, `/api/pricing-history` read contract, and user-initiated manual sync (`GET /api/cron/sync-openrouter-prices?source=ui` only on button click; zero auto-polling). Fixes baseline honesty defects: removes synthetic `'2026-11-28'` fallback date (empty state when unchartable), uses `From $0 (N/A %)` for zero-to-positive transitions, computes `Avg Change` only over comparable positive-baseline multi-point series, labels single-point series `Single snapshot`, switches to discrete dots with dashed guides and explicit non-interpolation caption, adds source breakdown (`Catalog snapshot`, `Archive milestone`, `OpenRouter snapshot`), theme-aware SVG colors, retained-snapshot error notice, `catalogSlugs` validation before linking `/models/[slug]`, and keyboard-accessible `Inspect` / `Clear selection` chronological observation panel. Rows are memoized (`React.memo`) for snappier interaction. |
| `/pricing/ai-subscriptions` | `PricingFrame` (100% Server) | Zero route-owned client JS. Preserves exact 4 US reference plans (`ChatGPT Plus` `$20.00`, `Claude Pro` `$20.00`, `Google AI Pro` `$19.99`, `Perplexity Pro` `$20.00`), exact 3:1 catalog average blended rate, and `~X.XM tokens/mo` break-even math. Clearly separates Section 1 (**Monthly Consumer & Pro Subscription Plans** with explicit `Unverified date`, non-unlimited usage limit notes, annual/tax/regional notices, and no broken `/providers/perplexity` link) from Section 2 (**Illustrative Pay-As-You-Go API Token Equivalent**). |
| `/pricing/image-models` | `PricingFrame` (100% Server) | Zero route-owned client JS. Preserves exact `102`-model catalog scope, metadata, and JSON-LD. Partitions honestly by canonical structured schedule (zero synthetic conversions): **10 verified image generation schedules** (per-image resolution/quality, per-megapixel `flux-2-pro`, image output tokens `gpt-image-2-6-sunburst`), **5 image-modality models without structured per-image schedules** (explicit `Active` or `Deprecated`/`Retired` lifecycle badges, `Unavailable — not published in structured schedule`), and **87 token-billed vision/multimodal models**. Unwrapped source hostnames (`aistudio.google.com`) via `whitespace-nowrap`. Links prominently to `/tools/image-cost-calculator`. |
| `/pricing/video-models` | `PricingFrame` (100% Server) | Zero route-owned client JS. Preserves exact `37`-model catalog scope, metadata, and JSON-LD. Fixes legacy misleading `"37 Active Video-Capable Models"` label to honest counts: **5 verified per-second generation schedules** (Runway 2-second minimum, FLUX.3 audio tiers, Genie 4, Gemini Omni 360p–4K with documented resolution/workflow/audio conditions) and **32 token-billed video-capable multimodal models** (`18 active, 14 deprecated or retired`). Links prominently to `/tools/video-cost-calculator`. |

## 3. Shared Pricing Architecture

Reuses `ProductionAppShell`, Precision tokens, and existing canonical engines without creating a second pricing engine or modifying `src/data/*`:

- **`src/lib/pricingDisplay.ts`** (pure, erasable TypeScript, zero React/DOM/heavy engine imports): `formatPricingRate` (sub-cent precision, `<$0.0001` guard, `0` vs `Unavailable`), `formatPricingUnitLabel`, `formatStructuredUnitSuffix`, `formatPriceChangePct` (decrease/increase/flat/`from-zero`/clamped/unavailable), `classifyHistorySources`, `historySourceLabel`, `extractHostname`, `formatVerificationDate`.
- **`src/lib/__tests__/pricingDisplay.test.ts`**: 4/4 unit tests covering sub-cent, tiny positive, zero, missing, non-finite, zero-to-positive, clamping, source classification, and hostname sanitization.
- **`src/components/pricing/pricing.css`**: Strictly scoped under `[data-pb-surface="app"] .pb-pricing` (light/dark AA contrast, keyboard-focusable scroll region `.pb-pricing-scroll`, evidence pills, inline SVG history colors, reduced-motion safe).
- **`src/components/pricing/PricingFrame.tsx`**: Server Component frame uniting `ProductionAppShell`, Precision `<header data-pricing-hero="true">`, factual metadata row, optional primary CTA, and `PricingSectionNav`.
- **`src/components/pricing/PricingPrimitives.tsx`**: Server-safe `PricingEvidenceBadge` (with `whitespace-nowrap` source links), `PricingRateCell`, `PricingTableRegion`, and `PricingMethodologySection` (semantic `<section>`, avoiding duplicate `contentinfo` landmarks).
- **In-place upgrades:** `PricingSectionNav.tsx` (Precision tokens, preserved `data-pricing-route` root attribute & `prefetch={false}`), `PricingHighlights.tsx` (sub-cent `formatPricingRate` & semantic tokens), `src/app/pricing/error.tsx` (contextual `usePathname()` title/path), `src/app/pricing/price-history/loading.tsx` (`AppShellLoading`), and `src/lib/pricingTableData.ts` (added optional `lastVerified` / `sourceUrl` while keeping `blogPost`, `notes`, `priceHistory`, and `logoUrl` strictly stripped).

## 4. Pricing & Data Integrity Verification

- **Sub-cent & tiny positive rates:** `$0.0375`, `$0.0399`, `$0.003`, `$0.004`, `$0.006`, `$0.0336`, `$0.015`, `$0.0011` preserved verbatim without 2-decimal truncation; positive values `< 0.00005` format as `<$0.0001` (never `$0.00`).
- **Missing vs. verified `$0`:** `null`, `undefined`, `NaN`, and `Infinity` always display `Unavailable` (never `$0`). Verified `$0.00` displays with an explicit `Free` indicator when `paidOnly` is unchecked on Cheapest Models.
- **No incompatible unit mixing:** Cheapest Models strictly enforces active `per_1m_tokens` text models `< $0.50` input (exact `$0.50` excluded). Image and Video pages partition structured schedules by native unit (`per_image`, `per_megapixel`, `per_1m_image_output_tokens`, `per_second`) separately from `per_1m_tokens`.
- **History honesty:** Discrete snapshots only, no fabricated dates or interpolated points; `From $0 (N/A %)` verified via deterministic mocked fixture; `Single snapshot` verified; `Avg Change` denominator matches comparable positive-baseline multi-point series.
- **Subscriptions separation:** Monthly seat fees remain strictly distinct from metered API token rates, with explicit `Unverified date` badges and non-unlimited usage disclosures.
- **Canonical engine parity:** Zero edits to `pricingEngine.ts`, `endpointPricing.ts`, `multimodalPricingEngine.ts`, `src/data/*`, `worker/*`, `wrangler.jsonc`, or `package.json`.

## 5. Verification, Audits & SEO Parity

| Gate | Observed Result |
| --- | --- |
| TypeScript & ESLint | `npm run type-check`: **0 errors**. Source ESLint (`src/ worker/ scripts/`): **0 errors, 8 pre-existing warnings** (same baseline set; `.wrangler/` local dev bundle removed). |
| Unit & Regression Suites | `pricingDisplay` **4/4**, `test:pricing` PASS, `test:pricing-table` **1/1**, `test:design-system` **9/9**, `test:timeline` PASS, `test:compare-registry` **7/7**, `test:compare-modality` **7/7**, `test:dedupe` PASS, `test:dedupe-verdict` PASS, `test:name-cleanup` PASS, `test:alert-email` **15/15**, `test:alert-webhook` **12/12**, plus **209/209** direct `src/lib/__tests__/*.test.ts` (the 3 skipped/failing in raw wildcard run are the 3 esbuild-bundled tests already verified above). |
| Static Export & Build Timing | `npm run build:next`: **1,373/1,373** prerender entries, **1,365** HTML files, **1,358** sitemap URLs, `out/` `293,163,407` → `294,186,088` bytes (**`+0.349%`**, budget `<= +1%`). 3-pair sequential clean builds: baseline `94.55 s`, `95.18 s`, `97.81 s` (med **`95.18 s`**) vs. candidate `96.11 s`, `95.90 s`, `98.25 s` (med **`96.11 s`**) — delta **`+0.93 s` (`+0.98%`)**, budget `<= +10%`. |
| All 7 Repository Audits | All 7 exited `0`: `audit:catalog` (`323` models, `selfDiffUnchangedCount: 323`), `audit:search` (`1,358` URLs, `0` issues), `audit:structured-data` (`0` errors, `14` pre-existing free-tool notes), `audit:visibility` (`0` errors), `audit:compare-quality` (`302` pairs, `10` `missingPriceAny`, `26` `crossModalityMismatches` — exact baseline parity), `audit:compare-registry` (`302` published, `0` retired), `audit:duplicates` (`0` blocking pending items). |
| SEO & Static File Parity | **`seoDiffCount: 0`** across all `1,365` HTML files (titles, descriptions, robots, canonicals, `<h1>`, JSON-LD). **6/6** static files SHA-256 byte-exact (`sitemap.xml`, `robots.txt`, `ads.txt`, `_headers`, `llms.txt`, `llms-full.txt`). Zero review/scratch files leaked into `out/` or `public/`. |
| Cross-Browser Matrix | **Chromium:** **66/66** functional, mocked-fixture (zero-start, single-point, sync error/ok, API 503 retained snapshot), no-JS (`6/6`), skip link, focusable scroll region, theme continuity (`/` ↔ `/pricing` ↔ subroutes ↔ `/about`), WCAG contrast, 200% zoom, 6 Worker 301 redirects, and 9 regression routes PASS; **80/80** responsive checks (`320`–`1920 px` × light/dark × 5 routes) passed HTTP `200`, `data-pb-surface="app"`, exact theme, single `<h1>`, `0` overflow, `0` console/page errors (`footerCount: 0` because `ProductionAppShell` intentionally omits `<footer>` in favor of sidebar utility nav). **Firefox:** **36/36 PASS**. **WebKit:** **36/36 PASS** (plain-HTTP test harness stripped only `Strict-Transport-Security` and `upgrade-insecure-requests`). |

## 6. Performance Comparison vs. Stage 8F Budgets

### Static Gzipped Inventory (`3655b54` → `d41e75f`)

| Route | HTML-linked gzip JS (KiB) | Delta | HTML gzip (KiB) | Delta |
| --- | ---: | ---: | ---: | ---: |
| `/pricing/cheapest-models` | 197.5 → **187.7** | **-9.8** | 30.2 → **31.3** | +1.1 |
| `/pricing/price-history` | 200.0 → **190.0** | **-9.9** | 34.2 → **37.2** | +3.0 |
| `/pricing/ai-subscriptions` | 209.8 → **194.1** | **-15.8** | 15.8 → **16.7** | +0.9 |
| `/pricing/image-models` | 209.8 → **194.1** | **-15.8** | 47.4 → **57.2** | +9.8 |
| `/pricing/video-models` | 209.8 → **194.1** | **-15.8** | 23.5 → **28.5** | +4.9 |
| `/pricing` *(shared hub)* | 186.1 → **187.7** | +1.6 | 49.8 → **52.2** | +2.5 |
| `/` *(unaffected control)* | 207.6 → **207.1** | -0.4 | — | — |
| `/dashboard`, `/compare`, `/playground`, `/workloads`, `/about`, `/404` | — | **-0.2 to -0.4** | — | — |

### Paired Cold Chromium Performance ([PERFORMANCE.csv](PERFORMANCE.csv))

Measured across alternating fresh contexts (`n=5` paired runs per profile on the 5 Stage 8F.2 routes; `n=3` on controls `/pricing`, `/`, `/workloads`, `/about`), cache disabled, exact `promptbill-consent-v1` declined seed, desktop `1440×900` unthrottled, mobile `390×844` with `4×` CPU slowdown + `40 ms` RTT / `10 Mbps` down / `5 Mbps` up (`/pricing/price-history` and `/pricing` refreshed after the targeted performance fix):

- **Speculative prefetch requests (`PF`):** **`0.0 KiB`** across all **36/36** profiles.
- **CLS (p75):** **`0.0000`** across all **36/36** profiles.
- **Cold compressed JS (`JSgz`):** dropped on ALL 5 Stage 8F.2 routes:
  - `/pricing/cheapest-models`: **-30.9 to -110.2 KiB**
  - `/pricing/price-history`: **-50.9 to -144.2 KiB**
  - `/pricing/ai-subscriptions`: **-112.3 to -156.8 KiB**
  - `/pricing/image-models`: **-283.3 to -345.4 KiB**
  - `/pricing/video-models`: **-280.0 to -342.0 KiB**
  - Unaffected controls (`/`, `/workloads`, `/about`): **+0.0 to +0.1 KiB**; shared `/pricing`: **+4.0 to +7.1 KiB** (within `<= +12 KiB`).
- **Peak p75 LCP:** **`1,204 ms`** across all 36 profiles (`/pricing/price-history` `<= 1,188 ms`, `/pricing` `<= 896 ms` — far below the `2,500 ms` budget).
- **Price History `Inspect` Event Timing (post-fix):** mobile `4×` CPU **`120 ms` med / `144 ms` p75** (down from `264 ms` med / `272 ms` p75); desktop **`48 ms` med / `56 ms` p75** (down from `72 ms`).
- **Measurement note on `PERFORMANCE.csv` total transfer column:** Playwright's `resp.body()` returns decoded response bytes when local Wrangler serves compressed HTML/RSC payloads, while JS assets gzipped cleanly. That is why `/pricing` shows decoded total overhead in `PERFORMANCE.csv` whereas actual gzipped `pricing.html` grew by **`+2.5 KiB`** (`49.8 → 52.2 KiB`).

### Reviewable Timing Notes

- **Non-blocking LCP shifts (all `<= 1,204 ms`, well under `2,500 ms`):** `/pricing/price-history` desktop (`188 → 528 ms` light, `176 → 516 ms` dark), `/pricing/image-models` desktop dark (`176 → 500 ms`), and `/pricing/video-models` mobile dark (`392 → 832 ms`).
- The prior mobile `4×` CPU `PriceHistory` `Inspect` Event Timing exception (`264 ms` med / `272 ms` p75) is **resolved** (see Section 6A below).

### 6A. Targeted Performance Review, Pricing Integrity & Visual Assessment

**Root Cause of the Prior `264 ms / 272 ms` `Inspect` Delay**
Controlled Blink `devtools.timeline` traces and `prefers-reduced-motion` A/B runs on mobile `390×844` (`4×` CPU) isolated three compounding causes:
1. **315 individual SVG DOM mutations per hover/inspect** in `src/components/PriceHistoryClient.tsx`: every `hoveredId`/`selectedId` update recomputed path strings and mutated `strokeOpacity`/`fillOpacity`/`strokeWidth`/`r` across 80 `<path>` + ~235 `<circle>` elements.
2. **Compounding interaction with `src/design-system/tokens.css:291-300` under `prefers-reduced-motion: reduce`**: `[data-pb-surface] * { transition-duration: 0.01ms !important; }` turns default `transition: all 0s` into `0.01ms`. Mutating 315 SVG nodes fired **944 DOM transition events** (`315 transitionrun`, `315 transitionstart`, `314 transitionend`; `113.3 ms` `EventDispatch`, `85.8 ms` `UpdateLayoutTree`, `120.1 ms` `Paint`), adding **`~104 ms`** (`rm=reduce: 280 ms med / 288 ms p75` vs. `rm=no-preference: 176 ms med / 184 ms p75`).
3. **Uncontained 150-row table repaint & redundant hover state updates while pinned**: mounting the Observation History panel above the table repainted the entire table scroll wrapper, and `HistoryTableRow` hover callbacks fired even when `selectedId` was already pinned.

**Minimal Corrections Applied (2 files only)**
- `src/components/PriceHistoryClient.tsx`: hoisted chart layout constants, precomputed `chartLines` in `useMemo`, extracted `React.memo` `HistoryChartBaseLayer` wrapped in a single `<g style={{ opacity: activeId ? 0.2 : 1 }}>` with a single `activeChartLine` overlay `<g>`, and guarded `handleHoverEnter`/`handleHoverLeave` via `selectedIdRef` synced in `useEffect`.
- `src/components/pricing/pricing.css`: added `contain: layout style;` to `.pb-pricing-scroll` (preserving unclipped `2px solid` keyboard `:focus-visible` outline) and added `transition: none !important;` for `.pb-history-chart svg` and descendants inside `@media (prefers-reduced-motion: reduce)`.
- Zero edits to `src/design-system/tokens.css`, `src/data/*`, canonical pricing engines, `worker/*`, `wrangler.jsonc`, or `package.json`.

**Controlled Paired Interaction Measurements (`n=5`, baseline `3655b54` vs. pre-fix `a808923` vs. post-fix)**

| Profile | Interaction | Baseline `3655b54` | Pre-fix `a808923` | Post-fix Candidate |
| --- | --- | --- | --- | --- |
| Mobile `4×` `reduce` | `Price changes only` checkbox | `224 ms` med / `232 ms` p75 | — | **`136 ms` med / `144 ms` p75** |
| Mobile `4×` `reduce` | Row `hover` | `48 ms` med / `48 ms` p75 | — | **`48 ms` med / `48 ms` p75** |
| Mobile `4×` `reduce` | `Inspect` pin | *(N/A on baseline)* | `264 / 272 ms` (`perf`); `280 / 288 ms` (trace A/B) | **`120 ms` med / `120 ms` p75** (`120 / 144 ms` in `perf`) |
| Mobile `4×` `reduce` | `Inspect` unpin | *(N/A on baseline)* | — | **`72 ms` med / `72 ms` p75** |
| Mobile `4×` `no-preference` | `Price changes only` checkbox | `240 ms` med / `248 ms` p75 | — | **`136 ms` med / `144 ms` p75** |
| Mobile `4×` `no-preference` | Row `hover` | `48 ms` med / `48 ms` p75 | — | **`40 ms` med / `40 ms` p75** |
| Mobile `4×` `no-preference` | `Inspect` pin | *(N/A on baseline)* | `176 / 184 ms` (trace A/B) | **`128 ms` med / `128 ms` p75** |
| Mobile `4×` `no-preference` | `Inspect` unpin | *(N/A on baseline)* | — | **`72 ms` med / `72 ms` p75** |
| Desktop `1×` `reduce` | `Inspect` pin / unpin | *(N/A on baseline)* | `72 ms` med / `72 ms` p75 (pin) | **`48 / 48 ms` pin** (`48 / 56 ms` in `perf`); **`32 / 32 ms` unpin** |
| Desktop `1×` `no-preference` | Row `hover` | `32 ms` med / `32 ms` p75 | — | **`16 ms` med / `16 ms` p75** |

*Notes:* Transition events dropped **`944 → 20`** (`UpdateLayoutTree` `89.6 → 12.1 ms`, `EventDispatch` `113.3 → 33.4 ms`, `FunctionCall` `78.3 → 31.1 ms`, `Paint` `120.1 → 79.5 ms`). Programmatic `<select>` `select_option` emits `0` pointer Event Timing entries. Baseline `Price changes only` (`232–248 ms` p75) was already slower than post-fix candidate (`144 ms` p75), confirming no interaction regression against `3655b54`.

**Independent Pricing Integrity Audit (9/9 criteria PASS)**
1. **Free vs. unavailable:** Verified `$0.00` displays `Free` when `paidOnly` is unchecked (`Auto Code` on Cheapest Models); `null`/`undefined`/non-finite always display `Unavailable`.
2. **Sub-cent & tiny positive:** `$0.0356`, `$0.0375`, `$0.0399`, `$0.0011`, `$0.023`, `$0.104`, `$0.209` preserved; positive `< 0.00005` renders `<$0.0001`.
3. **Cheapest Models boundaries:** Strict `< $0.50 / 1M input` (`98` economy models, `4` exact-`$0.50` models with `0` leaked slugs, `78` paid-only default).
4. **Zero-to-positive historical changes:** **`2`** real catalog models (`Reflection: Beam 1.0 Contributor`, `ScaleDown: Toolcall`) render `From $0 (N/A %)` with chronological observations in the pinned panel.
5. **Single-point series:** Verified `Single snapshot` handling via deterministic fixture; all `179` static catalog series carry `>= 2` recorded points.
6. **Non-interpolated charts:** `80` SVG `<path>` elements use orthogonal step lines only (`0` Bezier curves `C/Q/S/T/A`, `0` synthetic `2026-11-28` dates).
7. **Subscription verification limits:** All 4 plans display `Unverified date`, explicit non-unlimited usage notes, and remain separated from the illustrative 3:1 API token equivalent.
8. **Incompatible image/video unit separation:** Image (`10` structured / `5` unscheduled / `87` token-billed); Video (`5` per-second / `32` token-billed w/ `18` active / `14` deprecated or retired).
9. **Source & calculator links:** **`283`** internal links across all 5 routes checked against `out/` with **`0` broken**; no broken `/providers/perplexity` link; `/tools/image-cost-calculator`, `/tools/video-cost-calculator`, and `/#estimator` verified.

**Visual Review (all 46 screenshots + 6 refreshed Price History captures + live overlay check)**
- **Confirmed defects:** **`0`**.
- **Optional polish suggestions (non-blocking, Stage 8F.4 candidates):**
  1. Global `src/design-system/tokens.css:298`: change `transition-duration: 0.01ms !important` to `0s` / `transition: none` under `prefers-reduced-motion: reduce` so unrelated Precision surfaces also avoid spurious DOM transition events.
  2. Mobile `390px` `PricingSectionNav`: add a subtle horizontal scroll edge-fade cue where adjacent tab labels clip at the viewport edge.
  3. Desktop `/pricing/price-history`: optionally tighten above-the-fold vertical spacing so more of the SVG chart sits above `900px`.
  4. Reconcile `app-compat.css` vs. `pricing.css` hero/nav selector specificity when `/pricing` is finalized.
  5. Pre-existing behavior: when inspecting a row at index `>= 80` in `computedSeries` (e.g. `Kimi Pro Latest`), the chart dims the 80 plotted series without rendering a solid overlay line for that model (the pinned Observation History panel still shows all observations); consider appending the pinned series to the overlay in a future polish pass.

**Final Assessment Verdict:** **PASS (pending founder visual approval on Draft PR #58).**


## 7. Visual Evidence

### Before & After (20 paired routes × viewports × themes)

| Route | Desktop Light | Desktop Dark | Mobile Light | Mobile Dark |
| --- | --- | --- | --- | --- |
| `/pricing/cheapest-models` | [Before](screenshots/cheapest-models-desktop-light-before.webp) · [After](screenshots/cheapest-models-desktop-light-after.webp) | [Before](screenshots/cheapest-models-desktop-dark-before.webp) · [After](screenshots/cheapest-models-desktop-dark-after.webp) | [Before](screenshots/cheapest-models-mobile-light-before.webp) · [After](screenshots/cheapest-models-mobile-light-after.webp) | [Before](screenshots/cheapest-models-mobile-dark-before.webp) · [After](screenshots/cheapest-models-mobile-dark-after.webp) |
| `/pricing/price-history` | [Before](screenshots/price-history-desktop-light-before.webp) · [After](screenshots/price-history-desktop-light-after.webp) | [Before](screenshots/price-history-desktop-dark-before.webp) · [After](screenshots/price-history-desktop-dark-after.webp) | [Before](screenshots/price-history-mobile-light-before.webp) · [After](screenshots/price-history-mobile-light-after.webp) | [Before](screenshots/price-history-mobile-dark-before.webp) · [After](screenshots/price-history-mobile-dark-after.webp) |
| `/pricing/ai-subscriptions` | [Before](screenshots/ai-subscriptions-desktop-light-before.webp) · [After](screenshots/ai-subscriptions-desktop-light-after.webp) | [Before](screenshots/ai-subscriptions-desktop-dark-before.webp) · [After](screenshots/ai-subscriptions-desktop-dark-after.webp) | [Before](screenshots/ai-subscriptions-mobile-light-before.webp) · [After](screenshots/ai-subscriptions-mobile-light-after.webp) | [Before](screenshots/ai-subscriptions-mobile-dark-before.webp) · [After](screenshots/ai-subscriptions-mobile-dark-after.webp) |
| `/pricing/image-models` | [Before](screenshots/image-models-desktop-light-before.webp) · [After](screenshots/image-models-desktop-light-after.webp) | [Before](screenshots/image-models-desktop-dark-before.webp) · [After](screenshots/image-models-desktop-dark-after.webp) | [Before](screenshots/image-models-mobile-light-before.webp) · [After](screenshots/image-models-mobile-light-after.webp) | [Before](screenshots/image-models-mobile-dark-before.webp) · [After](screenshots/image-models-mobile-dark-after.webp) |
| `/pricing/video-models` | [Before](screenshots/video-models-desktop-light-before.webp) · [After](screenshots/video-models-desktop-light-after.webp) | [Before](screenshots/video-models-desktop-dark-before.webp) · [After](screenshots/video-models-desktop-dark-after.webp) | [Before](screenshots/video-models-mobile-light-before.webp) · [After](screenshots/video-models-mobile-light-after.webp) | [Before](screenshots/video-models-mobile-dark-before.webp) · [After](screenshots/video-models-mobile-dark-after.webp) |

### Representative State & Section Evidence (6 captures)

| State | Screenshot |
| --- | --- |
| Cheapest Models — verified free (`$0.00`) included | [View](screenshots/cheapest-models-desktop-light-free-included-after.webp) |
| Cheapest Models — empty search & Reset filters | [View](screenshots/cheapest-models-desktop-light-empty-after.webp) |
| Price History — pinned keyboard `Inspect` observation panel | [View](screenshots/price-history-desktop-light-inspect-after.webp) |
| Price History — mobile dark sync-error feedback | [View](screenshots/price-history-mobile-dark-sync-error-after.webp) |
| Image Models — mobile dark structured generation schedules | [View](screenshots/image-models-mobile-dark-schedules-after.webp) |
| Video Models — mobile dark structured generation schedules | [View](screenshots/video-models-mobile-dark-schedules-after.webp) |

## 8. Known Limitations & Preserved Follow-Ups

- **Unverified outside local lab:** Real-device Safari over HTTPS and post-deploy field CrUX (LCP/INP) remain unverified until after release. Live OpenRouter/Redis history sync was exercised via mocked responses only (no live production writes or polling).
- **Pre-existing data caveats preserved:** The 4 AI subscription plan fees lack automated provider verification dates in the catalog (labeled explicitly as `Unverified date`). Pre-existing catalog/comparison findings (`10` missing-price pairs, `26` cross-modality pairs, `204` legacy benchmark & `234` speed citation backfills) remain untouched.
- **Stage 8F.1 polish items preserved for Stage 8F.4:**
  1. **(Priority)** Initial desktop cookie banner (`Privacy & Analytics Preferences`) overlapping sidebar footer links and left edge of `/workloads` inputs before dismissal.
  2. Mobile `Updates` workspace tab wrapping onto a second row flush against the tab bar's bottom hairline.
  3. Watchlist `Follow` buttons varying in width by model name length, and desktop `Remove` button wrapping onto its own lower line.
  4. Workloads desktop `Budget and currency` section using 2 of 3 grid columns, leaving an open right-third gap.
  5. Updates category badges sharing uniform blue pill styling across change categories.

## 9. Founder Visual-Review Checklist

- [ ] Review `/pricing/cheapest-models` eligibility callout, sub-cent precision, `Free` vs. `Unavailable`, provider/cost links, and empty reset state in both themes.
- [ ] Review `/pricing/price-history` discrete dot chart, non-interpolation caption, `From $0 (N/A %)` rule, source breakdown, and pinned `Inspect` panel on desktop and mobile.
- [ ] Review `/pricing/ai-subscriptions` separation between flat monthly plans (`Unverified date`, non-unlimited notice) and illustrative 3:1 API token equivalent.
- [ ] Review `/pricing/image-models` 3-group unit separation (`10` structured / `5` unscheduled / `87` token-billed), unwrapped source links, and `/tools/image-cost-calculator` CTA.
- [ ] Review `/pricing/video-models` 2-group unit separation (`5` per-second schedules w/ conditions / `32` token-billed w/ accurate active count) and `/tools/video-cost-calculator` CTA.
- [ ] Confirm acceptance of the resolved mobile `4×` CPU `Inspect` Event Timing (`120 ms` med / `144 ms` p75; desktop `48 ms` med / `56 ms` p75) and non-blocking LCP shifts (`<= 1,204 ms`) before authorizing merge/deployment or Stage 8F.3.
