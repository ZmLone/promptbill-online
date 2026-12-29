# Stage 8F.3 Review Packet — Generated Cost & Tier Pages

- **Branch:** `design/stage-8f3-generated-pages`
- **Stage 8F.3 baseline (`origin/main`):** `45522ec2408647a92714af753d27b9daee512fdb` (PR #58 merge)
- **Frozen integrated Stage 8F baseline:** `13c68fe81e65d084139f3f62cd19ee5a782be8c5` (PR #56 merge)
- **Scope:** `/cost/[slug]` (`323` published model cost pages) and `/tiers/[tier]` (`3` tier hubs) — **`326` generated pages total**. Stage 8F.4 was not started.
- **Recommendation:** **PASS (pending founder visual approval on Draft PR)** — all performance budgets, `326/326` per-URL parity, `1,365/1,365` SEO parity, `267/267` cross-browser + `axe-core` checks, 7/7 repository audits, and 3-pair build timing passed cleanly.

---

## 1. Stage 8F.2 Production Release Checkpoint

- **PR #58 merged:** `45522ec2408647a92714af753d27b9daee512fdb` (`2026-12-29T14:44:46Z`; PR head `64b45100f7f0407792b1c428b67c92c3d098dd5a`).
- **Cloudflare production build:** [`7bb92160-83da-4f48-a04b-cfa356539a84`](https://dash.cloudflare.com/49c92e0771fc4c0e047fa5530b56bea3/workers/services/view/promptbill-online/production/builds/7bb92160-83da-4f48-a04b-cfa356539a84) — **`SUCCESS`** (`2026-12-29T14:48:30Z`); `ping-indexnow` & `warm-cache` also `SUCCESS`.
- **Read-only live production smoke probes (`https://promptbill.online`):** **`5/5` PASS** (`/pricing/cheapest-models`, `/pricing/price-history`, `/pricing/ai-subscriptions`, `/pricing/image-models`, `/pricing/video-models`: HTTP `200`, `data-pb-surface="app"`, `legacy=False`, `h1s=1`, exact canonicals, all 5 security headers). `/api/cron/sync-openrouter-prices` was **not** called.

---

## 2. Generated-Page Inventory (`326` URLs)

- **`/cost/[slug]` (`323` published models):**
  - `token_generative`: `279`
  - `token_single_pass`: `9`
  - `token_free`: `15` (`14` active e.g. `auto-code`; `1` historical inactive `nano-gpt-arnict-sillying-beta`)
  - `structured_multimodal`: `20` (e.g. `flux-2-pro`, `flux-3-video`, `deepgram-nova-3`, `deepgram-aura-2`)
  - `unpriced`: `0` in current `src/data/models.json` (`unpriced` branch unit-verified via `analyzeModelCost` and `formatPricingRate`: `pricingMode: 'unpriced'`, `blended3to1: null`, `0` fabricated scenarios)
  - Edge states verified: `110` inactive, `109` with successor, `18` sub-cent `< $0.05`, `4` long-context surcharge, `200` multi-endpoint, `0` missing pricing `sourceUrl`.
- **`/tiers/[tier]` (`3` hubs):**
  - `/tiers/under-1-dollar-per-1m` (`69` active qualifying models)
  - `/tiers/flagship-reasoning` (`15` active qualifying models)
  - `/tiers/high-throughput-speed` (`34` active qualifying models)

---

## 3. Section 4 Architecture & Performance Checkpoint

| Architecture | `/cost/cohere-command-r7b` HTML gz | `/cost/cohere-command-r7b` JS gz | `/tiers/under-1-dollar-per-1m` HTML gz | `/tiers/under-1-dollar-per-1m` JS gz | No-JS Mobile Nav | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline (`SiteShell`) | `19.1 KiB` | `175.1 KiB` (`17` files) | `25.2 KiB` | `173.8 KiB` | Legacy shell | Prefetches `/models` on mobile (`+38.1 KiB`) |
| Prototype A (`ProductionAppShell`) | `18.7 KiB` | `175.2 KiB` (`+0.1 KiB`) | `24.2 KiB` | `173.9 KiB` (`+0.1 KiB`) | No | Hydrates full sidebar/command-search/dialog stack (`+7.0 KiB` CSS, `129 kB` First Load JS) |
| **Prototype B (`GeneratedPageShell`, selected)** | **`-0.54 KiB` median across `326` pages** | **`165.3 KiB` (`-9.8 KiB`)** | **`29.0 KiB` (`+3.9 KiB`)** | **`165.3 KiB` (`-8.5 KiB`)** | **Yes (`<details>`)** | Server-rendered Precision shell, `120 kB` First Load JS, zero per-slug client modules |

Key architectural decisions & fixes made during Stage 8F.3:
- **`GeneratedPageShell`** (`src/components/shell/GeneratedPageShell.tsx`, `GeneratedSurfaceTheme.tsx`, `generated-shell.css`): shares `tokens.css`, `primitives.css`, and `pricing.css` (without `app-compat.css`) to preserve Next.js's shared CSS chunk across all 1,365 pages (`out/` `+0.356%` instead of `+1.368%` when `primitives.css` was omitted). Includes native `<details>` mobile menu with `Escape` close, canonical `useTheme()` (`promptbill-theme-v1`), `getPrePaintThemeScript('[data-pb-surface="app"]')`, and AA dark-mode overrides for `HeaderSearchBar`.
- **Modular Server Components for `/cost/[slug]`:** `CostHeroHeader.tsx`, `CostBreakdownTables.tsx`, `CostAlternativesSection.tsx`, `CostEvidenceAndActions.tsx` — reusing `PricingTableRegion`, `PricingEvidenceBadge`, and canonical `formatPricingRate` (preserving `null → Unavailable`, `$0.00` verified free, tiny positive `<$0.0001`, and sub-cent precision).
- **Removed `src/app/cost/[slug]/loading.tsx`:** Visual inspection of `cost-generative-nojs-mobile-light-after.webp` caught a real pre-existing no-JS defect: Next.js 15 emitted a streaming Suspense fallback skeleton (`id="B:0"`) before hidden static content (`<div hidden id="S:0">`). Deleting `loading.tsx` on this 100% static SSG route made all 323 `/cost/[slug]` pages immediately visible without JavaScript (`has_B0=False`, `has_S0=False`, `has_pulse=False`), cut `out/` growth from `+0.807%` to **`+0.356%`** (`-1.32 MB`), and turned median HTML gzip delta negative (`-0.54 KiB`).
- **Removed inline `ProviderLogo` SVG from 69-row tier table:** Kept `/tiers/under-1-dollar-per-1m` lean (`+3.91 KiB` HTML gz vs `+20.6 KiB`, `-8.50 KiB` JS gz).
- **Scoped reduced-motion fix in `generated-shell.css`:** Countered `src/design-system/tokens.css:298` (`transition-duration: 0.01ms !important`, preserved for Stage 8F.4) inside `.pb-gen-shell` only, cutting spurious theme-toggle `transitionrun` events from **`686–2,815` → `2`** and mobile `4×` CPU Event Timing from **`288–1,104 ms` → `80–152 ms`**.
- **WCAG 2.2 AA `target-size` fix in `src/app/tiers/[tier]/page.tsx`:** Added `inline-flex min-h-6 items-center` and `mt-1` spacing on tier table model/provider links, clearing all `axe-core` `serious` violations (`13` nodes on `under-1`, `6` nodes on `high-throughput-speed` → `0`).

---

## 4. Machine-Readable Per-URL Parity (`PARITY.json`)

See [`PARITY.json`](PARITY.json) (`326` per-URL entries, baseline `45522ec`, local Worker `http://127.0.0.1:8789`):

| Check | Result | Budget | Status |
| --- | --- | --- | --- |
| Full export HTML count | `1,365 / 1,365` (`0` missing, `0` extra) | `0` missing | **PASS** |
| Total `out/` export size | `294,083,704 → 295,131,885` bytes (**`+0.356%`**) | `<= +1.0%` | **PASS** |
| Static root files (`sitemap.xml`, `robots.txt`, `ads.txt`, `_headers`, `llms.txt`, `llms-full.txt`) | `6 / 6` SHA-256 byte-exact | exact | **PASS** |
| Full-export SEO parity (canonical, title, description, robots, OG/Twitter, H1, JSON-LD) | **`0` diffs across `1,365` pages** | `0` diffs | **PASS** |
| Generated pages checked | **`326 / 326` PASS** (`0` Worker/surface/sitemap/link/source failures) | `326 / 326` | **PASS** |
| Static HTML gzip delta (`326` pages) | median **`-0.54 KiB`**, min `-1.47 KiB`, max **`+3.91 KiB`** | `<= +5` med / `<= +10` max | **PASS** |
| Static HTML-linked JS gzip delta (`326` pages) | median **`-9.76 KiB`**, max **`-8.50 KiB`** | `<= +4 KiB` | **PASS** |
| Unaffected control pages static JS gzip delta (`9` routes incl. `/404`) | **`-0.21` to `-0.49 KiB`** | `<= +2 KiB` | **PASS** |

---

## 5. Performance Benchmarks (`PERFORMANCE.csv` + Build Timing)

### Cold Chromium Transfer & Timing (48 Profiles, Wired Bytes via CDP)

Full dataset: [`PERFORMANCE.csv`](PERFORMANCE.csv) (light + dark, desktop `1440×900` + mobile `390×844` at `4×` CPU throttling & `40ms/10Mbps` network, `n=5` generated / `n=3` control alternating baseline `8788` and candidate `8789`):

| Route | Viewport (light) | Wire JS (KiB) | Wire Total (KiB) | LCP med → p75 (drift) | CLS | Prefetch (KiB) | Theme EVT med/p75 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/cost/cohere-command-r7b` | Desktop | `158.10 → 141.12` (`-16.98`) | `257.44 → 249.04` (`-8.40`) | `140 → 140` / `144 ms` (`0`) | `0.0000` | `0.0 → 0.0` | **`32 / 32 ms`** |
| `/cost/cohere-command-r7b` | Mobile 4× | `200.92 → 141.12` (`-59.80`) | `347.66 → 249.04` (`-98.62`) | `364 → 380` / `396 ms` (`+16`) | `0.0000` | `38.1 → 0.0` | **`80 / 88 ms`** |
| `/cost/gemini-embedding-001` | Desktop | `158.10 → 141.11` (`-16.99`) | `253.48 → 244.10` (`-9.38`) | `128 → 128` / `132 ms` (`0`) | `0.0000` | `0.0 → 0.0` | — |
| `/cost/gemini-embedding-001` | Mobile 4× | `200.92 → 141.12` (`-59.80`) | `343.69 → 244.12` (`-99.57`) | `320 → 340` / `364 ms` (`+20`) | `0.0000` | `38.1 → 0.0` | — |
| `/cost/auto-code` | Desktop | `158.11 → 141.12` (`-16.99`) | `256.25 → 247.80` (`-8.45`) | `136 → 136` / `144 ms` (`0`) | `0.0000` | `0.0 → 0.0` | — |
| `/cost/auto-code` | Mobile 4× | `200.93 → 141.12` (`-59.81`) | `346.46 → 247.81` (`-98.65`) | `360 → 380` / `392 ms` (`+20`) | `0.0000` | `38.1 → 0.0` | — |
| `/cost/flux-2-pro` | Desktop | `158.09 → 141.11` (`-16.98`) | `254.57 → 245.81` (`-8.76`) | `136 → 128` / `132 ms` (`-8`) | `0.0000` | `0.0 → 0.0` | — |
| `/cost/flux-2-pro` | Mobile 4× | `200.92 → 141.12` (`-59.80`) | `344.78 → 245.83` (`-98.95`) | `340 → 352` / `372 ms` (`+12`) | `0.0000` | `38.1 → 0.0` | — |
| `/tiers/under-1-dollar-per-1m` | Desktop | `155.73 → 141.11` (`-14.62`) | `261.20 → 259.55` (`-1.65`) | `128 → 152` / `156 ms` (`+24`) | `0.0000` | `0.0 → 0.0` | **`48 / 48 ms`** |
| `/tiers/under-1-dollar-per-1m` | Mobile 4× | `198.55 → 141.12` (`-57.43`) | `351.41 → 259.55` (`-91.86`) | `384 → 440` / `472 ms` (`+56`) | `0.0000` | `38.1 → 0.0` | **`144 / 168 ms`** |
| `/tiers/flagship-reasoning` | Desktop | `155.73 → 141.12` (`-14.61`) | `250.06 → 246.66` (`-3.40`) | `124 → 128` / `128 ms` (`+4`) | `0.0000` | `0.0 → 0.0` | — |
| `/tiers/flagship-reasoning` | Mobile 4× | `198.56 → 141.12` (`-57.44`) | `340.28 → 246.66` (`-93.62`) | `300 → 328` / `348 ms` (`+28`) | `0.0000` | `38.1 → 0.0` | — |
| `/tiers/high-throughput-speed` | Desktop | `155.73 → 141.11` (`-14.62`) | `255.03 → 252.16` (`-2.87`) | `124 → 128` / `132 ms` (`+4`) | `0.0000` | `0.0 → 0.0` | — |
| `/tiers/high-throughput-speed` | Mobile 4× | `198.55 → 141.12` (`-57.43`) | `345.25 → 252.16` (`-93.09`) | `316 → 400` / `404 ms` (`+84`) | `0.0000` | `38.1 → 0.0` | — |
| Control routes (`/`, `/pricing`, `/models`, `/dashboard`, `/about`) | All 20 profiles | **`-0.19` to `-0.52 KiB`** | **`-0.24` to `-0.56 KiB`** | unchanged `/dashboard` CLS `0.14`/`0.38`, PF `175.36`/`34.31 KiB` | `0.0000` on rest | unchanged | — |

Why mobile generated wire JS dropped `~57–60 KiB`: baseline `SiteShell` speculatively prefetched `/models` (`38.1 KiB` RSC/prefetch + route chunks, `24` scripts). `GeneratedPageShell` loads `13` scripts and **`0.0 KiB` prefetch**.

### Post-Fix Interaction & `transitionrun` Verification (Final Build)

| Route | Viewport | Interaction (`reduced_motion`) | Before Fix (`med`, `tr`) | After Fix (`med`, `tr`) |
| --- | --- | --- | --- | --- |
| `/cost/cohere-command-r7b` | Desktop | Theme toggle (`reduce`) | `80.0 ms`, `tr=705` | **`32.0 ms`, `tr=2`** |
| `/cost/cohere-command-r7b` | Mobile 4× | Theme toggle (`reduce`) | `288.0 ms`, `tr=686` | **`80.0 ms`, `tr=2`** |
| `/cost/cohere-command-r7b` | Mobile 4× | Theme toggle (`no-preference`) | `80.0 ms`, `tr=17` | **`96.0 ms`, `tr=17`** |
| `/cost/cohere-command-r7b` | Desk / Mob 4× | `<details>` menu + `Escape` (`reduce`) | — | **`16.0 / 40.0 ms`, `tr=0`** |
| `/cost/cohere-command-r7b` | Desk / Mob 4× | Search click + `"gpt"` (`reduce`) | — | **`16.0 / 56.0 ms`, `tr=0`** |
| `/tiers/under-1-dollar-per-1m` | Desktop | Theme toggle (`reduce`) | `208.0 ms`, `tr=2,815` | **`40.0 ms`, `tr=2`** |
| `/tiers/under-1-dollar-per-1m` | Mobile 4× | Theme toggle (`reduce`) | `1,104.0 ms`, `tr=2,717` | **`120.0 ms`, `tr=2`** |
| `/tiers/under-1-dollar-per-1m` | Mobile 4× | Theme toggle (`no-preference`) | `128.0 ms`, `tr=17` | **`128.0 ms`, `tr=17`** |
| `/tiers/under-1-dollar-per-1m` | Desk / Mob 4× | `<details>` menu + `Escape` (`reduce`) | — | **`16.0 / 40.0 ms`, `tr=0`** |
| `/tiers/under-1-dollar-per-1m` | Desk / Mob 4× | Search click + `"gpt"` (`reduce`) | — | **`16.0 / 48.0 ms`, `tr=0`** |

*(The `2` remaining `transitionrun` events originate on `html`/`body` outside `.pb-gen-shell` from `tokens.css:298`, preserved for Stage 8F.4.)*

### 3-Pair Sequential Clean Build Timing (`npm run build:next`, Offline Deterministic Fixture)

- **Baseline `45522ec`:** `84.97 s`, `83.85 s`, `86.94 s` → median **`84.97 s`**
- **Candidate:** `84.28 s`, `88.54 s`, `89.41 s` → median **`88.54 s`**
- **Delta:** **`+3.57 s` (`+4.20%`)** — budget `<= +10.0%` (**PASS**).

---

## 6. Verification Results (Final Candidate)

- **Static checks:** `npm run type-check` **`0` errors**; `npm run lint` **`0` errors, `8` pre-existing warnings** (after removing `.wrangler/`); zero review/scratch leaks in `public/` or `out/`.
- **Regression tests (all PASS):** `test:pricing`, `test:pricing-table` (`1/1`), `test:design-system` (`9/9`), `test:timeline` (`4/4`), `test:compare-registry` (`7/7`), `test:compare-modality` (`7/7`), `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:alert-email` (`15/15`), `test:alert-webhook` (`12/12`), plus `61/61` direct `node --experimental-strip-types --test` tests (`pricingDisplay`, `modelCostAnalysis`, `structuredData`, `evidenceProvenance`, `metricConsistency`, `ranking`, `ads`, `consent`, `workspaceAlerts`, `workspaceStorage`, `p03Discovery`).
- **7/7 repository audits (all exit `0`):** `audit:catalog` (`323` models, `0` errors), `audit:search` (`1,358` URLs, `0` issues), `audit:structured-data` (`1,365` HTML, `0` errors, `4.25 KiB` avg / `65.56 KiB` max), `audit:visibility` (`1,365` HTML / `1,363` routes, `0` errors, `/pricing/price-history` `tr:151`), `audit:compare-quality` (exit `0`), `audit:compare-registry` (`302` published, `0` retired), `audit:duplicates` (`0` blocking items).
- **Cross-browser + Accessibility (`267/267` PASS, `0` failures):**
  - **Chromium (`195/195`):** 9 routes × 8 widths (`320, 390, 640, 768, 1024, 1280, 1440, 1920`) × 2 themes (`0` overflow, `0` console/page errors, exact theme/surface/landmarks), 16 `axe-core` WCAG 2.2 A/AA audits (`0` serious/critical violations including `target-size`), dark `HeaderSearchBar` AA selected-row check, `<details>` `Escape` close, 7/7 no-JS pages with `h1.is_visible()` + no-JS `<details>` open, `200%` zoom at `320px`, Tab skip-link to `#pb-main-content`, 404 on invalid slugs, zero ad requests before consent, 9-route cross-surface dark theme continuity, and Worker 301 redirects.
  - **Firefox (`36/36`)** & **WebKit (`36/36`, plain HTTP `127.0.0.1:8789` with HSTS/`upgrade-insecure-requests` stripped in test harness).**
- **Note on `scripts/verify-counts.mjs`:** Pre-existing 3 legacy homepage/model copy checks drifted in earlier stages (`homepage hero snapshot panel`, `/models states 323`, `superseded badge`); all `/cost/[slug]` and sitemap checks in that script passed (`323/323`).

---

## 7. Before & After Visual Evidence (`76` WebP Captures)

Stored outside `public/` and `out/` in `docs/stage-8f3-review/screenshots/`.

| Template / Representative | Desktop Light | Desktop Dark | Mobile Light | Mobile Dark |
| --- | --- | --- | --- | --- |
| `token_generative` (`cohere-command-r7b`, sub-cent) | [Before](screenshots/cost-generative-subcent-desktop-light-before.webp) · [After](screenshots/cost-generative-subcent-desktop-light-after.webp) | [Before](screenshots/cost-generative-subcent-desktop-dark-before.webp) · [After](screenshots/cost-generative-subcent-desktop-dark-after.webp) | [Before](screenshots/cost-generative-subcent-mobile-light-before.webp) · [After](screenshots/cost-generative-subcent-mobile-light-after.webp) | [Before](screenshots/cost-generative-subcent-mobile-dark-before.webp) · [After](screenshots/cost-generative-subcent-mobile-dark-after.webp) |
| `token_single_pass` (`gemini-embedding-001`) | [Before](screenshots/cost-single-pass-desktop-light-before.webp) · [After](screenshots/cost-single-pass-desktop-light-after.webp) | [Before](screenshots/cost-single-pass-desktop-dark-before.webp) · [After](screenshots/cost-single-pass-desktop-dark-after.webp) | [Before](screenshots/cost-single-pass-mobile-light-before.webp) · [After](screenshots/cost-single-pass-mobile-light-after.webp) | [Before](screenshots/cost-single-pass-mobile-dark-before.webp) · [After](screenshots/cost-single-pass-mobile-dark-after.webp) |
| `token_free` active (`auto-code`) | [Before](screenshots/cost-free-active-desktop-light-before.webp) · [After](screenshots/cost-free-active-desktop-light-after.webp) | [Before](screenshots/cost-free-active-desktop-dark-before.webp) · [After](screenshots/cost-free-active-desktop-dark-after.webp) | [Before](screenshots/cost-free-active-mobile-light-before.webp) · [After](screenshots/cost-free-active-mobile-light-after.webp) | [Before](screenshots/cost-free-active-mobile-dark-before.webp) · [After](screenshots/cost-free-active-mobile-dark-after.webp) |
| `structured_multimodal` image (`flux-2-pro`) | [Before](screenshots/cost-structured-image-desktop-light-before.webp) · [After](screenshots/cost-structured-image-desktop-light-after.webp) | [Before](screenshots/cost-structured-image-desktop-dark-before.webp) · [After](screenshots/cost-structured-image-desktop-dark-after.webp) | [Before](screenshots/cost-structured-image-mobile-light-before.webp) · [After](screenshots/cost-structured-image-mobile-light-after.webp) | [Before](screenshots/cost-structured-image-mobile-dark-before.webp) · [After](screenshots/cost-structured-image-mobile-dark-after.webp) |
| `/tiers/under-1-dollar-per-1m` (`69`) | [Before](screenshots/tier-under-1-desktop-light-before.webp) · [After](screenshots/tier-under-1-desktop-light-after.webp) | [Before](screenshots/tier-under-1-desktop-dark-before.webp) · [After](screenshots/tier-under-1-desktop-dark-after.webp) | [Before](screenshots/tier-under-1-mobile-light-before.webp) · [After](screenshots/tier-under-1-mobile-light-after.webp) | [Before](screenshots/tier-under-1-mobile-dark-before.webp) · [After](screenshots/tier-under-1-mobile-dark-after.webp) |
| `/tiers/flagship-reasoning` (`15`) | [Before](screenshots/tier-flagship-desktop-light-before.webp) · [After](screenshots/tier-flagship-desktop-light-after.webp) | [Before](screenshots/tier-flagship-desktop-dark-before.webp) · [After](screenshots/tier-flagship-desktop-dark-after.webp) | [Before](screenshots/tier-flagship-mobile-light-before.webp) · [After](screenshots/tier-flagship-mobile-light-after.webp) | [Before](screenshots/tier-flagship-mobile-dark-before.webp) · [After](screenshots/tier-flagship-mobile-dark-after.webp) |
| `/tiers/high-throughput-speed` (`34`) | [Before](screenshots/tier-throughput-desktop-light-before.webp) · [After](screenshots/tier-throughput-desktop-light-after.webp) | [Before](screenshots/tier-throughput-desktop-dark-before.webp) · [After](screenshots/tier-throughput-desktop-dark-after.webp) | [Before](screenshots/tier-throughput-mobile-light-before.webp) · [After](screenshots/tier-throughput-mobile-light-after.webp) | [Before](screenshots/tier-throughput-mobile-dark-before.webp) · [After](screenshots/tier-throughput-mobile-dark-after.webp) |

### Edge, No-JS & Interactive Captures

| State | Evidence |
| --- | --- |
| Flagship generative (`gpt-6-2-astra-pro`) | [Desktop Light](screenshots/cost-generative-flagship-desktop-light-after.webp) · [Mobile Dark](screenshots/cost-generative-flagship-mobile-dark-after.webp) |
| Superseded w/ successor (`gpt-6-sol-pro`) | [Desktop Light](screenshots/cost-superseded-successor-desktop-light-after.webp) · [Mobile Dark](screenshots/cost-superseded-successor-mobile-dark-after.webp) |
| Historical inactive free (`nano-gpt-arnict-sillying-beta`) | [Desktop Light](screenshots/cost-free-inactive-desktop-light-after.webp) · [Mobile Dark](screenshots/cost-free-inactive-mobile-dark-after.webp) |
| Structured video (`flux-3-video`) | [Desktop Light](screenshots/cost-structured-video-desktop-light-after.webp) · [Mobile Dark](screenshots/cost-structured-video-mobile-dark-after.webp) |
| No-JS mobile `/cost/cohere-command-r7b` (after removing `loading.tsx`) | [View](screenshots/cost-generative-nojs-mobile-light-after.webp) |
| No-JS mobile `/tiers/under-1-dollar-per-1m` | [View](screenshots/tier-under-1-nojs-mobile-light-after.webp) |
| No-JS mobile `<details>` navigation menu | [View](screenshots/cost-tier-menu-nojs-mobile-light-after.webp) |
| Desktop dark `HeaderSearchBar` AA dropdown | [View](screenshots/cost-search-dropdown-desktop-dark-after.webp) |

---

## 8. Known Limitations & Preserved Stage 8F.4 Follow-Ups

- **Unverified outside local lab:** Real-device Safari over HTTPS and post-deploy field CrUX (LCP/INP) remain unverified until after release. Live pricing-history sync was not triggered.
- **Minor non-blocking pre-existing quirks:** `nano-gpt-arnict-sillying-beta` displays `131072 context` unformatted (rather than `128K`); `src/app/cost/[slug]/loading.tsx` removal omits a client-transition skeleton on `/cost/[slug]` (SSG pages load directly). Unchanged `/models` mobile dark showed single-run LCP bimodal noise (`420 → 780 ms`, `n=3`, identical JS `-0.34 KiB`).
- **All 10 deferred Stage 8F.1 + 8F.2 follow-ups preserved untouched for Stage 8F.4:**
  - *Stage 8F.1 (5):*
    1. **(Priority)** Initial desktop cookie banner (`Privacy & Analytics Preferences`) overlapping sidebar footer links and left edge of `/workloads` inputs before dismissal.
    2. Mobile `Updates` workspace tab wrapping onto a second row flush against the tab bar's bottom hairline.
    3. Watchlist `Follow` buttons varying in width by model name length, and desktop `Remove` button wrapping onto its own lower line.
    4. Workloads desktop `Budget and currency` section using 2 of 3 grid columns, leaving an open right-third gap.
    5. Updates category badges sharing uniform blue pill styling across change categories.
  - *Stage 8F.2 (5):*
    6. Global `src/design-system/tokens.css:298`: change `transition-duration: 0.01ms !important` to `0s` / `transition: none` under `prefers-reduced-motion: reduce`.
    7. Mobile `390px` `PricingSectionNav`: add a subtle horizontal scroll edge-fade cue where adjacent tab labels clip.
    8. Desktop `/pricing/price-history`: optionally tighten above-the-fold vertical spacing so more of the SVG chart sits above `900px`.
    9. Reconcile `app-compat.css` vs. `pricing.css` hero/nav selector specificity when `/pricing` is finalized.
    10. Pre-existing Price History chart behavior: when inspecting a row at index `>= 80` in `computedSeries`, append the pinned series to the overlay line instead of only dimming the 80 plotted series.

---

## 9. Founder Visual-Review Checklist

- [ ] Review `/cost/[slug]` across all 4 catalog modes (`token_generative`, `token_single_pass`, `token_free`, `structured_multimodal`), superseded/successor banner, and historical inactive free state in light & dark themes.
- [ ] Review `/tiers/under-1-dollar-per-1m`, `/tiers/flagship-reasoning`, and `/tiers/high-throughput-speed` methodology callouts, score ordering disclosure, and WCAG AA link spacing.
- [ ] Confirm acceptance of `GeneratedPageShell` (no-JS `<details>` navigation, `120 kB` First Load JS, `-57` to `-60 KiB` mobile cold JS) and removal of `src/app/cost/[slug]/loading.tsx` so all 323 cost pages render immediately without JavaScript.
- [ ] Confirm acceptance of zero speculative prefetches, `+0.356%` `out/` size growth, and `+4.20%` 3-pair build timing delta before authorizing merge, deployment, or Stage 8F.4.
