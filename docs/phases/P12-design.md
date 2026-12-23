# P12 — Competitive design transformation

Status: **6A foundation implemented on `design/p12-competitive-prototype-foundation`; review pending. 6B–6N unimplemented.** The internal concept is “The AI Observatory”; no final visual identity is selected. The previous Linear-inspired redesign direction is superseded and must not be implemented. No production branding/company/domain change is authorized.

## Reconciled baseline

Remote `main`, fetched during Batch 6A, is `11133f166b2d9c8a01d27924374f83ad724761c3`, the merge of corrective PR [#40](https://github.com/ZmLone/promptbill-online/pull/40). Git ancestry confirms PR [#39](https://github.com/ZmLone/promptbill-online/pull/39) merge `67bc6bd` and #40 implementation `fda64d9` are included. The former pending-merge memory is stale. #40's original implementation/tests/build evidence remains in [P03](P03-discovery.md); its copied-URL restoration and complete 390px interaction checks were not fully verified and are not retroactively claimed here. No current-main assumption was made from the historical #40 SHA alone.

## Actual homepage and functionality inventory

Inventory is source-based at the baseline above, using existing architecture memory and targeted reads. It is not a fresh production runtime audit.

| Surface / source | Actual behavior and preservation requirement |
|---|---|
| Homepage `src/app/page.tsx` | Hero, catalog/provider counts, freshness/verified endpoint summary, pricing/compare CTAs, QuickEstimate, newest dated active releases with rate/detail links; deferred community voting and LLM playground; top-three quality, reference workload value and endpoint speed lists; six core tool links, four use-case hubs; methodology/FAQ and structured metadata. Preserve useful access, source/unknown/date semantics and discoverability, with creative freedom in arrangement. |
| `QuickEstimate.tsx` | Select a supplied model; input/output sliders 0–10M (0.1M steps); USD estimate and Try-model anchor. Current component does simple standard-rate multiplication. Prototypes must reuse canonical utilities instead, expose assumptions and handle absent rates; no need to copy its implementation or visual controls. |
| `HomeCommunityPlayground.tsx`, `LLMPlayground.tsx`, `HomePlaygroundDeferred.tsx` | Catalog-derived selection/filtering, community votes, sample prompt drafting, multiple response panes, BYOK/session/telemetry UI and `/api/playground` call guarded by existing protections. Delayed mounting avoids initial heavyweight work. Preserve access through existing platform links; no live API/vote calls, fake responses or invented counts in the isolated preview. Source presence does not establish live provider readiness. |
| `SiteShell.tsx`, `SiteShellIslands.tsx`, `SiteNavGroups.tsx` | PromptBill wordmark, Pricing/Models/Compare primary links, leaderboard/playground access, Tools/Guides dropdowns, header search, grouped footer methodology/company/legal/data links. Preserve access to these destinations, not the existing shell or layout. |
| `HeaderSearchBar.tsx` | Lazy catalog-index load on focus/query; name/slug/provider/lifecycle and canonical alias matching/dedupe; up to eight matches, keyboard arrows/Enter/Escape and Cmd/Ctrl-K, fallback to `/models?q=…`. Prototypes need functional catalog discovery and keyboard behavior, without importing this Next-dependent component. |
| `SiteMobileNav.tsx`, `SiteBottomNav.tsx` | Drawer with search, grouped links, Escape/focus handling; compact bottom links to Pricing/Models/Playground/Compare/Ranks. Current responsive shell has 44–48px targets in relevant controls and 640/768px-style breakpoints. Preserve mobile operability and major access; the next designs must support 320px and tablet explicitly. |
| `catalog.ts`, `catalogClient.ts` | Server normalization of versioned catalog/generated split files (optional async Turso path elsewhere); included vs actively tracked lifecycle, canonical identity/alias semantics; client lazy index/detail/category/modality access. Harness uses included records and existing projections, offline, with no remote registry. |
| Pricing and comparisons | `pricingEngine.ts`, `endpointPricing.ts`, `monthlyWorkloadShape` (in pricingEngine), `compareEngine.ts`: standard/cache/batch/retries/long-context and per-endpoint eligibility; preserve PR #40 monthly input/output ratio and unknown rate semantics. Multimodal pricing uses `multimodalPricingEngine.ts` and category-specific calculators, never invented unit conversions. |
| Discovery / P03 | `discoveryDirectory`, `llmSelectorEngine`, `compareEngine`, `compareModelData`, `alternativesEngine`: URL-state directory/finder, up to six comparison selections, endpoint re-evaluation, context/capability/evidence/license explanations, CSV, browser-local saved comparisons and complete saved URL restore. Expose links/handoffs to existing pages; do not regress workload/cache/batch params or claim equal task success from a cheaper rate. |
| Market and releases | `catalogUpdates.ts`, `updateTimeline.ts`, `releases.json`, `priceChangelog.json`, `catalog-updates.json`, `priceHistoryData.ts`, `priceHistoryArchive.ts`, `openrouterHistory.ts`, ranking/leaderboard modules. Preserve observed date vs provider-effective date, host/source matching and benchmark-specific evidence. No universal market/live-news claim. Harness includes canonical timeline and recorded model release/update fields; full historical charts may use existing source-qualified helpers via an equally shared adapter extension. |
| Charts / dependencies | Existing `components/models/ModelChartsSuite.tsx` uses React, custom SVG/CSS visuals and chart sharing, with lazy wrapper. Root package has no D3, Recharts, Chart.js or motion framework; React 19, lucide, Lobehub icons, Tailwind 4 and esbuild are installed. Custom analytical visuals are allowed; any extra visual library/assets remain inside the competitor's directory/package. |
| Typography / theme | `app/layout.tsx` loads local Inter through Next font and `--font-inter`; Tailwind `--font-sans` references it, mono uses system stack. `globals.css`/`navigation.css` supply production light surfaces, responsive styles, focus and reduced-motion rules. No shared production light/dark toggle was found in these sources. Both themes are an explicit new prototype requirement, implemented independently. |
| Accessibility / motion | Existing labeled native controls, navigation landmarks, aria-current, search keyboard handling, mobile dialog/focus handling, navigation progress and CSS keyframe/transitions with reduced-motion media rules. These are reusable behavioral knowledge, not proof of WCAG compliance. New motion, visible focus, chart alternatives, contrast and keyboard verification are required for every prototype. |
| Local workspace | Dashboard/watchlist/workloads/updates/alerts use validated browser-local storage, cross-tab updates and backup/restore; no mandatory sign-in. Preserve access and privacy; do not rebrand or migrate storage in previews. |

### Existing route families to keep reachable

These are existing destinations, not routes added by P12. The preview serves only its own homepage/assets/data. Use `context.platformUrl()` for navigation into a separately running existing platform.

| Family | Existing routes |
|---|---|
| Models/discovery | `/models`, `/models/[slug]`, `/providers/[provider]`, `/tiers/[tier]`, `/alternatives`, `/alternatives/[slug]`, `/tools/llm-selector` |
| Pricing | `/pricing`, `/pricing/cheapest-models`, `/pricing/image-models`, `/pricing/video-models`, `/pricing/ai-subscriptions`, `/pricing/price-history`, `/cost/[slug]`, `/calculator` (existing calculator entry; subscriptions remain distinct from metered APIs) |
| Comparison | `/compare`, `/compare/[slug]`, `/compare/providers/[slug]`; workload/query-based handoff and saved comparisons |
| Intelligence | `/leaderboard`, `/best/[category]`, `/best-llms-for-coding`, `/best-open-weight-llms`, `/cheapest-llms-for-classification`, `/fastest-llms-tokens-per-second`, `/updates` |
| Tools | `/tools`, `/tools/token-counter`, `/tools/routing-simulator`, `/tools/cache-batch-calculator`, `/tools/budget-margin-calculator`, `/tools/agent-rag-calculator`, `/tools/rate-limit-calculator`, `/tools/self-hosting-calculator`, `/tools/embeddings-calculator`, `/tools/image-cost-calculator`, `/tools/video-cost-calculator`, `/tools/audio-voice-calculator`, `/tools/fine-tuning-calculator` |
| Application/workspace | `/playground`, `/dashboard`, `/watchlist`, `/workloads`, `/alerts`; local-first personal state and existing API-dependent limitations |
| Trust/company | `/about`, `/methodology`, `/contact`, `/enquiry`, `/advertise`, `/deals`, `/terms`, `/privacy-policy`; footer data links `/sitemap.xml`, `/llms.txt`, `/llms-full.txt` |
| Operational, not homepage navigation | `/admin`, `/api/*` Worker families; alert confirmation/management routes and SEO endpoints remain unchanged. Never expose admin access or activate external sends in a prototype. |

Preservation means complete homepage capabilities plus clear access to major existing platform functionality, not rebuilding all destination pages in each experiment. Shared source helpers may be reused where browser-safe; visual components are optional, not prescribed.

## Shared foundation and fair competition

Implementation and complete usage/acceptance instructions: [dev/prototypes/README.md](../../dev/prototypes/README.md). Standalone esbuild + Node HTTP server outside production import roots; no new dependency. Shared Node data adapter wraps existing canonical directory/comparison/timeline projections. A type-only mount contract leaves colors, fonts, navigation, layout, components, themes and motion to each author. Root package only adds opt-in `design:preview` and `design:check` commands. The runner fails clearly for unimplemented competitors rather than presenting placeholders as submissions.

All agents start from the **same frozen full foundation commit**, delivered in the Batch 6A PR/chat. Use separate branches/checkouts; do not branch off a moving main or another competitor. Baseline main `11133f166b2d9c8a01d27924374f83ad724761c3` is historical, not the foundation head. No empty prototype branches are created.

- A: `design/prototype-a-research-institution`, Codex Astra — Anthropic, Notion, Epoch AI, The Pudding.
- B: `design/prototype-b-digital-observatory`, Antigravity Neon — Active Theory, Locomotive, NASA Eyes.
- C: `design/prototype-c-intelligence-laboratory`, Antigravity Carbon — Hex, Observable, Dune, Artificial Analysis, Hugging Face.

References inspire original work; no cloning or proprietary assets. All three deliver a complete homepage, original identity/header/navigation, interactive discovery, canonical pricing, meaningful analytics, major feature access, both themes, desktop/tablet/mobile (320px minimum), keyboard support, reduced motion, accessible contrast and original interactions. No fabricated statistics, scores, pricing, testimonials or customer logos. Different data needs require one shared reviewed rebaseline; canonical source data/math never change within a competitor branch.

Compare three independently running local previews on ports 3101/3102/3103, each in its own checkout. Individual draft PRs and screenshot evidence support review without merging experiments into main. Existing permitted Cloud previews may be used after verifying configured access; no hosted URL or infrastructure is created by 6A.

## Delivery sequence and owner gates

| Batch | Scope | Status |
|---|---|---|
| 6A | Shared competitive prototype foundation | Implemented, review pending |
| 6B | Prototype A — The Research Institution | Unimplemented |
| 6C | Prototype B — The Digital Observatory | Unimplemented |
| 6D | Prototype C — The Intelligence Laboratory | Unimplemented |
| 6E | Comparative review and owner selection | Unimplemented; **owner approval required before 6F** |
| 6F | Winning design refinement | Unimplemented; **owner approval required before 6G** |
| 6G | Production design system and global shell | Unimplemented |
| 6H | Homepage and public pages | Unimplemented |
| 6I | Model discovery and detail pages | Unimplemented |
| 6J | Calculators and comparisons | Unimplemented |
| 6K | Workspace and application interfaces | Unimplemented |
| 6L | Advanced motion and visualization | Unimplemented |
| 6M | Responsive design and accessibility | Unimplemented |
| 6N | Final cross-model review and regression testing | Unimplemented; **owner final approval required before merge/release/deployment** |

Approval of a design is not authorization to provision paid resources or enable gated services. Existing merge/deployment and live-service gates remain. Batch 6A stops after delivering the foundation; no winner is selected and no prototype is implemented.

## Evidence and limitations

See PROGRESS for verified checks. The shared snapshot has 323 models and 42 timeline events. Catalog SHA-256 `91719e2137ec8a8c8e08236e30cd8219d60984a354e07d9f6e40368619276270`; deterministic data SHA-256 `2984102731a4ee9093d54557d92bb4831a4449aa2f485b95135fb048e6b1ec4b`.

Per-prototype startup/URL, interactive browser checks, six screenshots (1440×900, 768×1024, 390×844 in both themes), 320px operability, motion recording where supported, reduced-motion/accessibility checks, performance methods/results and limitations are mandatory in each prototype's REVIEW.md. These are future acceptance deliverables; 6A's unstyled diagnostics do not satisfy them.

Known P02 evidence gaps remain: 204 benchmark citations, 234 speed citations, 3 Gemma daily-token limits, limited verified fine-tuning coverage. P11 large hub payload work remains separate. No live production or provider/service verification is implied. No prototype screenshots, recording or hosted preview exist at 6A.
