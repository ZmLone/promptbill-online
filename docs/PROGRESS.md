# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS. Current task [P04-05](phases/P04-retention.md) · IN PROGRESS.** P04-01 through P04-04 are complete within their approved scope.
- **Latest completed increment:** opt-in weekly deprecation email digest, `a06fdd1`, following individual deprecation email in `46d9fc1` and the browser-local inbox for deprecations, price changes, budget crossings and qualifying successor changes.
- **Exact next unfinished action:** add opt-in email for reviewed price changes. Start with `src/lib/catalogPriceAlerts.ts` and `src/lib/workspaceAlerts.ts` for verified before-and-after quotes and rate-threshold semantics. Extend the disabled-by-default email flow in `src/components/EmailAlerts.tsx`, `worker/alertEmail.ts`, `db/alert-email.sql` and `scripts/worker-catalog.mjs` to record a subscriber-selected threshold with explicit consent, suppress stale and unreviewed quotes, and deduplicate delivery. Cover existing consent versions, threshold boundaries, stale evidence and concurrent claims in `worker/__tests__/alertEmail.test.ts`.
- **Remaining acceptance:** price, budget and qualifying-successor email categories, optional webhooks and production delivery verification. P04-06 dashboard expansion is pending. Optional workspace account sync is deferred pending an account backend.
- **Blockers:** local price-alert implementation can proceed. Live email activation and provider verification require explicit authorization for the sender, D1 database and Cron Trigger. See [HYBRID](../HYBRID.md).

## Integration and recovery

- **Last integration:** this workflow migration brings the verified P04-02 through P04-05 increments through `a06fdd1` into main. Its base includes the newer admin queue commit `ec218b3`. On recovery, confirm both commits and this checkpoint are present on fetched `origin/main`.
- **Unfinished checkpoints:** no unique unfinished P04 work was found in the accessible Git refs. `recovery/p04-02-validation` at `a06fdd1` and `recovery/p04-personal-workspace` at `4f3dfec` are historical checkpoints. The older notes refer to two local stashes; neither is present in the migration checkout and the snapshots could not be inspected. Unrelated historical branches were preserved.
- **Deployment and feature status:** email remains disabled by default. Tracked Wrangler configuration has no alert email enable flag, D1 binding or Cron Trigger. No live mail, infrastructure provisioning or enablement was performed. Confirm Cloudflare deployment and live behavior separately from Git integration.

## Verification

- Migration candidate: full Next static export, standalone type-check, targeted lint and Wrangler dry run passed. The export reported existing unrelated lint warnings. Seven local D1 and fake-mail tests, 16 workspace/alert/timeline tests and the pricing assertions passed.
- Chromium at 390 and 1440 px passed watch persistence, workload save, backup restore, timeline filters, in-app opt-in and preferences, disabled email state and layout against the local Worker and static export. The email availability endpoint returned false.
- See the [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for the individual mobile and desktop checks and source revisions.
