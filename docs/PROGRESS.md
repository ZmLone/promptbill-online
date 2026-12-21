# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS. Current task [P04-05](phases/P04-retention.md) · IN PROGRESS.** P04-01 through P04-04 are complete within their approved scope.
- **Latest completed feature increment (`1a549f7`):** managed webhooks for reviewed deprecations, standard-rate price changes and successor changes. The operator provisions one exact HTTPS URL per explicitly consented receiver, model and category. The scheduled Worker verifies possession of the receiver key before sending signed public catalog payloads. D1 persists opt-outs and per-event delivery claims. See [HYBRID](../HYBRID.md#managed-webhook-alerts) for the protocol and operating limits.
- **Exact next unfinished action:** with explicit approval for live delivery, provision the dedicated databases, approved email sender and managed HTTPS receiver, then verify one controlled scheduled email and webhook cycle. Confirm ownership, consent cutoffs, event deduplication and opt-out on that environment. Keep live email and webhook sends disabled until approval. Use the separate activation contracts in [HYBRID](../HYBRID.md).

## Pending tasks and known issues

- **Pending:** P04-05 production delivery verification (gated on explicit approval); P04-06 dashboard expansion; remaining partial/pending phases in [ROADMAP](ROADMAP.md) (P00–P03, P05–P11); optional workspace account sync (deferred pending an account backend).
- **Known issues / constraints:**
  - `npm run lint` and `next build` report 13 pre-existing ESLint warnings (0 errors, confirmed in PR #20).
  - Live checks against `promptbill.online` returned HTTP 403 on proxy CONNECT in prior remote sessions; production deployment and live behavior remain unverified from this environment.
  - Legacy root docs/artifacts (`README.md`, `SETUP_README.md`, `CLEANUP_GUIDE.md`, `SEO_GEO_CLEANUP_NOTES.md`, `vercel.json`, old `*error*.txt`) are historical; use `AGENTS.md`, `docs/ARCHITECTURE.md` and `HYBRID.md`.
  - Two older local stashes from prior P04 work remain unavailable; no unique unfinished code remains on remote branches.

## Integration and handoff baseline

- **Verified `main` baseline:** `b42b049` (PR #20 `.agents/environment.json` lockfile-hashed remote env setup) on top of `1a549f7` (managed webhooks) and `5f9d86a` (opt-in successor email).
- **Environment:** `.agents/environment.json` is validated in PR #20; do not repeat remote env setup unless `node_modules` is missing or `package-lock.json` changed.
- **Feature enablement:** Tracked `wrangler.jsonc` leaves email/webhook enable flags, dedicated D1 bindings and Cron Triggers unset. No live delivery is enabled.
- **Active handoff branch:** None on `main` (when pausing mid-task on a branch, record branch name, HEAD SHA, PR and next step here).

## Verification

- **PR #20 (`b42b049`):** Verified `.agents/environment.json` idempotency, `npm run build:next` (978 static pages), `npm run type-check`, `npm run lint` (0 errors, 13 pre-existing warnings), and unit test scripts (`test:pricing`, `test:dedupe`, `test:dedupe-verdict`, `test:name-cleanup`, `test:alert-email`, `test:alert-webhook`).
- **P04-05 (`1a549f7`):** Full export, type-check, targeted lint, Wrangler dry run, 12 webhook/D1 tests, 15 email/D1 tests, 17 workspace/timeline/alert tests, pricing tests, and Chromium checks at 390 and 1440 px against the local Worker passed. See [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
