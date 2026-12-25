# PromptBill Unified Design System (Stage 7A)

Source of truth: Approved Stage 6B unified homepage (`94dd1a5`, merged via PR #42 at `590c08b`).

## 1. Architecture & Isolation Contract

All styles and tokens are strictly scoped to `[data-pb-surface]`:
- Public homepage: `data-pb-surface="unified-home"`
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

## 4. Stage 7B Professional Application Shell (`src/design-system/shell/`)

Completed and verified in an isolated dev-only prototype (`design/stage-7b-application-shell`). **Not yet wired to legacy secondary routes** pending explicit visual approval before Stage 8 rollout.

| File | Responsibility |
|---|---|
| `AppShellTypes.ts` | Typed `AppNavItem`, `AppNavGroup`, `AppShellWidthMode`, `AppCommandCatalogEntry`, `AppShellProps`. |
| `appNavigation.ts` | Verified 53-route `PROMPTBILL_ROUTE_INVENTORY`, 5 expandable `APP_NAV_GROUPS`, `APP_MOBILE_BOTTOM_NAV_ITEMS`, `APP_EXTRA_COMMAND_ITEMS`, and longest-prefix `resolveActiveNavHref` / `isNavItemActive`. |
| `shellPreferencesStore.ts` | Pure, Node-testable schema/parser/serializer for `promptbill-shell-prefs-v1` (`collapsed`, `widthMode`, `expandedGroups`, `showMobileBottomNav`). |
| `useShellPreferences.ts` | Hydration-safe `useSyncExternalStore` hook with `localStorage` persistence and cross-tab `storage` sync. |
| `AppCommandSearch.tsx` | Accessible `⌘K` / `Ctrl+K` modal built on `Dialog`; searches real nav destinations and catalog index (`findMatchedAlias` / `getModelStatusBadge` dedupe). |
| `AppSidebar.tsx` | Sticky collapsible (`248px` / `64px`) sidebar (hidden `<1024px`), expandable groups, violet left precision active bar, fixed right-side `Tooltip`s when collapsed, `Public Home` & `Preferences` footer actions. |
| `AppHeader.tsx` | `64px` sticky app bar with mobile drawer trigger (`lg:hidden`), mobile brand slot, responsive single-line `Breadcrumbs`, `⌘K` search button, desktop canvas width toggle (`xl:inline-flex`), and `ThemeToggle`. |
| `AppShellLayout.tsx` | `data-pb-surface="app"` wrapper uniting sidebar, header, standard/wide main canvas, `AppCommandSearch`, **Workspace Preferences `Dialog`**, focus-trapped mobile `Drawer`, and opt-in mobile quick bar. |

### Route Inventory & Persistence Notes
- **Actual `src/app/.../page.tsx` routes:** 53 verified routes. Zero invented URLs:
  - No `/providers` index route exists → exposed as an expandable **Provider Hubs** group linking directly to verified dynamic hubs (`/providers/openai`, `/providers/anthropic`, `/providers/google`, `/providers/deepseek`, `/providers/mistral-ai`, `/providers/meta`) and `/compare/providers/anthropic-vs-google`.
  - No `/settings` route exists → local-first settings live inside the **Workspace Preferences `Dialog`** (theme, compact sidebar, wide analytical canvas, opt-in mobile bar, plus links to `/alerts` and `/privacy-policy`).
- **Local persistence keys:** `promptbill-theme-v1` (shared between homepage and app shell with cross-tab sync and unmount cleanup) and `promptbill-shell-prefs-v1`.
- **Mobile bottom-nav evaluation:** Analytical pages prioritize vertical table/chart space below `768px`, and the focus-trapped mobile drawer covers all 53 routes cleanly. Therefore the 4-item mobile bottom bar (`/dashboard`, `/models`, `/pricing`, `/calculator`) is **implemented as opt-in and OFF by default** (toggleable via Workspace Preferences).
- **Tailwind v4 unlayered CSS note:** `.pb-sidebar` uses `display: none` by default with `@media (min-width: 1024px) { display: flex; }`, and `.pb-input-search` sets `padding-left: 2.35rem; padding-right: 2.35rem;` so unlayered styles never collide with Tailwind utilities. Wrap `.pb-btn-*` or `.pb-icon-btn` in responsive wrapper spans (`<span className="hidden xl:inline-flex">`, `<span className="lg:hidden">`).

## 5. Development-Only Previews & Commands

- **Component showcase:** `npm run design:showcase` (`http://127.0.0.1:3107/`, `dev/design-system/`).
- **Stage 7B application shell prototype:** `npm run design:app-shell` (`http://127.0.0.1:3108/`, `dev/app-shell/`). Uses live `src/data/models.json` via canonical helpers (`extract-catalog-snapshot.ts`) for Dashboard, AI Models catalog, and Cost Calculator views, plus `/__home` for same-origin theme continuity tests.
- **Isolation:** Both live strictly outside `src/app/`, `public/`, and `worker/`, serve `X-Robots-Tag: noindex, nofollow, noarchive` and `robots.txt: Disallow: /`. Verified zero files in `out/` and zero entries in `out/sitemap.xml`.
- **Unit tests:** `npm run test:design-system` (7/7: WCAG AA contrast, theme helpers, focus-trap wrap math, zero-invented-routes filesystem check across all 53 routes, longest-prefix active matching, shell preference persistence/resilience).
