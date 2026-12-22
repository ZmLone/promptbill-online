# Active checkpoint

## Current task

- **Baseline reconciled:** PR #32 is merged (GitHub `merged=true`, merge commit `387b7e6d63a10204f8234e713a0d341e31276bcb`). `origin/main` at `387b7e6` includes PRs #29–#32. P05-01 and P05-03 are complete within their documented scope; their former open handoffs are closed.
- **P03-02 comparison CSV export · IN PROGRESS:** branch `feat/p03-02-comparison-csv`, based on `387b7e6`. Adds local CSV export of the current comparison's model order, selected endpoint policy/hosts, prices, metrics, token totals and existing cost estimates. Reuses CSV escaping and the extracted browser download helper. Catalog verification date is distinct from rate effective dates. Reference-workload endpoint selection and standard-rate estimate limitations are explicit. No pricing or endpoint-selection math changes.
- **P05-02 · IN PROGRESS:** five calculator increments are merged through PR #31 (`9070ffb`); embedding/image/video/voice/fine-tuning increments lack structured non-text catalog rates. See [P05](phases/P05-tools.md) for completed increment evidence and boundaries.
- **P04 Retention · IN PROGRESS:** P04-01–04 and P04-06 are complete within approved scope. **P04-05 live email/webhook delivery remains disabled and approval-gated.** Implementations (`1a549f7`, `5f9d86a`) are locally verified; dedicated production D1, approved sender/receiver, Cron Triggers and a controlled live delivery cycle require explicit approval. See [HYBRID](../HYBRID.md) and [P04](phases/P04-retention.md).

## Exact next unfinished action

1. Finish local verification and open the P03-02 CSV export PR targeting `main`; record its link and final checks here. Do not merge or deploy without explicit approval.
2. After integration, continue P03-02's saved comparisons, differences-only/hide-identical or metric priorities, or another unblocked roadmap increment. CSV export does not complete P03-02 or fix reference-workload endpoint selection (P03-04).
3. Resolve catalog unitless `tpdLimit` ambiguity (RPD vs. TPD) only with verified provider sources. Do not reinterpret values heuristically.
4. Keep P04-05 live delivery disabled until explicitly approved.

## Verification and handoff

- **P03-02 current branch:** 4 comparison-export regression tests plus 13 existing calculator sharing/export tests passed. Focused correctness/security self-review covered current-state fidelity, zero/missing/non-finite values, mixed billing units/modalities, spreadsheet formula escaping, and exclusion of prompts/keys/workspace names. Corrected context suffix and rate-unit labels during review. Final build, lint, type-check and browser checks pending.
- **P05-01 / PR #32 (`387b7e6`, merged):** prior verified checkpoint: 4 token-counter tests, 13 sharing tests, pricing tests, targeted lint, type-check, full export (983 pages), and 390/1440 px browser verification. Fixed no-op BPE preset counting and tokenizer error display. These checks are historical evidence, not repeated this session.
- **Earlier verified increments:** see [P05](phases/P05-tools.md), [P04](phases/P04-retention.md), and Git/PR descriptions. Do not repeat completed calculator audits or mathematical equivalence sweeps.
- **Environment:** `.agents/environment.json` was validated in PR #20; existing dependencies reused. Shared memory is `AGENTS.md`, `docs/PROGRESS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` and `docs/phases/*` for both Codex and Antigravity.
- **Feature enablement:** tracked `wrangler.jsonc` leaves email/webhook enable flags, dedicated D1 bindings and Cron Triggers unset. No live delivery enabled.
- **Production:** no merge, deployment, live provider calls, paid service purchase or infrastructure changes performed. Production behavior is unverified.

## Known issues and constraints

- Existing lint/build warnings are documented in prior checkpoints (0 errors; 13 lint warnings / 9 build warnings in earlier sessions); report this session's actual totals after verification.
- Prior `promptbill.online` checks returned proxy CONNECT HTTP 403. A push is not deployment evidence.
- Optional account sync remains deferred pending an account backend. See [ROADMAP](ROADMAP.md) for other partial/pending phases.
- Legacy root setup/cleanup docs and artifacts are historical; use the shared memory map and `HYBRID.md`.
- Two older local P04 stashes were unavailable in prior environments; this checkout started clean with no stashes or unique local work.
