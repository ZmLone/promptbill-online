# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS. Current task [P04-05](phases/P04-retention.md) · IN PROGRESS.** P04-01 through P04-04 are complete within their approved scope.
- **Latest completed increment:** opt-in email for estimates moving above or back within a saved workload's monthly budget. The Worker reuses the in-app standard-rate calculation on reviewed quote pairs and claims each delivery once. Enrollment stores a separately consented numeric snapshot of one workload. Its name, ID and history stay local. Existing deprecation and price consents are preserved. Apply `db/alert-email-budget.sql` once after the price-threshold migration before deploying with email enabled.
- **Exact next unfinished action:** add opt-in email for reviewed changes to qualifying successors. Begin with the evidence and compatibility checks in `src/lib/catalogAlternativeAlerts.ts` and `alternativeAlerts` in `src/lib/workspaceAlerts.ts`. Reuse the reviewed events in the generated Worker data. Determine eligible watched original models using the catalog lifecycle and verify explicit category consent, stale and incompatible evidence, and concurrent deduplication in local D1 and fake-mail tests.
- **Remaining acceptance:** qualifying-successor email, optional webhooks and live delivery verification. P04-06 dashboard expansion is pending. Optional workspace account sync is deferred pending an account backend.

## Integration and recovery

- **Last integration:** this budget-email increment follows the reviewed price-email increment at `1a6247d`. The implementation and updated checkpoint are in the same commit.
- **Unfinished checkpoints:** no unique unfinished P04 work was found in the accessible Git refs. `recovery/p04-02-validation` at `a06fdd1` and `recovery/p04-personal-workspace` at `4f3dfec` are historical. Two older local stashes mentioned in past notes remain unavailable.
- **Deployment and feature status:** email ships disabled. Tracked Wrangler configuration leaves the enable flag, D1 binding and Cron Trigger unset. Live activation and provider verification require explicit authorization. The workspace proxy blocked `promptbill.online`, so production deployment and live behavior could not be confirmed here. See [HYBRID](../HYBRID.md).

## Verification

- Full Next static export, standalone type-check, targeted lint and Wrangler dry run passed. The export reported existing unrelated lint warnings. Thirteen local D1 and fake-mail tests, 16 workspace/alert/timeline tests and the pricing assertions passed.
- Chromium at 390 and 1440 px verified that the local Worker reports email unavailable by default. With enrollment stubbed, both widths passed workload eligibility, cross-tab consent reset after budget edits, minimal request payload and layout.
- See the [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
