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
- Commit, push, merge and deployment require user authorization. The latest explicit restriction controls.
- Current publication permission/restrictions are recorded in PROGRESS. Do not infer new approval from "Next" after an approval-only restriction.
- Do not require extra approval for routine authorized editing or testing.
- Fresh sessions can rely only on the checkout they actually have. Unpushed changes may be unavailable.
- Before handoff, record exact next action, remaining verification, changed files and persistence state.
