# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS (live delivery gated).** P04-01 through P04-04 and P04-06 (PR #22, `5ee5ad0`) are complete within their approved scope.
- **P04-05 · IN PROGRESS (gated on explicit approval):** managed webhooks (`1a549f7`) and opt-in emails (`5f9d86a`) are implemented and locally verified, but live production delivery verification (dedicated D1 databases, approved email sender, managed HTTPS receiver, Cron Triggers) remains disabled and blocked pending explicit user approval. See [HYBRID](../HYBRID.md).
- **Phase P05 Tools · IN PROGRESS (branch `feat/p05-01-token-counter-validation`):**
  - **P05-02 Increment 1 (`ce9abd5`, PR #23, merged):** Prompt Cache, Batch API & Context-Fit Calculator (`/tools/cache-batch-calculator`).
  - **P05-02 Increment 2 (`8e026e9`, PR #24, merged):** AI Budget, Break-Even & SaaS Margin Calculator (`/tools/budget-margin-calculator`).
  - **P05-02 Increment 3 (`ebde267`, PR #25, merged):** Agent, Chatbot & RAG Workflow Cost Calculator (`/tools/agent-rag-calculator`).
  - **P05-02 Consolidated Audit (`4fbe7bb`, PR #26, merged):** Audited all three P05-02 calculators and fixed confirmed defects across `pricingEngine.ts`, `budgetMarginCalculator.ts`/UI, `cacheBatchCalculator.ts`/UI, and `AgentRagCalculatorClient.tsx`.
  - **P05-02 Increment 4 (`61d5c8f`, PR #27, merged):** Added LLM Rate-Limit, Throughput & Concurrency Calculator (`/tools/rate-limit-calculator`, `rateLimitCalculator.ts`, `RateLimitCalculatorClient.tsx`, `buildRateLimitToolModelData`, 11 unit tests, `/tools` hub card, `sitemap.ts`).
  - **P05-03 Increment 1 (`b24f772`, PR #28, merged):** Added shared URL state sharing, deterministic JSON/CSV export, and cross-tool model preservation (`?model=<slug>`) across all four P05-02 calculators (`src/lib/calculatorShare.ts`, `src/lib/__tests__/calculatorShare.test.ts`, `src/components/CalculatorActionBar.tsx`).
  - **P05-03 Increment 2 (`fc5d8e4`, PR #29, merged):** Extended `calculatorShare.ts` (`SlugParamRule`, `ROUTING_SIMULATOR_PARAM_SCHEMA`, `routing-simulator` in `CALCULATOR_ROUTES`) and integrated `CalculatorActionBar` into `RoutingSimulatorClient.tsx`; added model-preserving `?model=<slug>` calculator links to `/models/[slug]` and `/cost/[slug]` (plus `/compare?a=<slug>` on `/cost/[slug]`).
  - **P05-03 Increment 3 (`f37457b`, PR #30, merged):** Extended `calculatorShare.ts` (`TOKEN_COUNTER_PARAM_SCHEMA`, `LLM_SELECTOR_PARAM_SCHEMA`, `token-counter` and `llm-selector` in `CALCULATOR_ROUTES`) and integrated `CalculatorActionBar` into `TokenCounterClient.tsx` and `LlmSelectorClient.tsx`, with model-preserving calculator links on Token Counter rows and LLM Selector cards.
  - **P05-02 Increment 5 (`9070ffb`, PR #31, merged):** Added and audited Self-Hosting vs. API Cost & Break-Even Calculator (`/tools/self-hosting-calculator`, `selfHostingCalculator.ts`, `SelfHostingCalculatorClient.tsx`, `buildSelfHostingToolModelData`, `SELF_HOSTING_PARAM_SCHEMA`, 12 unit tests, `/tools` hub card, `sitemap.ts`).
- **Foundational Batch (`feat/batch-p00-p01-p02-p11-foundations`):**
  - **P00-01 (COMPLETED):** Reconciled full route (41 App Router pages, 5 SEO endpoints, 14 Worker API routes), schema, local storage, and data-pipeline inventory in `docs/phases/P00-audit.md`, recording confirmed defects with severity and acceptance criteria.
  - **P01-04 (COMPLETED):** Audited remaining calculator, comparison, homepage, provider, model, and Playground API surfaces. Replaced duplicate output-only `score / outputPer1M` value logic in `src/app/page.tsx`, `src/lib/modelRegistry.ts`, `src/app/providers/[provider]/page.tsx`, and `src/app/models/[slug]/page.tsx` with shared `workloadValue` (`src/lib/ranking.ts`), and fixed null-rate `$0` fallback in `src/app/_api/playground/route.ts` (`costFor`).
  - **P01-05 (PARTIAL):** Verified local tokenizer (Token Counter from PR #32 `387b7e6` preserved untouched) and Playground usage-provenance (`provider` / `mixed` / `estimated` + null-rate guard). Production-only verification (live Gemini/OpenRouter responses, Turnstile, Upstash Redis rate limiting) recorded separately.
  - **P02-04 (COMPLETED):** Added `src/lib/modelLicense.ts` (`classifyCanonicalLicense`, `normalizeCanonicalLifecycle`) reusing the verified conservative Self-Hosting Calculator classification (`selfHostingCalculator.ts` now delegates to it) and wired `CatalogModel.licenseInfo` in `src/lib/catalog.ts`. Preserves original license labels, commercial restrictions, weight access, self-hostability, and unknown states without inferring rights without evidence.
  - **P11-02 (PARTIAL, ongoing per release):** Added permanent targeted regression tests in `src/lib/__tests__/modelLicense.test.ts` (6 tests) and `src/lib/__tests__/batchRegression.test.ts` (2 tests).
- **Exact next unfinished action:**
  1. Review and approve the `feat/batch-p00-p01-p02-p11-foundations` PR targeting `main` (do not merge or deploy without explicit approval).
  2. Continue remaining unblocked roadmap tasks (`P00-02`, `P02-01`–`P02-03`, `P02-05`, `P03`, `P06`–`P11`).
  3. Future data-maintenance task (P02/P05): resolve ambiguous unitless catalog `tpdLimit` entries (RPD vs. TPD schema ambiguity) only with verified provider sources—do not reinterpret ambiguous values without source verification.
  4. For P04-05, keep live email and webhook sends disabled until explicit approval to provision production D1/sender/receiver and run one controlled live cycle.

## Pending tasks and known issues

- **Pending:** `feat/batch-p00-p01-p02-p11-foundations` PR review/merge approval; P01-05 production-only Playground/Turnstile/Redis verification; future data-maintenance task to disambiguate unitless catalog `tpdLimit` (RPD vs. TPD) values using verified provider sources; P04-05 production delivery verification (gated on explicit approval); remaining partial/pending phases in [ROADMAP](ROADMAP.md); optional workspace account sync (deferred pending an account backend).
- **Known issues / constraints:**
  - `npm run lint` and `next build` report pre-existing ESLint warnings (0 errors; 9 warnings reported in `next build` output, 13 in `npm run lint` confirmed in PR #20).
  - Live checks against `promptbill.online` returned HTTP 403 on proxy CONNECT in prior remote sessions; production deployment and live behavior remain unverified from this environment.
  - Legacy root docs/artifacts (`README.md`, `SETUP_README.md`, `CLEANUP_GUIDE.md`, `SEO_GEO_CLEANUP_NOTES.md`, `vercel.json`, old `*error*.txt`) are historical; use `AGENTS.md`, `docs/ARCHITECTURE.md` and `HYBRID.md`.
  - Two older local stashes from prior P04 work remain unavailable; no unique unfinished code remains on remote branches.

## Integration and handoff baseline

- **Verified `main` baseline:** `a29ebef` (admin-queue staging) on top of `387b7e6` (PR #32 P05-01 Token Counter validation, merged), `9070ffb` (PR #31 P05-02 Increment 5), `f37457b` (PR #30), `fc5d8e4` (PR #29), `b24f772` (PR #28), `61d5c8f` (PR #27), `4fbe7bb` (PR #26), `ebde267` (PR #25), `8e026e9` (PR #24), `ce9abd5` (PR #23), `5ee5ad0` (PR #22), `a5019f8` (PR #21), `b42b049` (PR #20), `1a549f7` (managed webhooks) and `5f9d86a` (opt-in successor email).
- **Environment:** `.agents/environment.json` is validated in PR #20; do not repeat remote env setup unless `node_modules` is missing or `package-lock.json` changed.
- **Feature enablement:** Tracked `wrangler.jsonc` leaves email/webhook enable flags, dedicated D1 bindings and Cron Triggers unset. No live delivery is enabled.
- **Active handoff branch:** `feat/batch-p00-p01-p02-p11-foundations` (pushed to `origin`, PR open targeting `main`).

## Verification

- **Foundational Batch (`feat/batch-p00-p01-p02-p11-foundations`):** Verified `modelLicense.test.ts` (6/6), `batchRegression.test.ts` (2/2), `selfHostingCalculator.test.ts` (12/12), `tokenCounter.test.ts` (4/4), `npm run test:pricing`, targeted `eslint` on all changed code/test files (0 errors, 0 warnings), `npm run type-check` (0 errors), `npm run build:next` (983/983 static pages exported, 0 errors, 0 new warnings), and static browser verification on `/`, `/providers/openai.html`, and `/tools/self-hosting-calculator.html` at `1440x900` and `390x844` (0px horizontal overflow; 0 console errors on `/providers/openai.html` and `/tools/self-hosting-calculator.html`; expected static-server `404` on `/api/votes` on `/`). **Unverified:** production deployment and live Playground/Turnstile/Redis execution.
- **P05-01 Token Counter validation (`387b7e6`, PR #32):** Merged to `main`.
- **P05-02 Increment 5 (`9070ffb`, PR #31):** Merged to `main` after 12/12 `selfHostingCalculator.test.ts`, 13/13 `calculatorShare.test.ts`, targeted lint, type-check, full static export (983 pages), and 390/1440 px browser verification.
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
