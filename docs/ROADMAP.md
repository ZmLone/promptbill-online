# Approved roadmap

PromptBill helps developers choose models, estimate spend, validate alternatives and track meaningful changes. Source code and tests determine implementation status. Read only the linked phase needed for the current task.

| Phase | Objective | Dependency | Status |
|---|---|---|---|
| [P00](phases/P00-audit.md) | Audit, inventory and baseline | None | PARTIAL |
| [P01](phases/P01-correctness.md) | Fix existing functionality and shared cost logic | P00 findings | PARTIAL |
| [P02](phases/P02-data.md) | Canonical models, endpoints, capabilities and evidence | P01 core | PARTIAL |
| [P03](phases/P03-discovery.md) | Finder, comparison, alternatives and providers | P01/P02 | COMPLETE (Batch 5, PRs #39/#40 merged) |
| [P04](phases/P04-retention.md) | Saved workloads, dashboard, watchlists and alerts | P01 core | IN PROGRESS |
| [P05](phases/P05-tools.md) | Useful calculators with reusable settings | P01/P02 | COMPLETE (data-scoped) |
| [P06](phases/P06-playground.md) | Testing, usage reporting and evaluations | P01/P02 | PARTIAL |
| [P07](phases/P07-spend.md) | Usage imports, budgets and optimizations | P04, validated cost engine | PENDING |
| [P08](phases/P08-intelligence.md) | Benchmarks and market trends | Reliable P02 evidence | PARTIAL |
| [P09](phases/P09-developers.md) | Public API, MCP and integrations | Stable data/engine, demonstrated demand | PENDING |
| [P10](phases/P10-search.md) | SEO/GEO with useful, sourced pages | Ongoing per release | PARTIAL |
| [P11](phases/P11-quality.md) | Mobile, performance and regression coverage | Ongoing per release | PARTIAL |
| [P12](phases/P12-design.md) | Competitive AI Observatory design transformation | P03/P05 baseline, owner selection gates | 6A FOUNDATION IMPLEMENTED · REVIEW PENDING; 6B–6N UNIMPLEMENTED |

Task counts are not completion percentages because tasks differ greatly in scope. P05 tasks (P05-01..03) are complete within verified P02 catalog pricing coverage; additional fine-tuning and multimodal models flow in automatically as P02 coverage expands.

## Delivery sequence
The earlier release plan groups these phases as R1 Accuracy (P00/P01/P02), R2 Discovery (P03), R3 Retention (P04), R4 Tools (P05/P06), R5 Intelligence (P07/P08), R6 Ecosystem (P09). P10/P11 run throughout.
Work has interleaved foundational fixes and retention features at the user's request. Starting P04 does not mean P00–P03 are complete. P04-02 through P04-04 are complete. P04-05 remains in progress after the in-app, deprecation, reviewed price, budget-crossing and successor email increments and the managed webhook increment. See [PROGRESS](PROGRESS.md) for the exact next action and integration status.

## Product constraints and decisions
- Prioritize trustworthy calculations and useful repeat workflows. Daily usage is plausible for spend operators; research users may return weekly.
- No mandatory registration for basic tools. Initial personal data is browser-local; optional accounts/sync remain planned.
- UI/UX changes are permitted where useful. The rejected design/editorial branch is not an approved design to merge.
- Mobile and desktop responsiveness, accessible controls and fast interaction apply to every phase.
- Avoid fake scores/popularity, broad news aggregation, redundant tools, unsolicited notifications and unsupported savings.
- Keep subscription plans separate from metered API prices. Preserve unknowns and licensing restrictions.
- No budget, launch deadline, auth provider, email vendor or account schema has been approved.
- Remote main is the authoritative baseline and production target for promptbill.online. Per [AGENTS](../AGENTS.md), do work on branches, push checkpoints for unfinished handoffs, and merge or deploy only with explicit approval.

## Navigation direction
Pricing (text/image/video/audio/embeddings/history), Models (directory/finder/providers/alternatives/releases), Compare (models/providers/saved), Intelligence (rankings/benchmarks/trends/updates), Tools, Playground (chat/arena/evaluations), Workspace (dashboard/watchlist/workloads/spend/alerts), Developers (API/MCP/docs/exports). This is a product direction, not a mandate to add all header links at once.

## P12 design sequence

The old Linear-inspired direction is superseded. The AI Observatory is an internal concept; the final identity is unselected. 6A establishes the isolated shared foundation; 6B/6C/6D independently implement A Research Institution / B Digital Observatory / C Intelligence Laboratory from the same frozen foundation commit. 6E compares them and requires **owner selection approval** before 6F winning-design refinement. **Owner approval after 6F** gates 6G production design system/global shell, then 6H homepage/public pages, 6I model discovery/details, 6J calculators/comparisons, 6K workspace/application interfaces, 6L advanced motion/visualization, 6M responsive/accessibility, and 6N final cross-model review/regression testing. **Owner approval after 6N** gates final acceptance; merging/deployment still require explicit authorization. See [P12](phases/P12-design.md) for assignments, inventory and evidence contract. No production design change is included in 6A.
