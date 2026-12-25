# P12 — UI/UX Redesign (Stage 6B Unified Homepage Prototype)

## Checkpoint Recovery & Pivot

- **Recovered prior work:** Draft PR #41 (`design/p12-competitive-prototype-foundation`, frozen commit `5a60c2cee83c009abefdbd1ead137ba4527ba737`), which prepared an isolated competitive prototype harness and route/functionality inventory for three competing concepts (A/B/C).
- **Approved Stage 6B direction:** Rather than competing concepts, build **one unified, high-fidelity, working homepage prototype** directly on `/` in Next.js on branch `design/prototype-unified-homepage`, using real catalog data, canonical pricing math, geometric Precision branding, violet primary accent, equally polished light and dark themes, and strict static-export compatibility.
- **Scope boundary:** Only `/` and homepage-scoped design-system/component files are changed. All other public routes, `src/data/*`, `src/lib/*` pricing/catalog engines, `wrangler.jsonc`, and `src/components/SiteShell.tsx` / `src/app/layout.tsx` remain untouched.

## Design System Foundations (Scoped to `[data-pb-surface="unified-home"]`)

- **Files:** `src/design-system/tokens.css`, `src/design-system/primitives.css`
- **Brand mark:** `src/components/home/PrecisionMark.tsx` (geometric chamfered square, calibrated ledger bars, violet precision node; adapts cleanly to both themes via CSS custom properties).
- **Primary accent:** Violet (`#6D28D9` light / `#7C3AED` interactive fill & `#C4B5FD` text dark).
- **Light theme:** Warm alabaster canvas (`#FAFAF9`), `#FFFFFF` primary surface, `#F3F2EE` subtle surface, `#E5E4DE` border, `#111113` primary ink, `#43434B` secondary ink, `#5C5C66` muted ink.
- **Dark theme:** Obsidian canvas (`#0B0B0E`), `#121216` primary surface, `#18181E` subtle surface, `#262630` border, `#F4F4F6` primary ink, `#C2C2CE` secondary ink, `#9898A8` muted ink. Provider SVG logos sit on a `#F4F4F6` crisp chip in dark mode so monochrome marks stay legible.
- **Status semantics:** Verified teal/emerald (`#0F766E` / `#34D399`), Estimated amber (`#92400E` / `#FBBF24`), neutral unavailable/N/A.
- **Typography:** Existing local Inter variable font + system monospace with `tabular-nums`, tight display tracking (`-0.04em`), balanced headlines.
- **Motion:** Calm architectural easing (`cubic-bezier(0.22, 1, 0.36, 1)`), subtle entrance fade-up and hover transitions; disabled cleanly under `prefers-reduced-motion: reduce`.

## Homepage Architecture & Modules

1. **`src/components/home/UnifiedHomeShell.tsx`** — Light/dark theme state (`promptbill-theme-v1` + `prefers-color-scheme`), sticky single-row header with `Tools` & `Workspace` dropdowns, lazy `⌘K` Command Search modal reusing `loadCatalogIndex`/`findMatchedAlias`, mobile navigation drawer (`<1024px`), bottom quick bar (`<768px`), and structured 4-column footer with sitemap/llms links.
2. **`src/components/home/InteractiveCostEstimator.tsx`** — Monthly Token Cost Simulator powered directly by canonical `evaluateModelForCompareWorkload` (`src/lib/compareEngine.ts`). Supports official vs. cheapest endpoint toggle, 1M/10M/50M presets, input/output sliders, prompt cache hit share, batch API share, honest unsupported-discount disclosures, and deep links to `/compare?models=...&workloadInput=...&workloadOutput=...&cache=...&batch=...`.
3. **`src/components/home/IntelligenceShowcase.tsx`** — Interactive SVG scatter plot (`Quality Score` vs. log-scale `Blended 3:1 Cost`) with true mathematical Pareto frontier curve, keyboard-focusable plot points, pinned model telemetry inspector, filter chips (`All active`, `Open weights`, `Budget`, `Score ≥ 75`), view tabs (`Cost Frontier`, `Quality`, `Value/$`, `Speed`), and synchronized accessible data table.
4. **`src/components/home/PlatformSuiteSection.tsx`** — Tabbed discovery hub (`Core Cost Tools`, `Advanced & Capacity`, `Multimodal & Fine-Tuning`, `Curated Shortlists`), plus Hybrid Application & Playground bridge preserving `#community-playground` and `#llm-playground` anchors (multi-model staging launcher + local-first Workspace links).
5. **`src/components/home/MethodologySection.tsx`** — Live catalog provenance bar (`Verified`, `Estimated`, `Unavailable / N/A`), 3 methodology pillars, and accessible FAQ accordion synchronized with `FAQPage` JSON-LD.
6. **`src/app/page.tsx`** — Server component computing all counts, projections, latest releases, and timeline entries directly from canonical helpers (`getIncludedCatalogModels`, `getActivelyTrackedCatalogModels`, `getRegistryFreshnessSummary`, `buildCatalogTimeline`, `buildCompareModelProjection`).

## Verified Evidence (Final Stage 6B Pass)

- **Branch:** `design/prototype-unified-homepage` (branched from `main` `6fb64e1`).
- **Build & static checks:**
  - `npm run data:build`: 323 models included.
  - `npm run type-check`: exit 0 (0 errors).
  - `npx eslint src/app/page.tsx src/components/home/`: exit 0 (0 errors, 0 warnings).
  - `npm run test:pricing` & `npm run test:timeline`: passed (4/4 timeline).
  - `npm run build:next`: 1,374/1,374 static pages exported, 0 errors, 0 new warnings (only 6 pre-existing warnings in untouched files). `/` route chunk `20.9 kB` (`158 kB` First Load JS).
- **Playwright verification against local static export (`http://127.0.0.1:3105/`):**
  - **Console & page errors:** 0.
  - **Horizontal overflow:** 0 across `1440×900`, `1024×768`, `768×1024`, `390×844`, and `320×568` (`scrollWidth <= innerWidth`).
  - **WCAG AA contrast ratios (measured computed styles):**
    - Light: body `8.6:1`, heading `18.06:1`, muted `6.61:1`, primary button `7.1:1`, secondary button `18.86:1`.
    - Dark: body `10.65:1`, heading `17.89:1`, muted `6.58:1`, primary button `5.7:1`, secondary button `17.01:1`.
  - **Interactive flows:** light↔dark theme toggle + reload persistence; Cost Simulator (`$160.00` default → `$880.00` at 50M Scale → `$747.00` at 50% cache hit); Intelligence Showcase tabs (`VALUE` header confirmed, 10 open-weights rows, 90 SVG plot points); `Ctrl+K` Command Search (8 Claude hits, Escape closes); Tools Multimodal tab switch; Mobile drawer open/Escape close; reduced-motion emulation (`opacity: 1`).
  - **Isolation / zero bleed:** `/pricing`, `/models`, `/compare`, `/tools`, and `/leaderboard` all returned HTTP 200 with `data-site-shell="true"` and no `data-pb-surface="unified-home"`.
- **Polish fixes applied after visual review:**
  - Arranged Cost Simulator quick picks into a symmetric 2×2 grid.
  - Balanced Recent Activity feed height with Latest Active Releases (5 events).
  - Tightened mobile table padding, hid `#` / `Input` / `Output` columns below `sm:` so `Model`, `Score`, and `Blended`/`Value`/`Speed` render without clipping at 390px.
  - Wrapped `Verified {syncDateIso}` with `whitespace-nowrap` so ISO dates never split mid-string on mobile.

## Remaining Limitations

- Prototype styling is intentionally scoped to `/` until owner visual approval; navigating to secondary routes still renders the existing `SiteShell` light theme.
- Community voting (`/api/votes`) and live Turnstile-gated inference (`/api/playground`) are not embedded directly on the static homepage preview; users launch `/playground` or `/compare` via the Multi-Model Staging Launcher.
- Existing P02 catalog evidence gaps documented in `docs/PROGRESS.md` remain unchanged (204 legacy benchmark citations, 234 speed citations, 3 Gemma daily-token limits, limited fine-tuning coverage).
- Live production deployment (`promptbill.online`), Cloudflare Worker API routes, and external automated polling remain untouched and unverified.

## Gate Status

- **Stage 6B:** Approved, merged into `main` via PR #42 (`590c08b`), deployed to `https://promptbill.online/`, and post-deployment audit **PASSED** (0 Critical, 0 High, 1 Medium, 2 Low).

## Stage 7A — Production-Grade Design System (`design/stage-7a-design-system`)

See [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) for full architecture, token tables, and component inventories.

### Stage 6B Audit-Finding Resolutions
1. **Medium — Mobile navigation drawer focus accessibility (`UnifiedHomeShell.tsx`):** Resolved via reusable `Drawer` and `Dialog` primitives (`src/design-system/components/Dialog.tsx`) with automatic focus transfer (`initialFocusRef`), strict `Tab`/`Shift+Tab` focus containment, background `inert` + `aria-hidden="true"` via `[data-pb-inert-target="true"]`, `Escape` close, and focus restoration to trigger. Verified across 3 consecutive open/close cycles in Playwright (20× `Tab`, 5× `Shift+Tab`, 0 escapes).
2. **Low — Intelligence table responsiveness at `768px` & `320px` (`IntelligenceShowcase.tsx`):** Wrapped in accessible `DataTableContainer` (keyboard-focusable scroll region + dynamic edge shadows), moved `Status` column to `lg:table-cell` (fixing `768px` from `729/703` → `703/703`, 0 overflow), and tightened `<360px` cell padding + narrow `Model` cap (fixing `320px` from `316/271` → `271/271`, 0 overflow). Approved `390px` and `1440px` layouts preserved.
3. **Low — Theme discontinuity architecture:** Extracted server-safe `themeScript.ts` and client `useTheme()` (`theme.ts`) supporting `data-pb-surface` across homepage, Stage 7B shell, and showcase while removing root theme attributes on unmount so legacy `SiteShell` routes stay 100% light and isolated.

### Stage 7A Verification & Bundle Comparison
- `npm run type-check`: 0 errors.
- `npx eslint src/design-system/ src/components/home/ src/app/page.tsx dev/design-system/`: 0 errors, 0 warnings.
- `npm run test:design-system` (4/4), `test:pricing`, `test:timeline` (4/4), `test:dedupe`: passed.
- `npm run build:next`: 1,374/1,374 static pages exported, 0 errors, 0 new warnings (6 pre-existing in untouched files). Zero showcase/design-system files in `out/` or `sitemap.xml`.
- **Bundle size (`/`):** Stage 6B `20.9 kB` (`158 kB` First Load JS) → Stage 7A `22.5 kB` (`159 kB` First Load JS) (`+1.6 kB` route chunk / `+1 kB` First Load JS).
- **Local Chrome metrics (same VM):** Stage 6B baseline `domNodes: 1471`, `resources: 23`, `transfer: 1,215,932 B` → Stage 7A `domNodes: 1469`, `resources: 23`, `transfer: 1,227,333 B`. *(External Lighthouse/PageSpeed Insights CLI unavailable in this environment.)*
- **Responsive sweep (`320`, `390`, `768`, `1024`, `1440`, `1920` px, light & dark):** 0 page horizontal overflow.
- **Console errors:** `0` on `/` isolated; `0` on dev-only showcase (`http://127.0.0.1:3107/`, `X-Robots-Tag: noindex, nofollow, noarchive`).
- **Legacy isolation (8 routes navigated from dark `/`):** `/pricing`, `/models`, `/compare`, `/tools`, `/leaderboard`, `/playground`, `/dashboard`, `/methodology` all HTTP 200, `hasSiteShell: true`, `hasPbSurface: false`, `pbHomeTheme: null`, `pbActiveTheme: null`.
- **Polish fix:** Wrapped `AppHeader` mobile menu `IconButton` in `<span className="lg:hidden">` so unlayered `.pb-icon-btn` never overrides Tailwind `lg:hidden` (`shell_hamburger_visible_on_desktop: false`).

### Gate
- **Stage 7A:** Approved, merged into `main` via PR #43 (`73fa39f`, original head `7fd5ca9`), and passed CI (`Workers Builds: promptbill-online`, `ping-indexnow`, `warm-cache`).

## Stage 7B — Professional Application Shell (`design/stage-7b-application-shell`)

See [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) for component APIs, route inventory, and persistence schemas.

### Scope & Architecture
- **Reusable shell (`src/design-system/shell/`):** `appNavigation.ts`, `shellPreferencesStore.ts`, `useShellPreferences.ts`, `AppCommandSearch.tsx`, upgraded `AppShellTypes.ts`, `AppSidebar.tsx`, `AppHeader.tsx`, and `AppShellLayout.tsx`, plus targeted primitive refinements (`Overlay.tsx` fixed right-side `Tooltip` for collapsed rail, `NavigationPrimitives.tsx` responsive single-line `Breadcrumbs`, `FormControls.tsx` `.pb-input-search`, `primitives.css` scoped shell/sidebar/canvas/command-search styles).
- **Information architecture (53 verified `src/app/.../page.tsx` routes, zero invented destinations):** 5 expandable sidebar groups (`Workspace`, `Intelligence`, `Pricing & Tools`, `Provider Hubs`, `Research & Guides`) with longest-prefix active matching; no `/providers` index or `/settings` route invented (handled via verified provider hubs + built-in **Workspace Preferences `Dialog`**).
- **Mobile bottom-nav evaluation:** Analytical screens prioritize vertical table/chart space below `768px`, and the focus-trapped mobile drawer covers all routes. The 4-item mobile quick bar (`/dashboard`, `/models`, `/pricing`, `/calculator`) is therefore **opt-in and OFF by default**.
- **Isolated dev-only prototype (`dev/app-shell/`, `npm run design:app-shell`, port `3108`, `X-Robots-Tag: noindex, nofollow, noarchive`):**
  1. **Dashboard overview** (`/dashboard`): live catalog KPIs (`217` active / `323` included, `28` providers, `334` verified endpoints, `$0.90` median 3:1 blended), interactive top-6 provider coverage chart, recent catalog timeline, and 3 starter workloads computed live via `evaluateModelForCompareWorkload`.
  2. **AI Models catalog** (`/models`): sortable analytical table (`179` active priced text models) with search, provider select, filter chips, up-to-4 comparison selection, evidence badges, and pagination (`15`/page).
  3. **Cost Calculator workspace** (`/calculator`): canonical `evaluateModelForCompareWorkload` simulator with `1M`/`10M`/`50M`/`250M` presets, Official vs. Cheapest Verified toggle, cache/batch sliders, honest unsupported-discount disclosure, and top-5 cost-ranked peer table.
  - Serves `/__home` from `out/index.html` for same-origin theme continuity testing between `/` and the app shell.

### Visual Polish Fixes Caught During Inspection
1. `.pb-sidebar` unlayered `display: flex` overrode Tailwind v4 `hidden lg:flex`, leaving sidebar visible on `768px`/`390px` → fixed via default `display: none` + `@media (min-width: 1024px) { display: flex; }`.
2. `.pb-input` padding overlapped `SearchInput` icon → added unlayered `.pb-input-search` (`padding-inline: 2.35rem`) and aligned `SearchInput` + `Select` via `md:items-end`.
3. `Wide Canvas` / `Wide Table` buttons stayed visible below `xl:` → wrapped in `<span className="hidden xl:inline-flex">`.
4. Activity category badges normalized (`Spec`, `Lifecycle`, `Endpoint`, `Rate`, `Release`, `Benchmark`).

### Verified Evidence (Stage 7B)
- `npm run type-check`: exit 0 (`0` errors).
- `npx eslint src/design-system/ src/components/home/ src/app/page.tsx dev/app-shell/ dev/design-system/`: exit 0 (`0` errors, `0` warnings).
- `npm run test:design-system` (**7/7**), `test:pricing` (**pass**), `test:timeline` (**4/4**), `test:dedupe` (**pass**).
- `npm run build:next`: **1,374/1,374** static pages exported, `0` errors, `0` new warnings (6 pre-existing warnings in untouched files). **Zero** `app-shell`/`design-system`/`showcase` files in `out/` or `out/sitemap.xml`.
- **Bundle size comparison (`/`):** Stage 7A `22.5 kB` (`159 kB` First Load JS) → Stage 7B **`22.5 kB` (`159 kB` First Load JS)** (**`0 kB` delta**).
- **Playwright verification (`http://127.0.0.1:3108/` & `http://127.0.0.1:3105/`):**
  - Console/page/failed-request errors: **`0` / `0` / `0`** on `app-shell` (`3108`) and **`0` / `0` / `0`** on `/` (`3105` `home-only-3105`). *(Legacy `/leaderboard` and `/playground` on static `3105` return expected 404 for Worker-only `/api/votes`.)*
  - Responsive overflow (`320`, `390`, `768`, `1024`, `1440`, `1920` px × light/dark × 3 routes = 36 checks): **`0` overflow**.
  - Sidebar collapse persistence: `"true"` → reload → `"true"`. Expandable group persistence (`Provider Hubs`): `"false"` → click → `"true"` → reload → `"true"`.
  - Collapsed tooltips: hover visible (`"AI Models"`, `left: 63`, `right: 136`, `inViewport: true`) and keyboard focus visible (`true`).
  - `Ctrl+K` Command Search: opens dialog, `"claude"` returns `9` results, `Escape` closes, `Enter` navigates to `/models`.
  - Mobile drawer focus trap (3 consecutive cycles at `390px`): `inert_ok: true`, `escaped: 0`, `restored: true` on all 3 cycles.
  - Theme continuity (`/__home` dark → `/dashboard` dark): `matched: true`. Cross-tab sync (`tab2 → light`): `tab1_synced_to: "light"`.
  - Legacy CSS isolation (8 routes navigated from dark `/`): `/pricing`, `/models`, `/compare`, `/tools`, `/leaderboard`, `/playground`, `/dashboard`, `/methodology` all HTTP `200`, `hasSiteShell: true`, `hasPbSurface: false`, `pbActiveTheme: null`, `pbHomeTheme: null`.
  - Computed contrast: light heading `18.06:1`, primary button `7.1:1`; dark heading `17.89:1`, primary button `5.7:1`.
  - Responsive controls: `hamburger_hidden_on_desktop: true`, `wide_canvas_hidden_on_tablet: true`, `wide_canvas_hidden_on_mobile: true`.

### Remaining Limitations
- Production secondary routes remain intentionally on legacy `SiteShell` until explicit Stage 7B approval and Stage 8 migration.
- Only `Dashboard`, `AI Models`, and `Cost Calculator` are rendered in the isolated dev prototype; other sidebar links display an explicit destination notice pointing to their verified repository route.
- Live Worker API endpoints (`/api/votes`, `/api/playground`) and external automated polling remain outside prototype scope.
- Existing P02 catalog evidence gaps documented in `docs/PROGRESS.md` remain unchanged.

### Gate
- **Stage 7B:** Approved, merged into `main` via PR #44 (`c9b2b6aff1ac95abfdccefa980fe6a74162fefaf`, implementation `ddb95f4`), CI passed (`Workers Builds: promptbill-online`), final review PASS (0 Critical/High/Medium, 2 informational). PR #44 description enriched with verification summary.

## Stage 8A — Production Application Shell Integration (`design/stage-8a-production-shell`)

See [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) for the complete 5-category 53-route classification, component contracts, and Stage 8B–8E migration sequence.

### Scope & Architecture
- **Production shell entry (`src/components/shell/`):**
  - `ProductionAppShell.tsx` (Server Component): imports scoped `tokens.css`, `primitives.css`, and `app-compat.css`; renders `<NavigationProgress />`, `<ProductionAppShellClient />`, and the inline pre-paint theme script `getPrePaintThemeScript('[data-pb-surface="app"]')`.
  - `ProductionAppShellClient.tsx` (`'use client'`): imports `AppShellLayout` directly (never the full barrel) to keep route bundles lean, derives live active path via `usePathname()`, wires `PrecisionMark` home link, and routes `⌘K` command search selections through `useRouter().push()`.
  - `AppShellStates.tsx`: delayed (`180ms`) `AppShellLoading` skeleton and accessible `role="alert"` `AppShellError` boundary wired into `loading.tsx` and `error.tsx` for all three pilot routes.
- **Stage 7B shell upgrades (shared, zero duplication):**
  - `AppShellLayout.tsx` + `primitives.css`: added accessible skip-to-content link (`.pb-skip-link` → `#pb-main-content`), sticky `--site-banner-offset` awareness on `.pb-sidebar` and `.pb-app-header`, automatic route-aware breadcrumb fallback (`resolveAppBreadcrumbs`), and `onCommandNavigate` separation so sidebar `<Link>`s retain native browser behavior.
  - `theme.ts` + `tokens.css`: reference-counted + DOM-surface-checked unmount cleanup (`shouldClearDocumentTheme`) prevents flicker or premature attribute removal across migrated-surface navigations while preserving 100% cleanup when entering legacy `SiteShell` routes; boosted dark/light root overscroll specificity against `:root[data-modality]` and `:root[data-pricing-route]`.
  - `app-compat.css`: targeted semantic-token compatibility styling scoped strictly to `[data-pb-surface="app"] .pb-app-content` (no colour inversion, zero leakage into homepage or legacy `SiteShell` routes), plus responsive `/models` `.directory-controls` filter-grid fix so all 16 filter dropdowns render full-width on desktop and search spans full-width on mobile.
- **Controlled pilot migration (3 routes):**
  - `/models` (`src/app/models/page.tsx` + `loading.tsx` + `error.tsx`) — preserves `generateMetadata`, `CollectionPage`/`BreadcrumbList`/`ItemList` JSON-LD, query-param state, multi-select comparison bar, and `[data-geo-facts]`.
  - `/pricing` (`src/app/pricing/page.tsx` + `loading.tsx` + `error.tsx`) — preserves metadata, `WebPage`/`Dataset`/`BreadcrumbList`/`ItemList`/`FAQPage` JSON-LD, `PricingSectionNav`, `PricingHighlights`, and code-split `LazyLlmPricingTableClient`.
  - `/dashboard` (`src/app/dashboard/page.tsx` + `loading.tsx` + `error.tsx`) — preserves metadata, `PersonalWorkspace`, `WorkspaceBackup`, `DashboardSummary`, and `promptbill-workspace-v2` localStorage compatibility, with contextual `Browse Models` / `Compare Models` header actions.

### Verified Evidence (Stage 8A)
- **Static & unit verification:**
  - `npm run type-check`: exit 0 (`0` errors).
  - Targeted `eslint` (`src/design-system/`, `src/components/shell/`, pilot routes): exit 0 (`0` errors, `0` warnings). Full `npm run lint`: exit 0 (`0` errors, `10` pre-existing warnings in untouched files).
  - `npm run test:design-system`: **9/9** passed (added `shouldClearDocumentTheme` and `resolveAppBreadcrumbs` unit tests).
  - `npm run test:pricing`, `test:timeline` (**4/4**), `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:alert-email` (**15/15**), `test:alert-webhook` (**12/12**), workspace & P03 discovery suite (**26/26**): all passed.
  - `npm run audit:catalog`: 323 models, 0 hard errors. `npm run audit:search`: 1,356 sitemap URLs, 0 issues.
  - `npm run build:next`: **1,374/1,374** static pages exported, `0` errors, `0` new warnings (same 6 pre-existing warnings). Zero `app-shell`/`showcase`/`design-system` files in `out/` or `out/sitemap.xml`.
- **Bundle size comparison (Before vs. Stage 8A):**
  - `/`: `22.5 kB` / `159 kB` → **`20.2 kB` / `160 kB`** (`-2.3 kB` route / `+1 kB` FLJS)
  - `/models`: `11.2 kB` / `140 kB` → **`11.9 kB` / `141 kB`** (`+0.7 kB` route / `+1 kB` FLJS)
  - `/pricing`: `139 B` / `131 kB` → **`1.03 kB` / `138 kB`** (`+0.89 kB` route / `+7 kB` FLJS)
  - `/dashboard`: `139 B` / `135 kB` → **`1.16 kB` / `137 kB`** (`+1.02 kB` route / `+2 kB` FLJS)
  - Shared First Load JS: `103 kB` → **`103 kB`** (`0 kB` delta).
- **Playwright verification against static `out/` export:**
  - Console errors / page errors / failed requests: **`0` / `0` / `0`**.
  - Responsive overflow (`320`, `390`, `768`, `1024`, `1440`, `1920` px × light/dark × 4 routes = 48 checks): **`0` overflow** (`48/48`).
  - SEO preservation (`/`, `/models`, `/pricing`, `/dashboard`): **100% exact match** on `title`, `description`, `canonical`, `og:url`, JSON-LD `@type` lists, and `<h1>`.
  - Theme continuity (`/` dark → `/models` → `/pricing` → `/dashboard`): dark preserved across all transitions with exact active sidebar highlights and breadcrumbs; cross-tab sync (`tab2 → light`) synced `tab1`; system `prefers-color-scheme: dark` resolved automatically; reduced-motion verified (`sidebarTransition: 0s`).
  - Legacy CSS isolation (6/6 routes navigated from dark `/models`: `/tools`, `/compare`, `/methodology`, `/workloads`, `/pricing/cheapest-models`, `/about`): `hasSiteShell: true`, `hasPbSurface: false`, `pbActiveTheme: null`, `pbHomeTheme: null`, `headerCount: 1`, `appHeaderCount: 0`.
  - Pilot functional regressions: `/models?q=claude&sort=score_desc` (`13 of 323 models`, 2-model selection bar → `/compare?models=claude-fable-5-2,claude-opus-5-5`), `/pricing` (25 → 21 Gemini rows, First-Party toggle, Calc link `/cost/gemini-2-5-flash-lite`), `/dashboard` (`Follow Claude Fable 5.2` → reload persistence `1` → `Unfollow` → `0`).
  - Accessibility: skip-to-content focused on first `Tab` & activates to `#pb-main-content`; collapsed sidebar tooltip (`"AI Models"`, `inViewport: true`); collapse/width/group prefs persist across reload; `Ctrl+K` returns `9` Claude hits & closes on `Escape`; mobile drawer focus trap **3/3 cycles** (`inertOk: true`, `escaped: 0`, `restored: true`); computed WCAG AA contrast (`6.33:1`–`18.06:1` light, `6.92:1`–`17.89:1` dark).

### Remaining Limitations & Technical Debt
- Pilot route inner content intentionally uses scoped compatibility CSS (`app-compat.css`) rather than a full component rewrite; full content polish is deferred to post-shell-migration stages.
- On `/models` desktop (`1440px` with expanded `248px` sidebar), long `Alternatives` inline links and `$8.00 / $40.00` price cells wrap narrowly inside the legacy fixed-percentage table colgroup (`25/11/10/...`); expanding to **Wide analytical canvas** or collapsing the sidebar gives full breathing room until Stage 8C/content redesign.
- Remaining 40+ application/editorial routes remain on legacy `SiteShell` until explicit Stage 8A approval and incremental Stages 8B–8E rollout.
- Live Worker API endpoints (`/api/votes`, `/api/playground`), production deployment (`promptbill.online`), and external automated polling remain untouched and unverified.

### Gate
- **Stage 8A:** Complete and verified on `design/stage-8a-production-shell`. **Stop and wait for explicit visual approval before opening a PR, merging to `main`, deploying, or beginning Stage 8B.**
