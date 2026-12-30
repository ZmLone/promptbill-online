# Stage 9E • evidence review

Internal only. PR #59 merged externally at 78f8447 before any 9E push. Its deleted branch was restored from that merge for review. No deployment, scheduled retrieval or UI work. Dates use 2026-12-29 unless a source gives another date. Resume from the remote branch containing the latest entry. Earlier reports describe their own snapshots.

## 9E.1 · Re-audit model contracts and index scoped evidence

Parent `78f8447d80c26e02062c6b8db8c5c3110b820123`.

### Architecture re-audit before collection

The legacy catalog conflates model facts with the preferred serving offer. A blanket Verified label cannot establish every field. Use canonicalIdentity.ts to retain developer, family, alias, variant and version relationships. Never use inferred keys as evidence. Keep direct snapshots separate from gateway paths, dated router revisions and per-host tags. The private build already separates input/output modalities, supported parameters, reasoning, context, decode limits, account tiers, examples, dated releases, earliest retirement vs shutdown, licensing, weight references, conditional prompt bands and UTC overrides. Native image/audio/video/embedding lines retain billing units. The existing text estimator only handles explicitly supported whole-request bands and read/write TTLs. It cannot infer storage, blended routing, tool costs or discount stacking.

Gaps identified before ingestion included source changes, per-field review state, independent observation dates, cache storage duration and deprecation announcements. Added an offline assertion stream for scoped additions. Persist evidence separately by source, endpoint, revision, field, conditions and observation day. Superseded facts stay in Git and older input files. Interpret inherited records as review leads until matched to scoped evidence. Data from a host describes that host only. Benchmarks need a named evaluation, method, attribution and date. Performance requires samples, window, load, percentile and matching conditions. Quarantine estimated scores and legacy history without a reliable revision or source. Do not reconstruct trending data from current tariffs.

No app imports of audit outputs. Only local opt-in commands write the detailed ledger to node_modules/.cache/model-review. No production build hook. Scope dates are observation days, never invented times of day. A stale flag is a review trigger, not proof of change.

### Reproduce

Run `node scripts/build-model-profiles.mjs`, then `node --experimental-strip-types scripts/review-fields.mjs 2026-12-29` (optional final argument is a previous fields.jsonl copied elsewhere). Review fields.jsonl, field-queue.csv, verification.csv and changes.json in the cache. Field totals include positional leaves, metadata, legacy duplicates and explicit gaps, never a completeness percentage. Legacy nulls mean absent in the record. Legacy links and claimed dates do not prove review. Scoped verification means the named snapshot supports that field at its own endpoint. An aggregator match remains a lead. Host observations age after 7 days and publisher records after 30 as local triage defaults. Re-run with a later date to prioritize checks. No scheduler.

Offline import accepted all 229 mapped IDs, with no host details in the test feed. The original private snapshot retained its 210 routes. The profile and assertion suites passed 17/17. [Before](verification-before.csv) covers all 323 records, 72,025 indexed leaves and zero independent measurements. Counts include repeated host parameters and are not distinct facts. All original 75 deltas remain for reconciliation.

Next step — Reconcile the 75 router amounts, batch fields and histories against archived source snapshots.

## 9E.2 · Reconcile the OpenRouter snapshot, batch prices and mixed histories

Parent `0d35ef04145a541e1c22dd67a4da1c9d90574633`.

Replacement draft [#60](https://github.com/ZmLone/promptbill-online/pull/60) follows the external merge of #59.

- The [75 original differences](router-differences.csv) across 46 listings now match the pinned December 29 feed. [Before and after amounts](reconciled.csv) include compatibility mirrors. The host record carries its OpenRouter ID. Only 12 defaults with an explicit matching router provenance, latest history host and input/output pair were synchronized. Other direct and hosting prices remain separate. These are observations of listed base prices. [Native units](https://openrouter.ai/docs/guides/overview/models) distinguish an absent cache price from zero. The new DeepSeek V3.2 price invalidates the old December 6 latest-price alert through its existing guard. Its original two router events remain. No new alert was manufactured.
- Cleared all arithmetic conflicts across 23 models. Replaced with matching revision-specific batch quotes when available, otherwise withheld the conflicting price and discount. A uniform discount requires equal input/output proportions and no conditional bands. [Batch terms](https://openrouter.ai/docs/guides/features/batch-api) do not warrant universal half-price treatment. Untested legacy discounts still require review.
- Preserved every original observation from [18 mixed histories](history-by-host.json) by host. The legacy flat view retains the last recorded host only. Private chart approval still requires comparable cited observations.
- Split data, 302 comparison pairs, 323 model exports, engine, profile and evidence checks passed (18 tests including 282 cost comparisons). Catalog errors 0, existing warnings 3. Index 357,730 bytes, full data 1,447,882 bytes. Replayed offline triage against the three saved discovery feeds. 219 comparable router matches, 10 noncomparable, zero residual router differences. Five models.dev and six LiteLLM differences remain leads.

Next step — Review shared listing identities, missing gateway sources, publisher evidence and intake candidates.

## 9E.3 · Shared listing identities, gateway provenance, Cohere/LiteLLM leads and intake candidates

Parent `23012527c60f6941ff9b5995a9b605ab449ba4a4` (Draft [#60](https://github.com/ZmLone/promptbill-online/pull/60), branch `research/post-stage8-model-pages`).

- **Shared listing identity pairs (both retained for URL/comparison parity, now primary-backed):**
  - `qwen-3-7-flash` & `qwen3-7-flash` confirmed identical official Alibaba Cloud Model Studio model `qwen3.7-flash` (`qwen3.7-flash-2026-07-15`, [Alibaba Cloud Model Studio](https://www.alibabacloud.com/help/en/model-studio/qwen3-7-flash)): `1,000,000` context (`991,808` max input / `983,616` thinking), `131,072` max output, `["text","image","video"] -> ["text"]`, tools + JSON schema supported, Singapore/US 3-band whole-request tariff (`<=32K`: `$0.03/$0.13`, implicit cache `$0.006`, explicit read `$0.003` / create `$0.038`; `32K–256K`: `$0.10/$0.40`; `256K–1M`: `$0.20/$0.80`; Beijing Batch File 50% off only). Explains prior `$0.006` vs `$0.003` cache divergence between the two slugs. Both retain `identityReview` blocking direct quotes until canonical consolidation is approved.
  - `cohere-command-r7b` & `command-r7b-12-2024` confirmed identical official Cohere API model `command-r7b-12-2024` ([Cohere Command R7B](https://docs.cohere.com/docs/command-r7b), [release changelog](https://docs.cohere.com/changelog/command-r-7b), [Hugging Face](https://huggingface.co/CohereLabs/c4ai-command-r7b-12-2024)): released `2024-12-13`, `128,000` context, `4,000` max output, cutoff `2024-06-01`, direct `$0.0375/$0.15` (no official cache rate; prior `0.004` on `cohere-command-r7b` unsubstantiated), license `CC-BY-NC-4.0 (Cohere Labs AUP)`. Per [Cohere on OpenRouter](https://docs.cohere.com/docs/cohere-on-openrouter), direct API supports `tools` whereas OpenRouter `cohere/command-r7b-12-2024` does not. Both retain `identityReview`.
- **Missing gateway sources & unbacked records (22 → 0 unbacked across all 323 slugs):**
  - Located **7 live `models.dev` TOMLs** on `anomalyco/models.dev` (`dev` branch) with exact blob SHAs and added to `gateways-2026-12-29.json` (`29 → 36` active gateways): `venice-amazon-ergo-1-0`, `venice-nvidia-nemotron-3-5-lightning-30b-a3b`, `chutes-amazon-fmr-ergo-tee` (gateway diff: `$1.60/$5.05` vs catalog `$1/$3`), `kilo-moonshotai-kimi-pro-latest` (diff: `$2/$10` vs `$0.2403/$8.1523`), `kilo-google-gemini-neon-latest` (diff: `$3/$15` vs `$1.50/$7.50`), `openrouter-google-gemini-carbon-latest`, `nano-gpt-upstage-solar-mini-4-5` (diff: `$0.03/$0.12` vs `$0.01/$0.04`).
  - Verified **7 withdrawn `models.dev` listings** with exact deletion commit URLs (`11 → 18` withdrawn): `vercel-stealth-tinsel-alpha` (`2026-12-08`, `84e51149`), `nano-gpt-arnict-sillying-beta` & `-thinking` (`2026-12-07`, `3ade9ddc`), `nano-gpt-lyber-ling-3-1-flash-abliterated` (`2026-12-17`, `67682545`), `nano-gpt-tee-inkling-2-mini-uncensored` (`2026-12-07`, `dce78e85`), `nano-gpt-tee-gemma4-31b-heretic` (`2026-12-09`, `6ce73330`), `openrouter-google-gemini-hydrogen-latest` (`2026-12-19`, `5a307bb3`). Marked `opencode-go-subq-savant-1-4-free` `status: "deprecated"` per TOML `375677de` (`2026-12-23`, replaced by `subq-savant-1.5`).
  - Backed remaining publisher records: `mistral-large-2407` (released `2024-07-24`, retired `2025-03-30`, MRL license, [Mistral docs](https://docs.mistral.ai/models/mistral-large-2-0-24-07)), `mistral-large` (`mistral-large-2402` released `2024-02-26`, retired `2025-06-16`, `routeReview` retained), `gpt-3-5-turbo-16k` (`gpt-3.5-turbo-16k-0613` shut down `2024-09-13`, `16,385/4,096`, [OpenAI docs](https://developers.openai.com/api/docs/models/gpt-3.5-turbo-16k-0613)), `liquid-d1-3-ultra` (released `2026-12-01`, `65,536` context, decision model — official [Liquid AI docs](https://docs.liquid.ai/api/models) state decision models never generate tokens, contradicting legacy `maxOutputTokens: 16384`), `flux-3-1-image` (released `2026-12-03`, 2 verified unit rates, [BFL docs](https://docs.bfl.ai/flux_3_1/flux31_image_overview)), and `flux-2-pro` (2 verified unit rates linked alongside `priceFloors`).
- **Cohere & LiteLLM discrepancy fixes:**
  - `command-r-08-2024`: corrected catalog & official endpoint pricing from `$2.50/$10.00` (erroneously copied from `command-r-plus-08-2024`) to official **`$0.15/$0.60`** ([Cohere changelog](https://docs.cohere.com/changelog/command-gets-refreshed)), added `releaseDate: "2024-08-30"`, `maxOutputTokens: 4000`, `CC-BY-NC-4.0` license and direct quote.
  - `command-a-plus`: corrected `contextWindow` from `"192K"` to official **`"128K"`**, added `maxOutputTokens: 64000`, `releaseDate: "2026-05-20"` ([Cohere Command A+](https://docs.cohere.com/docs/command-a-plus)).
  - `command-r-plus-08-2024`: added `releaseDate: "2024-08-30"`, `maxOutputTokens: 4000`, `CC-BY-NC-4.0` license and direct `$2.50/$10.00` quote ([Cohere pricing](https://cohere.com/pricing)).
  - The 5 remaining LiteLLM diffs are all DeepSeek models, whose official lifecycle/peak-offpeak schedules were retrieved from [DeepSeek Pricing](https://api-docs.deepseek.com/quick_start/pricing) and [DeepSeek Change Log](https://api-docs.deepseek.com/updates/) for Batch 9E.4.
- **Anthropic intake candidates (`primary-review.json`, staged outside `models.json`):** verified `claude-opus-5-6` and `claude-sonnet-5-6` from [Opus 5.6](https://platform.claude.com/docs/en/models/opus-5-6/overview) and [Sonnet 5.6](https://platform.claude.com/docs/en/models/sonnet-5-6/overview): released `2026-12-21`, earliest retirement `2027-12-21`, `1M/128K`, Oct 2026 cutoff, 50% batch discount, always-on adaptive thinking (`medium` default; rejects thinking budgets/sampling/prefill), Opus 5.6 30-day data retention requirement, `0` collisions across 323 slugs.
- **Verification:** `build-split-data` pass, `validate-comparison-registry` (302 pairs) pass, `validate-catalog` (`0` errors, `3` pre-existing Gemma TPD warnings), `pricingEngine.test.ts` pass, `test-model-evidence.mjs` (323 exports) pass, `build-model-profiles.mjs` (`0` router diffs), `audit-profile-coverage.mjs` regenerated `docs/model-review/coverage.csv`, `test-model-profiles.mjs` (`15/15`, `288` direct cost comparisons), `test-field-evidence.mjs` (`4/4`), `review-fields.mjs 2026-12-29` (`323` models, `72,263` fields, `19,006` Verified, `116` Conflicting, `18,361` Unavailable, `31,893` Stale), and `24/24` targeted `src/lib/__tests__` (`modelCostAnalysis`, `canonicalIdentity`, `modelDedupe`, `comparisonRegistry`, `imageCostCalculator`).

Next step — Batch 9E.4: Verify and populate direct publisher specs, pricing, limits, lifecycle, licenses and vendor benchmarks for DeepSeek, Google Gemini, xAI and Mistral AI.

## 9E.4 · Direct publisher specs, pricing schedules, lifecycle, licenses and vendor benchmarks (DeepSeek, xAI, Google Gemini, Mistral AI)

Parent `eccf9ebe0c64f49898a8d1e5c79f53381eae1312` (Draft [#60](https://github.com/ZmLone/promptbill-online/pull/60), branch `research/post-stage8-model-pages`).

- **DeepSeek (14 records backed via [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing), [Change Log](https://api-docs.deepseek.com/updates/) and official Hugging Face / GitHub MIT license repos):**
  - Populated exact release dates across 12 DeepSeek slugs (`2025-03-24` through `2026-10-17`), official direct specs (`deepseek-flash` = `DeepSeek-V4.1-Flash-1214`, `deepseek-v4-pro` = `DeepSeek-V4-Pro-0813`, `1,000,000` ctx / `393,216` max output), MIT weight licenses on `deepseek-v3-2`, `deepseek-v3-2-exp`, `deepseek-v3-1-terminus`, `deepseek-r1-0528`, and **33 dated vendor-reported evaluations** across 8 DeepSeek models with harness/subset caveats preserved.
  - Confirmed lifecycle & LiteLLM discrepancy resolution: `deepseek-v4-flash`, `deepseek-v4-flash-0731` and `deepseek-v4-flash-vision-exp` were retired `2026-09-10` (aliases forwarded to `deepseek-flash`); `deepseek-chat` discontinued `2026-07-24`; `deepseek-v4-pro` remains **Active** on DeepSeek direct API (Sept 14 sunset reversed `2026-09-10`). Direct Peak/Off-Peak UTC schedules (`01:00–04:00` & `06:00–10:00 UTC` Mon–Fri excl. Chinese holidays) recorded as 12 scoped assertions in `src/data/modelProfiles/claims-2026-12-29.json`.
  - **New route conflicts automatically surfaced:** adding official `393,216` (`384K`) max output caps exposed `26` third-party OpenRouter routes (`19` on `deepseek-v4-1-flash`, `7` on `deepseek-v4-pro-0813`) reporting synthetic `943,718` (`0.9 × 1M`) max output; all `26` are automatically quarantined under `exceeds_direct_output`.
- **xAI (all 6 Grok records backed via [Grok Models](https://docs.x.ai/developers/models), [Pricing](https://docs.grok.com/developers/pricing) and [Release Notes](https://docs.grok.com/developers/release-notes)):**
  - Corrected `grok-4-7` context window (`524K` → `500K`), added verified release dates (`grok-4-7`: `2026-09-21`, `grok-4-6`: `2026-08-12`, `grok-4-5`: `2026-07-08`, `grok-4-20` & `-multi-agent`: `2026-03-10`), `150 RPS / 50M TPM` rate limits on Grok 4.5/4.6, and explicit *"no separate text output limit"* notes (never fabricating an artificial output cap).
  - Added missing `200K` long-context `2×` pricing tiers (`longContextThresholdTokens: 200000`, `2×` input/output) in `models.json` for `grok-4-7`, `grok-4-6`, `grok-4-5` and `grok-4-3`, plus `18` scoped assertions in `claims-2026-12-29.json` covering standard, `>= 200K` long-context and US regional `+10%` rates.
- **Google Gemini (10 models expanded via [Gemini Pricing](https://ai.google.dev/gemini-api/docs/pricing) and official `ai.google.dev` model specs):**
  - Added `availability: Active` and verified 50%-off Batch quotes to `gemini-4-carbon`, `gemini-4-neon` and `gemini-4-hydrogen`; recorded upcoming **`2027-01-12` 1.25× cache-write pricing** (5m min TTL) and Priority tier (`1.8×`) in `claims-2026-12-29.json`. Note newly discovered `gemini-helium` (`$1.50/$7.50`, 1M ctx) as a staged intake lead only.
  - Added verified direct specs & `maxOutputTokens` (`65,536` / `4,096`) for `gemini-3-8-flash`, `gemini-3-1-flash-lite`, `gemini-2-5-flash-lite`, `gemini-3-5-flash-lite`, `gemini-3-1-pro-preview`, `gemini-omni-1-2-flash` (also fixing missing `131K` context window) and `gemini-3-1-flash-lite-image` (`66K` / `4,096`). Recorded scheduled **`2027-01-01` rate doubling** (`$0.75→$1.50` in, `$3.75→$7.50` out, `$0.50→$1.00 / token-million-hour` cache storage) on `gemini-3-8-flash` in `claims-2026-12-29.json`.
- **Mistral AI (20 models updated via [Mistral Models](https://docs.mistral.ai/models) and [Mistral Pricing](https://docs.mistral.ai/inference/pricing)):**
  - Added verified direct specs & open-weight licenses for `mistral-large-4-0` (`Mistral Ecosystem Open Weight License`), `mistral-small-2603` (`Apache-2.0`; confirmed prompt caching is NOT offered on Mistral direct API, conflicting with legacy `cachedInputPer1M: 0.015`), and `ministral-14b/8b/3b-2512` (`Apache-2.0`), plus active availability on Mistral Embed, Codestral Embed and Voxtral models. Note `Mistral 5 Flash` / `Mistral 5 Nano` as staged intake leads only.
  - Populated official deprecation & retirement dates across `10` Mistral models (`codestral-2508` retires `2026-12-31`, `mistral-large-2512` & `mistral-medium-3-5` retire `2027-04-30`), and corrected `4` stale `Deprecated` → `Retired` statuses in `models.json` (`devstral-2512`, `mistral-nemo`, `mistral-small-3-2-24b-instruct` retired `2026-07-31`; `mixtral-8x22b-instruct` retired `2025-03-30`).
- **Verification:** `build-split-data` pass, `validate-comparison-registry` (`302` pairs) pass, `validate-catalog` (`0` errors, `3` pre-existing Gemma warnings; `207` Active / `50` Deprecated / `28` Retired), `pricingEngine.test.ts` pass, `test-model-evidence.mjs` (`323` exports) pass, `build-model-profiles.mjs` (`0` router diffs), `audit-profile-coverage.mjs` (`firstPartySpec: 98`, `releaseEvent: 70`, `datedShutdown: 37`, `directQuote: 38`, `datedVendorTests: 18`, `licenseEvidence: 16`), `test-model-profiles.mjs` (`16/16`, `318` direct cost comparisons), `test-field-evidence.mjs` (`4/4`), `review-fields.mjs 2026-12-29` (`323` models, `72,845` fields, `18,799` Verified, `976` Conflicting — reflecting the 26 newly exposed DeepSeek route `maxOutput` conflicts — `18,254` Unavailable), plus `test:pricing`, `test:timeline`, `test:dedupe`, and `30/30` `src/lib/__tests__` (`modelCostAnalysis`, `canonicalIdentity`, `comparisonRegistry`, `evidenceProvenance`, `modelCapabilities`).

Next step — Batch 9E.5: Verify open-weight licenses (Meta Llama, Alibaba Qwen, Google Gemma, Z.ai GLM, MiniMax), remaining major publisher specs (Alibaba Qwen, Moonshot AI, OpenAI active quotes, Runway/Deepgram/Voyage AI), and official vendor benchmarks (Anthropic Claude, Google Gemini, OpenAI).

## 9E.5 · Anthropic earliest retirements, open-weight licenses, and Alibaba / Z.ai / MiniMax / Moonshot AI specs

Parent `1e2a7c86b50ff162773044108225d0121ddae874` (Draft [#60](https://github.com/ZmLone/promptbill-online/pull/60), branch `research/post-stage8-model-pages`).

- **Anthropic (all 19 catalog models via [Model Deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations) and [Models Overview](https://platform.claude.com/docs/en/models/overview)):**
  - Added official `earliestShutdown` ("not sooner than") dates across all `16` active Claude 4.5–5.5 / Fable / Mythos models (`2026-10-15` through `2027-11-09`), lifting `earliestShutdown` coverage from `3 → 19`.
  - Added official `replacementId` links on the `3` deprecated/retired models (`claude-opus-4-5` → `claude-opus-5-6`, `claude-sonnet-4-5` → `claude-sonnet-5-6`, `claude-opus-4-1` → `claude-opus-4-8`), verified `knowledgeCutoff: "2026-06"` on `claude-fable-5-2`, `claude-mythos-5-2` and `claude-haiku-5-5`, and recorded exact deprecation dates (`2026-11-23`, `2026-09-30`, `2026-06-05`) plus the `2026-10-21` API parameter removal (`temperature`, `top_p`, `top_k` return HTTP 400 on Claude 4.7+ and Mythos) in `claims-2026-12-29.json`.
- **Open-weight model licenses & release dates (`licenseEvidence: 16 → 37`, `releaseEvent: 70 → 79`):**
  - **Google Gemma (6 models):** Verified **`Apache-2.0`** and release date `2026-04-02` on `gemma-4-31b-it` and `gemma-4-26b-a4b-it` ([HF Gemma 4 31B](https://huggingface.co/google/gemma-4-31B-it), [HF Gemma 4 26B-A4B](https://huggingface.co/google/gemma-4-26B-A4B-it)); verified **`Gemma Terms of Use`** (gated usage license) on `gemma-3-27b-it`, `gemma-3-12b-it`, `gemma-3-4b-it` and `gemma-2-27b-it`.
  - **Meta Llama (all 7 models):** Verified release dates (`2024-07-23` through `2025-04-29`) and official Hugging Face license terms (`Llama 4 Community License` with 700M MAU threshold on `llama-4-maverick`, `llama-4-scout`, `llama-guard-4-12b`; `Llama 3.3 / 3.2 / 3.1 Community License` on the 4 Llama 3.x models).
  - **Alibaba Qwen, Z.ai GLM & Moonshot Kimi:** Verified `Apache-2.0` on `qwen3-6-35b-a3b`, `qwen3-6-27b`, `qwen3-5-35b-a3b`, `qwen3-5-9b`; `MIT` on `glm-4-5` and `glm-4-5-air`; `Kimi K3.1-Pro License` on `kimi-k3-1-pro` and `Kimi K3 License` on `kimi-k3`.
- **Alibaba Qwen, Z.ai GLM, MiniMax & Moonshot AI direct specs (`firstPartySpec: 98 → 106`, `directQuote: 38 → 41`, `claims: 52 → 133`):**
  - **Alibaba Qwen ([Qwen4-Max](https://www.alibabacloud.com/help/en/model-studio/qwen4-max), [Qwen3.8-Flash](https://www.alibabacloud.com/help/en/model-studio/qwen3-8-flash)):** Added verified `1M` ctx / `131,072` max output (`262,144` thinking/CoT), `["text","image","video"] -> ["text"]`, tools + JSON schema, active direct quotes matching International/US rates (`qwen4-max` `$1.50/$4.50`; `qwen3-8-flash` `$0.15/$0.47`, `$0.016` cache read, `$0.20` explicit create), plus `14` scoped regional/Beijing/Batch rate assertions in `claims-2026-12-29.json`. Noted `qwen4-max-preview` retirement (`2026-11-25`).
  - **Z.ai GLM ([GLM-5.4](https://docs.z.ai/guides/llm/glm-5.4), [Z.ai Pricing](https://docs.z.ai/guides/overview/pricing)):** Added verified direct spec & quote on `glm-5-4` (`1M` ctx, `131,072` max output, `["text","image","video","document"] -> ["text"]`, tools + JSON schema, `$1.40/$0.26/$4.40`), `availability: Active` across `15` Z.ai direct-priced models, and `45` scoped direct publisher rate assertions in `claims-2026-12-29.json` (preserving separation from OpenRouter catalog prices on `glm-5-3`, `glm-5-3-flash`, `glm-4-7-flash`, etc.).
  - **MiniMax ([Pricing](https://platform.minimax.io/docs/pricing/overview), [Text Generation](https://platform.minimax.io/docs/guides/text-generation)):** Added verified `1M` ctx direct specs on `minimax-m4` (2.74T/66B MoE), `minimax-m3-1-flash` and `minimax-m3`, plus `18` scoped rate assertions covering Global (`$0.80/$0.05/$3.10`), US Hosting (`$1.20/$0.075/$4.65`), Highspeed (`$1.60/$0.10/$6.20`), `MiniMax-M3.1-Flash` direct (`$0.15/$0.015/$0.60` vs OpenRouter off-peak `$0.075/$0.30`), and `MiniMax-M3` 2-band `<=512K` (`$0.30/$0.06/$1.20`) vs `>512K` (`$0.60/$0.12/$2.40`, Priority `1.5×`).
  - **Moonshot AI ([Models](https://platform.moonshot.ai/docs/models)):** Verified active `1M` ctx direct specs on `kimi-k3-1-pro` and `kimi-k3`, confirmed `Deprecated` status on `kimi-k2-7-code`, `kimi-k2-6`, `kimi-k2-5` and `kimi-k2-0905`, and noted newly launched `kimi-k3.2-flash` (`2026-12-29`) as a staged intake lead only.
- **Verification:** `build-split-data` pass, `validate-comparison-registry` (`302` pairs) pass, `validate-catalog` (`0` errors, `3` pre-existing Gemma warnings) pass, `pricingEngine.test.ts` pass, `test-model-evidence.mjs` (`323` exports) pass, `build-model-profiles.mjs` (`0` router diffs), `audit-profile-coverage.mjs` (`firstPartySpec: 106`, `releaseEvent: 79`, `earliestShutdown: 19`, `datedShutdown: 37`, `directQuote: 41`, `datedVendorTests: 18`, `licenseEvidence: 37`), `test-model-profiles.mjs` (`17/17`, `343` direct cost comparisons), `test-field-evidence.mjs` (`4/4`), `review-fields.mjs 2026-12-29` (`323` models, `73,062` fields, `19,054` Verified, `976` Conflicting, `18,204` Unavailable, `31,941` Stale).

Next step — Batch 9E.6: Conflict triage across all remaining disputes, non-breaking schema expansion recommendations, full regression validation (`type-check`, `src/lib/__tests__`, `npm run test:*`), and complete Codex handover checkpoint.

## 9E.6 · Conflict triage, schema expansion analysis, full regression and Codex handover

Parent `c3e36761bade62540842398019d0a4c1829751ef` (Draft [#60](https://github.com/ZmLone/promptbill-online/pull/60), branch `research/post-stage8-model-pages`).

### Complete conflict triage (`976` ledger conflicts + non-ledger disputes)

Every `Conflicting evidence` row in `node_modules/.cache/model-review/fields.jsonl` (`976/976`) is accounted for and intentionally quarantined rather than overwritten:

| Category | Slugs / Routes | Ledger Rows | Root Cause & Disposition |
|---|---|---:|---|
| `exceeds_direct_output` (DeepSeek) | `deepseek-v4-1-flash` (`19` routes, `623` rows), `deepseek-v4-pro-0813` (`7` routes, `237` rows) | `860` | Third-party OpenRouter routes report synthetic `maxOutput: 943,718` (`0.9 × 1M`) vs DeepSeek official `393,216` (`384K`) cap. Keep quarantined; never copy third-party `maxOutput` into direct specs. |
| `exceeds_direct_output` (Azure/OpenAI) | `gpt-4-1-mini` (`22` rows), `gpt-4-1` (`21` rows) | `43` | Azure OpenRouter route reports `maxOutput: 942,818` vs OpenAI official `32,768`. Keep quarantined. |
| `provider_status` (Vertex degraded) | `gemini-3-8-flash` (`google-vertex/global/flex`, status `-2`, `30` rows), `gpt-6-2-sol` (`google-vertex/global`, status `-5`, `29` rows) | `59` | Non-zero OpenRouter provider route status flags. Keep quarantined until route recovers in a future pinned feed. |
| `variable_rate` (Meta-routers) | `auto`, `auto-code`, `fusion`, `pareto-code`, `bodybuilder` (`2` rows each) | `10` | OpenRouter dynamic routing endpoints emit `-1` sentinel prompt/completion base tariffs. Exclude from deterministic cost quotes. |
| `routeReview` (Retired redirect) | `mistral-large-2407` (`2` rows), `mistral-large` (`2` rows) | `4` | OpenRouter `mistralai/mistral-large*` endpoints resolve to newer revisions than retired `2407`/`2402`. Keep `routeReview` guard. |
| **Total ledger conflicts** | **13 slugs (`30` route warnings)** | **`976`** | **100% reconciled and quarantined** |

Non-ledger catalog / gateway / legacy disputes preserved for explicit review:
- **Shared listing identity pairs (2 pairs / 4 slugs):** `qwen-3-7-flash` ↔ `qwen3-7-flash` (`qwen3.7-flash`) and `cohere-command-r7b` ↔ `command-r7b-12-2024` (`command-r7b-12-2024`). Both pairs are primary-backed and retain `identityReview` blocking direct quotes while preserving all indexed URLs and `302` comparison pairs until canonical consolidation policy is approved.
- **`liquid-d1-3-ultra`:** legacy `models.json` carries `maxOutputTokens: 16384`, whereas official [Liquid AI docs](https://docs.liquid.ai/api/models) state decision models never generate tokens. Flagged in `direct` note rather than deleting a legacy field unreviewed.
- **`mistral-small-2603`:** legacy `models.json` carries `cachedInputPer1M: 0.015`, whereas Mistral direct API pricing lists `-` (no prompt caching). Keep direct vs OpenRouter rates separated.
- **Aggregator leads (`models.dev`):** `4` newly documented gateway price diffs (`chutes-amazon-fmr-ergo-tee`, `kilo-moonshotai-kimi-pro-latest`, `kilo-google-gemini-neon-latest`, `nano-gpt-upstage-solar-mini-4-5`) plus `5` prior `models.dev` leads from 9E.2 remain leads only — never auto-overwrite catalog rates without direct host verification.
- **Pre-existing `validate-catalog` warnings (`3`):** unitless `tpdLimit: "14400"` on `gemma-4-26b-a4b-it`, `gemma-3-27b-it` and `nano-gpt-tee-gemma4-31b-heretic` (untouched per Stage 9E scope).

### Non-breaking schema expansion recommendations (for founder/architecture review)

Observed publisher pricing and technical contracts revealed **6 real-world patterns** that the current legacy `models.json` and `direct.quote` schemas cannot represent natively without future approved extensions (currently captured accurately in `claims-2026-12-29.json` and `direct.note`):
1. **Time-of-day / holiday tariff windows:** DeepSeek Peak/Off-Peak UTC (`01:00–04:00` & `06:00–10:00 UTC` Mon–Fri excl. Chinese holidays) and MiniMax off-peak router schedules need structured UTC schedule objects rather than single flat rates.
2. **Inclusive (`>=`) vs strict (`>`) long-context band boundaries:** `quoteText` / `pricingEngine` treat thresholds as `input > above` (`> 200K`), whereas xAI bills `2×` starting at `>= 200,000` tokens (`grok-4-7`/`4-6`/`4-5`/`4-3`). Add an explicit `inclusive?: boolean` flag on tier bands.
3. **Scheduled future effective rate transitions on text quotes:** `unitOffers` already supports `from`/`until`, but `direct.quote` lacks effective-date windows needed for `gemini-3-8-flash` (`2027-01-01` rate doubling & cache storage `$0.50 → $1.00 / token-million-hour`) and Gemini 4 (`2027-01-12` `1.25×` cache writes).
4. **Regional / hosting-tier pricing & quota matrices:** Alibaba Cloud (International/Virginia vs Global/Beijing + Beijing-only Batch), xAI (`+10%` US regional), MiniMax (Global vs `api-us.minimax.io` vs Highspeed), and Google Priority (`1.8×`) require first-class `region` and `serviceTier` dimensions on quotes and rate limits.
5. **"No separate output cap" limit semantics:** Grok 4.6/4.7 publish total context windows with no separate text output cap (unlike `null` meaning "unverified"). Distinguish `outputLimitMode: "fixed" | "shared_with_context" | "not_applicable" | "unknown"` (also cleanly resolving `liquid-d1-3-ultra` decision models).
6. **Structured API parameter deprecations & benchmark provenance:** Extend `direct` with optional structured `deprecatedParameters[]` (e.g., Anthropic `2026-10-21` removal of `temperature`/`top_p`/`top_k`) and separate `vendorEvaluations[]` vs `independentBenchmarks[]` with harness/version/sample-size fields.

---

## Codex Handover Checkpoint (Stage 9E · 2026-12-29)

- **Branch:** `research/post-stage8-model-pages` (pushed to `origin/research/post-stage8-model-pages`)
- **Draft PR:** [#60](https://github.com/ZmLone/promptbill-online/pull/60) (reused existing Codex replacement PR after PR #59 merged externally at `78f8447`)
- **Base commit (`main`):** `78f8447d80c26e02062c6b8db8c5c3110b820123`
- **Commit sequence on `research/post-stage8-model-pages`:**
  - `0d35ef04145a541e1c22dd67a4da1c9d90574633` — `9E.1 Re-audit model contracts and index scoped evidence` (Codex)
  - `23012527c60f6941ff9b5995a9b605ab449ba4a4` — `9E.2 Reconcile the OpenRouter snapshot, batch prices and mixed histories` (Codex)
  - `eccf9ebe0c64f49898a8d1e5c79f53381eae1312` — `9E.3 Resolve shared identities, missing gateways, Cohere pricing and intake candidates` (Antigravity)
  - `1e2a7c86b50ff162773044108225d0121ddae874` — `9E.4 Verify direct publisher specs, pricing schedules, lifecycle and benchmarks for DeepSeek, xAI, Google and Mistral` (Antigravity)
  - `c3e36761bade62540842398019d0a4c1829751ef` — `9E.5 Verify Anthropic retirement floors, open-weight licenses, and Qwen/GLM/MiniMax/Kimi direct specs` (Antigravity)
  - *Latest commit (9E.6 docs/handover):* see `git rev-parse HEAD` on `origin/research/post-stage8-model-pages`.

### Models researched & catalog coverage (`323` catalog models · `0` unbacked)

| Provider | Catalog Models | `firstPartySpec` | `directQuote` | `releaseEvent` | `licenseEvidence` | `datedShutdown` | `earliestShutdown` | `datedVendorTests` | `router` / `gateway` / `inactive` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| OpenAI | 72 | 43 | 10 | 12 | 2 | 15 | 0 | 10 | 56 / 2 / 3 |
| Anthropic | 19 | 19 | 16 | 1 | 0 | 3 | 16 | 0 | 19 / 0 / 0 |
| Google (Gemini + Gemma) | 47 | 10 | 6 | 32 | 6 | 3 | 3 | 0 | 31 / 3 / 3 |
| Alibaba (Qwen) | 42 | 4 | 4 | 0 | 4 | 0 | 0 | 0 | 40 / 1 / 0 |
| Mistral + Mistral AI | 23 | 6 | 0 | 2 | 6 | 12 | 0 | 0 | 14 / 0 / 3 |
| Z.ai (GLM) | 19 | 1 | 1 | 0 | 2 | 0 | 0 | 0 | 15 / 1 / 3 |
| DeepSeek | 15 | 4 | 0 | 13 | 4 | 4 | 0 | 8 | 14 / 1 / 0 |
| Meta (Llama) | 7 | 0 | 0 | 7 | 7 | 0 | 0 | 0 | 7 / 0 / 0 |
| xAI (Grok) | 6 | 6 | 0 | 5 | 0 | 0 | 0 | 0 | 6 / 0 / 0 |
| MiniMax | 6 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 5 / 1 / 0 |
| Moonshot AI (Kimi) | 6 | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 5 / 0 / 1 |
| Cohere | 5 | 5 | 4 | 5 | 4 | 0 | 0 | 0 | 4 / 0 / 0 |
| Media & Embeddings (BFL, Runway, Deepgram, Voyage AI, Liquid AI) | 11 | 3 | 0 | 2 | 0 | 0 | 0 | 0 | 0 / 0 / 0 (`34` unit offers) |
| Gateway / Stealth / Independent (Amazon, Stealth, Independent/Stealth, Reflection, etc.) | 45 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 13 / 27 / 5 |
| **Total** | **323** | **106** | **41** | **79** | **37** | **37** | **19** | **18** | **229 / 36 / 18** |

### Fields verified (9E.2 baseline → 9E.6 checkpoint)
- **Unbacked catalog models:** `22` → **`0`** (`323/323` slugs backed by primary spec, router listing, gateway TOML blob, withdrawn commit SHA, or verified unit offers)
- **`direct-2026-12-29.json` entries:** `206` slugs; **`claims-2026-12-29.json`:** `0` → **`133`** verified scoped publisher assertions
- **`firstPartySpec`:** `82` → **`106`** · **`directQuote`:** `33` → **`41`** (`282` → **`343`** independent cost comparisons)
- **`releaseEvent`:** `43` → **`79`** · **`licenseEvidence`:** `6` → **`37`** · **`datedShutdown`:** `24` → **`37`** · **`earliestShutdown`:** `3` → **`19`** · **`datedVendorTests`:** `10` → **`18`** (`+33` DeepSeek evaluations)
- **Field ledger (`review-fields.mjs 2026-12-29`):** `323` models, `73,062` indexed leaves — **`19,054`** `Verified`, `0` `Independently measured`, **`976`** `Conflicting evidence` (all triaged above), `2,879` `Estimated`, `18,204` `Unavailable`, `8` `Not applicable`, `31,941` `Stale or requiring reverification`.

### Sources collected (`167` unique primary HTTPS URLs across `28` domains)
- `developers.openai.com` (`50`), `huggingface.co` (`30`), `aistudio.google.com` (`17`), `docs.mistral.ai` (`10`), `openai.com` (`7`), `ai.google.dev` (`7`), `docs.cohere.com` (`7`), `platform.claude.com` (`4`), `docs.grok.com` (`4`), `docs.x.ai` (`3`), `www.alibabacloud.com` (`3`), `github.com` (`3`), `api-docs.deepseek.com` (`2`), `docs.bfl.ai` (`2`), `docs.z.ai` (`2`), `platform.minimax.io` (`2`), `www.liquid.ai` (`2`), `openrouter.ai` (`2`), plus `www.anthropic.com`, `platform.moonshot.ai`, `docs.voyageai.com`, `blog.voyageai.com`, `docs.liquid.ai`, `cohere.com`, `bfl.ai`, `help.bfl.ai`, `docs.dev.runwayml.com`, `deepgram.com` (`1` each) — plus `anomalyco/models.dev` (`dev` branch blob SHAs & removal commit SHAs in `gateways-2026-12-29.json`).

### Data corrections applied (9E.3–9E.5)
- `command-r-08-2024`: fixed official pricing `$2.50/$10.00` → **`$0.15/$0.60`**, added `releaseDate: "2024-08-30"` & `maxOutputTokens: 4000`.
- `command-a-plus`: fixed context window `"192K"` → **`"128K"`**, added `maxOutputTokens: 64000` & `releaseDate: "2026-05-20"`.
- `grok-4-7`: fixed context window `"524K"` → **`"500K"`**; added `200K` `2×` long-context pricing tiers to `grok-4-7`, `grok-4-6`, `grok-4-5`, `grok-4-3`.
- `gemini-omni-1-2-flash`: restored missing `"131K"` context window & `maxOutputTokens: 65536`.
- `devstral-2512`, `mistral-nemo`, `mistral-small-3-2-24b-instruct` (retired `2026-07-31`) & `mixtral-8x22b-instruct` (retired `2025-03-30`): updated stale `Deprecated` → **`Retired`**.
- Added verified `releaseDate` across `36` models (Cohere, DeepSeek, xAI, Liquid AI, BFL, Mistral, Google Gemma 4, Meta Llama 4/3.x) and verified `maxOutputTokens` across `15` models (Cohere, DeepSeek, Google Gemini, Alibaba Qwen4-Max/Qwen3.8-Flash, Z.ai GLM-5.4).

### Staged intake leads discovered (strictly outside `models.json` & sitemap pending founder approval)
- **Anthropic (`docs/model-review/primary-review.json`):** `claude-opus-5-6` and `claude-sonnet-5-6` (released `2026-12-21`, earliest retirement `2027-12-21`, `0` collisions).
- **Google:** `gemini-helium` (`$1.50/$7.50`, `1M` ctx, Dec 2026).
- **Mistral:** `Mistral 5 Flash` (`$0.21/$0.025/$0.60`), `Mistral 5 Nano` (`$0.105/$0.0125/$0.30`).
- **Moonshot AI:** `kimi-k3.2-flash` (`2026-12-29`).

### Verification status (verified vs unverified)
- **Verified locally on `c3e3676` (all PASS, 0 failures):**
  - `npm run data:build` (`build-split-data.mjs` + `worker-catalog.mjs` + `validate-comparison-registry.mjs` — `302` published pairs, `0` retired)
  - `npm run type-check` (`0` errors)
  - `npm run audit:catalog` (`323` models, `0` errors, `3` pre-existing Gemma `tpdLimit` warnings)
  - `node scripts/build-model-profiles.mjs` (`323` profiles, `0` router differences)
  - `node scripts/audit-profile-coverage.mjs` (`docs/model-review/coverage.csv` regenerated)
  - `node --experimental-strip-types scripts/review-fields.mjs 2026-12-29` (`73,062` leaves, `19,054` Verified, `976` Conflicting)
  - `node --experimental-strip-types scripts/test-model-evidence.mjs` (`323` model exports)
  - `node --experimental-strip-types --test scripts/test-model-profiles.mjs scripts/test-field-evidence.mjs` (**`21/21`** pass: `17/17` profile tests incl. **`343`** direct cost comparisons + `4/4` field-evidence tests)
  - `npm run test:pricing`, `test:pricing-table`, `test:timeline`, `test:compare-registry`, `test:compare-modality` (`7/7`), `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup` (all pass)
  - `node --experimental-strip-types --test src/lib/__tests__/{modelCostAnalysis,canonicalIdentity,evidenceProvenance,modelCapabilities,imageCostCalculator,videoCostCalculator,audioVoiceCalculator,embeddingsCalculator,fineTuningCalculator,structuredData}.test.ts` (**`63/63`** pass)
- **Unverified / intentionally out of scope for data-only Stage 9E:**
  - Full `npm run build:next` static HTML export & Playwright `390px`/`1440px` UI verification (no UI files were modified).
  - Live production deployment, Cloudflare Worker checks, automated polling, and PR merge (all prohibited without explicit founder authorization).
  - `Independently measured` latency/throughput (`0`) and third-party independent benchmarks (require dedicated benchmark/telemetry methodology approval).

### Remaining tasks & exact next action for Codex
1. **Remaining Stage 9E data gaps:**
   - Verify direct publisher specs/quotes & release dates for remaining unquoted active OpenAI models (`gpt-6-*`, `o3`/`o4` snapshots), Alibaba Qwen 3.6/3.7/3.8 catalog models, Z.ai GLM-5.3/5.2/4.7 direct specs, and media providers (Runway, Deepgram, Voyage AI, BFL).
   - Backfill official dated vendor evaluations for Anthropic Claude (`4.6`–`5.5` / Fable / Mythos), Google Gemini (`3.8` / `4`), xAI Grok (`4.5`–`4.7`), Alibaba Qwen4-Max, Z.ai GLM-5.4, MiniMax-M4 and Moonshot Kimi K3.1-Pro (strictly citing methodology, harness & date), and define an approved independent benchmark/telemetry pipeline.
   - Obtain founder decisions on: (a) staged intake candidates (`claude-opus-5-6`, `claude-sonnet-5-6`, `gemini-helium`, `Mistral 5 Flash/Nano`, `kimi-k3.2-flash`), (b) canonical consolidation policy for the 2 shared identity pairs, (c) `liquid-d1-3-ultra` legacy `maxOutputTokens: 16384` & `mistral-small-2603` legacy `cachedInputPer1M: 0.015`, and (d) the 6 proposed schema expansions above before starting Stage 9F UI implementation.
2. **Exact next action for Codex:**
   - Fetch `origin`, check out `research/post-stage8-model-pages` (Draft PR #60), confirm `HEAD` matches the Batch 9E.6 commit, and begin **Batch 9E.7**: verify official vendor benchmarks & remaining active direct specs (OpenAI active GPT-6/o-series quotes + Anthropic/Gemini/Qwen/GLM/Grok dated evaluations), OR present the Stage 9E findings and 6 schema proposals to the founder for Stage 9E sign-off / Stage 9F schema approval.

## 9E.7 · Six schema expansions, conflict resolutions, six new models & release gate

Parent `5a5cb03c459c8fc490253786fdb68cc340524d24` (merged `origin/main` `df7ef5c`, conflict-free `pending-registry.json` update).

- **Six non-breaking schema expansions implemented:**
  1. `longContextThresholdInclusive` in [pricingEngine.ts](../../src/lib/pricingEngine.ts) + band `inclusive` flag in [modelProfile.mjs](../../src/lib/modelProfile.mjs) (default remains strictly `>`; enabled on `grok-4-7`, `grok-4-6`, `grok-4-5`, `grok-4-3` for `>= 200K` billing).
  2. `direct.quote.scheduledQuotes` & optional `asOf` parameter in `quoteText` (`gemini-3-8-flash` `2027-01-01` rate doubling; `gemini-4-carbon`/`neon`/`hydrogen` `2027-01-12` `1.25×` 5m cache write).
  3. `direct.timeWindows` (`deepseek-v4-1-flash` and `deepseek-v4-pro-0813` UTC Peak/Off-Peak schedules).
  4. `direct.regionalOffers` (`qwen4-max`, `qwen3-8-flash`, `minimax-m4`, `glm-5-4` Mistral Cloud EU sovereign, `gemini-helium` Flex/Priority, `grok-4-7`/`4-6` US `+10%` & Fast `2×`).
  5. `direct.outputLimitMode` (`shared_with_context` on Grok 4.x & Gemini 4/Helium/Kimi K3.2 Flash; `not_applicable` on `liquid-d1-3-ultra`; `fixed` on Claude 5.6 & Mistral 5).
  6. `direct.deprecatedParameters` (Anthropic `2026-10-21` removal & Claude 5.6 / Kimi K3.2 Flash fixed parameters) + validated `independentBenchmarks[]` array.
- **Six newly verified models promoted (`323 → 329` catalog, `279 → 285` text models):**
  - `claude-opus-5-6` (`$4/$20`, `2026-12-21`, earliest retirement `2027-12-21`), `claude-sonnet-5-6` (`$2/$10`, `2026-12-21`), `gemini-helium` (`$1.50/$7.50`, `2026-12-18`, `10` dated vendor evals), `mistral-5-flash` (`$0.21/$0.60`, Preview, `2026-12-17`, Mistral Ecosystem Open Weight License), `mistral-5-nano` (`$0.105/$0.30`, Preview, `2026-12-17`), and `kimi-k3-2-flash` (`$0.30/$1.20`, `2026-12-29`, `9` dated vendor evals). Marked `claude-opus-5-6`/`claude-sonnet-5-6` `promotedToCatalog: true` in [primary-review.json](primary-review.json).
- **Conflict resolutions & enrichment:**
  - Cleared `liquid-d1-3-ultra` legacy `maxOutputTokens: 16384 → null` (decision model never generates tokens).
  - Cleared `mistral-small-2603` legacy `cachedInputPer1M: 0.015 → null` (official Mistral pricing lists `-`).
  - Kept the `3` Gemma `tpdLimit: "14400"` warnings documented verbatim as unresolved gaps per [methodology](../../src/app/methodology/page.tsx).
  - Added `availability: Active` on Runway (`gen-4-5`, `gen-4-turbo`), Deepgram (`nova-3`, `aura-2`), and BFL (`flux-3-1-image`, `flux-2-pro`, `flux-1-1-pro`, `flux-3-video`), verified release dates on `glm-5-4` (`2026-11-23`), `gemini-3-1-flash-lite` (`2026-03-03`), `gemini-3-5-flash-lite` (`2026-07-21`), and dated vendor evaluations across `gemini-4-hydrogen` (`10`), `gpt-6-1-terra` (`9`), `claude-sonnet-5-5` (`9`), `grok-4-5` (`5`), `grok-4-6` (`2`), `grok-4-7` (`1`), `gemini-3-1-flash-lite` (`2`), `gemini-3-5-flash-lite` (`2`), `kimi-k3-1-pro` (`1`), and `kimi-k3` (`1`).
- **Final Stage 9E metrics:** `329` models (`211` Active / `5` Preview / `50` Deprecated / `31` Superseded / `4` Legacy / `28` Retired), `0` unbacked, `212` direct entries, `142` scoped claims, `firstPartySpec: 112`, `directQuote: 47` (`403` comparisons), `releaseEvent: 86`, `licenseEvidence: 39`, `datedShutdown: 37`, `earliestShutdown: 21`, `datedVendorTests: 30`, `primaryPricing: 62` / `secondaryPricing: 267`, `74,688` ledger leaves (`19,907` Verified, `976` Conflicting — all triaged), `models-index.json: 365,285 bytes`.
- **Full release gate (all PASS):** `npm run build:next` (`1,383` HTML, `329` `/models/[slug]`), `type-check` (`0` errors), `lint` (`0` errors / `8` pre-existing warnings), `audit:compare-registry` (`302` pairs, `0` retired), `audit:search` (`1,376` URLs, `0` issues), `audit:structured-data` (`0` errors), `audit:visibility` (`0` orphans, `0` errors), `test-model-evidence.mjs` (`329`), `test-model-profiles.mjs` + `test-field-evidence.mjs` + `metricConsistency.test.ts` (`26/26`, `403` comparisons), all `11` `npm run test:*` scripts (incl. `15/15` alert-email, `12/12` alert-webhook), `87/87` `src/lib/__tests__` (after updating `modelCapabilities.test.ts` `279 → 285`), and `6/6` newly exported model HTML spot checks.





