# Active checkpoint

## Current status

- **P04-05 — IN PROGRESS on recovery/p04-02-validation.** The browser-local /alerts inbox supports reviewed deprecations, price changes and workload budget crossings, with opt-in, pause, unsubscribe and dismissal.
- Exact next task — continue [P04-05](phases/P04-retention.md) with compatible-alternative alerts. Inspect existing model eligibility and compatibility rules and dated catalog evidence for a meaningful alternative change before extending the inbox. Verify relevance, stale and duplicate suppression, and consent at mobile and desktop widths.
- Email, weekly digests and optional webhooks remain pending. The contact form has operator-only delivery. Personal external delivery needs recipient consent and scheduled delivery infrastructure.
- **P04-04 — COMPLETED on recovery/p04-02-validation.** /updates has a dated public timeline with date, category and watched-model filters. Snapshot review stays available from /updates and through the dashboard. P04 remains IN PROGRESS.
- **P04-03 — COMPLETED on recovery/p04-02-validation.** Local workspace storage, backup and restore, cross-tab updates, and reusable workload settings passed verification. Optional account sync is deferred pending an account backend. P04 remains IN PROGRESS.
- **P04-02 — COMPLETED on the same branch.** Dashboard, watchlist and updates were verified in ee4186d. P04-03 rechecked the affected flows.
- P04-01 saved workloads and comparison handoff are complete (c33f988, 1b70d4b). MEM-01 through MEM-03 and standing Git authorization are on main through PR #18.

## Checkout and persistence

- The price and budget increment builds on a420597. It updates /alerts, WorkspaceAlerts.tsx, workspaceAlerts.ts, catalogPriceAlerts.ts, the catalog and live registry bridge, shared workload currency formatting and two targeted test files. The bridge preserves the observation host and source through normalization. Code and memory are checkpointed together on the recovery branch. P04 remains subject to the whole-phase merge gate. Remote main was checked at 0e721a1. No production deployment was made for this increment.
- P04-05 started at 84aca59. The initial in-app increment a420597 adds /alerts, WorkspaceAlerts.tsx, shared WorkspaceNav.tsx, workspaceAlerts.ts and its tests. Workspace storage subscriptions track alert changes across tabs. Alert settings, including the default 10% rate threshold, and dismissals are browser-local.
- P04-04 started at 147255f and is recorded on the recovery branch pending the whole-phase merge gate. Changes are in /updates, PersonalWorkspace.tsx, UpdatesTimeline.tsx, catalogUpdates.ts, updateTimeline.ts, catalog.ts, dated release/revision data and timeline tests. The release and price changelog retain their recorded dates. Price observations compare the same model, host and source. Six reviewed catalog revisions document benchmark, specification, endpoint and lifecycle changes with publication dates and revision links.
- P04-03 started from ee4186d, with the initial checkpoint in 87a106d and the implementation in ada8770. The recovery branch carries the P04-02 fix from 6df222f.
- P04-03 changes PersonalWorkspace.tsx, Workloads.tsx, WorkspaceBackup.tsx, savedWorkloads.ts and workspaceStorage.ts. The new storage key reads legacy collections independently, writes both collections atomically on restore and synchronizes through storage events. Stale workload edits are rejected. Edits preserve the original USD estimate, date and assumptions. Comparison URLs carry the model and monthly token totals.
- Main was checked at 0e721a1. The original workspace is on main through PR #19 (d17fdd0). The P04-02 recovery fix and P04-03 remain on the recovery branch pending the whole-phase merge gate.

## P04-05 verification

- Verified the DeepSeek V3.2 OpenRouter quotes against 2a90869 and 8ac3cc3. Both identify the same listing, observed date and USD per million tokens. The earlier quote is $0.259 input and $0.80 output. The later quote is $0.28 input and $0.42 output. Other unsourced or conflicting observations stay out of the price inbox. Estimates use supported standard rates at the observed host.
- Full `npm run build:next` passed with existing lint warnings outside the changed files. Type-check, targeted lint and all 26 bundled library tests passed. Tests cover reviewed evidence, stale and conflicting quotes, thresholds, free-to-paid rates, retries, unsupported pricing terms and budget boundaries in display currency.
- Chromium against the production export at 390 and 1440 px passed opt-in, both evidence links, price and currency estimates, a budget crossing independent of the price threshold, workload-only relevance, cross-tab refresh, corrupt watchlist/workload isolation, failed threshold save and retry, pause/resume, dismissal after reload, unsubscribe and layout checks. The /updates price filter showed the same OpenRouter observation. No uncaught browser errors were observed.
- Full static export passed with existing lint warnings in other files. Type-check, targeted lint and all 23 bundled library tests passed. The DeepSeek deprecation was checked against the source revision, its parent and current catalog status.
- Chromium against the production export at 390 and 1440 px passed opt-in, empty inbox, watchlist relevance across tabs, source links, pause/resume, unsubscribe, dismissal after reload and re-enrollment, failed dismissal and retry, corrupt watchlist and preference isolation, blocked storage, layout and uncaught error checks. This increment was verified locally.

## P04-04 verification

- Full `npm run build:next` passed with existing unrelated lint warnings. Targeted lint and eight timeline/workspace tests passed. The six catalog entries were checked against their source commits and parent versions.
- Chromium against the production export at 390 and 1440 px verified date and category filters, pagination, cross-tab watchlist relevance, first and prior visits, snapshot navigation and review, and layout and uncaught error checks. A blocked storage check confirmed public updates remain available. No P04-04 production deployment was made.

## Earlier verification

- Full `npm run build:next` passed with existing lint warnings in other files. Type-check and targeted ESLint passed. The isolated library suite passed all 17 tests, including five for workspace storage and pricing inputs.
- Chromium against the production export at 390 and 1440 px passed workload creation, currency and budget estimates, original baseline preservation, stale edit handling, simultaneous saves, live dashboard counts, follow/reload/change/review/unfollow, failed follow and review, backup download, invalid backup rejection, cancelled restore, failed restore and retry, layout and uncaught error checks. Comparison totals stayed intact after reload at both widths.
- Mobile recovery checks covered legacy zero and unknown rates, a missing model, failed unfollow, corrupt workloads alongside usable watches, restoration over corrupt data, and blocked storage.
- No P04-03 production deployment was made. At the P04-02 recovery checkpoint, Cloudflare Workers Builds for d17fdd0 and 0e721a1 succeeded and production /dashboard, /watchlist and /updates returned HTTP 200.

## Open context

- The remaining P04-05 criteria and P04-06 are open. The current workspace uses browser-local storage and visit-time checks. Actual spend requires provider billing reconciliation.
- Wider unresolved work includes endpoint quote workload alignment, output-only value variants, unknown license/access and benchmark normalization, the full route audit, field performance and retention baselines, and provider billing reconciliation. See the relevant phase files.
- Earlier published fixes include 5e42a31, 1080c28, 5983116 (accuracy), fac27c0 (tokenizers) and 3dfdaa5 (Playground usage provenance). The design/editorial branch remains separate.
