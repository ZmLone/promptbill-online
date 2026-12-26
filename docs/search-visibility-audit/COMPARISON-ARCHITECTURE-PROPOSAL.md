# Persistent Comparison Lifecycle Architecture — Internal Proposal

> **INTERNAL ONLY.** Stored under `docs/search-visibility-audit/`, strictly outside `public/` and `out/`. **Proposal only** — no mass URL removals, deindexing, or comparison expansion have been executed.

**Date:** December 26, 2026
**Branch:** `fix/december-search-visibility-recovery`
**Audit script:** `scripts/audit-compare-quality.mjs` (`npm run audit:compare-quality`)

---

## 1. Exact Root Cause of Disappearing Comparison URLs

`src/lib/catalog.ts` (`getAutoComparisonPairs(300)`) regenerates the full 300-pair static list from scratch on every build with **no persistence** of previously published URLs. Exact simulated slot consumption across the current 323-model catalog (`src/data/models.json`):

| Stage | Current Logic | Slots Consumed | Why It Causes URL Churn / 404s |
| --- | --- | ---: | --- |
| 1. `pinnedPairs` | Reads `src/data/featured-compare-pairs.json` (`25/25` resolve) | `25` | Protected, but only 25 pairs exist |
| 2. `successorSlug` loop | Iterates all `ALL_MODELS`, adding every `old → successor` pair (unbounded) | **`109`** | **Every new `successorSlug` added in `models.json` steals a slot from downstream stages** |
| 3. `topPool` | Pairwise among top 12 Active text models, capped at `topCap = Math.floor(300 * 0.5) = 150` | **`16`** (`150 - 134`) | **Starved by Stages 1+2.** Adding even one new successor silently evicts an Active cross-provider pair → HTTP 404 under `output: 'export'` + `dynamicParams = false` |
| 4. `byProvider` | Loops `models.json` in insertion order (`sameFamily || j <= i + 2`) | **`150`** (`openai: 129`, `anthropic: 21`) | **`28 of 30` providers receive `0` slots** |
| 5. `byScoreCost` | Nearest score & blended-cost neighbors across providers | **`0`** | **Completely starved (dead code)** |
| **Total** | Hard cap `300` | **`300`** | **Zero stability guarantees; `91.0%` same-provider, `72.7%` include non-Active** |

### Secondary Bug: Weak Modality Guard (`isSameModality`)
`src/lib/catalog.ts:1433` only checks `Boolean(a.isNonGenerative) === Boolean(b.isNonGenerative)`. Because image generators (`gpt-image-2-6-sunburst`, `gpt-5-4-image-2`, `gpt-5-image`), audio/TTS/STT models (`gpt-4o-mini-tts`, `gpt-4o-mini-transcribe`, `gpt-audio*`) have `isNonGenerative !== true`, the generator emits **`26` cross-modality mismatches** across the 300 pages (`8.7%`), including text-vs-image, text-vs-audio, audio-vs-image, and STT-vs-TTS pairs.

*(Examples among the 26: `gpt-3-5-turbo-0613-vs-gpt-image-2-6-sunburst`, `gpt-5-3-codex-vs-gpt-5-4-image-2`, `gpt-5-4-image-2-vs-gpt-5-5`, `gpt-4o-mini-vs-gpt-4o-mini-transcribe`, `gpt-4o-mini-vs-gpt-4o-mini-tts`, `gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts`, `gpt-oss-120b-vs-gpt-audio`, `gpt-audio-mini-vs-gpt-image-2-6-sunburst`.)*

---

## 2. Audit of the 11 Pairs Previously Flagged for Missing Prices (Zero Fabricated Data)

After updating `scripts/audit-compare-quality.mjs` to treat input-only embedding models as validly priced when `inputPer1M` is finite, **10 pairs** genuinely lack an output rate and **1 pair** is validly input-priced:

### Valid Input-Only Pair (`1` — NOT missing a price)
- **`text-embedding-3-large-vs-text-embedding-3-small`** (`Active/Active`, `$0.13` vs. `$0.02` per 1M input tokens, `outputPer1M: null`, `isNonGenerative: true`). Embeddings do not generate output tokens. **Recommendation:** Keep live; ensure `/compare/[slug]` renders input-only pricing instead of `N/A` 3:1 blended fallback.

### Same-Modality Image Pairs with One Output-Unpriced Model (`2`)
- `gpt-5-image-vs-gpt-image-2-6-sunburst` (`Deprecated/Active`, `gpt-image-2-6-sunburst`: `in=$5`, `out=null`)
- `gpt-5-image-mini-vs-gpt-image-2-6-sunburst` (`Retired/Active`, `gpt-image-2-6-sunburst`: `in=$5`, `out=null`)
- **Recommendation:** Do **not** fabricate an output token price. Keep only if comparison page explicitly displays verified per-image / image-token billing from `StructuredPricingSchedule`; otherwise mark `output rate unavailable`.

### Opposite-Direction Audio Pair (`1` — STT vs. TTS)
- `gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts` (`Active/Active`, `audio_stt vs audio_tts`, `gpt-4o-mini-tts`: `in=$0.60`, `out=null`). Speech-to-text and text-to-speech solve opposite tasks and cannot be meaningfully compared on token price. **Recommendation:** Candidate for intentional retirement (HTTP 404/410) upon approval.

### Cross-Modality Mismatches Involving Output-Unpriced Models (`7`)
- `gpt-3-5-turbo-0613-vs-gpt-image-2-6-sunburst` (`text vs image`)
- `gpt-3-5-turbo-16k-vs-gpt-image-2-6-sunburst` (`text vs image`)
- `gpt-audio-mini-vs-gpt-image-2-6-sunburst` (`audio vs image`)
- `gpt-chat-latest-vs-gpt-image-2-6-sunburst` (`text vs image`)
- `gpt-4o-2024-11-20-vs-gpt-4o-mini-tts` (`text vs audio_tts`)
- `gpt-4o-mini-2024-07-18-vs-gpt-4o-mini-tts` (`text vs audio_tts`)
- `gpt-4o-mini-vs-gpt-4o-mini-tts` (`text vs audio_tts`)
- **Recommendation:** Primary candidates for intentional retirement upon approval (no real user compares GPT-3.5 Turbo 0613 against an image generator).

---

## 3. Evidence-Based Review of All 79 Tier C Pages

**Do not assume retired-model or same-provider comparisons are low quality.** Programmatic subcategory breakdown (`npm run audit:compare-quality`):

| Subcategory | Count | Share of Tier C | Assessment | Examples |
| --- | ---: | ---: | --- | --- |
| A. `crossModalityMismatch` | `13` | `16.5%` | **Genuinely invalid pairings** (separate from 13 more cross-modality mismatches in Tier A/B) | `gpt-3-5-turbo-0613-vs-gpt-image-2-6-sunburst`, `gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts`, `gpt-5-vs-gpt-5-image`, `gpt-audio-1-5-vs-gpt-chat-latest` |
| B. `sameModalityNonTextUnscored` | `6` | `7.6%` | **Valid non-text pairs** (simply lack text-LLM benchmark scores) | `text-embedding-3-large-vs-text-embedding-3-small`, `gemini-2-5-flash-image-vs-gemini-3-1-flash-lite-image`, `gpt-5-image-vs-gpt-5-image-mini`, `gpt-audio-vs-gpt-audio-mini`, `gpt-5-image-mini-vs-gpt-image-2-6-sunburst`, `gpt-5-image-vs-gpt-image-2-6-sunburst` |
| C. `bothActiveTextUnscored` | `5` | `6.3%` | **Valid Active pricing comparisons** awaiting benchmark scores | `gpt-5-6-cyber-vs-gpt-5-6-luna-pro`, `gpt-5-6-luna-pro-vs-gpt-5-6-sol-pro`, `gpt-5-6-sol-pro-vs-gpt-5-6-terra-pro`, `gpt-5-6-terra-pro-vs-gpt-6-astra-pro`, `qwen3-14b-vs-qwen3-30b-a3b-instruct-2507` |
| D. `bothNonActiveBothScored` | `32` | `40.5%` | **Mixed:** keep high-intent upgrade/cost references (`gpt-4-1-vs-gpt-4-1-mini`, `gpt-4o-mini-vs-gpt-5`, `gpt-5-mini-vs-gpt-5-nano`, `gpt-6-1-sol-vs-gpt-6-1-sol-pro`); review redundant identical-score/identical-price snapshots (`gpt-4o-vs-gpt-4o-2024-08-06`, `gpt-4o-2024-08-06-vs-gpt-4o-2024-11-20`: both `31.5/31.5`, `$2.50/$10.00`) | See full list in `audit-compare-quality` |
| E. `bothNonActiveOneScored` | `14` | `17.7%` | **Mixed:** keep iconic migration/reference pairs (`gpt-4-vs-gpt-4-1`, `o3-vs-o3-pro`); review retired codex/chat cross-pairs (`gpt-5-1-codex-max-vs-gpt-5-2-chat`) | — |
| F. `legacyOrMixedTextUnscored` | `9` | `11.4%` | **Mixed:** keep iconic cost reference (`gpt-3-5-turbo-0613-vs-gpt-4`); review narrow dated-snapshot pairs (`gpt-3-5-turbo-0613-vs-gpt-3-5-turbo-16k`, `mistral-small-24b-instruct-2501-vs-mistral-small-3-2-24b-instruct`) | — |
| **Total Tier C** | **`79`** | **`100.0%`** | Only **`13` (Tier C) + `13` (Tier A/B) = `26`** are outright modality bugs | — |

---

## 4. Restoring the Two Valid Cross-Provider 404 URLs

Both currently returning HTTP 404 are **Active, scored, priced, cross-provider** text pairs evicted by `topPool` starvation:
- `/compare/claude-haiku-5-5-vs-gemini-4-carbon` (`Anthropic Active 63.8 $0.10/$0.50` vs. `Google Active 88.6 $4.00/$20.00`)
- `/compare/gemini-4-hydrogen-vs-qwen-3-7-flash` (`Google Active 78.7 $1.50/$7.50` vs. `Alibaba Active 78.5 $0.03/$0.13`)

**Fastest zero-risk restoration (once approved):** Adding both slugs to `src/data/featured-compare-pairs.json` (or `published-comparisons.json` in Phase 1 below) restores both to HTTP 200 static routes immediately with zero eviction risk. Note that because `topPool` currently only gets 16 slots, adding 2 to `pinnedPairs` without a persistent registry would drop 2 unpinned `topPool` pairs — which is **precisely why the persistent registry below should land at the same time**.

---

## 5. Proposed Persistent Comparison Lifecycle System (Free, Static-Export Native)

Zero paid infrastructure, zero database dependency, 100% compatible with Next.js `output: 'export'` and Cloudflare Static Assets.

### A. Stable Comparison Identity
- **`pairId` (immutable):** lexicographically sorted `${minSlug}::${maxSlug}` (never changes when rankings shift).
- **`slug` (locked on first publish):** `${first}-vs-${second}` stored in the registry at publication time. Even if model ranks swap later, the published URL **never silently renames itself**. Reverse-order requests continue to canonicalize or redirect cleanly via `parseComparisonSlug` / `permanentRedirect` (when applicable).

### B. Git-Tracked Registry: `src/data/published-comparisons.json`
```json
{
  "schemaVersion": 1,
  "pairs": [
    {
      "pairId": "claude-haiku-5-5::gemini-4-carbon",
      "slug": "claude-haiku-5-5-vs-gemini-4-carbon",
      "modelA": "claude-haiku-5-5",
      "modelB": "gemini-4-carbon",
      "category": "active_cross_provider",
      "status": "published",
      "firstPublishedAt": "2026-12-26",
      "source": "restored_gsc_404"
    }
  ]
}
```
Supported statuses:
- `"published"` — ALWAYS emitted by `generateStaticParams()`, included in `sitemap.xml`, and linked from `/compare`, `/models/[slug]`, `/cost/[slug]`. **Never auto-evicted.**
- `"retired"` — Excluded from `generateStaticParams()` and `sitemap.xml`, with mandatory `retirementReason` and optional `redirectTo` (only when a genuinely equivalent replacement exists; otherwise clean HTTP 404/410).

### C. Quota-Balanced Candidate Generator (Additions Only — Never Evicts Published Pairs)
New candidates proposed for PR review use strict modality matching (`text`, `embedding`, `image`, `video`, `audio_stt`, `audio_tts`, `audio_realtime`), duplicate-snapshot guards (skip two dated aliases with identical score AND identical price), and **explicit reserved quotas** instead of unbounded `successor` / insertion-order loops:
1. **Active cross-provider matchups** (flagships, value tiers, nearest score/cost across different labs — ensures all major providers get representation and `byScoreCost` actually runs).
2. **Same-provider upgrade/tier comparisons** (e.g., Mini vs. Flagship, Flash vs. Pro, current vs. previous major generation).
3. **Active-to-retired migration comparisons** (direct `successorSlug` links where the successor is Active and priced).
4. **Curated same-modality non-text comparisons** (embeddings, image generators, STT-only, TTS-only, video — rendered with modality-appropriate pricing units instead of 3:1 text blended fallbacks).
5. **User-intent / popularity signals (free data only):** Once GSC Performance CSVs and Plausible/GA4 landing-page counts are available, prioritize pairs with actual impressions/queries or direct internal click demand.

### D. Intentional Retirement Policy
A published comparison URL is retired **only via explicit reviewed PR**, never by a catalog rank shift:
1. **Cross-modality bug** (e.g., `text vs image`, `audio_stt vs audio_tts`): retire with clean HTTP 404/410 (no redirect to `/`).
2. **Identical dated-snapshot duplicate** (same canonical family, identical price and score, zero GSC impressions): optionally 301 to the canonical family comparison if genuinely equivalent, or keep published if already indexed with impressions.
3. **Both models permanently removed from catalog:** retire with clean HTTP 404.
4. **One model deprecated/retired with a live Active successor:** **keep published** (migration intent!) with status banner + link to the successor comparison.

---

## 6. Phased Implementation Plan, Expected Route Changes & Regression Risks

| Phase | Scope | Expected Route Changes | Regression Risks & Mitigations |
| --- | --- | --- | --- |
| **Phase 1 — Seed Registry & Restore 2 URLs** | Seed `src/data/published-comparisons.json` from the current `300` exported pairs + add the 2 dropped cross-provider pairs (`claude-haiku-5-5-vs-gemini-4-carbon`, `gemini-4-hydrogen-vs-qwen-3-7-flash`). Update `getAutoComparisonPairs` callers (`sitemap.ts`, `compare/page.tsx`, `compare/[slug]/page.tsx`, `models/[slug]/page.tsx`, `cost/[slug]/page.tsx`) to read `status === 'published'` from the registry. | **`+2` routes (`300 → 302`), `0` removals.** Stops all future silent eviction. | Verify `audit:structured-data`, `audit:search`, `audit:visibility`, `audit:compare-quality` (`0` reverse duplicates / canonical mismatches). Zero change to pricing engine or UI. |
| **Phase 2 — Fix Modality Guard & Non-Text Rendering** | Replace `isSameModality` with strict `primaryModality()` check for future candidates. Update `/compare/[slug]` rendering for input-only embeddings (`text-embedding-3-large-vs-text-embedding-3-small`) so it shows input-only rate instead of `N/A` 3:1 blended. With **owner sign-off**, retire confirmed cross-modality bugs (`26` total — start with the `7` involving output-unpriced models + `gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts`). | **`-8` to `-26` invalid cross-modality routes** (only after explicit approval + GSC impression check!). | Check GSC `Pages` export first so no URL currently receiving clicks/impressions is unexpectedly dropped. Update `comparisonLinks.ts` so internal links automatically fall back to `/compare?a=...&b=...`. |
| **Phase 3 — Quota-Balanced Candidate Script** | Add a CLI helper (`scripts/propose-comparisons.mjs`) that proposes new pairs per quota for newly launched models via PR (never auto-mutating published URLs on build). | Controlled, PR-reviewed additions only. | Keeps build time, `out/` size, and sitemap churn bounded. Avoids repeating the Dec 13 `+180` bulk expansion. |
| **Phase 4 — Review Dated-Snapshot Duplicates (Optional)** | Only after reviewing GSC `Discovered` / `Performance` CSVs, evaluate retiring zero-impression identical-snapshot pairs (e.g., `gpt-4o-vs-gpt-4o-2024-08-06`). | Minimal, evidence-driven only. | Never bulk-remove retired pairs with historical search intent. |

---

## 7. Decisions Requested from Owner
1. Approve **Phase 1** (seed `src/data/published-comparisons.json` with current `300` + restore the `2` dropped cross-provider pairs → `302` stable routes)?
2. Confirm whether to retire the **`26` cross-modality mismatches** in **Phase 2** (after verifying none have GSC impressions/clicks), or first fix the non-text pricing display only?
3. Provide the remaining GSC CSVs (404s, Discovered-not-indexed, Alternate canonicals, Performance Pages/Queries before/after Dec 11–12, Crawl Stats sample URLs) to calibrate Phase 4 and confirm whether `prefetch={false}` or `.txt` RSC payloads relate to the `53%` "Other file type" share.
