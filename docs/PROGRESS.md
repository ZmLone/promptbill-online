# Active checkpoint

## Current task

- **Phase P04 Retention · IN PROGRESS. Current task [P04-05](phases/P04-retention.md) · IN PROGRESS.** P04-01 through P04-04 are complete within their approved scope.
- **Latest completed increment:** managed webhooks for reviewed deprecations, standard-rate price changes and successor changes. The operator provisions one exact HTTPS URL per explicitly consented receiver, model and category. The scheduled Worker verifies possession of the receiver key before sending signed public catalog payloads. D1 persists opt-outs and per-event delivery claims. See [HYBRID](../HYBRID.md#managed-webhook-alerts) for the protocol and operating limits.
- **Exact next unfinished action:** with explicit approval for live delivery, provision the dedicated databases, approved email sender and managed HTTPS receiver, then verify one controlled scheduled email and webhook cycle. Confirm ownership, consent cutoffs, event deduplication and opt-out on that environment. Keep live email and webhook sends disabled until approval. Use the separate activation contracts in [HYBRID](../HYBRID.md).
- **Remaining acceptance:** production delivery verification for P04-05. P04-06 dashboard expansion is pending. Optional workspace account sync is deferred pending an account backend.

## Integration and recovery

- The managed webhook increment is based on `5f9d86a`, which added opt-in successor email. Implementation and verification memory are in the same commit. No unique unfinished work was found in the prior recovery branch. The two older local stashes remain unavailable.
- Tracked Wrangler config leaves the email and webhook enable flags, dedicated D1 bindings and Cron Trigger unset. No live delivery was enabled. The workspace proxy returned HTTP 403 on a CONNECT to `promptbill.online`. Production deployment and live behavior were unverified in this session.

## Verification

- Full Next static export, standalone type-check, targeted lint and Wrangler dry run passed. The export reported existing unrelated lint warnings. All 12 local webhook/D1 tests, 15 email/D1 regression tests, 17 workspace/timeline/alert tests and the pricing assertions passed.
- Chromium at 390 and 1440 px verified the in-app reviewed deprecation, dismissal, reloading and layout against the local Worker. The local email endpoint reported disabled. The Worker scheduled handler completed with the tracked, delivery-disabled configuration.
- See the [P04 phase evidence](phases/P04-retention.md#increment-history-and-evidence) for prior increments.
