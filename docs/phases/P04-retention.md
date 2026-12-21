# P04 — Create useful repeat visits through personal workloads and meaningful changes.

Status IN PROGRESS. Dependencies — P01 foundation; trustworthy P02 data before automated advice.

## Tasks

- **P04-01 · COMPLETED** — Browser-local /workloads supports create/edit/delete, a named model, token mix, daily requests, 30-day estimate and saved cost baseline. c33f988. Comparison link preserves monthly totals and reload behavior. 1b70d4b.

- **P04-02 · COMPLETED on recovery/p04-02-validation** — /dashboard, /watchlist and /updates support follow/unfollow, local snapshots, quote and catalog availability changes, explicit review and saved workload counts. The original workspace reached main through PR #19. The recovery branch adds independent workload count validation and clearer save status. Full export and both browser widths passed, including failed writes and blocked or malformed storage. See [PROGRESS](../PROGRESS.md) for local, remote and production evidence.

- **P04-03 · COMPLETED on recovery/p04-02-validation** — Workspace storage supports legacy data, validated JSON backup and restore, cross-tab synchronization and dated immutable workload baselines. Workloads reuse the pricing engine for cache, batch and retries and save monthly budgets and manual display currency settings. Optional account sync is deferred. Never put application names, prompts or keys in share URLs.

- **P04-04 · COMPLETED on recovery/p04-02-validation** — /updates shows dated launches, price moves, benchmark and specification changes, endpoint additions and deprecations. Users can filter by today, yesterday, the last 7 or 30 days, since their last visit, change type and watched models. The public timeline and local snapshot review passed production-export browser checks at mobile and desktop widths. Benchmark, specification, endpoint and deprecation entries use reviewed catalog publication dates. Provider effective dates are only available where the source records them.

- **P04-05 · IN PROGRESS** — /alerts with opt-in in-app/email, weekly digest and optional webhooks. Include user-selected thresholds, monthly impact, budget/deprecation/compatible-alternative changes. Deduplicate, suppress stale/unverified events, support pause/unsubscribe and send nothing without meaningful changes. The in-app inbox covers reviewed deprecations, evidenced price changes, estimated budget crossings at comparable standard rates and reviewed changes to qualifying successors. Email covers future reviewed deprecations for one watched model per verified address, with a choice of individual alerts or a digest for the previous completed UTC week. Both use explicit consent, server-side preferences, pause and unsubscribe, abuse limits and at-most-once scheduled dispatch. Live enablement, other email alert categories and optional webhooks remain.

- **P04-06 · PENDING** — Dashboard adds recent comparisons, Playground sessions, actual/estimated spend distinction, budget warnings, relevant releases and alternatives as supporting features become available.

## Acceptance and verification
P04-02 must pass follow → reload → detect changed seeded snapshot → review → unfollow at mobile/desktop. Include empty/missing model, malformed/blocked storage, failed writes and honest temporary/local status. Baselines must not silently reset on visit. P04-03 passed legacy data, concurrent writes, corrupted and blocked storage, backup round-trip and failed restore checks, workload pricing and immutable baseline checks, and comparison URL privacy and reload at mobile and desktop widths. P04-05 requires reliable source dates, delivery tests and consent controls.

## Decisions and unresolved issues
Personal features begin local with no registration. Optional account sync is deferred until an account backend is available. Local files support manual backup and transfer between browsers. The watchlist and in-app alerts check on visit. The initial inbox shows the most recent documented deprecation for each watched model still listed as deprecated or retired, using the last 30 calendar days and the catalog publication date. Email production activation requires approval for the sender, private database and Cron Trigger. It remains disabled by default. See [HYBRID](../../HYBRID.md) for the operational contract. Exact next task and publication permissions are in PROGRESS.
