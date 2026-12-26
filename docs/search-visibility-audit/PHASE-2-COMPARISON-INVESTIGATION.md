# Phase 2 Investigation — 26 Cross-Modality Mismatches & Related Comparison Categories

> **INTERNAL ONLY.** Stored under `docs/search-visibility-audit/`, strictly outside `public/` and `out/`. **Investigation only — NO comparison URLs were retired, deleted, noindexed, or redirected.** Actual retirement requires explicit owner approval and GSC page-level impression/click verification.

**Date:** December 26, 2026
**Branch:** `feat/comparison-lifecycle-registry` (from `origin/main` @ `06b331a`, merged PR #50)
**Scope:** All `300` seeded + `2` restored (`302` total) published `/compare/[slug]` pairs.

---

## 1. Root Cause Recap

`src/lib/catalog.ts:1433` defines:
```ts
function isSameModality(a: CatalogModel, b: CatalogModel): boolean {
  return Boolean(a.isNonGenerative) === Boolean(b.isNonGenerative);
}
```
Because OpenAI image generators (`gpt-image-2-6-sunburst`, `gpt-5-4-image-2`, `gpt-5-image`, `gpt-5-image-mini`) and audio/STT/TTS models (`gpt-4o-mini-transcribe`, `gpt-4o-mini-tts`, `gpt-audio`, `gpt-audio-1-5`, `gpt-audio-mini`) have `isNonGenerative !== true`, the legacy `byProvider` insertion-order loop paired them freely with OpenAI text models (`gpt-3.5-turbo`, `gpt-4o`, `gpt-5`, `gpt-oss-*`) and with each other (`STT vs TTS`, `audio vs image`). Every single one of the **26 cross-modality mismatches** originates from OpenAI's `byProvider` block.

---

## 2. Explicit Separation into the 6 Required Categories

### A. Confirmed Invalid Comparisons (`26` cross-modality / opposite-task pairs)
Every one of the `26` published pairs below compares two models with incompatible primary modalities or opposite I/O directions (`text vs image`, `text vs audio`, `text vs audio_stt`, `text vs audio_tts`, `audio vs image`, `audio_stt vs audio_tts`). See Section 3 for the complete 26-row per-URL recommendation table.

### B. Valid Non-Text Comparisons (`6` same-modality pairs — RETAIN)
These are **NOT** invalid cross-modality mismatches. They legitimately compare two models performing the same non-text task; they only lack text-LLM benchmark scores (which do not apply):
1. `text-embedding-3-large-vs-text-embedding-3-small` (`embedding`, Active/Active, `$0.13` vs `$0.02` input / 1M tokens)
2. `gemini-2-5-flash-image-vs-gemini-3-1-flash-lite-image` (`image`, Active/Active, `$0.30/$2.50` vs `$0.25/$1.50`)
3. `gpt-5-image-vs-gpt-5-image-mini` (`image`, Deprecated/Retired, `$10/$10` vs `$2.50/$2.00`)
4. `gpt-audio-vs-gpt-audio-mini` (`audio`, Deprecated/Deprecated, `$2.50/$10` vs `$0.60/$2.40`)
5. `gpt-5-image-vs-gpt-image-2-6-sunburst` (`image`, Deprecated/Active, `$10/$10` vs `$5/null` — see Category C & D)
6. `gpt-5-image-mini-vs-gpt-image-2-6-sunburst` (`image`, Retired/Active, `$2.50/$2.00` vs `$5/null` — see Category C & D)

### C. Missing Pricing Data (`10` pairs with `outputPer1M: null` — NEVER fabricate prices)
Separated strictly from input-only embeddings (which have no output tokens):
- **2 valid same-modality image pairs** lacking an output token rate for `gpt-image-2-6-sunburst` (`in=$5`, `out=null`, billed per image/image-token in `StructuredPricingSchedule`):
  - `gpt-5-image-vs-gpt-image-2-6-sunburst`
  - `gpt-5-image-mini-vs-gpt-image-2-6-sunburst`
- **1 invalid opposite-direction audio pair** (`gpt-4o-mini-tts` has `in=$0.60`, `out=null`):
  - `gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts`
- **7 invalid cross-modality pairs** involving `gpt-image-2-6-sunburst` or `gpt-4o-mini-tts`:
  - `gpt-3-5-turbo-0613-vs-gpt-image-2-6-sunburst`
  - `gpt-3-5-turbo-16k-vs-gpt-image-2-6-sunburst`
  - `gpt-audio-mini-vs-gpt-image-2-6-sunburst`
  - `gpt-chat-latest-vs-gpt-image-2-6-sunburst`
  - `gpt-4o-2024-11-20-vs-gpt-4o-mini-tts`
  - `gpt-4o-mini-2024-07-18-vs-gpt-4o-mini-tts`
  - `gpt-4o-mini-vs-gpt-4o-mini-tts`

### D. Incorrect Pricing Presentation (Confirmed Template Defect — Fix in Phase 2, Retain URLs)
`src/app/compare/[slug]/page.tsx:92` formats **every** comparison meta description with a hardcoded 3:1 input/output text blended formula, producing misleading output on valid non-text pairs:
- **Verbatim defect on embeddings:**
  > `text-embedding-3-large-vs-text-embedding-3-small` → *"Text Embedding 3 Large vs Text Embedding 3 Small API costs per million tokens at a 3:1 input/output mix are **N/A and N/A** respectively. Compare…"*
  - Both models have verified input prices (`$0.13` and `$0.02` per 1M input tokens), yet the 3:1 formula discards them and outputs `N/A and N/A`.
- **Verbatim defect on image/audio models:**
  - `gpt-5-image-vs-gpt-image-2-6-sunburst` → *"API costs per million tokens at a 3:1 input/output mix are **$10.00 and N/A** respectively."*
  - `gpt-5-image-vs-gpt-5-image-mini` → *"API costs per million tokens at a 3:1 input/output mix are **$10.00 and $2.375** respectively."*
  - `gpt-audio-vs-gpt-audio-mini` → *"API costs per million tokens at a 3:1 input/output mix are **$4.375 and $1.05** respectively."*
- **Recommended fix (Phase 2):** Branch meta descriptions & pricing table headers by `primaryModality()` (`input-only per 1M tokens` for embeddings; `per-image / verified input-output rates` for image; `per-minute / audio-token rates` for audio; 3:1 blended strictly for `text`).

### E. Missing Benchmark Scores (`35` both-missing + `72` one-missing across 300 pairs)
- **Non-text models (legitimate — do NOT invent scores):** Image, video, audio, STT, TTS, and embedding models have `score: null` because text-LLM composite benchmarks do not measure those tasks.
- **Active unscored text pairs (`5` pairs — valid pricing comparisons, retain):**
  - `gpt-5-6-cyber-vs-gpt-5-6-luna-pro`
  - `gpt-5-6-luna-pro-vs-gpt-5-6-sol-pro`
  - `gpt-5-6-sol-pro-vs-gpt-5-6-terra-pro`
  - `gpt-5-6-terra-pro-vs-gpt-6-astra-pro`
  - `qwen3-14b-vs-qwen3-30b-a3b-instruct-2507`
- **Legacy/retired unscored text pairs (`9` pairs):** e.g., `gpt-3-5-turbo-0613-vs-gpt-4` (iconic historical cost comparison — retain), alongside narrow dated snapshots (`gpt-3-5-turbo-0613-vs-gpt-3-5-turbo-16k`, `mistral-small-24b-instruct-2501-vs-mistral-small-3-2-24b-instruct`).

### F. Useful Historical Comparisons (RETAIN — Do NOT Confuse with Invalid Pairs)
Same-modality pairs involving deprecated/retired/legacy models with genuine migration, upgrade, or historical cost-reference value:
- **Scored upgrade/cost references:** `gpt-4-1-vs-gpt-4-1-mini`, `gpt-4-1-mini-vs-gpt-4o`, `gpt-4o-mini-vs-gpt-5`, `gpt-5-mini-vs-gpt-5-nano`, `gpt-6-1-sol-vs-gpt-6-1-sol-pro`, `claude-fable-5-1-vs-claude-opus-5`
- **Iconic historical comparisons:** `gpt-4-vs-gpt-4-1`, `o3-vs-o3-pro`, `gpt-3-5-turbo-0613-vs-gpt-4`
- **Distinct from identical dated-snapshot duplicates** (separate optional Phase 4 review once GSC data is available): `gpt-4o-vs-gpt-4o-2024-08-06` and `gpt-4o-2024-08-06-vs-gpt-4o-2024-11-20` (identical `31.5/31.5` score & `$2.50/$10.00` price).

---

## 3. Complete Per-URL Recommendation Table — All 26 Cross-Modality Mismatches

> **Zero actions taken in Phase 1.** Every `Retire (404/410)` recommendation below is **gated on explicit owner approval AND checking GSC Page-level impressions/clicks first** so no page with real organic demand is removed blindly.

| # | Published Slug | Modalities | Status (A / B) | Prices (A vs B) | Scores (A vs B) | Recommendation | Evidence & Rationale |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | `gpt-3-5-turbo-0613-vs-gpt-image-2-6-sunburst` | `text vs image` | Retired / Active | `$1.5/$2` vs `$5/null` | `null vs null` | **Retire (404/410)** | Retired text model vs active image generator; missing output rate (`N/A` in meta desc); zero user intent |
| 2 | `gpt-3-5-turbo-16k-vs-gpt-image-2-6-sunburst` | `text vs image` | Retired / Active | `$3/$4` vs `$5/null` | `null vs null` | **Retire (404/410)** | Retired text model vs active image generator; missing output rate (`N/A` in meta desc) |
| 3 | `gpt-4o-2024-08-06-vs-gpt-4o-mini-transcribe` | `text vs audio_stt` | Deprecated / Active | `$2.5/$10` vs `$1.25/$5` | `31.5 vs null` | **Retire (404/410)** | Dated deprecated chat model vs speech-to-text API; misleading 3:1 blended cost phrasing |
| 4 | `gpt-4o-2024-11-20-vs-gpt-4o-mini-transcribe` | `text vs audio_stt` | Deprecated / Active | `$2.5/$10` vs `$1.25/$5` | `31.5 vs null` | **Retire (404/410)** | Dated deprecated chat model vs speech-to-text API; duplicate pattern with #3 |
| 5 | `gpt-4o-2024-11-20-vs-gpt-4o-mini-tts` | `text vs audio_tts` | Deprecated / Active | `$2.5/$10` vs `$0.6/null` | `31.5 vs null` | **Retire (404/410)** | Dated deprecated chat model vs TTS API; missing output rate (`N/A`) |
| 6 | `gpt-4o-mini-2024-07-18-vs-gpt-4o-mini-tts` | `text vs audio_tts` | Deprecated / Active | `$0.15/$0.6` vs `$0.6/null` | `29.7 vs null` | **Retire (404/410)** | Dated deprecated text model vs TTS API; missing output rate (`N/A`) |
| 7 | `gpt-4o-mini-2024-07-18-vs-gpt-5-image` | `text vs image` | Deprecated / Deprecated | `$0.15/$0.6` vs `$10/$10` | `29.7 vs null` | **Retire (404/410)** | Deprecated text snapshot vs deprecated image generator; no real comparison intent |
| 8 | `gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts` | `audio_stt vs audio_tts` | Active / Active | `$1.25/$5` vs `$0.6/null` | `null vs null` | **Retire (404/410)** | Opposite I/O audio directions (STT vs TTS); missing TTS output rate (`N/A`) |
| 9 | `gpt-4o-mini-vs-gpt-4o-mini-transcribe` | `text vs audio_stt` | Deprecated / Active | `$0.15/$0.6` vs `$1.25/$5` | `29.7 vs null` | **Retire (404/410)** | General chat model vs STT-only model (replaces GPT-4o audio vs dedicated STT comparison) |
| 10 | `gpt-4o-mini-vs-gpt-4o-mini-tts` | `text vs audio_tts` | Deprecated / Active | `$0.15/$0.6` vs `$0.6/null` | `29.7 vs null` | **Retire (404/410)** | General chat model vs TTS-only model; missing TTS output rate (`N/A`) |
| 11 | `gpt-5-3-codex-vs-gpt-5-4-image-2` | `text vs image` | Deprecated / Active | `$1.75/$14` vs `$8/$15` | `57.2 vs null` | **Retire (404/410)** | Coding model vs image generator; incompatible tasks and units |
| 12 | `gpt-5-4-image-2-vs-gpt-5-4-nano` | `image vs text` | Active / Deprecated | `$8/$15` vs `$0.2/$1.25` | `null vs 43.6` | **Retire (404/410)** | Active image generator vs deprecated small text model; incompatible tasks |
| 13 | `gpt-5-4-image-2-vs-gpt-5-5` | `image vs text` | Active / Superseded | `$8/$15` vs `$5/$30` | `null vs 69.2` | **Retire (404/410)** | Image generator vs superseded text LLM; incompatible tasks |
| 14 | `gpt-5-4-vs-gpt-5-4-image-2` | `text vs image` | Superseded / Active | `$2.5/$15` vs `$8/$15` | `63.1 vs null` | **Retire (404/410)** | Text LLM vs image generator; misleading 3:1 blended pricing |
| 15 | `gpt-5-image-mini-vs-gpt-5-mini` | `image vs text` | Retired / Deprecated | `$2.5/$2` vs `$0.25/$2` | `null vs 41.8` | **Retire (404/410)** | Retired image model vs deprecated text model |
| 16 | `gpt-5-image-mini-vs-gpt-5-nano` | `image vs text` | Retired / Deprecated | `$2.5/$2` vs `$0.05/$0.4` | `null vs 41.1` | **Retire (404/410)** | Retired image model vs deprecated tiny text model |
| 17 | `gpt-5-image-vs-gpt-5-mini` | `image vs text` | Deprecated / Deprecated | `$10/$10` vs `$0.25/$2` | `null vs 41.8` | **Retire (404/410)** | Deprecated image model vs deprecated text model |
| 18 | `gpt-5-vs-gpt-5-image-mini` | `text vs image` | Deprecated / Retired | `$1.25/$10` vs `$2.5/$2` | `54.8 vs null` | **Retire (404/410)** | Deprecated text model vs retired image model |
| 19 | `gpt-5-vs-gpt-5-image` | `text vs image` | Deprecated / Deprecated | `$1.25/$10` vs `$10/$10` | `54.8 vs null` | **Retire (404/410)** | Deprecated text model vs deprecated image model |
| 20 | `gpt-audio-1-5-vs-gpt-chat-latest` | `audio vs text` | Active / Active | `$2.5/$10` vs `$5/$30` | `null vs null` | **Retire (404/410) — or verify intent** | Specialized audio model vs text chat model; check GSC impressions first before retiring (both Active) |
| 21 | `gpt-audio-mini-vs-gpt-chat-latest` | `audio vs text` | Deprecated / Active | `$0.6/$2.4` vs `$5/$30` | `null vs null` | **Retire (404/410)** | Deprecated audio model vs active text chat model |
| 22 | `gpt-audio-mini-vs-gpt-image-2-6-sunburst` | `audio vs image` | Deprecated / Active | `$0.6/$2.4` vs `$5/null` | `null vs null` | **Retire (404/410)** | Audio model vs image generator; missing image output rate (`N/A`) |
| 23 | `gpt-chat-latest-vs-gpt-image-2-6-sunburst` | `text vs image` | Active / Active | `$5/$30` vs `$5/null` | `null vs null` | **Retire (404/410)** | Text chat model vs image generator; missing image output rate (`N/A`) |
| 24 | `gpt-oss-120b-vs-gpt-audio` | `text vs audio` | Active / Deprecated | `$0.09/$0.36` vs `$2.5/$10` | `37.3 vs null` | **Retire (404/410)** | Open-weight text reasoning model vs deprecated audio model |
| 25 | `gpt-oss-20b-vs-gpt-audio-1-5` | `text vs audio` | Active / Active | `$0.03/$0.13` vs `$2.5/$10` | `29.6 vs null` | **Retire (404/410)** | Small open-weight text model vs dedicated audio model |
| 26 | `gpt-oss-20b-vs-gpt-audio` | `text vs audio` | Active / Deprecated | `$0.03/$0.13` vs `$2.5/$10` | `29.6 vs null` | **Retire (404/410)** | Small open-weight text model vs deprecated audio model |

*Summary of recommendations:* **26 / 26** are confirmed modality/direction mismatches (`Retire (404/410)` after checking GSC impressions; **0** redirect targets exist because no valid equivalent cross-modality comparison exists). Meanwhile, the **6** valid non-text pairs in Section 2B (including `text-embedding-3-large-vs-text-embedding-3-small`) should be **retained and fixed** for accurate modality-specific pricing presentation (Section 2D).

*(Note: Why no redirects for the 26 retired pairs? Per policy, never redirect unrelated URLs to `/` or an unrelated comparison — clean HTTP 404/410 is the semantically accurate response for invalid pairings.)*

---

## 4. Missing GSC Evidence Required Before Executing Phase 2

Because Google Search Console data is not accessible from this repository, please provide these CSV exports before approving Phase 2 retirements:
1. **Performance → Search results → Pages** (past 90 days, filtered to `/compare/`): confirms whether any of the **26 cross-modality URLs** (especially `#20 gpt-audio-1-5-vs-gpt-chat-latest` and `#23 gpt-chat-latest-vs-gpt-image-2-6-sunburst`) have real clicks or impressions.
2. **Pages → Not found (404):** all `23` URLs (`15` remaining beyond the 8 visible examples).
3. **Pages → Discovered - currently not indexed:** full CSV (`621` URLs) to confirm `/compare/` share.
4. **Pages → Alternate page with proper canonical tag:** full CSV (`10` URLs).
5. **Settings → Crawl stats:** sample URLs for `DNS errors (2%)`, `5xx (<1%)`, and `Other file type (53%)`.

---

## 5. Phase 2 Implementation Log (Branch `feat/phase2-compare-hardening-pricing`, from `5d0a680`)

**Status:** Implemented on branch; **zero URLs retired, deleted, noindexed, or redirected** (`302/302` published comparison URLs preserved).

### A. Registry Hardening (Stage 2)
- Removed `parseComparisonSlug()` fallback bypass in `src/app/compare/[slug]/page.tsx` so `/compare/[slug]` resolves strictly through `getPublishedComparisonBySlug(slug)`.
- Added `{ strict?: boolean }` option to `resolvePublishedComparisons()` in `src/lib/comparisonRegistry.ts`; `getPublishedComparisonPairs()` in `src/lib/catalog.ts` now passes `{ strict: true }`, throwing on missing/renamed models, duplicate/reversed `pairId`, mismatched `slug`, or invalid dates instead of silently dropping published URLs.
- Added zero-dependency `scripts/validate-comparison-registry.mjs` (`npm run audit:compare-registry`), wired into `data:build` so production builds fail fast on registry corruption.
- Extended `src/lib/__tests__/comparisonRegistry.test.ts` with strict-mode removal and static-wiring regression assertions.

### B. Non-Text Pricing, Embedding Math & Modality Compatibility (Stage 3)
- Created pure shared module `src/lib/comparisonModality.ts` (`classifyModelTask`, `taskCategoryLabel`, `taskCalculatorLink`, `isInputOnlyTokenModel`, `evaluateComparisonCompatibility`) — zero Node/`fs` imports.
- Updated `isSameModality(a, b)` in `src/lib/catalog.ts` to delegate to `evaluateComparisonCompatibility(a, b).compatible`, blocking future cross-modality or opposite-direction (`audio_stt vs audio_tts`) candidates in `getAutoComparisonPairs(300)` (`0` mismatches) while keeping all `302` locked published pairs intact.
- Exact classification of the `302` published pairs using `evaluateComparisonCompatibility`:
  - `266` text LLM pairs
  - `1` embedding pair (`text-embedding-3-large-vs-text-embedding-3-small`)
  - `9` other valid same-task non-text pairs (`6` image + `3` audio_general — **note:** 4 additional pairs [`gemini-3-1-flash-image-vs-gemini-3-1-flash-image-preview`, `gemini-3-pro-image-vs-gemini-3-pro-image-preview`, `gpt-audio-1-5-vs-gpt-audio-mini`, `gpt-audio-vs-gpt-audio-1-5`] are valid same-task non-text pairs alongside the 5 image/audio pairs listed earlier in Section 2B, making **10** total valid non-text same-task pairs)
  - `26` incompatible cross-modality / opposite-task pairs (all retained with an explicit SSR `role="note"` compatibility notice banner and links to each model page + applicable modality calculator).
- Fixed input-only embedding pricing in `src/lib/compareEngine.ts`, `src/app/compare/[slug]/page.tsx`, and `src/components/compare/CompareDetailWorkspace.tsx`:
  - Forces `monthlyOut = 0` and `outputTokensPerCall = 0` for input-only token models while preserving real `outputPer1M: null`, `blended3to1: null`, and `workloadValueScore: null` (never fabricating output rates or 3:1 blends).
  - Meta descriptions, `TechArticle.description`, visible cost verdict sentences, comparison overview rows, FAQPage JSON-LD answers, and scenario cards now branch cleanly by modality (incompatible / embedding input-only / same-task non-text generative / text LLM).
  - Renamed internal HTML ID `compare-geo-summary-heading` → `compare-summary-heading` and removed stale `SEO & GEO-ready` code comment.
- Added `src/lib/__tests__/comparisonModality.test.ts` (`npm run test:compare-modality`, bundled via `esbuild`).

---

## 6. Forensic Investigation: Missing `/models/muse-wonder-full`

- **Observed GSC symptom:** `/models/muse-wonder-full` appears in the HTTP `404` URL list.
- **Git & catalog evidence (verified):**
  - `muse-wonder-full` exists **only** as an unused entry in `src/data/leaderboard.json:691-733` (`rank: 14`, `provider: "Meta"`, `name: "Muse Wonder Full"`, `score: 77.1`, `$5/$25`), present since initial repo import (`abc6960` / `a6db93b`, Dec 1, 2026).
  - `src/lib/catalog.ts` reads only `src/data/models.json` (verified back to `a6db93b`); `src/data/leaderboard.json` is never consumed by Next.js routes/runtime (referenced only by `scripts/migrate-to-turso.mjs:86`).
  - Checked `src/data/models.json` across Dec 1–14 commits: `a6db93b: []`, `0cd4e99: []`, `95c61fb: []`, `ce0992e: []`, `aa02e70: ['meta-muse-ember-1-1']` (and current HEAD has zero `muse-wonder*` entries). `muse-wonder-full` is distinct from `meta-muse-ember-1-1`.
- **Root-cause conclusion:** Not an accidentally broken or renamed `models.json` route in this repository; likely entered Search Console from a pre-Dec-1 deployment or legacy list.
- **Disposition recommendation (no change applied):** Keep clean HTTP **`404`**. Do **not** redirect to `meta-muse-ember-1-1` or `/`. Owner decision required only if you want `muse-wonder-full` formally researched with official Meta pricing/specs and added to `models.json` as a new model.

