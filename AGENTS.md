# PromptBill agent workflow

## Start with the request
- Follow explicit user instructions and applicable parent/scoped instructions.
- Read docs/PROGRESS.md for implementation or continuation work. Reconcile its checkpoint with git status and relevant diffs.
- For "Next", recover the current PARTIAL, IN PROGRESS or BLOCKED task first, then take the exact next task from PROGRESS and its linked phase file.
- Complete one manageable, independently verifiable increment. Multiple large phases require an explicit request.
- If no valid task remains, report that. Do not invent scope.
- For targeted fixes/questions, load only relevant memory and source. Read-only requests need no implementation checkpoint or edits.
- For unrelated work, do not advance the roadmap. Preserve other work in progress.
- Use docs/ROADMAP.md for approved ordering and docs/ARCHITECTURE.md to locate unfamiliar components. Read only the relevant sections or phase files.
- Use targeted searches. Avoid generated data, build output, dependencies and broad scans unless needed for the task.

## Work and verification
- Source, Git state and actual verification are evidence. Memory records requirements and checkpoints, not proof by itself.
- Preserve existing changes. Never discard or overwrite partial work silently.
- Record task ID, objective, relevant files, steps, verification and blockers in PROGRESS before substantial changes.
- Update the checkpoint after meaningful milestones, before another substantial subtask or long operation, and before stopping.
- Keep changes focused. Reuse shared pricing, identity and capability rules across tools.
- Keep unknown metrics explicit. Never fabricate usage, winners, benchmark evidence or savings.
- Verify calculations and failure cases with targeted tests. Check mobile interactions for affected UI.
- Run broader build/integration checks when dependencies or release risk justify them. Avoid repeating valid unchanged checks.
- Do not run next dev and next build concurrently in the same checkout; both use .next.
- Use npm run build:next for full data generation and static export; see ARCHITECTURE for other commands.
- Never store secrets, raw API keys or private prompts in memory or share URLs.
- Report performed checks, failed/unperformed checks and material limitations accurately.

## Automatic memory maintenance
- Every repository implementation includes relevant memory maintenance without a user reminder.
- Update only affected documents. Trivial/read-only changes need no memory churn.
- PROGRESS is the compact active checkpoint. Replace obsolete details; it is not an activity log.
- ROADMAP records phase order, dependencies and overall status. Phase files hold detailed tasks and acceptance criteria.
- ARCHITECTURE maps source and data flow. Update it when meaningful structure changes.
- Preserve approved requirements and stable task IDs. Record uncertainties; never invent missing decisions.
- Include code and affected memory together in a proposed implementation commit.
- A task is complete only after implementation, appropriate verification and memory updates.
- Keep this file around 100 lines or fewer. Move detailed plans elsewhere.

## Recovery and persistence
- On recovery, compare checkpoint, branch, commit and diffs. Inspect unrecorded changes before resuming.
- Distinguish saved local, uncommitted, committed, pushed and deployed states.
- If previous changes are unavailable, report what is missing; do not recreate them as if verified.
- Save meaningful checkpoints while execution is available. No guarantee exists after abrupt termination.
- Standing user authorization permits automatic commits/pushes of meaningful implementation and memory checkpoints to development/recovery branches.
- After an entire phase satisfies every subtask and acceptance criterion, automatically commit, push and merge verified work into main through the repository workflow; no renewed approval is needed.
- The same authorization applies to independently requested, complete and verified non-roadmap tasks. Completing one must not advance unrelated roadmap work.
- Before merging, run appropriate tests/build/integration checks, resolve blockers, update affected memory and exact next task, and review the diff for secrets, unrelated files and unintended changes.
- Never merge partial, broken or insufficiently verified work, ignore failing required checks, force-push main, bypass protections, disable security checks or perform destructive Git operations.
- On conflicts, failed verification or significant blockers, preserve/push the development checkpoint, record the blocker and report it; do not force a merge.
- Verify expected changes on remote main after merging. Check automatic deployment and affected live behavior when accessible; report local, remote and production evidence separately.
- Mark a phase COMPLETED only with verification of its entire scope. Partial checkpoints remain on development branches.
- This standing authorization persists across sessions until explicitly modified or revoked. Read-only requests need no unnecessary commits.
- Deployment inspection is authorized; do not infer permission to change deployment security or infrastructure merely to obtain a passing check.
- Fresh sessions can rely only on the checkout they actually have. Unpushed changes may be unavailable.
- Before handoff, record exact next action, remaining verification, changed files and persistence state.
