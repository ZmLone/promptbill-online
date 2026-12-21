# P04 — Create useful repeat visits through personal workloads and meaningful changes.

Status IN PROGRESS. Dependencies — P01 foundation; trustworthy P02 data before automated advice.

## Tasks

- **P04-01 · COMPLETED** — Browser-local /workloads supports create/edit/delete, a named model, token mix, daily requests, 30-day estimate and saved cost baseline. c33f988. Comparison link preserves monthly totals and reload behavior. 1b70d4b.

- **P04-02 · COMPLETED** — /dashboard, /watchlist and /updates support follow/unfollow, local snapshots, quote and catalog availability changes, explicit review and saved workload counts. The original workspace reached main through PR #19. The follow-up in 6df222f adds independent workload count validation and clearer save status. Full export and both browser widths passed, including failed writes and blocked or malformed storage. Verification was recorded in ee4186d.

- **P04-03 · COMPLETED** — Workspace storage supports legacy data, validated JSON backup and restore, cross-tab synchronization and dated immutable workload baselines. Workloads reuse the pricing engine for cache, batch and retries and save monthly budgets and manual display currency settings. Optional account sync is deferred. Never put application names, prompts or keys in share URLs.

- **P04-04 · COMPLETED** — /updates shows dated launches, price moves, benchmark and specification changes, endpoint additions and deprecations. Users can filter by today, yesterday, the last 7 or 30 days, since their last visit, change type and watched models. The public timeline and local snapshot review passed production-export browser checks at mobile and desktop widths. Benchmark, specification, endpoint and deprecation entries use reviewed catalog publication dates. Provider effective dates are only available where the source records them.

- **P04-05 · IN PROGRESS** — /alerts with opt-in in-app/email, weekly digest and optional webhooks. Include user-selected thresholds, monthly impact, budget/deprecation/compatible-alternative changes. Deduplicate, suppress stale/unverified events, support pause/unsubscribe and send nothing without meaningful changes. The in-app inbox covers reviewed deprecations, evidenced price changes, estimated budget crossings at comparable standard rates and reviewed changes to qualifying successors. Email covers future reviewed deprecations for one watched model per verified address, with a choice of individual alerts or a digest for the previous completed UTC week. Price emails use a separate opt-in and a subscriber-selected threshold for either standard rate on one watched model. They send individual notices with dated reviewed quotes. Budget emails use a separate opt-in for one saved workload. A numeric snapshot provides the inputs to the shared standard-rate cost calculation. The Worker sends a notice when a reviewed quote pair moves the estimate above or back within the saved monthly budget. Email subscriptions share address verification, server-side preferences, pause and unsubscribe, abuse limits and at-most-once scheduled dispatch. Qualifying-successor email, optional webhooks and live delivery verification remain.

- **P04-06 · PENDING** — Dashboard adds recent comparisons, Playground sessions, actual/estimated spend distinction, budget warnings, relevant releases and alternatives as supporting features become available.

## Acceptance and verification
P04-02 must pass follow → reload → detect changed seeded snapshot → review → unfollow at mobile/desktop. Include empty/missing model, malformed/blocked storage, failed writes and honest temporary/local status. Baselines must not silently reset on visit. P04-03 passed legacy data, concurrent writes, corrupted and blocked storage, backup round-trip and failed restore checks, workload pricing and immutable baseline checks, and comparison URL privacy and reload at mobile and desktop widths. P04-05 requires reliable source dates, delivery tests and consent controls.

## Increment history and evidence

| Increment | Implementation | Verification at delivery |
|---|---|---|
| P04-02 workspace validation | `6df222f`, `ee4186d` | Follow, reload, detect a changed quote, review and unfollow at 390 and 1440 px. Malformed and blocked storage, missing models and failed writes covered. |
| P04-03 storage and workloads | `ada8770`, `147255f` | Legacy data, corrupt sibling collection, stale edits, cross-tab saves, backup restore and retry, immutable baselines and comparison reload at both widths. |
| P04-04 catalog timeline | `84aca59` | Verified six revision sources. Timeline and workspace tests plus date and type filters, pagination, watched relevance, visit history and blocked storage at both widths. |
| P04-05 in-app alerts | `a420597`, `c696da7`, `b899883` | Reviewed deprecations, DeepSeek V3.2 OpenRouter before-and-after quotes and the Qwen3.5 Plus successor revision. Tests and browser checks covered opt-in, thresholds, independent budget crossings, watch and workload relevance, pause, dismissal, persistence and stale evidence. |
| P04-05 deprecation email and weekly digest | `46d9fc1`, `a06fdd1` | Local D1 and fake-mail tests covered consent, replay, abuse caps, UTC week boundaries, deduplication, pause, unsubscribe, stale evidence and ambiguous provider failures. Browser checks at both widths exercised both schedules and confirmation and management flows. No live delivery was tested. |
| P04-05 reviewed price email | This increment | Verified existing deprecation consent through the D1 migration. Local fake-mail coverage included exact thresholds, a zero-to-paid quote, stale and unreviewed evidence, the UTC consent floor, pause and unsubscribe, and concurrent claims. At 390 and 1440 px, the local Worker served the disabled state and the stubbed endpoint exercised the price enrollment form. |
| P04-05 budget-crossing email | This increment | Local D1 and fake-mail tests covered verified consent, migrated subscriptions, both budget directions including an exact boundary, context and long-context exclusions, stale evidence, pause and unsubscribe, pagination and concurrent claims. Chromium at 390 and 1440 px verified budget eligibility, cross-tab consent reset, minimal enrollment data and default-disabled behavior. |

Recovery history is retained in Git. The original personal-workspace backup `4f3dfec` entered main in PR #19. The validation branch incorporated the newer main admin queue update in `374d79a`. See [PROGRESS](../PROGRESS.md) for the current integration and verification checkpoint.

## Decisions and unresolved issues
Personal features begin local with no registration. Optional account sync is deferred until an account backend is available. Local files support manual backup and transfer between browsers. The watchlist and in-app alerts check on visit. The initial inbox shows the most recent documented deprecation for each watched model still listed as deprecated or retired, using the last 30 calendar days and the catalog publication date. Email production activation requires approval for the sender, private database and Cron Trigger. It remains disabled by default. See [HYBRID](../../HYBRID.md) for the operational contract. The exact next task is in [PROGRESS](../PROGRESS.md).
