# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS (live delivery gated).** P04-01 through P04-04 and P04-06 (PR #22, `5ee5ad0`) are complete within their approved scope.
- **P04-05 · IN PROGRESS (gated on explicit approval):** managed webhooks (`1a549f7`) and opt-in emails (`5f9d86a`) are implemented and locally verified, but live production delivery verification (dedicated D1 databases, approved email sender, managed HTTPS receiver, Cron Triggers) remains disabled and blocked pending explicit user approval. See [HYBRID](../HYBRID.md).
- **Phase P05 Tools · IN PROGRESS (branch `fix/p05-02-calculators-audit`):**
  - **P05-02 Increment 1 (`ce9abd5`, PR #23, merged):** Prompt Cache, Batch API & Context-Fit Calculator (`/tools/cache-batch-calculator`).
  - **P05-02 Increment 2 (`8e026e9`, PR #24, merged):** AI Budget, Break-Even & SaaS Margin Calculator (`/tools/budget-margin-calculator`).
  - **P05-02 Increment 3 (`ebde267`, PR #25, merged):** Agent, Chatbot & RAG Workflow Cost Calculator (`/tools/agent-rag-calculator`).
  - **P05-02 Consolidated Audit (`fix/p05-02-calculators-audit`):** Audited all three P05-02 calculators and fixed confirmed defects across `pricingEngine.ts` (negative currency sign placement in `formatCurrency`), `budgetMarginCalculator.ts` + `BudgetMarginCalculatorClient.tsx` (`cacheWriteSharePercent` uncached-share semantics, `retriesPercent` 100% cap parity, scaled per-call cost probe preventing `$0`/Unlimited collapse on cheap paid models, `onlyFitContext` excluding unknown-context models, Saved Workloads precision/zero-call/budget/missing-model parity, `$0` seat price margin cap, tie/sign wording, and privacy/stacking disclosures), `cacheBatchCalculator.ts` + `CacheBatchCalculatorClient.tsx` (rate precision via `formatCurrency`, fractional `callsPerDay` parity, finite bounds, write-only cache surcharge display, retries billed-call count, overflow badges, and Saved Workloads notice), and `AgentRagCalculatorClient.tsx` (unambiguous signed Cache Delta / overhead display, top-40 truncation & empty-state notices, and local-only privacy disclosure). Left `agentRagCalculator.ts` untouched, preserving the verified two-bucket optimization.
- **Exact next unfinished action:**
  1. Review and approve the open PR for `fix/p05-02-calculators-audit` targeting `main` (do not merge or deploy without explicit approval).
  2. Continue remaining P05-02/P05-03 calculators (e.g., image/video/voice/rate-limit/fine-tuning) or other unblocked roadmap phases.
  3. For P04-05, keep live email and webhook sends disabled until explicit approval to provision production D1/sender/receiver and run one controlled live cycle.

## Pending tasks and known issues

- **Pending:** P05-02 consolidated audit PR review/merge approval; remaining P05-02/P05-03 tools; P04-05 production delivery verification (gated on explicit approval); remaining partial/pending phases in [ROADMAP](ROADMAP.md) (P00–P03, P05–P11); optional workspace account sync (deferred pending an account backend).
- **Known issues / constraints:**
  - `npm run lint` and `next build` report pre-existing ESLint warnings (0 errors; 9 warnings reported in `next build` output, 13 in `npm run lint` confirmed in PR #20).
  - Live checks against `promptbill.online` returned HTTP 403 on proxy CONNECT in prior remote sessions; production deployment and live behavior remain unverified from this environment.
  - Legacy root docs/artifacts (`README.md`, `SETUP_README.md`, `CLEANUP_GUIDE.md`, `SEO_GEO_CLEANUP_NOTES.md`, `vercel.json`, old `*error*.txt`) are historical; use `AGENTS.md`, `docs/ARCHITECTURE.md` and `HYBRID.md`.
  - Two older local stashes from prior P04 work remain unavailable; no unique unfinished code remains on remote branches.

## Integration and handoff baseline

- **Verified `main` baseline:** `ebde267` (PR #25 P05-02 Increment 3) on top of `8e026e9` (PR #24 P05-02 Increment 2), `ce9abd5` (PR #23 P05-02 Increment 1), `5ee5ad0` (PR #22 P04-06 dashboard expansion), `a5019f8` (PR #21 shared agent memory), `b42b049` (PR #20 `.agents/environment.json`), `1a549f7` (managed webhooks) and `5f9d86a` (opt-in successor email).
- **Environment:** `.agents/environment.json` is validated in PR #20; do not repeat remote env setup unless `node_modules` is missing or `package-lock.json` changed.
- **Feature enablement:** Tracked `wrangler.jsonc` leaves email/webhook enable flags, dedicated D1 bindings and Cron Triggers unset. No live delivery is enabled.
- **Active handoff branch:** `fix/p05-02-calculators-audit` (pushed to `origin`, PR opened targeting `main`).

## Verification

- **P05-02 Consolidated Audit (`fix/p05-02-calculators-audit`):** Verified `npm run test:pricing`, `node --test src/lib/__tests__/cacheBatchCalculator.test.ts src/lib/__tests__/budgetMarginCalculator.test.ts src/lib/__tests__/agentRagCalculator.test.ts` (22/22 passing), targeted `eslint` on all 9 modified files (0 errors, 0 warnings), `npm run build:next` (981 static pages exported, 0 errors, 0 new warnings), `npm run type-check` (0 errors), and local static preview browser checks at `1440x900` and `390x844` across `/tools/cache-batch-calculator`, `/tools/budget-margin-calculator`, and `/tools/agent-rag-calculator` (0 console/page errors, 0px horizontal overflow, all fixed UI states verified). **Unverified:** production deployment.
- **P05-02 Increment 3 (`ebde267`, PR #25):** Merged to `main` after 8/8 unit tests (including 1,764-pair full catalog two-bucket equivalence sweep), full static export (981 pages), and 390/1440 px browser verification.
- **P05-02 Increment 2 (`8e026e9`, PR #24):** Merged to `main` after full static export (980 pages) and 390/1440 px browser verification.
- **P05-02 Increment 1 (`ce9abd5`, PR #23):** Merged to `main` after full static export (979 pages) and 390/1440 px browser verification.
- **P04-06 (`5ee5ad0`, PR #22):** Merged to `main` after full static export (978 pages) and 390/1440 px browser verification.
- **PR #20 (`b42b049`):** Verified `.agents/environment.json` idempotency, `npm run build:next` (978 static pages), `npm run type-check`, `npm run lint` (0 errors, 13 pre-existing warnings), and unit test scripts (`test:pricing`, `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:alert-email`, `test:alert-webhook`).
- **P04-05 (`1a549f7`):** Full export, type-check, targeted lint, Wrangler dry run, 12 webhook/D1 tests, 15 email/D1 tests, 17 workspace/timeline/alert tests, pricing tests, and Chromium checks at 390 and 1440 px against the local Worker passed. See [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
