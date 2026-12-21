# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS.** P04-01 through P04-04 are complete within their approved scope.
- **P04-05 · IN PROGRESS (gated on explicit approval):** managed webhooks (`1a549f7`) and opt-in emails (`5f9d86a`) are implemented and locally verified, but live production delivery verification (dedicated D1 databases, approved email sender, managed HTTPS receiver, Cron Triggers) remains disabled and blocked pending explicit user approval. See [HYBRID](../HYBRID.md).
- **Latest completed feature increment (branch `feat/p04-06-dashboard-expansion`):** **P04-06 dashboard expansion** — added browser-local activity history (`src/lib/workspaceActivity.ts`) for recent comparisons and non-sensitive Playground session summaries, pure dashboard summary helpers (`src/lib/dashboardSummary.ts`), and `src/components/DashboardSummary.tsx` wired into `/dashboard` (`PersonalWorkspace.tsx`, `app/dashboard/page.tsx`) with estimated vs. actual spend distinction, over/near-budget warnings, relevant catalog releases and reviewed successor alternatives.
- **Exact next unfinished action:**
  1. Review and approve the open PR for `feat/p04-06-dashboard-expansion` targeting `main` (do not merge or deploy without explicit approval).
  2. For P04-05, keep live email and webhook sends disabled until explicit approval to provision production D1/sender/receiver and run one controlled live cycle.

## Pending tasks and known issues

- **Pending:** P04-06 PR review/merge approval; P04-05 production delivery verification (gated on explicit approval); remaining partial/pending phases in [ROADMAP](ROADMAP.md) (P00–P03, P05–P11); optional workspace account sync (deferred pending an account backend).
- **Known issues / constraints:**
  - `npm run lint` and `next build` report pre-existing ESLint warnings (0 errors; 9 warnings reported in `next build` output, 13 in `npm run lint` confirmed in PR #20).
  - Live checks against `promptbill.online` returned HTTP 403 on proxy CONNECT in prior remote sessions; production deployment and live behavior remain unverified from this environment.
  - Legacy root docs/artifacts (`README.md`, `SETUP_README.md`, `CLEANUP_GUIDE.md`, `SEO_GEO_CLEANUP_NOTES.md`, `vercel.json`, old `*error*.txt`) are historical; use `AGENTS.md`, `docs/ARCHITECTURE.md` and `HYBRID.md`.
  - Two older local stashes from prior P04 work remain unavailable; no unique unfinished code remains on remote branches.

## Integration and handoff baseline

- **Verified `main` baseline:** `a5019f8` (PR #21 shared agent memory) on top of `b42b049` (PR #20 `.agents/environment.json`), `1a549f7` (managed webhooks) and `5f9d86a` (opt-in successor email).
- **Environment:** `.agents/environment.json` is validated in PR #20; do not repeat remote env setup unless `node_modules` is missing or `package-lock.json` changed.
- **Feature enablement:** Tracked `wrangler.jsonc` leaves email/webhook enable flags, dedicated D1 bindings and Cron Triggers unset. No live delivery is enabled.
- **Active handoff branch:** `feat/p04-06-dashboard-expansion` (pushed to `origin`, PR opened targeting `main`).

## Verification

- **P04-06 (`feat/p04-06-dashboard-expansion`):** Verified `npm run data:build` (294 models), `npm run type-check`, targeted `eslint` (0 errors, 0 warnings on changed/added files), `src/lib/__tests__/*.test.ts` (including 4 new tests in `dashboardSummary.test.ts`), `npm run build:next` (978 static pages exported, 0 errors), and local static preview browser checks at `390x844` and `1440x900` across `/dashboard`, `/compare`, and `/playground` (0px horizontal overflow, 0 uncaught JS exceptions; verified spend distinction, over-budget warning, recent comparison activity history, catalog releases, alternatives, and watchlist interactions). **Unverified:** production deployment and live `/api/playground` runs (expected 403 in static preview).
- **PR #20 (`b42b049`):** Verified `.agents/environment.json` idempotency, `npm run build:next` (978 static pages), `npm run type-check`, `npm run lint` (0 errors, 13 pre-existing warnings), and unit test scripts (`test:pricing`, `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:alert-email`, `test:alert-webhook`).
- **P04-05 (`1a549f7`):** Full export, type-check, targeted lint, Wrangler dry run, 12 webhook/D1 tests, 15 email/D1 tests, 17 workspace/timeline/alert tests, pricing tests, and Chromium checks at 390 and 1440 px against the local Worker passed. See [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
