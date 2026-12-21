# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS. Current task [P04-05](phases/P04-retention.md) · IN PROGRESS.** P04-01 through P04-04 are complete within their approved scope.
- **Latest completed increment:** opt-in individual emails for reviewed price changes. Subscribers choose one watched model and a minimum percentage change in either standard rate. The Worker uses verified, dated quote pairs, sends only for future eligible changes after confirmation or resume, and claims each delivery once. Existing individual and weekly deprecation consent is preserved. Apply `db/alert-email-price-threshold.sql` once to the dedicated D1 database before deploying with email enabled.
- **Exact next unfinished action:** resume P04-05 with opt-in email for reviewed price changes that move an estimated workload above or within its saved monthly budget. Start with `workloadImpact` in `src/lib/workspaceAlerts.ts` and the saved workload pricing inputs in `src/lib/savedWorkloads.ts`. Determine the minimum data needed to reproduce a crossing and carry it into email only with explicit consent. Keep private workload details local. Verify the budget boundary, comparability exclusions, stale evidence, consent and deduplication in local D1 and fake-mail tests.
- **Remaining acceptance:** budget and qualifying-successor email, optional webhooks and live delivery verification. P04-06 dashboard expansion is pending. Optional workspace account sync is deferred pending an account backend.

## Integration and recovery

- **Last integration:** this price-email increment follows the repository memory migration at `8efc919`. The implementation and updated checkpoint are in the same commit.
- **Unfinished checkpoints:** no unique unfinished P04 work was found in the accessible Git refs. `recovery/p04-02-validation` at `a06fdd1` and `recovery/p04-personal-workspace` at `4f3dfec` are historical. Two older local stashes mentioned in past notes remain unavailable.
- **Deployment and feature status:** email is disabled by default. Tracked Wrangler configuration leaves the enable flag, D1 binding and Cron Trigger unset. Live activation and provider verification require explicit authorization. The workspace proxy blocked access to `promptbill.online`, so production deployment and live behavior could not be confirmed here. See [HYBRID](../HYBRID.md).

## Verification

- Full Next static export, standalone type-check, targeted lint and Wrangler dry run passed. The export reported existing unrelated lint warnings. Ten local D1 and fake-mail tests, 16 workspace/alert/timeline tests and the pricing assertions passed.
- Chromium at 390 and 1440 px verified the local Worker reports email unavailable by default. With the enrollment endpoint stubbed, both widths passed category switching, required threshold and consent, request payload, form reset and layout.
- See the [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
