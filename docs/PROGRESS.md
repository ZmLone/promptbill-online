# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS (live delivery gated).** P04-01 through P04-04 and P04-06 (PR #22, `5ee5ad0`) are complete within their approved scope.
- **P04-05 · IN PROGRESS (gated on explicit approval):** managed webhooks (`1a549f7`) and opt-in emails (`5f9d86a`) are implemented and locally verified, but live production delivery verification (dedicated D1 databases, approved email sender, managed HTTPS receiver, Cron Triggers) remains disabled and blocked pending explicit user approval. See [HYBRID](../HYBRID.md).
- **Phase P05 Tools · IN PROGRESS (branch `feat/p05-02-self-hosting-calculator`):**
  - **P05-02 Increment 1 (`ce9abd5`, PR #23, merged):** Prompt Cache, Batch API & Context-Fit Calculator (`/tools/cache-batch-calculator`).
  - **P05-02 Increment 2 (`8e026e9`, PR #24, merged):** AI Budget, Break-Even & SaaS Margin Calculator (`/tools/budget-margin-calculator`).
  - **P05-02 Increment 3 (`ebde267`, PR #25, merged):** Agent, Chatbot & RAG Workflow Cost Calculator (`/tools/agent-rag-calculator`).
  - **P05-02 Consolidated Audit (`4fbe7bb`, PR #26, merged):** Audited all three P05-02 calculators and fixed confirmed defects across `pricingEngine.ts`, `budgetMarginCalculator.ts`/UI, `cacheBatchCalculator.ts`/UI, and `AgentRagCalculatorClient.tsx`.
  - **P05-02 Increment 4 (`61d5c8f`, PR #27, merged):** Added LLM Rate-Limit, Throughput & Concurrency Calculator (`/tools/rate-limit-calculator`, `rateLimitCalculator.ts`, `RateLimitCalculatorClient.tsx`, `buildRateLimitToolModelData`, 11 unit tests, `/tools` hub card, `sitemap.ts`).
  - **P05-03 Increment 1 (`b24f772`, PR #28, merged):** Added shared URL state sharing, deterministic JSON/CSV export, and cross-tool model preservation (`?model=<slug>`) across all four P05-02 calculators (`src/lib/calculatorShare.ts`, `src/lib/__tests__/calculatorShare.test.ts`, `src/components/CalculatorActionBar.tsx`).
  - **P05-03 Increment 2 (`fc5d8e4`, PR #29, merged):** Extended `calculatorShare.ts` (`SlugParamRule`, `ROUTING_SIMULATOR_PARAM_SCHEMA`, `routing-simulator` in `CALCULATOR_ROUTES`) and integrated `CalculatorActionBar` into `RoutingSimulatorClient.tsx`; added model-preserving `?model=<slug>` calculator links to `/models/[slug]` and `/cost/[slug]` (plus `/compare?a=<slug>` on `/cost/[slug]`).
  - **P05-03 Increment 3 (`f37457b`, PR #30, merged):** Extended `calculatorShare.ts` (`TOKEN_COUNTER_PARAM_SCHEMA`, `LLM_SELECTOR_PARAM_SCHEMA`, `token-counter` and `llm-selector` in `CALCULATOR_ROUTES`) and integrated `CalculatorActionBar` into `TokenCounterClient.tsx` and `LlmSelectorClient.tsx`, with model-preserving calculator links on Token Counter rows and LLM Selector cards.
  - **P05-02 Increment 5 (`feat/p05-02-self-hosting-calculator`, PR #31):** Added and audited Self-Hosting vs. API Cost & Break-Even Calculator (`/tools/self-hosting-calculator`, `selfHostingCalculator.ts`, `SelfHostingCalculatorClient.tsx`, `buildSelfHostingToolModelData`, `SELF_HOSTING_PARAM_SCHEMA`, 12 unit tests, `/tools` hub card, `sitemap.ts`) reusing `pricingEngine.ts` (`calculateModelCost`), `workspaceStorage.ts` Saved Workloads (full `batchPercent` & `retriesPercent` parity), and `CalculatorActionBar.tsx`, with capacity-adjusted vs. fixed 1-replica break-even (plus unfeasible break-even detection), separated GPU billed uptime vs. traffic active window & average inference utilization, per-GPU/per-replica/cluster throughput hierarchy, explicit VRAM/hardware compatibility disclosures, and conservative 4-tier catalog `licenseLabel` classification (`open_permissive`, `open_restricted`, `closed`, `unknown`).
- **Exact next unfinished action:**
  1. Review and approve PR #31 (`feat/p05-02-self-hosting-calculator`) targeting `main` (do not merge or deploy without explicit approval).
  2. Continue remaining unblocked roadmap phases (P00–P03, P05-01/P06–P11; note that embedding, video, and fine-tuning calculators in P05-02 lack structured catalog rates in `models.json`).
  3. Future data-maintenance task (P02/P05): resolve ambiguous unitless catalog `tpdLimit` entries (RPD vs. TPD schema ambiguity) only with verified provider sources—do not reinterpret ambiguous values without source verification.
  4. For P04-05, keep live email and webhook sends disabled until explicit approval to provision production D1/sender/receiver and run one controlled live cycle.

## Pending tasks and known issues

- **Pending:** PR #31 review/merge approval; future data-maintenance task to disambiguate unitless catalog `tpdLimit` (RPD vs. TPD) values using verified provider sources; P04-05 production delivery verification (gated on explicit approval); remaining partial/pending phases in [ROADMAP](ROADMAP.md) (P00–P03, P05–P11); optional workspace account sync (deferred pending an account backend).
- **Known issues / constraints:**
  - `npm run lint` and `next build` report pre-existing ESLint warnings (0 errors; 9 warnings reported in `next build` output, 13 in `npm run lint` confirmed in PR #20).
  - Live checks against `promptbill.online` returned HTTP 403 on proxy CONNECT in prior remote sessions; production deployment and live behavior remain unverified from this environment.
  - Legacy root docs/artifacts (`README.md`, `SETUP_README.md`, `CLEANUP_GUIDE.md`, `SEO_GEO_CLEANUP_NOTES.md`, `vercel.json`, old `*error*.txt`) are historical; use `AGENTS.md`, `docs/ARCHITECTURE.md` and `HYBRID.md`.
  - Two older local stashes from prior P04 work remain unavailable; no unique unfinished code remains on remote branches.

## Integration and handoff baseline

- **Verified `main` baseline:** `f37457b` (PR #30 P05-03 Increment 3) on top of `fc5d8e4` (PR #29 P05-03 Increment 2), `b24f772` (PR #28 P05-03 Increment 1), `61d5c8f` (PR #27 P05-02 Increment 4), `4fbe7bb` (PR #26 P05-02 Consolidated Audit), `ebde267` (PR #25 P05-02 Increment 3), `8e026e9` (PR #24 P05-02 Increment 2), `ce9abd5` (PR #23 P05-02 Increment 1), `5ee5ad0` (PR #22 P04-06 dashboard expansion), `a5019f8` (PR #21 shared agent memory), `b42b049` (PR #20 `.agents/environment.json`), `1a549f7` (managed webhooks) and `5f9d86a` (opt-in successor email).
- **Environment:** `.agents/environment.json` is validated in PR #20; do not repeat remote env setup unless `node_modules` is missing or `package-lock.json` changed.
- **Feature enablement:** Tracked `wrangler.jsonc` leaves email/webhook enable flags, dedicated D1 bindings and Cron Triggers unset. No live delivery is enabled.
- **Active handoff branch:** `feat/p05-02-self-hosting-calculator` (pushed to `origin`, PR #31 open targeting `main`).

## Verification

- **P05-02 Increment 5 + Mathematical/Infrastructure/Data-Integrity Review (`feat/p05-02-self-hosting-calculator`, PR #31):** Verified `selfHostingCalculator.test.ts` (12/12, including `calculateModelCost` parity with fractional batch/cache/retries/long-context, missing/zero/ultra-small API pricing without `$0` coercion or 6-decimal truncation, fixed vs. capacity-adjusted multi-replica break-even boundaries & unfeasible break-even detection, GPU/replica dimensional consistency, uptime vs. average/peak inference utilization, exact replica rounding, and conservative 4-tier `licenseLabel` sweep across all 294 catalog models), `calculatorShare.test.ts` (13/13, including full 13-param `SELF_HOSTING_PARAM_SCHEMA` round-trip parity and invalid/duplicate param rejection), targeted `eslint` on all 9 changed files (0 errors, 0 warnings), `npm run type-check` (0 errors), `npm run build:next` (983/983 static pages exported, 0 errors, 0 new warnings), and static browser verification at `1440x900` and `390x844` (permissive open-weight default `Qwen 3.7 Flash`, `Open-weight only` filter 188 -> 81, hardware VRAM compatibility disclosure, full 13-param URL hydration with `gpt-6-2-astra-pro` `Proprietary (API-only)` and 10× replica / 20 GPU capacity-adjusted verdict, 0 console errors, 0px horizontal overflow). Confirmed zero changes to verified existing calculator engines. **Unverified:** production deployment.
- **P05-03 Increment 3 (`f37457b`, PR #30):** Merged to `main` after 12/12 `calculatorShare.test.ts`, `npm run test:pricing`, targeted lint, type-check, full static export (982 pages), and 390/1440 px browser verification.
- **P05-03 Increment 2 (`fc5d8e4`, PR #29):** Merged to `main` after 10/10 `calculatorShare.test.ts`, `npm run test:pricing`, targeted lint, type-check, full static export (982 pages), and 390/1440 px browser verification.
- **P05-03 Increment 1 (`b24f772`, PR #28):** Merged to `main` after 42/42 calculator unit tests, `npm run test:pricing`, targeted lint, type-check, full static export (982 pages), and 390/1440 px browser verification.
- **P05-02 Increment 4 (`61d5c8f`, PR #27):** Merged to `main` after 11/11 unit tests, targeted lint, type-check, full static export (982 pages), and 390/1440 px browser verification.
- **P05-02 Consolidated Audit (`4fbe7bb`, PR #26):** Merged to `main` after `npm run test:pricing`, 22/22 calculator unit tests, targeted lint, full static export (981 pages), and 390/1440 px browser checks.
- **P05-02 Increment 3 (`ebde267`, PR #25):** Merged to `main` after 8/8 unit tests (including 1,764-pair full catalog two-bucket equivalence sweep), full static export (981 pages), and 390/1440 px browser verification.
- **P05-02 Increment 2 (`8e026e9`, PR #24):** Merged to `main` after full static export (980 pages) and 390/1440 px browser verification.
- **P05-02 Increment 1 (`ce9abd5`, PR #23):** Merged to `main` after full static export (979 pages) and 390/1440 px browser verification.
- **P04-06 (`5ee5ad0`, PR #22):** Merged to `main` after full static export (978 pages) and 390/1440 px browser verification.
- **PR #20 (`b42b049`):** Verified `.agents/environment.json` idempotency, `npm run build:next` (978 static pages), `npm run type-check`, `npm run lint` (0 errors, 13 pre-existing warnings), and unit test scripts (`test:pricing`, `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:alert-email`, `test:alert-webhook`).
- **P04-05 (`1a549f7`):** Full export, type-check, targeted lint, Wrangler dry run, 12 webhook/D1 tests, 15 email/D1 tests, 17 workspace/timeline/alert tests, pricing tests, and Chromium checks at 390 and 1440 px against the local Worker passed. See [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
