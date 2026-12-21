# PromptBill agent workflow

These repository rules apply to every coding agent, model, environment and session. Remote `main` is the authoritative record of verified implementation and repository memory.

## Recover before selecting work

1. Inspect the checkout, including existing changes and stashes. Fetch origin, identify the latest remote `main` revision and compare it with local HEAD. Review and preserve existing work before switching or synchronizing.
2. Read `AGENTS.md` and `docs/PROGRESS.md` from that fetched revision. Read only the relevant roadmap entry, active phase, necessary architecture sections and implementation files. Use Git and verification evidence to resolve discrepancies.
3. Reconcile any recorded unfinished checkpoint against actual refs, ancestry and diffs before resuming. If repository access, authentication or checkpoint recovery fails, report the actual blocker. Conversation history, cached summaries and local state do not establish the authoritative revision.
4. Treat an unqualified “Next”, “Continue”, “Proceed”, “Resume”, “Start” or “Continue development” as authorization to resume the exact next unfinished task in the checkpoint. Begin without asking the user to reconstruct prior conversations or choose an unambiguous task. Follow explicit targeted requests normally and leave unrelated roadmap work alone. Keep read-only requests scoped and free of repository edits.

## Develop and maintain memory

- Before implementation, record the active task ID and intended scope in `docs/PROGRESS.md`.
- During implementation, record meaningful checkpoints and exact continuation steps. Publish unique unfinished work on a temporary branch when needed, then record its ref, task and recovery steps in a safe progress-only update on main when possible. Reuse an active branch when safe. Local stashes alone are insufficient for recovery.
- After every completed task, subtask or independently safe increment, update `docs/PROGRESS.md` and the relevant phase document. Update `docs/ROADMAP.md` when the phase or task status changes and `docs/ARCHITECTURE.md` when architecture or important technical decisions change. Commit implementation and corresponding completion memory together whenever practical.
- Keep PROGRESS compact and current. Include current phase, task ID and status, latest completed increment, exact next unfinished action, relevant source files, blockers, outstanding acceptance criteria, verification, unresolved refs or checkpoints, deployment and feature-enablement status, and last successful integration. Keep history in phase documents and Git.
- Preserve stable task IDs, approved scope and unknowns. Reuse shared pricing, identity and capability rules. Keep secrets, raw API keys and private prompts out of memory and share URLs.

## Integrate each independently verified increment

1. Run relevant tests and applicable type-check, lint and build checks. Verify affected workflows on mobile and desktop where appropriate. Use `npm run build:next` for data generation and static export. Run Next dev and build in separate checkouts or at separate times.
2. Review the diff for secrets, security and privacy regressions, unrelated changes and production readiness. Update memory, commit the increment, fetch latest remote main and safely reconcile concurrent changes.
3. Integrate and push through a normal fast-forward, merge or pull request, honoring branch protections and required checks. Standing authorization covers these commits, pushes and verified merges. Integrate safe increments as they finish even when their phase remains IN PROGRESS. Mark a phase complete only after its full scope passes verification.
4. Fetch or query the remote again and verify main contains the intended implementation and progress memory. Completion requires confirmed remote persistence. Check deployment and affected live behavior when accessible and report local verification, remote integration and deployment separately.
5. If integration is blocked, preserve a remotely accessible checkpoint with a precise continuation step and report the actual blocker. Report what was persisted and what still needs verification. Claim recovery from an interruption only when saved state is verifiable.

## Branches and production

- Keep temporary branches limited to active development, verification and recovery. Check for unique work after integration, and preserve any unique changes. Never force-push, discard unique work, overwrite unrelated changes, bypass protections or ignore failing required checks.
- Merge only production-safe verified increments. Keep unfinished functionality disabled by default where appropriate. Preserve security, privacy and consent. Live email, paid infrastructure and external integrations need explicit enablement authorization. Destructive infrastructure or database changes require approval.
