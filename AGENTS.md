# PromptBill shared agent instructions

These rules apply to every coding agent (**OpenAI Codex** and **Google Antigravity**), model, environment and session. Remote `main` is the authoritative baseline of verified code and repository memory. Both agents auto-load this file—do not duplicate instructions into agent-specific files.

## Shared memory map

Read only what the task requires, in this order:
1. `AGENTS.md` (workflow, efficiency rules, handoff protocol).
2. `docs/PROGRESS.md` (active phase/task, latest verified baseline, pending work, known issues, open handoff refs).
3. Only when needed: `docs/ARCHITECTURE.md` (stack, directory map, feature locations, commands, technical decisions, production boundaries), `docs/ROADMAP.md` (phase statuses/constraints), the single active `docs/phases/P*.md` file, and `HYBRID.md` (Cloudflare Worker runtime secrets, D1 alerts, operational contracts).

## Permanent efficiency rules

1. **Read shared repository memory before starting tasks** (`AGENTS.md` and `docs/PROGRESS.md` first).
2. **Inspect only files relevant to the assigned task**; use `docs/ARCHITECTURE.md` to jump directly to source files.
3. **Avoid repeated full-repository analysis**—rely on existing memory and targeted searches.
4. **Reuse existing components and utilities**, especially shared pricing, identity/dedupe, capability and storage helpers.
5. **Avoid unnecessary refactoring and parallel agents** unless the task clearly requires them.
6. **Prefer targeted validation during development** (unit scripts, focused lint/type-check) and run broader validation (full export, audits, browser checks) when warranted.
7. **Keep responses and reports concise.**
8. **Update shared memory only when meaningful changes occur** (phase/task progress, unfinished handoffs, architecture/decision changes or workflow updates).
9. **Record unfinished work so another agent can resume it** on a pushed remote branch with an explicit next action in `docs/PROGRESS.md`.
10. **Never expose secrets, modify production infrastructure, merge or deploy without explicit approval.**
11. **Clearly distinguish verified facts from assumptions**—cite actual Git refs and observed command outputs; mark unverified items explicitly.
12. **Keep memory concise to minimize context consumption**—keep `docs/PROGRESS.md` compact and store historical detail in `docs/phases/*.md` and Git.

## Recover before selecting work

1. Inspect `git status`, active branch and `git stash list`. Run `git fetch origin`, compare local `HEAD` with `origin/main` and inspect any active handoff branch/PR before switching or syncing. Preserve existing work.
2. Reconcile `docs/PROGRESS.md` against actual Git refs, diffs and verification output. Git state and verified runs outrank chat history, cached summaries or local state.
3. Remote environments bootstrap dependencies via `.agents/environment.json` (PR #20). Do not repeat environment setup unless `node_modules` is missing or `package-lock.json` changed.
4. Treat an unqualified “Next”, “Continue”, “Proceed”, “Resume”, “Start” or “Continue development” as authorization to resume the exact next unfinished task in `docs/PROGRESS.md` on a non-`main` branch without asking the user to reconstruct prior chats. Follow explicit targeted requests directly, leave unrelated roadmap work alone, and keep read-only requests free of repository edits.

## Handoff between Codex and Antigravity

Chat history, local-only commits and local stashes do not transfer between agents. Use Git and `docs/PROGRESS.md` as the handoff channel.

- **Handing off (stopping or nearing usage limits):**
  1. Commit completed or unfinished (WIP) changes on a descriptive non-`main` branch and push to `origin`.
  2. Update `docs/PROGRESS.md` with active task ID, branch name, HEAD SHA, open PR (if any), verified vs. unverified checks, blockers and the exact next unfinished action.
  3. Report a brief handoff summary: branch/PR, what passed, what remains.
- **Resuming (taking over from the other agent):**
  1. Fetch `origin`, check out the handoff branch (or inspect its PR/diff) and read `AGENTS.md` + `docs/PROGRESS.md`.
  2. Verify the recorded state against `git log` / `git diff` and continue on the existing branch when safe instead of restarting or re-scanning the repo.

## Memory maintenance and validation

- When meaningful changes occur, update `docs/PROGRESS.md` and the relevant `docs/phases/P*.md` file. Update `docs/ROADMAP.md` only when phase/task status or product constraints change, and `docs/ARCHITECTURE.md` only when architecture, commands, boundaries or technical decisions change. Commit code and memory updates together when practical.
- Preserve stable task IDs (`P00`–`P11`), approved scope and documented unknowns. Keep secrets, raw API keys and private prompts out of memory, diffs and share URLs.
- Use `npm run build:next` when full data generation + static export is warranted; never overlap `next dev` and `next build` in the same checkout. Verify affected UI flows at 390 px and 1440 px when UI changes occur.
- Report local verification, remote branch/PR state and live deployment status separately. Never claim production deployment is verified solely from a Git push.

## Branches, PRs and production boundaries

- Do all work on descriptive feature, fix, docs or recovery branches and open a pull request targeting `main`. Do not merge to `main`, force-push, bypass branch protections, ignore failing checks or discard unique work without explicit approval.
- Keep unfinished functionality disabled by default. Live email, managed webhooks, Cron Triggers, D1/Turso/Redis mutations, paid infrastructure, `wrangler deploy`, GitHub admin publishing and destructive changes all require explicit user approval.
