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

- **Stage 6B:** Complete and locally verified on `design/prototype-unified-homepage`.
- **Owner visual approval required** before extending the design system site-wide, opening a merge PR to `main`, or deploying.
