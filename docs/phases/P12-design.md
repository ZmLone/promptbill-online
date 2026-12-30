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
- **Stage 8A:** Approved, merged into `main` via PR #45 (`a2880adaa7aa821736fff17fde54c9c548f3baa1`, implementation `47f0c56`), CI passed (`Workers Builds: promptbill-online`), deployed to `https://promptbill.online/`, final review PASS.

## Stage 8B — Model and Provider Intelligence Redesign (`design/stage-8b-model-intelligence`)

See [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) for updated route migration inventory and shared-component isolation contracts.

### Scope & Architecture
- **Route families redesigned (3 families, 352 static routes):**
  1. **`/models`** (`src/app/models/page.tsx`, `src/components/ModelsDirectoryClient.tsx`): Editorial Precision header with real 4-card catalog telemetry (`323` tracked / `213` active, `29` creator labs / `61` hosts, `314` verified records, `$0.03/1M` lowest paid output + `20` verified free offers); compact primary filter bar (Search + Developer + Modality + Sort + collapsible `Filters` drawer keeping the table above the fold); Comfortable/Compact density toggle; 9-column analytical desktop table (`Model & Identity`, `Developer / Hosts`, `Context / Out`, `Capabilities`, `Score` with violet bar, `Speed`, `In / Out · $/1M`, `Evidence & License`) fitting unclipped at `1440px` + polished mobile cards; preserves 100% URL query params, alias matching, tri-state capability legend, copy/share, and up-to-6 compare staging bar.
  2. **`/models/[slug]`** (`323` static pages — `src/app/models/[slug]/page.tsx`, `loading.tsx`, new `error.tsx`, `ProvidersAndEndpoints.tsx`, `ModelChartsSuite.tsx`, `ModelFaqSection.tsx`, `ShareChartAction.tsx`, `LazyProvidersAndEndpoints.tsx`, `LazyModelChartsSuite.tsx`): Migrated directly to `ProductionAppShell` (leaving shared `ModelDetailShell.tsx` untouched for `/compare/[slug]`). Always-visible crawlable overview, 4-card KPI strip (`Input` w/ cache & batch, `Output` w/ 3:1 blended, `Benchmark Score` w/ `Score/$` or honest missing state, `Throughput` w/ single-pass/unavailable), explicit **Long-Context Pricing Tier** callout when present, compatible calculator links, lifecycle/successor banner, `ProvidersAndEndpoints` workload re-evaluation table + **Recorded Pricing History** sub-table, dark/light semantic `ModelChartsSuite` (Pareto Efficiency, 30-Day Spend, 240-Token Latency, Live Stream Race), **Domain Benchmark Breakdown**, **Source Attribution & Freshness** evidence panel (`pricingProvenance`, `benchmarkProvenance`, `speedProvenance`), Aliases, Peer Comparisons, Editorial Deep Dive, and `ModelFaqSection`.
  3. **`/providers/[provider]`** (`28` static pages — `src/app/providers/[provider]/page.tsx`, new `loading.tsx`/`error.tsx`, `src/components/ProviderHubClient.tsx`): Migrated from `SiteShell` to `ProductionAppShell`. Provider Identity header (`ProviderLogo`, canonical summary, single-row scrollable 28-lab switcher), 4-card real portfolio KPI strip (`Model Portfolio`, `Active Input Range`, `Top Benchmarked`, `Peak Throughput` — zero invented rankings), redesigned 3-panel `ProviderHubClient` workbench (Monthly Spend Calculator with `.pb-slider`, light/dark SVG Intelligence vs. Cost scatter plot, Portfolio Takeaways), intent search (`"cheapest"`, `"fastest"`), status pills, collapsible category tables & mobile cards, floating compare bar, Third-Party Hosted Models table, and Provider FAQ.
- **Shared hardening & isolation:**
  - `src/components/shell/AppShellStates.tsx`: Added direct `tokens.css` & `primitives.css` imports (resolving Stage 8A Low #1 cold-transition styling).
  - `src/design-system/primitives.css`: Added `position: relative` to `.pb-scroll-x` (+ `relative` on capability badges) so `.sr-only` spans inside horizontally scrolling tables never inflate `documentElement.scrollWidth`.
  - `src/design-system/shell/app-compat.css`: Scoped Precision overrides under `[data-pb-surface="app"] .pb-app-content` for shared `ModelStickyNav`, `ModelVoteButton`, and `MarkdownContent` so `/compare/[slug]` and `/playground` remain 100% unaffected.

### Visual Polish Fixes Caught During Inspection
1. `.sr-only` inside `ProvidersAndEndpoints` capability badges escaped `.pb-scroll-x` on `/models/[slug]` at `320`–`1024px` (`scrollWidth: 903–1200`) → fixed via `position: relative` on `.pb-scroll-x` and capability spans (`0` overflow across all 6 widths).
2. `ModelStickyNav` (`.section-links--bar`) inherited light background from `navigation.css` in dark mode → cleared background/border strictly under `[data-pb-surface="app"] .pb-app-content .section-links--bar`.
3. `/models` desktop table clipped the 9th column (`Evidence & License`) slightly at `1440px` and sat `OpenAI` + `1 serving host` inline when `family` was null → tightened column min-widths (`min-w-[920px]`) and made provider link `block`.

### Verified Evidence (Stage 8B)
- **Static & unit verification:**
  - `npm run type-check`: exit 0 (`0` errors).
  - Targeted `eslint` on all 16 Stage 8B TSX files: exit 0 (`0` errors, `0` warnings). Repo-wide `npm run lint`: exit 0 (`0` errors, `9` pre-existing warnings in untouched files).
  - `npm run test:design-system` (**9/9**), `test:pricing`, `test:timeline` (**4/4**), `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`: all passed.
  - `npm run audit:catalog`: `323` models, `0` hard errors (`441` pre-existing provenance warnings unchanged).
  - `npm run audit:search`: `1,356` sitemap URLs checked, `0` issues.
  - `npm run build:next`: **1,374/1,374** static pages exported (`323` `/models/[slug]` pages, `28` `/providers/[provider]` pages — exact match to `a2880ad` baseline; zero prototype leakage).
- **Bundle size comparison (Baseline `a2880ad` vs. Stage 8B):**
  - `/`: `20.2 kB` / `160 kB` → **`20.2 kB` / `160 kB`** (`+0.0 kB` / `+0.0 kB`, untouched)
  - Shared First Load JS: `103 kB` → **`103 kB`** (`+0.0 kB`)
  - `/models`: `11.9 kB` / `141 kB` → **`13.8 kB` / `142 kB`** (`+1.9 kB` route / `+1 kB` FLJS)
  - `/models/[slug]`: `13.0 kB` / `156 kB` → **`15.8 kB` / `158 kB`** (`+2.8 kB` route / `+2 kB` FLJS)
  - `/providers/[provider]`: `6.83 kB` / `133 kB` → **`9.75 kB` / `152 kB`** (`+2.92 kB` route / `+19 kB` FLJS — migrating from legacy `SiteShell` to `ProductionAppShell`)
- **Playwright verification against static `out/` export (`22` screenshots):**
  - Console errors / page errors / hydration warnings / unexpected failed requests: **`0` / `0` / `0` / `0`** (`57` expected Worker-only `/api/votes` 404s in static-only preview cleanly separated).
  - Responsive overflow (`320`, `390`, `768`, `1024`, `1440`, `1920` px × light/dark × `/models`, `/models/gpt-6-2-astra`, `/providers/openai` = 36 checks): **`0` overflow** (`36/36`).
  - Representative model coverage verified: complete (`/models/gpt-6-2-astra`), missing benchmark (`/models/gpt-6-astra-pro`), 8 endpoints (`/models/glm-5-3-flash`), long-context tier (`/models/gpt-6-1-terra`), image modality (`/models/gemini-nano-banana-2-1`), audio/preview (`/models/lyria-3-pro-preview`), superseded + successor (`/models/gpt-6-1-sol-pro`); plus `/providers/openai`, `/providers/anthropic`, `/providers/google`.
  - SEO parity (`10/10` routes vs. `a2880ad` baseline): **100% exact match** on `title`, `description`, `canonical`, `og:url`, JSON-LD `@type` lists, and `<h1>`.
  - Functional regressions: `/models` (`323 → 6` on `gpt-6-2`, `?q=gpt-6-2` URL sync, `Filters` drawer, `Compact` density, 2-model compare link `/compare?models=gpt-6-2-astra-pro,gpt-6-3-astra`, `Clear all → 323`); `/models/gpt-6-2-astra` (`$18.00 → $50.00` workload re-evaluation, `Code & Agents (6:1)` preset, provenance panel, Terra long-context callout, Sol Pro superseded banner); `/providers/openai` (`$1,280.00/mo → $4,400.00/mo` Scale preset, `"cheapest"` intent sort, `Active` pill `31 of 72 models`, compare bar).
  - Accessibility & contrast: skip-to-content on first `Tab`, mobile drawer open + `Escape` close; WCAG AA contrast light `18.06:1` / `6.33:1` / `7.1:1`, dark `17.89:1` / `6.92:1` / `5.7:1`.
  - Homepage & legacy route isolation: `/` retains `data-pb-surface="unified-home"` & dark theme; `5/5` legacy routes (`/compare`, `/leaderboard`, `/tools`, `/methodology`, `/compare/gpt-6-2-astra-vs-gpt-6-1-sol`) clean (`hasAppSurface: false`, `activeThemeAttr: null`).

### Remaining Limitations & Technical Debt
- Comparison pages (`/compare`, `/compare/[slug]`, `/compare/providers/[slug]`), `/leaderboard`, `/alternatives*`, calculators (`/tools/*`), `/playground`, and workspace sub-routes remain on legacy `SiteShell`/`ModelDetailShell` until Stage 8C+.
- `/models/[slug]` live community upvote counts (`/api/votes`) return HTTP 404 in static-only preview (Worker-backed in production).
- Existing P02 catalog provenance gaps (204 benchmark citations, 234 speed citations, 3 unitless Gemma `tpdLimit` strings) are intentionally left untouched in this UI stage.
- Production deployment (`promptbill.online`) remains unverified until PR approval and Cloudflare deployment.

### Gate
- **Stage 8B:** Merged in PR #46 at `97ad91e`. The verification above records the historical branch checkpoint.


## Stage 8C — Comparison and Benchmark Intelligence

- Migrates `/compare`, model pair reports, provider matchups, `/leaderboard`, and both alternatives routes to Precision and `ProductionAppShell`.
- Adds workload cost and recorded benchmark visualization, arbitrary whole-number cache and batch inputs, a keyboard-friendly model picker, and selectable provider deployments with source and verification details.
- Adds benchmark source links and a verified benchmark filter to rankings, plus modality filtering and pagination to alternatives discovery. The screens read the current registry, pricing, compatibility, ranking, and evidence projections.
- All 302 published pair IDs and paths are present. Lifecycle Phases 3 and 4 remain pending.

### Verification

- Baseline `de7bfb7` and implementation `8fcffa8` both exported **1,373/1,373** static pages. TypeScript, ESLint (eight existing warnings), pricing, pricing-table parity, comparison registry (7), modality (7), discovery (9), and design system (9) passed.
- Catalog, search, visibility, structured-data, comparison quality, and registry audits passed. The quality audit retained 26 historical cross-task pairs and 10 pairs with missing price fields. Both counts match the baseline.
- **643/643** affected routes matched the baseline's title, H1, description, robots, canonical, social metadata, JSON-LD and historical pair links. `sitemap.xml` matched byte for byte across 1,358 URLs. Registry source data and IDs were identical.
- Chromium checked light and dark at 320, 390, 768, 1024, 1440 and 1920 px across seven representative pages. The 84 layouts had zero horizontal overflow or clipped panels. Verified six-model selection and restoration, local saves, CSV download, custom percentages, workload costs, unavailable scores, incompatible categories, ranking and alternative filters, skip link, picker focus restoration and mobile navigation.
- Provider deployment selection uses featured text models and a fixed 3:1 reference mix at 1M, 10M or 100M tokens. Current leaderboard records have no scored models that qualify for the verified benchmark filter, so the filter displays an empty state. Community counts used a read-only fixture during static browser checks. A proxy HTTP 403 blocked direct production verification.
- First Load JS (baseline → Stage 8C), in kB.

| Route | Baseline | Stage 8C |
| --- | ---: | ---: |
| `/compare` | 149 | 154 |
| `/compare/[slug]` | 151 | 156 |
| `/compare/providers/[slug]` | 127 | 139 |
| `/leaderboard` | 141 | 145 |
| `/alternatives` | 129 | 130 |
| `/alternatives/[slug]` | 142 | 144 |
| Shared | 103 | 103 |

### Final release review (2026-12-26)

- Founder's desktop and mobile design approval is recorded for [PR #53](https://github.com/ZmLone/promptbill-online/pull/53). The release review compared the PR with the latest remote `main` at `de7bfb7`.
- Leaderboard rate cells use `formatTokenPrice`, including cached prices and mobile cards. Tests confirmed Command R7B's `$0.0375` input rate on desktop and mobile. Modality changes reset sorts whose metric is unavailable in the new view.
- Benchmark bars identify their denominators and show the evidence beside the scores. The leaderboard labels its catalog scale, the workload comparison labels the highest selected score and cost, and pair reports use a fixed 0–100 domain scale. Missing and incompatible scores remain unavailable.
- Verified 259 tests across 47 test files, TypeScript, ESLint with eight pre-existing warnings, 1,373 generated pages, six successful audits, 84 responsive layouts and 14 browser interactions. The release fixes leave First Load JS at the visual-review measurements above. Browser checks use the local export and a read-only votes fixture.
- All 1,365 exported HTML files match the baseline route inventory, checked metadata, H1, JSON-LD and historical comparison links. All 302 registry pairs are published with no retired pairs. Sitemap, robots, ads.txt and static headers match byte for byte. Worker, registry, catalog, consent and advertising configuration match main. The static export contains zero live ad elements.

### Gate

The founder approved the Stage 8C desktop and mobile visuals on 2026-12-26. [PR #53](https://github.com/ZmLone/promptbill-online/pull/53) merged at `a9b6141956e4a6d6d7ccb207d5b1227e23cd495e`. The founder confirmed production deployment.


## Stage 8D — Professional Tools, Calculators and Playground

Scope covers the 15 Tools and Playground routes in the [design inventory](../DESIGN_SYSTEM.md), plus `/pricing` and `/dashboard`. The design implementation was verified at `8afc6c8` against main `96e2f9e`. Tools and Playground use the Precision production shell. Calculators still use the existing pricing, evidence, persistence and export contracts. Pricing and Dashboard complete the content work in their Stage 8A shells.

The implementation corrects clipped Agent + RAG and Rate Limit controls, improves keyboard access to wide tables, restores selected-preset contrast, preserves sub-cent token-rate display and distinguishes unavailable Dashboard spend from zero. No calculation engine changes were needed.

Verification passed for both static exports, TypeScript, ESLint, 259 tests, seven audits, 204 responsive layouts and 19 browser workflows. All 1,365 HTML files retain checked SEO fields and historical comparison links. The registry remains at 302 published and zero retired pairs. Playground browser interactions used mocked responses and the existing Worker compliance suite passed.

The [review report and screenshots](../stage-8d-review/README.md) cover the route inventory, performance comparison and founder visual checklist. The founder approved all 17 routes and accepted the documented performance trade-offs at `ecbb49c`.

The final performance pass at `12272fd` defers the legacy root 404 shell while keeping the exported 404 available without JavaScript. The [performance review](../stage-8d-review/PERFORMANCE.md) records the chunk trace, cold browser measurements and visual parity checks. GitHub recorded the owner merge of [PR #54](https://github.com/ZmLone/promptbill-online/pull/54) at `3fa5d45` before the final verification. The merged tree matches the approved revision. See the [release verification](../stage-8d-review/RELEASE.md) for the final check results.


## Stage 8E — Editorial, Research and Trust

[PR #56](https://github.com/ZmLone/promptbill-online/pull/56) introduced the Precision editorial shell for 14 public documents across 11 templates and preserves the existing enquiry redirect. The shared shell uses server-rendered article content, scoped tokens, light and dark themes, research tables and keyboard-accessible navigation. The [founder review report](../stage-8e-review/README.md) includes the route inventory, visual comparisons, build evidence, audits, performance and limitations. The founder visually approved all 14 pages at `385768ae4173c66fa56b72be82a273902884c03f`. The founder also authorized the final release verification.

The owner merged PR #56 into `main` at `13c68fe81e65d084139f3f62cd19ee5a782be8c5` on 2026-12-29. Cloudflare's production build `e00f763f-c08a-4e35-a34e-4abb3e3f99b8` succeeded for that SHA. Sampled read-only live production GET probes for Stages 8D and 8E subsequently passed `11/11` on `https://promptbill.online` at `2026-12-29T11:55:25Z` (status, `/enquiry` HTTP `301`, surface markers, single `<h1>`, canonicals, security headers, and zero leaks on the sampled URLs; does not cover exhaustive crawl, POST, or authenticated routes). [Cloudflare build](https://dash.cloudflare.com/49c92e0771fc4c0e047fa5530b56bea3/workers/services/view/promptbill-online/production/builds/e00f763f-c08a-4e35-a34e-4abb3e3f99b8)

## Stage 8F — Complete Precision Migration

The [implementation plan and verification matrix](../stage-8f-plan/README.md) cover 11 public templates, including 323 model-cost and three tier pages. Workspace, pricing intelligence, and generated pages are proposed as three implementation PRs followed by an integrated design check. The founder approved the plan pinned to the Stage 8E merge SHA and authorized Stage 8F.1. The staged `qwen-plus` issue remains a separate catalog follow-up.

### Stage 8F.1 — Workspace experience

The dedicated branch `design/stage-8f1-workspace-experience` ([PR #57](https://github.com/ZmLone/promptbill-online/pull/57)) migrates `/workloads`, `/watchlist`, `/alerts` and `/updates` to the Precision app shell. Owner merged PR #57 into `main` at `3655b54b2c205d33b9609f868139f79aee0b9e02` (`2026-12-29T12:51:01Z`; PR head `c0252ce`). [Cloudflare production build f83ec526](https://dash.cloudflare.com/49c92e0771fc4c0e047fa5530b56bea3/workers/services/view/promptbill-online/production/builds/f83ec526-3a79-4d7b-8af3-ccf81e555297) succeeded (`2026-12-29T12:56:41Z`), and read-only production GET probes passed `4/4` (HTTP `200`, `data-pb-surface="app"`, `legacy_shell=False`, single `<h1>`, exact canonicals, all 5 security headers). The 5 accepted minor polish items remain deferred to Stage 8F.4 (priority: desktop cookie banner overlap). [Visual review packet](../stage-8f1-review/README.md)

### Stage 8F.2 — Pricing intelligence

PR #58 (`design/stage-8f2-pricing-intelligence`, base `3655b54`, frozen Stage 8F baseline `13c68fe`) merged into `main` at `45522ec2408647a92714af753d27b9daee512fdb` (`2026-12-29T14:44:46Z`; PR head `64b4510`). [Cloudflare production build 7bb92160](https://dash.cloudflare.com/49c92e0771fc4c0e047fa5530b56bea3/workers/services/view/promptbill-online/production/builds/7bb92160-83da-4f48-a04b-cfa356539a84) succeeded (`2026-12-29T14:48:30Z`), and read-only production GET probes passed `5/5` (`/pricing/cheapest-models`, `/pricing/price-history`, `/pricing/ai-subscriptions`, `/pricing/image-models`, `/pricing/video-models`; sync endpoint not called). The 5 deferred minor polish items remain preserved for Stage 8F.4. [Visual review packet](../stage-8f2-review/README.md)

### Stage 8F.3 — Generated cost and tier pages

Branch `design/stage-8f3-generated-pages` (PR #61, merged at `4bc0736`, reconciled with `origin/main` `a77896f` — Stage 9E + Stage 9F) migrates all **332** generated pages (`/cost/[slug]` × `329`, `/tiers/[tier]` × `3`) to lightweight server-rendered **`GeneratedPageShell`** (`src/components/shell/{GeneratedPageShell,GeneratedSurfaceTheme}.tsx`, `generated-shell.css`, `src/components/cost/{CostHeroHeader,CostBreakdownTables,CostAlternativesSection,CostEvidenceAndActions}.tsx`) reusing `PricingTableRegion`, `PricingEvidenceBadge`, and `formatPricingRate`. Key decisions: removed `src/app/cost/[slug]/loading.tsx` to eliminate hidden Suspense skeletons (`has_B0=False`, `has_S0=False`) so all 329 cost pages render directly without JS; scoped `prefers-reduced-motion` `transition: none !important` inside `.pb-gen-shell` (leaving global `tokens.css:298` for Stage 8F.4); added WCAG 2.2 AA `min-h-6` target sizing on tier table links; reconciled with Stage 9E/9F via `thresholdInclusive` copy, authoritative `successor` resolution (`shutdown.replacementId` / `redirect.replacementId` fallback to `getSuccessorModel`), compact `lifecycleNotice` (confirmed shutdown vs. earliest retirement), and `scheduledPricingNotice`. Stale 323-model review screenshots and parity/perf dumps removed. [Reconciled summary](../stage-8f3-review/README.md)

### Stage 8F.4 — Final polish and technical cleanup

Branch `design/stage-8f4-final-polish` (base `4bc0736`) closes all **10 deferred Stage 8F.1 + 8F.2 polish items** plus targeted site-wide cleanup with zero redesign expansion and zero changes to `src/data/*`, `worker/*`, `wrangler.jsonc`, or `package.json`.

- **Desktop cookie banner & workspace polish (Items 1–5):** Moved `ConsentManager` banner to bottom-right (`0` sidebar footer / left-edge input overlap); unified `WorkspaceNav` and `PricingSectionNav` on a single shared `.pb-section-tabs` strip in `primitives.css` (all 5 workspace tabs on 1 row at `320/390/1440px`); standardized `Follow` buttons (`88px` width w/ `aria-label`) and aligned desktop `Remove`/`Mark reviewed` inline with Watchlist rate tables; collapsed `Workloads` `Budget and currency` grid to 2 columns for `USD` (3 for non-USD); mapped distinct semantic Precision badges in `UpdatesTimeline` (6 variants) and `WorkspaceAlerts`.
- **Reduced motion, pricing polish & specificity (Items 6–10):** Updated global `tokens.css` `prefers-reduced-motion: reduce` from `0.01ms` → `animation: none !important; transition: none !important;` (0 spurious `transitionrun` events; removed redundant overrides in `pricing.css` and `generated-shell.css`); added `PricingSectionNav` horizontal scroll edge-fade cues (`data-scroll-left`/`data-scroll-right` + `ResizeObserver`); removed accidental `space-y` + CSS Grid double-spacing on `PricingFrame` and `/pricing`, compacting `/pricing/price-history` (`svg_top` `756 → 669 px`, visible `40.7% → 65.3%` at `1440×900`); cleaned redundant `app-compat.css`/`pricing.css`/`workspace.css` rules, scoped legacy `globals.css` `[data-pricing-hero]` selectors to `[data-site-shell]`, and converted `/pricing` nested `<footer>` to `<section className="pb-pricing-methodology">`; updated `PriceHistoryClient` to render solid overlay lines for pinned series at index `>= 80` and avoid dimming on zero-start rows.
- **Site-wide cleanup & obsolete code removal:** Fixed dark-mode editorial header search contrast (`14.79:1` in `editorial.css`), updated `global-error.tsx` recovery link (`Back to Leaderboard` → `Back to Home`), corrected `/best/[category]` surface classification in `appNavigation.ts` (`app` → `editorial`), removed orphaned `[data-model-shell]` CSS from `globals.css`, and deleted 6 zero-caller components (`ModelDetailShell`, `RouteSkeleton`, `LazyLlmPricingTableClient`, `LazyPriceHistoryClient`, `PricingTableClient`, `FixedSideRail`). Added regression assertions in `designSystem.test.ts` (`11/11`).
- **Verification:** `build:next` (`1,383` HTML / `329` cost / `3` tiers / `0` Suspense skeletons / `0` leaks / `models-index.json` `365,285` B), `type-check` `0`, `7/7` audits `exit 0`, unit/regression suites PASS (`designSystem` `11/11`, `modelCostAnalysis` `6/6`, `modelProfileServer` `4/4`, `pricingDisplay` `4/4`, `structuredData` `7/7`, `alert-email`, `alert-webhook`, `compare-registry`, `compare-modality`, `pricing`, `pricing-table`, `timeline`, `dedupe`, `name-cleanup`), and Playwright verified all 10 items, editorial search contrast (`14.79:1`), and Stage 8F.3/9F preservation (`30/31` against strict 85% fold threshold; `/pricing/price-history` improved `40.7% → 65.3%`).

## Model detail follow-up

- **Stage 9E · MERGED (PR #60, `2c46a79`):** `6` non-breaking schema expansions, `6` promoted models (`323 → 329`), conflict resolutions, `19,907` Verified ledger fields. See [stage9e.md](../model-review/stage9e.md#9e7--six-schema-expansions-conflict-resolutions-six-new-models--release-gate).
- **Stage 9F · MERGED (PR #62, `a77896f`):** Server-only `modelProfileServer.ts`, 5 modular Server Components + `CopyApiIdButton` on `/models/[slug]`, Cloudflare production build `cac420e7` `success` (`11/11` live smoke checks PASS).
