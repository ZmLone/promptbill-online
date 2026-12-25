# PromptBill Online — Content Quality, Originality & Data Integrity Report (Batch 2)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (Batch 2 commits: `8f907e6`, `ee35ee9`, `d5e4463`, `2513282`)
- **Audit Scope:** Phases C–F (`ADS-P1-01`, `ADS-P1-02`, `ADS-P1-05`, `ADS-P1-08`, `ADS-P1-09`, template & calculator quality)
- **Date:** `2026-12-25`
- **Live Site Note:** All improvements below are verified locally on branch `audit/adsense-compliance` (`out/`). They are **not** yet merged or deployed to `https://promptbill.online/`.

---

## 1. Before-and-After Summary Metrics

| Metric | Batch 1 Baseline (`97ad91e`) | Post-Batch 2 (`2513282`) | Delta / Outcome |
| --- | ---: | ---: | --- |
| Exported static HTML files (`out/`) | `1,366` | `1,366` | Preserved (0 deletions/redirects) |
| Sitemap URLs (`audit:search`) | `1,356` (`0` issues) | `1,356` (`0` issues) | Preserved |
| `audit:catalog` hard errors | `0` | `0` | Clean |
| `audit:catalog` warnings | `441` (`438` missing URL + `3` ambiguous TPD) | **`3`** (`0` missing URL + `3` ambiguous Gemma `tpdLimit`) | **-438 warnings (-99.3%)** |
| Broken internal links (`brokenLinkPages`) | `3` (`/providers/router-meta` 404s) | **`0`** | **Eliminated (`ADS-P1-08`)** |
| Zero-inbound orphan routes (`zeroInboundCount`) | `278` (`269` `/compare/[slug]`, `6` `/compare/providers/[slug]`, `/deals`, `/enquiry`, `/yandex_*`) | **`3`** (`/deals`, `/enquiry`, `/yandex_c258e7a184a6e3dc`) | **-275 orphans (`0` orphan compare pairs!)** |
| `/cost/[slug]` median `<main>` words (inventory extractor) | `134` (`106–161`) | **`624`** (`294–694`) | **+366% substantive pricing analysis** |
| `/cost/[slug]` sample max 5-word Jaccard | `1.0000` | **`0.8859`** (`0.9051` all-pairs max) | **0 identical pairs across 52,003 checks** |
| `/compare/[slug]` median `<main>` words | `291` (`241–413`) | **`543`** (`417–722`) | **+87% workload scenarios & caveats** |
| `/compare/providers/[slug]` median `<main>` words | `247` (`221–259`) | **`320`** (`293–334`) | **+30% provenance & trade-offs** |
| `/tools/*` (13 calculators) median `<main>` words | `850` (`263–2,861`) | **`1,027`** (`476–3,079`) | **All 13 have formulas + worked examples** |
| `out/` directory size | `~303 MB` | `334 MB` | +31 MB across ~650 enriched pages |

---

## 2. Template Similarity & Word-Count Comparison

All word counts and 5-word shingle Jaccard similarities extracted from `<main>` HTML (shared nav/footer excluded):

| Route Template | Count | Batch 1 Median Words (Range) | Batch 2 Median Words (Range) | Batch 1 Sample Max Jaccard | Batch 2 Sample Max Jaccard |
| --- | ---: | --- | --- | ---: | ---: |
| `cost-page` (`/cost/[slug]`) | 323 | `134` (`106–161`) | **`624`** (`294–694`) | `1.0000` | **`0.8859`** *(median `0.4115`, p90 `0.5045`)* |
| `model-comparison` (`/compare/[slug]`) | 300 | `291` (`241–413`) | **`543`** (`417–722`) | `0.5629` | **`0.6719`** *(median `0.2450`, p90 `0.4291`)* |
| `provider-comparison` (`/compare/providers/[slug]`) | 15 | `247` (`221–259`) | **`320`** (`293–334`) | `0.3690` | **`0.4030`** *(median `0.3145`, p90 `0.3878`)* |
| `model-detail` (`/models/[slug]`) | 323 | `668` (`446–883`) | **`671`** (`450–886`) | `0.6971` | **`0.6993`** *(median `0.1542`, p90 `0.2580`)* |
| `provider-hub` (`/providers/[provider]`) | 28 | `656` (`466–4,019`) | **`663`** (`473–4,073`) | `0.5667` | **`0.5672`** *(median `0.1814`, p90 `0.3241`)* |
| `alternatives-detail` (`/alternatives/[slug]`) | 323 | `1,121` (`205–1,389`) | **`1,121`** (`205–1,389`) | `0.8545` | **`0.8545`** *(median `0.1913`, p90 `0.3080`)* |
| `calculator-tool` (`/tools/*`) | 13 | `850` (`263–2,861`) | **`1,027`** (`476–3,079`) | — | — |

*Note on Jaccard shift in `model-comparison` (`0.5629 → 0.6719`) and `provider-comparison` (`0.3690 → 0.4030`):* Expected modest increase from shared table headings, caveat prose labels, and standardized scenario definitions; model-specific calculated monthly bills, differences, cache/batch availability, and source tiers remain unique per pair. No arbitrary word-count minimums were applied.

---

## 3. All-Pairs `/cost/[slug]` Audit & Consolidation Proposal (`ADS-P1-01`)

- **Total pages analyzed:** `323` (`52,003` unordered pairs checked using 5-word shingle Jaccard over `<main>` text).
- **Word count range (full `<main>` alphanumeric tokens):** min `347`, median `706`, max `792`.
- **Similarity distribution:**
  - `>= 0.80`: **`45` pairs** (primarily same-family version snapshots or identically priced siblings)
  - `>= 0.90`: **`1` pair** (`glm-5-3-flashx` vs `glm-5-3-flashx-legal` — `0.9051`, both `Active`)
  - `>= 0.95`: **`0` pairs**
  - `= 1.0000`: **`0` pairs** (down from `1.0000` in Batch 1 sample!)
- **Top 5 most similar `/cost/[slug]` pairs:**
  1. `glm-5-3-flashx` vs `glm-5-3-flashx-legal` (`0.9051`, Active / Active)
  2. `gpt-4o` vs `gpt-4o-2024-11-20` (`0.8963`, Deprecated / Deprecated)
  3. `gpt-4o-2024-08-06` vs `gpt-4o-2024-11-20` (`0.8887`, Deprecated / Deprecated)
  4. `gpt-4o-mini` vs `gpt-4o-mini-2024-07-18` (`0.8872`, Deprecated / Deprecated)
  5. `gemini-3-7-flash` vs `gemini-3-8-flash` (`0.8870`, Deprecated / Superseded)

### Separate Consolidation Candidates Proposal (NO Pages Deleted or Redirected — Awaiting Owner Approval)

| Candidate Group | Count | Recommended Action (If Owner Approves) | Rationale |
| --- | ---: | --- | --- |
| Unpriced `/cost/[slug]` pages (no token or structured rates) | **`0`** | None required | Every catalog model has either token rates or structured multimodal rates. |
| Non-active `$0/$0` free offer stub | **`1`** (`nano-gpt-arnict-sillying-beta`, `Superseded`) | Consolidate/redirect to `/models/nano-gpt-arnict-sillying-beta` or exclude from sitemap | Superseded free-tier stub offers little standalone calculator utility. |
| Non-active models with identical provider + input/output rates to a sibling model | **`54`** *(e.g. `grok-4-3`, `kimi-k2-7-code`, `gemini-omni-1-1-flash`, `gpt-6-1-sol`, `gpt-6-1-sol-pro`, `gpt-6-sol`, `gpt-6-sol-pro`, `gpt-6-astra`, `gemini-3-8-flash`, `claude-fable-5-1`)* | Keep `/models/[slug]` for historical reference; optionally `noindex` or canonicalize/redirect duplicate `/cost/[slug]` pages to the active keeper's `/cost/[keeper]` | Preserves historical pricing records while reducing near-duplicate `/cost` index bloat. |

---

## 4. Catalog Provenance Audit (`ADS-P1-02`)

- **Total models:** `323` (`210` Active, `53` Deprecated, `31` Superseded, `22` Retired, `4` Legacy, `3` Preview).
- **Root cause identified:** All `204` benchmark entries (`179` `"Capability scores imported via PromptBill Admin Bulk Importer"`, `24` `"Imported via PromptBill Admin Bulk Importer"`, `1` `"Synced via PromptBill Admin"`) and all `234` speed entries (`233` `"Speed imported via PromptBill Admin Bulk Importer"`, `1` `"Synced via PromptBill Admin"`) carried `status: "Verified"` **without** external HTTPS `sourceUrl`s.
- **Remediation performed (zero invented URLs):**
  - Reclassified all **204** uncited `benchmarkProvenance` entries `Verified` → `Estimated` (retained **4** with valid `sourceUrl`: `ember-1`, `kilo-scaledown-toolcall`, `vercel-scaledown-toolcall`, `nano-gpt-hemmingway-hemmingway-1`).
  - Reclassified all **234** uncited `speedProvenance` entries `Verified` → `Estimated` (**0** have valid external citation URLs).
  - Enforced normalization invariant in `src/lib/evidenceProvenance.ts` (`buildFieldEvidence()`): any field marked `verified` without a valid HTTPS URL normalizes to `estimated` at runtime.
- **Exact `audit:catalog` provenance snapshot post-Batch 2:**
  - `pricingSourceTierCounts`: **`primary: 52`**, **`secondary: 271`**, **`unknown: 0`**
  - `verifiedWithSourceUrlByField`: `pricing: 323`, `benchmarks: 4`, `speed: 0`, `capabilities: 58`, `rateLimits: 7`, `lifecycle: 0`, `license: 48`
  - `missingSourceUrlByField`: **all `0`**
  - `overallConfidenceCounts`: `high: 119`, `medium: 204`, `low: 0`, `unknown: 0`
  - **Remaining unresolved data warnings (3):** Ambiguous unitless `tpdLimit: "14400"` on `gemma-4-26b-a4b-it`, `gemma-3-27b-it`, and `nano-gpt-tee-gemma4-31b-heretic`.
  - **Subtle data-hygiene note (4 pricing rows):** `gpt-6-2-astra`, `gpt-6-2-sol`, `liquid-d1-3-ultra`, and `gpt-6-3-astra` have `pricingProvenance.sourceUrl: null` on the top-level object even though `audit:catalog` resolved HTTPS citations from `hostingEndpoints[].sourceUrl` (hence `verifiedWithSourceUrlByField.pricing: 323`). Consider backfilling top-level `pricingProvenance.sourceUrl` in a future catalog curation pass.

---

## 5. Metric Consistency Audit (`ADS-P1-05`)

- **Canonical `Score/$` definition:** Standardized site-wide on `workloadValue(score, inputPer1M, outputPer1M)` = `Composite Score ÷ Cost of 1,000 calls at 3,500 input + 500 output tokens`.
  - Fixed `src/components/models/ModelChartsSuite.tsx` (replaced inline `m.score / blended` with canonical `workloadValue(...)` and labeled tooltip `Score/$ (1K std reqs):`).
  - Fixed `src/app/methodology/page.tsx`, `src/components/home/MethodologySection.tsx`, `src/app/page.tsx`, `src/app/pricing/page.tsx`, `src/app/leaderboard/page.tsx`, `src/lib/leaderboardData.ts`, and `src/app/llms.txt/route.ts` to separate **3:1 Blended Price ($/1M tokens)** from **Score/$ (1K std reqs)** and report **52 primary official docs** vs **271 secondary router/aggregator feeds** honestly.
- **Automated regression protection:** Added `src/lib/__tests__/metricConsistency.test.ts` (4/4 passing).

---

## 6. Calculator & Interactive Tool Audit (Phase F — 13/13 Tools)

All 13 interactive tools under `src/app/tools/*/page.tsx` now render a server-generated `<CalculatorGuideSection />` inside `<SiteShell>` backed by `src/lib/calculatorGuides.ts` + `src/lib/calculatorGuidesServer.ts` (**zero hardcoded stale prices**; worked examples computed live from `src/data/models.json` via `calculateModelCost` / `structuredRates`):

| Tool Route | Instructions | Formulas & Assumptions | Live Worked Example | Interpretation & Limitations | Related Links |
| --- | :---: | :---: | :---: | :---: | :---: |
| `/tools/token-counter` | YES | YES | YES | YES | YES |
| `/tools/llm-selector` | YES | YES | YES *(canonical Score/$)* | YES | YES |
| `/tools/routing-simulator` | YES | YES | YES | YES | YES |
| `/tools/cache-batch-calculator` | YES | YES | YES | YES | YES |
| `/tools/budget-margin-calculator` | YES | YES | YES | YES | YES |
| `/tools/agent-rag-calculator` | YES | YES | YES | YES | YES |
| `/tools/rate-limit-calculator` | YES | YES | YES | YES | YES |
| `/tools/self-hosting-calculator` | YES | YES | YES | YES | YES |
| `/tools/embeddings-calculator` | YES | YES | YES | YES | YES |
| `/tools/image-cost-calculator` | YES | YES | YES | YES | YES |
| `/tools/video-cost-calculator` | YES | YES | YES | YES | YES |
| `/tools/audio-voice-calculator` | YES | YES | YES | YES | YES |
| `/tools/fine-tuning-calculator` | YES | YES | YES | YES | YES |

- **Automated validation:** `src/lib/__tests__/calculatorGuides.test.ts` verifies all 13 guides return non-empty sections, valid internal `/` links, and zero `NaN` / `undefined` values.

---

## 7. Internal Linking Graph Before vs. After (`ADS-P1-08`, `ADS-P1-09`)

- **Broken links (`ADS-P1-08`):** **`3 → 0`**. Guarded `target.providerSlug` and `cand.providerSlug` in `src/components/AlternativesDetailClient.tsx` via `validProviderSlugs` computed from `getUniqueProviders()` in `src/app/alternatives/[slug]/page.tsx`.
- **Orphan routes (`ADS-P1-09`):** **`278 → 3`**.
  - Added `<details>` complete 300-report directory on `/compare` (`src/app/compare/Reports.tsx`) using a clean CSS `<div>` grid (eliminates all `269` orphan `/compare/[slug]` pages without cluttering the visual layout).
  - Added **Provider-vs-Provider Comparisons** section on `/compare` linking all `15` matchups (`eliminates all 6 orphan /compare/providers/[slug]` pages).
  - Added **Compare {Provider} vs. Other Labs** section on all `28` `/providers/[provider]` hubs.
  - Switched peer comparison cards on all `323` `/models/[slug]` pages to `comparisonLink(reportSlugSet, ...)` so pre-built reports get direct contextual inbound links.
  - **Only 3 remaining zero-inbound routes (all outside Batch 2 scope):** `/deals` (HTTP-200 redirect stub — Batch 4), `/enquiry` (commercial intake form — Batch 3/4), and `/yandex_c258e7a184a6e3dc` (search verification HTML file).

---

## 8. Restricted Keyword Scan Update (`RES-01` — Demand Note Only)

Updated scan over `src/data/models.json` matched **10 active model names/descriptions** (`gpt-5-6-cyber` / `exploit`, plus 9 `uncensored`/`abliterated` third-party models). These are factual catalog entries (not policy violations under `POL-18`), flagged strictly as `RES-01` brand-safety / ad-demand notes for Batch 5 review.
