# Active checkpoint

## Current status

- **P04-05 — IN PROGRESS on recovery/p04-02-validation.** The browser-local /alerts inbox supports reviewed deprecations, price changes, workload budget crossings and qualifying successor changes, with opt-in, pause, unsubscribe and dismissal.
- **Verified email increment — implemented and locally verified.** /alerts supports one watched model per address for future reviewed deprecations. Explicit consent and mailbox verification gate scheduled delivery. Recipients can pause, resume and unsubscribe using isolated links.
- Exact next task — continue [P04-05](phases/P04-retention.md) with the weekly digest using the verified email preferences and delivery claims. Other email categories and optional webhooks remain open. Live enablement and provider verification require explicit approval for the sender, D1 and Cron Trigger. No live mail or provisioning was performed.
- **P04-04 — COMPLETED on recovery/p04-02-validation.** /updates has a dated public timeline with date, category and watched-model filters. Snapshot review stays available from /updates and through the dashboard. P04 remains IN PROGRESS.
- **P04-03 — COMPLETED on recovery/p04-02-validation.** Local workspace storage, backup and restore, cross-tab updates, and reusable workload settings passed verification. Optional account sync is deferred pending an account backend. P04 remains IN PROGRESS.
- **P04-02 — COMPLETED on the same branch.** Dashboard, watchlist and updates were verified in ee4186d. P04-03 rechecked the affected flows.
- P04-01 saved workloads and comparison handoff are complete (c33f988, 1b70d4b). MEM-01 through MEM-03 and standing Git authorization are on main through PR #18.

## Checkout and persistence

- Resumed from the clean published checkpoint c696da7 after fetching the recovery branch explicitly. Remote main is ec218b3. An overlapping local P04-04 draft was saved in a local stash before fast-forwarding.
- The email increment is checkpointed on recovery/p04-02-validation with its code, schema, tests and runtime guidance. Resumed from b899883 and reconciled main ec218b3 in 374d79a without conflicts. Main's change only updates the pending admin queue. The email diff touches /alerts, the privacy policy, Worker routing and delivery, D1 schema and catalog evidence generation. Contact delivery remains operator-only.
- The successor increment touches /alerts, WorkspaceAlerts.tsx, catalogAlternativeAlerts.ts, workspaceAlerts.ts and workspaceAlerts.test.ts. Code and affected memory are checkpointed together on recovery/p04-02-validation. P04 still requires the whole-phase merge gate. This increment has no production deployment.
- The price and budget increment builds on a420597. It updates /alerts, WorkspaceAlerts.tsx, workspaceAlerts.ts, catalogPriceAlerts.ts, the catalog and live registry bridge, shared workload currency formatting and two targeted test files. The bridge preserves the observation host and source through normalization. Code and memory are checkpointed together on the recovery branch. P04 remains subject to the whole-phase merge gate. Remote main was checked at 0e721a1. No production deployment was made for this increment.
- P04-05 started at 84aca59. The initial in-app increment a420597 adds /alerts, WorkspaceAlerts.tsx, shared WorkspaceNav.tsx, workspaceAlerts.ts and its tests. Workspace storage subscriptions track alert changes across tabs. Alert settings, including the default 10% rate threshold, and dismissals are browser-local.
- P04-04 started at 147255f and is recorded on the recovery branch pending the whole-phase merge gate. Changes are in /updates, PersonalWorkspace.tsx, UpdatesTimeline.tsx, catalogUpdates.ts, updateTimeline.ts, catalog.ts, dated release/revision data and timeline tests. The release and price changelog retain their recorded dates. Price observations compare the same model, host and source. Six reviewed catalog revisions document benchmark, specification, endpoint and lifecycle changes with publication dates and revision links.
- P04-03 started from ee4186d, with the initial checkpoint in 87a106d and the implementation in ada8770. The recovery branch carries the P04-02 fix from 6df222f.
- P04-03 changes PersonalWorkspace.tsx, Workloads.tsx, WorkspaceBackup.tsx, savedWorkloads.ts and workspaceStorage.ts. The new storage key reads legacy collections independently, writes both collections atomically on restore and synchronizes through storage events. Stale workload edits are rejected. Edits preserve the original USD estimate, date and assumptions. Comparison URLs carry the model and monthly token totals.
- Main was checked at 0e721a1. The original workspace is on main through PR #19 (d17fdd0). The P04-02 recovery fix and P04-03 remain on the recovery branch pending the whole-phase merge gate.

## P04-05 verification

- Email verification used local D1 and a fake provider. Five tests passed for consent and origin checks, expiry and replay, enrollment caps, stale or unreviewed events, concurrent claims, pause and unsubscribe, and failure or redirect handling. The at-most-once policy can drop an alert if a provider result is ambiguous.
- Chromium against the static export and bundled local Worker at 390 and 1440 px passed disabled-state display, consent, enrollment, confirmation, pause, resume, unsubscribe and layout without uncaught errors. Full static export, type-check, targeted lint, Wrangler dry run and 17 existing library tests passed. The full build reported existing unrelated lint warnings. No production delivery was verified.
- Verified revision 3dc4317 and its parent. The listed successor for Qwen3.5 Plus 2026-04-20 changed from Qwen3.5 Plus 2026-02-15 to Qwen3.7 Plus. Both current listings show a 1M-token context window and a verified OpenRouter route. Qwen3.7 Plus has an unverified output limit, so this alert appears for watchers. Workload-only relevance requires documented limits.
- Full `npm run build:next`, type-check and targeted lint passed, with existing unrelated build lint warnings. All 17 bundled tests across alerts, storage, timeline and pricing passed. The direct Node run could not resolve an existing extensionless timeline import. Bundling resolved it.
- Chromium against the static export at 390 and 1440 px passed opt-in, cross-tab watched relevance, source and successor links, the existing price alert, pause/resume, failed dismissal and retry, persistence after reload, unsubscribe, stale suppression and layout. No uncaught errors were observed. Workload-only relevance and rejection cases use library fixtures.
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
