# Active checkpoint

## Current task

- **P12 Batch 6A · SHARED FOUNDATION IMPLEMENTED, REVIEW PENDING** on `design/p12-competitive-prototype-foundation`, based on remote main `11133f166b2d9c8a01d27924374f83ad724761c3`. Exact foundation head is delivered with the draft PR; freeze that full SHA in all three assignments. See [P12](phases/P12-design.md) for the actual homepage inventory, revised 6A–6N roadmap, model assignments and owner gates; [preview contract](../dev/prototypes/README.md) for startup, data and acceptance evidence.
- **6B/6C/6D are unimplemented.** No homepage prototype or competing branch has been created. The internal concept is “The AI Observatory”; the previous Linear-inspired direction is superseded. Final identity/owner selection remains undecided. No production branding, routes, catalog, pricing engine, infrastructure or domain changes.
- **Exact next action:** review the Batch 6A foundation; then assign A/B/C independently from the same frozen full foundation SHA using the documented branches/ports. Do not implement a prototype as part of 6A. Owner approval is mandatory after 6E selection, 6F refinement and 6N final review; merge/deploy remain separately gated.

## Reconciled integration baseline

- Fetched `origin/main` and confirmed **`11133f166b2d9c8a01d27924374f83ad724761c3`** is current for this batch, including PR #39 (`67bc6bd`, Batch 5) and corrective PR #40 (`fda64d9` implementation, merge `11133f1`). Older memory saying #40 awaited merge was stale. Local initial checkout was clean, on `work`, with no stashes. Foundation branch starts from fetched main.
- **P03 discovery implementation/corrections are merged.** Existing verified coverage, 1,374-page build, 303 MB output and source/test details remain in [P03](phases/P03-discovery.md). Prior copied-URL restoration and complete 390px browser interaction limitations remain unverified; no retroactive acceptance claim.
- **P05 Tools · COMPLETE within verified catalog scope:** PR #38 (`5cbae0e`, Batch 4 multimodal/fine-tuning) follows PRs #23–#32. Canonical multimodal pricing/data projections, five multimodal calculators, share schemas and links are implemented. See [P05](phases/P05-tools.md) and Git for evidence. Foundational/P02 batches PRs #34–#37 are merged.
- **P04 Retention · IN PROGRESS, live delivery gated:** P04-01..04 and P04-06 complete; P04-05 managed webhooks (`1a549f7`) and opt-in email (`5f9d86a`) implemented/local checks passed, but live production D1/sender/receiver/Cron verification remains blocked pending explicit approval. [HYBRID](../HYBRID.md) governs activation. Tracked wrangler settings remain disabled/unset.

## Batch 6A architecture and verification

- Standalone local esbuild/Node harness in `dev/prototypes/`, outside Next/Worker/public import roots. Root package adds opt-in `design:preview`/`design:check` only; no dependency or lockfile change. No shared styling, typography, navigation, visual components or animation framework.
- Node adapter uses existing catalog normalization and directory/comparison/timeline projections, executed with empty cwd/environment so only versioned bundled source data is selected. Mount context supplies the same data, metadata and separate platform links to each competitor; browser utilities re-export canonical pricing/comparison logic.
- **Verified:** `npm run design:preview` starts at `http://127.0.0.1:3100/`; `npm run design:check` passes HTTP/noindex/data-hash/404/405 checks (323 models, 42 timeline events). System Chromium 156 headless renders the diagnostic and GPT-4o first-party 750K/250K monthly estimate **$4.375** using canonical engine, with zero page errors and only three same-origin requests (HTML, browser JS, snapshot). Initial browser assertion incorrectly expected two-decimal formatting; corrected to canonical `$4.375`, then passed. No application change was needed.
- **Verified:** type checking and targeted ESLint pass. One `npm run build:next` exports **1,374/1,374 pages**, with six existing warnings and no errors. Production route/output checks and final diff boundary checks are recorded in the delivery. No production source/math/data/brand/infra changed.
- Catalog SHA-256: `91719e2137ec8a8c8e08236e30cd8219d60984a354e07d9f6e40368619276270`. Deterministic projection-data SHA-256: `2984102731a4ee9093d54557d92bb4831a4449aa2f485b95135fb048e6b1ec4b`. All three submissions must match these and the same frozen foundation ancestry, or share one explicitly reviewed rebaseline.
- **Limits:** local development diagnostics only, no HMR, no automatic Next/Tailwind/PostCSS/Worker API compatibility; restart after edits. No hosted preview, prototype screenshots, recording, theme/accessibility acceptance, production deployment or external service verification exists in 6A. Per-prototype evidence is mandatory in the contract. Assigned external model environments were not invoked/verified by 6A.

## Pending tasks and known issues

- P11 large discovery/compare/finder hub payload optimization remains separate. Batch 5 reduced total export 983→303 MB and comparison output 828→64 MB; hub HTML remained around 0.8–1.28 MB.
- P02: 204 benchmark and 234 speed citation backfills, 3 unverified Gemma daily-token limits, narrow verified fine-tuning coverage (2 active + 3 deprecated ready; 3 Fireworks training-only without hosting/inference verification), broader multimodal provider coverage and approved automated source polling.
- P01-05 Playground/Turnstile/Redis production-only verification; P04-05 live delivery; optional workspace account sync deferred until an account backend exists. No live email/webhook/external polling enabled.
- Existing unrelated lint warnings remain. Historical production access returned proxy CONNECT 403; live site/deployment behavior is unverified here.
- PR #33 (`feat/p03-02-comparison-csv`) is separate historical work; two older local P04 stashes were unavailable in prior sessions. Remaining partial/pending phases are in [ROADMAP](ROADMAP.md).
- Environment bootstrap is `.agents/environment.json` (PR #20); do not repeat installation unless dependencies are missing or lockfile changes. Root legacy docs/artifacts remain historical; use AGENTS, ARCHITECTURE and HYBRID.
