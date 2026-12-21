# Active checkpoint

## Current status
- **P04-02 — COMPLETED on recovery/p04-02-validation.** Browser-local dashboard, watchlist and updates passed the P04-02 acceptance criteria. P04 remains IN PROGRESS.
- Prior completed application task — P04-01 saved workloads and comparison handoff (c33f988, 1b70d4b).
- **P04-03 — IN PROGRESS** on recovery/p04-02-validation from ee4186d. Shared workspace storage, validated backup and restore, cross-tab updates, workload assumptions and immutable baselines are implemented. Three checks passed so far: type-check, targeted lint and five workspace storage tests. Next run the full export and mobile/desktop browser verification for storage failure, recovery, concurrency, privacy, calculation and preserved P04-02 behavior. See [P04](phases/P04-retention.md).
- MEM-01 through MEM-03 are complete. Memory and standing Git authorization are on main through PR #18. See AGENTS for the verification and merge rules.

## Checkout and persistence
- Recovery started from main at 0e721a1. The six original workspace files matched 4f3dfec, previously merged into main through PR #19 (d17fdd0).
- The P04-02 fix was committed and pushed at 6df222f. The branch tip includes this verification record. The fix is awaiting the full P04 phase gate for merge into main.
- Application changes affect src/components/PersonalWorkspace.tsx, src/components/Workloads.tsx and src/lib/savedWorkloads.ts. Workload data validation is shared. Corrupt workload data yields an unavailable count without blocking valid watchlist controls. Failed watchlist writes preserve the saved snapshot and leave the action available to retry.
- The workspace compares browser-local snapshots with the active text catalog. Snapshot dates are save dates. Missing models appear as watchlist changes and remain removable. Production behavior, remote commit state and local verification are recorded separately below.

## Verification
- Baseline at 390 px reproduced the workload parse failure disabling watchlist follow.
- Full `npm run build:next` passed with existing lint warnings in other files. Targeted ESLint passed for all three changed application files. The isolated library test command passed all 12 reported tests.
- Chromium against the production export passed at 390 and 1440 px. Covered empty state, workload creation and dashboard navigation/counts, follow and reload, seeded price changes with the baseline preserved through navigation, explicit review and unfollow, missing models, unknown and zero rates, blocked or corrupt storage, and failed follow/review/unfollow writes. Both widths passed the layout and uncaught browser error checks.
- Remote main at recovery contained the original workspace and memory commits. GitHub reported successful Cloudflare Workers Builds for d17fdd0 and 0e721a1. Production /dashboard, /watchlist and /updates returned HTTP 200 with TLS verified by curl. The live dashboard served the original workspace copy. Production browser mutations were outside the verification run.

## Open context
- Whole-phase completion requires P04-03 through P04-06 and their acceptance criteria. The current workspace is local with visit-time checks. Durable recovery and multi-tab synchronization are in scope now. Historical events, alert delivery and actual spend are later tasks. There is no existing workspace account backend or approved account provider.
- Wider unresolved findings from prior verification include endpoint quote workload alignment, output-only value variants, unknown license/access and benchmark normalization, the full route audit, field performance and retention baselines, and provider billing reconciliation. See the relevant phase files before resuming those tasks.
- Earlier published fixes include 5e42a31, 1080c28, 5983116 (accuracy), fac27c0 (tokenizers) and 3dfdaa5 (Playground usage provenance). The design/editorial branch remains separate.
