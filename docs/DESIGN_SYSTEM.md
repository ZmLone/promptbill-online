# PromptBill Unified Design System (Stage 7A)

Source of truth: Approved Stage 6B unified homepage (`94dd1a5`, merged via PR #42 at `590c08b`).

## 1. Architecture & Isolation Contract

All styles and tokens are strictly scoped to `[data-pb-surface]`:
- Public homepage: `data-pb-surface="unified-home"`
- Editorial, research and trust pages: `data-pb-surface="editorial"`
- Future Stage 7B application shell: `data-pb-surface="app"`
- Development-only component showcase: `data-pb-surface="showcase"`

Legacy `SiteShell` routes do **not** carry `data-pb-surface`, and `useTheme()` calls `clearDocumentTheme()` on unmount to remove `data-pb-active-theme` and `data-pb-home-theme` from `<html>`. Result: zero dark-mode leakage or CSS bleed across legacy secondary pages until explicit migration stages.

```text
src/design-system/
├── themeScript.ts          # Server-safe theme constants, resolvers & pre-paint script
├── theme.ts                # Client useTheme() hook (useSyncExternalStore + unmount cleanup)
├── tokens.ts               # Typed token registry + pure WCAG contrast helper
├── tokens.css              # Light & dark CSS custom properties scoped to [data-pb-surface]
├── primitives.css          # Scoped surface, typography, form, table, overlay & shell styles
├── index.ts                # Public barrel export
├── components/             # Zero-dependency accessible React primitives
├── shell/                  # Stage 7B workspace shell foundations (unwired on legacy routes)
└── __tests__/
    └── designSystem.test.ts
```

> **Tailwind specificity note:** Component classes in `primitives.css` are unlayered. To hide a `.pb-icon-btn` or `.pb-btn-*` responsively with Tailwind utility classes (`lg:hidden`, `sm:inline-flex`), wrap the button in a parent `<span className="lg:hidden">`.

## 2. Finalized Design Token Inventory

### Light & Dark Color Palettes (`PB_COLORS` / `tokens.css`)

| Role | Light (`[data-pb-theme="light"]`) | Dark (`[data-pb-theme="dark"]`) |
|---|---|---|
| Canvas (`--pb-bg`) | `#FAFAF9` | `#0B0B0E` |
| Surface (`--pb-surface`) | `#FFFFFF` | `#121216` |
| Subtle Surface (`--pb-surface-subtle`) | `#F3F2EE` | `#18181E` |
| Elevated Surface (`--pb-surface-elevated`) | `#FFFFFF` | `#1D1D24` |
| Border (`--pb-border`) | `#E5E4DE` | `#262630` |
| Strong Border (`--pb-border-strong`) | `#CECCC3` | `#373746` |
| Primary Ink (`--pb-ink`) | `#111113` (18.06:1) | `#F4F4F6` (17.89:1) |
| Secondary Ink (`--pb-ink-secondary`) | `#43434B` | `#C2C2CE` |
| Muted Ink (`--pb-ink-muted`) | `#5C5C66` (6.61:1) | `#9898A8` (6.58:1) |
| Violet Accent (`--pb-accent`) | `#6D28D9` (7.1:1 w/ white) | `#7C3AED` (5.7:1 w/ white) |
| Violet Accent Text (`--pb-accent-text`) | `#5B21B6` | `#C4B5FD` |
| Verified (`--pb-verified`) | `#0F766E` | `#34D399` |
| Estimated (`--pb-estimated`) | `#92400E` | `#FBBF24` |
| Danger (`--pb-danger`) | `#B91C1C` | `#F87171` |
| Info (`--pb-info`) | `#1D4ED8` | `#60A5FA` |
| Logo Contrast Chip (`--pb-logo-chip-bg`) | `#FFFFFF` | `#F4F4F6` |

### Data Visualization Palette (`--pb-chart-1..6`)
- **Light:** `#6D28D9`, `#0F766E`, `#2563EB`, `#B45309`, `#BE123C`, `#52525B` (grid `#E8E7E1`, default dot `#71717A`).
- **Dark:** `#A78BFA`, `#34D399`, `#60A5FA`, `#FBBF24`, `#FB7185`, `#94A3B8` (grid `#202029`, default dot `#7C7C8E`).

### Typography, Spacing, Radii, Elevation, Motion, Z-Index & Breakpoints
- **Fonts:** Existing local variable `Inter` (`--pb-font-sans`) + system monospace with `tabular-nums` (`--pb-font-mono`).
- **Type scale:** eyebrow `0.6875rem` / 600 / `+0.08em`; xs `0.75rem`; sm `0.8125rem`; base `0.875rem`; md `0.9375rem`; lg `1.0625rem`; h3 `1rem` / 620; h2 `clamp(1.5rem, 2.8vw, 2.125rem)` / 650 / `-0.03em`; display `clamp(2.125rem, 4.8vw, 3.625rem)` / 680 / `-0.04em`.
- **Spacing scale:** `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `2.5`, `3`, `4`, `5` rem (`--pb-space-1..20`).
- **Radii:** `xs: 6px`, `sm: 8px`, `md: 12px`, `lg: 16px`, `xl: 20px`, `full: 9999px`.
- **Elevation:** `--pb-shadow-xs`, `--pb-shadow-sm`, `--pb-shadow-md` (calibrated separately for light alabaster vs. dark obsidian).
- **Motion:** `--pb-ease-out: cubic-bezier(0.22, 1, 0.36, 1)`; durations `160ms` (fast), `260ms` (base), `420ms` (slow). Full disable under `@media (prefers-reduced-motion: reduce)`.
- **Z-index layers:** `base: 0`, `sticky: 20`, `header: 40`, `dropdown: 45`, `overlay: 50`, `modal: 60`, `tooltip: 70`, `toast: 80`.
- **Breakpoints:** `320`, `390`, `640`, `768`, `1024`, `1280`, `1440`, `1920` px.
- **Layout:** `--pb-max-width: 1280px`, `--pb-header-h: 64px`, `--pb-sidebar-w: 248px`, `--pb-sidebar-collapsed-w: 64px`.

## 3. Reusable Component Inventory (`src/design-system/components/`)

| File | Exports | Notes |
|---|---|---|
| `Button.tsx` | `Button`, `IconButton`, `ButtonLink` | `primary`, `secondary`, `ghost`, `danger`; `sm`/`md`/`lg`; `loading` spinner & `disabled`. |
| `Badge.tsx` | `Badge`, `StatusBadge` | `verified`, `estimated`, `danger`, `info`, `neutral`, `accent`. |
| `Card.tsx` | `Card`, `Panel`, `Container`, `SectionHeader` | Editorial surfaces, responsive max-width container, heading slots. |
| `MetricCard.tsx` | `MetricCard`, `StatGrid` | Tabular numeric KPI cards with optional status badge. |
| `FormControls.tsx` | `Input`, `SearchInput`, `Select`, `Checkbox`, `RadioGroup`, `Switch`, `RangeSlider` | Accessible labels, `aria-invalid`, `aria-describedby`, error & hint states. |
| `Tabs.tsx` | `Tabs`, `SegmentedControl`, `FilterChip`, `FilterBar` | Keyboard `ArrowLeft`/`ArrowRight`/`Home`/`End` navigation on `Tabs`. |
| `DataTable.tsx` | `DataTableContainer`, `Table`, `TableHead`, `TableBody`, `TableRow`, `TableHeaderCell`, `TableCell` | Keyboard-focusable scroll region (`role="region"`), dynamic scroll-edge fade shadows, `aria-sort` header controls. |
| `Dialog.tsx` | `Dialog`, `Drawer`, `getFocusableElements`, `getNextTrappedFocusIndex` | Initial focus transfer, strict `Tab`/`Shift+Tab` focus trap, background `[data-pb-inert-target]` marked `inert` + `aria-hidden`, `Escape` close, scroll lock, trigger focus restoration. |
| `Overlay.tsx` | `DropdownMenu`, `Popover`, `Tooltip` | `Escape` dismiss, click-outside close, `aria-expanded` / `aria-describedby`, focus return. |
| `NavigationPrimitives.tsx` | `Breadcrumbs`, `Pagination` | Semantic `<nav aria-label="Breadcrumb">` & accessible pagination. |
| `Feedback.tsx` | `Alert`, `Skeleton`, `EmptyState`, `ErrorState` | `role="status"` / `role="alert"`, dismissible alerts, reduced-motion-safe skeletons. |
| `ChartPrimitives.tsx` | `ChartContainer`, `ChartLegend`, `ChartTooltipCard` | Accessible `<figure>` chart framing with legend & tabular tooltip card. |
| `ThemeToggle.tsx` | `ThemeToggle` | Uses centralized `useTheme()`. |

## 4. Stage 7B / 8A / 8B Professional Application Shell (`src/design-system/shell/` & `src/components/shell/`)

Stage 7B foundations (PR #44, `c9b2b6a`) and Stage 8A production shell integration (PR #45, `a2880ad`, pilot routes `/models`, `/pricing`, `/dashboard`) are merged and deployed. Stage 8B completes full Precision UI/UX redesigns for `/models`, `/models/[slug]` (`323` pages), and `/providers/[provider]` (`28` pages) while keeping unmigrated `SiteShell` / `ModelDetailShell` routes 100% isolated.

| File | Responsibility |
|---|---|
| `src/design-system/shell/AppShellTypes.ts` | Typed `AppNavItem`, `AppNavGroup`, `AppShellWidthMode`, `AppCommandCatalogEntry`, `AppShellProps` (including `onCommandNavigate` and `contentClassName`). |
| `src/design-system/shell/appNavigation.ts` | 50-template `PROMPTBILL_ROUTE_INVENTORY`, 5 expandable `APP_NAV_GROUPS`, `APP_MOBILE_BOTTOM_NAV_ITEMS`, `APP_EXTRA_COMMAND_ITEMS`, longest-prefix `resolveActiveNavHref` / `isNavItemActive`, and route-aware `resolveAppBreadcrumbs`. |
| `src/design-system/shell/shellPreferencesStore.ts` | Pure, Node-testable schema/parser/serializer for `promptbill-shell-prefs-v1` (`collapsed`, `widthMode`, `expandedGroups`, `showMobileBottomNav`). |
| `src/design-system/shell/useShellPreferences.ts` | Hydration-safe `useSyncExternalStore` hook with `localStorage` persistence and cross-tab `storage` sync. |
| `src/design-system/shell/AppCommandSearch.tsx` | Accessible `⌘K` / `Ctrl+K` modal built on `Dialog`; searches real nav destinations and catalog index (`findMatchedAlias` / `getModelStatusBadge` dedupe). |
| `src/design-system/shell/AppSidebar.tsx` | Sticky collapsible (`248px` / `64px`) sidebar (hidden `<1024px`, banner-offset aware), expandable groups, violet left precision active bar, fixed right-side `Tooltip`s when collapsed, `Public Home` & `Preferences` footer actions. |
| `src/design-system/shell/AppHeader.tsx` | `64px` sticky app bar (banner-offset aware) with mobile drawer trigger (`lg:hidden`), mobile brand slot, responsive single-line `Breadcrumbs`, `⌘K` search button, desktop canvas width toggle (`xl:inline-flex`), and `ThemeToggle`. |
| `src/design-system/shell/AppShellLayout.tsx` | `data-pb-surface="app"` wrapper uniting skip-to-content link (`.pb-skip-link` → `#pb-main-content`), sidebar, header, standard/wide main canvas, `AppCommandSearch`, **Workspace Preferences `Dialog`**, focus-trapped mobile `Drawer`, and opt-in mobile quick bar. |
| `src/design-system/shell/app-compat.css` | Scoped compatibility layer (`[data-pb-surface="app"] .pb-app-content`) mapping pilot routes and shared components (`ModelStickyNav`, `ModelVoteButton`, `MarkdownContent`) to semantic `--pb-*` tokens in light & dark themes with zero colour inversion and zero leakage into legacy `SiteShell` / `ModelDetailShell` routes or the homepage. |
| `src/components/shell/ProductionAppShell.tsx` | Server Component entry importing scoped CSS (`tokens.css`, `primitives.css`, `app-compat.css`), rendering `<NavigationProgress />`, `<ProductionAppShellClient />`, and the inline pre-paint `getPrePaintThemeScript('[data-pb-surface="app"]')`. Supports per-route migration and one-line rollback. |
| `src/components/shell/ProductionAppShellClient.tsx` | Thin `'use client'` bridge importing `AppShellLayout` directly (never the full barrel), syncing active route via `usePathname()`, wiring `PrecisionMark` brand link to `/`, and routing `⌘K` selections through Next.js `useRouter().push()`. |
| `src/components/shell/AppShellStates.tsx` | Reusable delayed (`180ms`) `AppShellLoading` skeleton and accessible `role="alert"` `AppShellError` boundary importing `tokens.css`/`primitives.css` directly for cold-transition safety. |

### Theme Continuity & Isolation Contract (Stage 8A / 8B)
- **Shared key:** `promptbill-theme-v1` shared across `/` (`data-pb-surface="unified-home"`) and migrated app routes (`data-pb-surface="app"`), with `prefers-color-scheme` fallback and cross-tab `storage` synchronization.
- **Zero flash / zero hydration mismatch:** Each migrated page injects `getPrePaintThemeScript('[data-pb-surface="app"]')` before first paint and uses `suppressHydrationWarning` on `[data-pb-surface="app"]` paired with `useSyncExternalStore` (`getServerSnapshot = () => 'light'`).
- **Safe unmount cleanup (`shouldClearDocumentTheme`):** `useTheme()` tracks active consumers and inspects `document.querySelector('[data-pb-surface]')` on unmount. Navigating between migrated surfaces (`/` ↔ `/models` ↔ `/models/[slug]` ↔ `/providers/[provider]` ↔ `/pricing` ↔ `/dashboard`) preserves `html[data-pb-active-theme]` without flicker; navigating to any legacy `SiteShell` route removes `data-pb-active-theme` and `data-pb-home-theme` cleanly so legacy pages stay 100% light and isolated.
- **Scroll-container containment:** `.pb-scroll-x` sets `position: relative` so `.sr-only` spans inside wide scrollable tables never escape into `documentElement.scrollWidth`.

## 5. Complete Route Classification & Migration Inventory (50 `src/app/**/page.tsx` Routes)

| Category | Shell Target | Routes (50 templates total) | Status |
|---|---|---|---|
| **1. Public Marketing & Trust (6)** | `UnifiedHomeShell` / `EditorialShell` | `/` (`UnifiedHomeShell`), `/about`, `/advertise`, `/contact`, `/privacy-policy` (`data-ads-suppressed="true"`), `/terms` | Home shipped in Stage 6B. Five trust and marketing pages merged in Stage 8E PR #56 after founder review. |
| **2. Professional Application — Model & Provider Intelligence (3)** | `ProductionAppShell` (`data-pb-surface="app"`) | `/models`, `/models/[slug]` (`329` pages), `/providers/[provider]` (`28` pages) (+ `loading.tsx` / `error.tsx`) | **Stage 8B merged** (PR #46); **Stage 9F merged** (PR #62, `a77896f`). |
| **2. Professional Application — Stage 8A Pilots (2)** | `ProductionAppShell` (`data-pb-surface="app"`) | `/pricing`, `/dashboard` (+ `loading.tsx` / `error.tsx`) | **Shell migrated in Stage 8A**. Stage 8D content redesign approved and merged in PR #54. |
| **2. Professional Application — Comparison, Leaderboard & Alternatives (6)** | `ProductionAppShell` | `/leaderboard`, `/compare`, `/compare/[slug]`, `/compare/providers/[slug]`, `/alternatives`, `/alternatives/[slug]` | **Stage 8C** merged in PR #53, with founder approval and confirmed production deployment. |
| **2. Professional Application — Model Cost & Price Tiers (2)** | `GeneratedPageShell` (`data-pb-surface="app"`) | `/cost/[slug]` (`329` pages), `/tiers/[tier]` (`3` pages) | **Stage 8F.3** server-rendered Precision shell (`GeneratedPageShell`, `GeneratedSurfaceTheme`, `generated-shell.css`; native no-JS `<details>` nav, zero per-slug client modules), reconciled with Stage 9E/9F (`PR #61`). |
| **2. Professional Application — Workspace (4)** | `ProductionAppShell` | `/workloads`, `/watchlist`, `/alerts`, `/updates` | **Stage 8F.1 merged** in PR #57 (`3655b54`); live-verified (`4/4` GET probes PASS). 5 minor polish items deferred to 8F.4. |
| **2. Professional Application — Pricing Suite (5)** | `ProductionAppShell` | `/pricing/cheapest-models`, `/pricing/price-history`, `/pricing/ai-subscriptions`, `/pricing/image-models`, `/pricing/video-models` | **Stage 8F.2 merged** in PR #58 (`45522ec`); live-verified (`5/5` GET probes PASS). 5 minor polish items deferred to 8F.4. |
| **2. Professional Application — Tools & Playground (15)** | `ProductionAppShell` | `/tools`, `/tools/llm-selector`, `/tools/token-counter`, `/tools/routing-simulator`, `/tools/cache-batch-calculator`, `/tools/budget-margin-calculator`, `/tools/agent-rag-calculator`, `/tools/rate-limit-calculator`, `/tools/self-hosting-calculator`, `/tools/embeddings-calculator`, `/tools/image-cost-calculator`, `/tools/video-cost-calculator`, `/tools/audio-voice-calculator`, `/tools/fine-tuning-calculator`, `/playground` | **Stage 8D** approved and merged in PR #54. |
| **3. Research & Documentation Guides (6)** | `EditorialShell` (reading container) | `/methodology`, `/best/[category]`, `/best-llms-for-coding`, `/best-open-weight-llms`, `/cheapest-llms-for-classification`, `/fastest-llms-tokens-per-second` | **Stage 8E** merged in PR #56 after founder review. Six templates produce nine documents. |
| **4. Special-Purpose Isolated (1 + 404)** | Standalone isolated layout | `/admin` (`src/app/admin/layout.tsx`, `noindex, nofollow`), plus `src/app/not-found.tsx` | Keep `/admin` permanently isolated. |
| **5. Redirects & Compatibility** | Worker 301 and existing alias rules | `/calculator` → `/#estimator`, `/deals` → `/advertise`, `/enquiry` → `/advertise#advertise-enquiry-form`. See `worker/redirects.ts` for the remaining Worker rules. | Redirect destinations are part of compatibility coverage. |

### Route Inventory & Persistence Notes
- **Planning checkpoint:** [Stage 8F audit and implementation plan](stage-8f-plan/README.md) reconciles the 50 templates and identifies the 11 remaining public legacy instances. The optimized root 404 continues to use the isolated legacy shell.
- **Actual `src/app/.../page.tsx` templates:** 50. The three former compatibility page templates are Worker redirects. Zero invented URLs (`test:design-system` asserts every sidebar, mobile, and command-search `href` exists in `src/app/`).
- **Local persistence keys:** `promptbill-theme-v1` and `promptbill-shell-prefs-v1`.
- **Mobile bottom-nav:** Opt-in and OFF by default (toggleable via Workspace Preferences).
- **Tailwind v4 unlayered CSS note:** `.pb-sidebar` uses `display: none` by default with `@media (min-width: 1024px) { display: flex; }`, and `.pb-input-search` sets `padding-inline: 2.35rem`. Wrap `.pb-btn-*` or `.pb-icon-btn` in responsive wrapper spans (`<span className="hidden xl:inline-flex">`, `<span className="lg:hidden">`).

## 6. Development-Only Previews & Commands

- **Component showcase:** `npm run design:showcase` (`http://127.0.0.1:3107/`, `dev/design-system/`).
- **Stage 7B application shell prototype:** `npm run design:app-shell` (`http://127.0.0.1:3108/`, `dev/app-shell/`).
- **Isolation:** Both live strictly outside `src/app/`, `public/`, and `worker/`, serve `X-Robots-Tag: noindex, nofollow, noarchive` and `robots.txt: Disallow: /`. Verified zero files in `out/` and zero entries in `out/sitemap.xml`.
- **Unit tests:** `npm run test:design-system` (**9/9**: WCAG AA light/dark contrast, theme resolvers, focus-trap wrap math, zero-invented-routes check against the route inventory, longest-prefix active matching, shell preference persistence/resilience, theme unmount cleanup guard, and route-aware breadcrumb resolution).
