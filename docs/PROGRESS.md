# Active checkpoint

## Current status
- MEM-01 — COMPLETED. Repository memory setup and consistency/fresh-session walkthrough passed.
- MEM-02 — COMPLETED. Memory verified and published on docs/repository-memory for review against main; unfinished code preserved separately. Confirm current remote refs on recovery.
- Application phase — P04 Retention, task [P04-02](phases/P04-retention.md) — PARTIAL.
- Latest completed application task — P04-01 comparison handoff, commit 1b70d4b.
- Exact next development task — recover and validate P04-02 personal workspace, then update its status. Do not start another phase first.
- Current authorization — commit/push memory on a separate review branch and unfinished code on a recovery branch. No merge or deployment of unfinished code. No additional application implementation during this operation.

## Checkout and persistence
- main was refreshed from origin at 1b70d4b before creating the documentation and recovery branches.
- Published earlier commits include 5e42a31, 1080c28, 5983116 (accuracy); fac27c0 (tokenizers); 3dfdaa5 (usage provenance); c33f988 (workloads); 1b70d4b (comparison handoff).
- Memory lives on docs/repository-memory, a documentation-only review branch based on main. It is not merged into main. This operation creates and pushes its documentation commit; verify remote refs before relying on any checkout.
- Unfinished application work is committed and pushed on recovery/p04-personal-workspace at 4f3dfec225cf824424d8591a1a2e35967be3a0b3. All six original files were verified byte-for-byte against saved hashes. No code was discarded or altered during persistence.
- The documentation branch excludes the unfinished application changes. They will not appear in its checkout. Inspect the recovery branch explicitly.
- No application changes were implemented, merged into main or deployed by MEM-02. Recovery commits are backups, not completion evidence.

## Partial implementation preserved on the recovery branch
- src/components/PersonalWorkspace.tsx.
- src/app/dashboard/page.tsx, src/app/watchlist/page.tsx, src/app/updates/page.tsx.
- Modified src/app/tools/page.tsx and src/components/Workloads.tsx.
- Implements browser-local snapshots, follow/unfollow, mark reviewed, changed quotes and workload counts.
- No historical event feed, background monitoring, account sync, actual spend tracking or email delivery.

## Exact recovery actions
1. Fetch origin and inspect status. Read this checkpoint from docs/repository-memory (or main after its documentation PR merges).
2. Inspect the recovery commit with git show --stat 4f3dfec225cf824424d8591a1a2e35967be3a0b3 and compare it with current main. Do not merge the recovery branch directly into main.
3. When asked to resume implementation, create a working branch from the memory branch (or main after memory merges), then cherry-pick 4f3dfec225cf824424d8591a1a2e35967be3a0b3 onto it. Inspect conflicts and preserve intervening changes. This combines memory and partial code for testing without publishing to production.
4. Read P04-02 and inspect PersonalWorkspace storage validation and change detection.
5. Run targeted browser tests for follow/reload, seeded price change, review, unfollow, missing model, blocked/corrupt storage and failed writes at 390/1440 pixels. Cover cross-page counts and unknown rates.
6. Fix observed issues only within the approved task; run appropriate type/build checks after edits. Build using npm run build:next in a fresh environment to regenerate ignored data.
7. Update phase/checkpoint with actual results and next task. Request publication approval only after a concrete verified increment if it has not been restored.

## Verification evidence and issues
- Partial workspace Next build succeeded in this environment (prior /tmp/personalbuild2 log). A JSX syntax error was corrected before that success. No browser test was run for P04-02.
- Earlier commits had local type/build, selected browser and engine tests as reported. These do not prove this partial increment or production readiness.
- Memory setup checks — 12 linked phases, unique task IDs, valid documentation links and key source paths, AGENTS under 100 lines, selective recovery/read-only workflows. Application tests were not rerun for documentation-only changes.
- Potential P04-02 issues to inspect, not confirmed failures — workload storage parse failure may block watchlist initialization; storage checks do not establish a durable migration policy; generic snapshot dates do not establish price effective dates.
- Known wider issues — existing endpoint quotes can use another reference workload; output-only value variants may remain; unknown license/access and benchmark sources need further normalization.
- Missing evidence — full route audit, field performance/retention baseline, exhaustive production behavior, external provider billing reconciliation and email delivery verification.
- Live follow-up check — /, /tools, /workloads, /tools/token-counter and a workload comparison URL returned 200 in Chromium. Comparison displayed 105M input / 15M output from query settings. /dashboard, /watchlist and /updates returned 404, consistent with the unfinished work not being merged or deployed. No runtime errors observed during these page loads; create/edit/provider execution were not retested.
- UNRESOLVED TLS — Browser environment could not validate the site's TLS certificate. Content inspection was retried with certificate validation disabled in that temporary browser context; this does not establish TLS health. No permanent certificate bypass was added. Diagnose certificate chain/trust normally before claiming resolution.
- Phase accounting — zero entire phases are complete. Completed task IDs represent scoped increments only; broad PARTIAL tasks are not completed phases and do not support a reliable completion percentage.

## Memory decisions and open context
- AGENTS is the entry point; ROADMAP indexes P00–P11; ARCHITECTURE locates code; phase files preserve detailed scope.
- Existing HYBRID.md and historical root documents were preserved. No prior AGENTS was found.
- The rejected design/editorial branch remains separate. UI improvements are approved as needed without adopting it.
- Historical detailed audit outside Git is optional. Core findings and competitor references are migrated into P00/P01.
- Full earlier chat context is unavailable to a fresh session by design. No exhaustive product acceptance, auth backend, notification vendor, telemetry source, budget or delivery deadline is documented as approved.
- Automatic maintenance means agents follow AGENTS during future work; no background daemon or automatic post-termination save is promised.
