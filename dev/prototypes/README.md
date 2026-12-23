# Competitive homepage preview contract

Batch 6A provides infrastructure and diagnostics only. No homepage prototype or visual identity is implemented. The internal concept is **The AI Observatory**; the company remains PromptBill and the domain remains promptbill.online. The former Linear-inspired direction is superseded.

## Start the foundation

From the repository root with the existing lockfile dependencies installed:

```sh
npm run design:preview
```

Open **http://127.0.0.1:3100/** locally. This renders an unstyled diagnostic page, not a homepage. Stop with Ctrl-C. Restart after source or data edits; there is no HMR. `npm run data:build` is not needed for this harness. `npm run type-check` checks the TypeScript contract; `npx eslint dev/prototypes --max-warnings 0` checks the harness. Run `npm run design:check` while the harness is running for data/pricing/HTTP isolation checks.

The default bind address is loopback. For an explicitly configured Cloud HTTP preview use `--host 0.0.0.0 --port PORT` and the environment's verified portal URL; never invent a hosted URL or provision a service. Batch 6A has no hosted preview. Keep this development server private; robots directives are not access control. Local access requires a browser on this machine or an existing permitted tunnel. No Cloud portal or infrastructure is changed here.

## Why a standalone esbuild harness

`dev/prototypes/` sits outside Next's `src/app/`, `public/` and Worker entrypoints. It reuses installed esbuild, React and TypeScript, with no new dependency, lockfile, production config or deployment target. Next's production import graph does not reference the harness. No build hook exports its files; outputs live under ignored `node_modules/.cache/design-preview/`. A dedicated server serves only `/`, `/snapshot.json`, `/robots.txt` and emitted browser assets; everything else is 404, including platform pages, APIs and repository files. All responses carry `X-Robots-Tag: noindex, nofollow, noarchive`; HTML has matching metadata and robots disallows everything.

This avoids development routes that could accidentally enter Next's static export, sitemap, search or production navigation. It also avoids sharing a shell, CSS, theme or animation library. There is no analytics, external polling, vote endpoint, email/webhook handler or paid infrastructure. No automatic live playground calls occur.

## Mount and data contract

Each competitor creates **only its own** `dev/prototypes/{a|b|c}/main.tsx` and exports:

```tsx
import { createRoot } from 'react-dom/client';
import type { MountPrototype } from '../shared/contract';
import { App } from './App'; // authored by that competitor
import './styles.css';

export const mount: MountPrototype = (root, context) => {
  createRoot(root).render(<App context={context} />);
};
```

The harness fetches the same snapshot before mounting. `PreviewContext` contains:

| Field | Meaning |
|---|---|
| `prototype` | `a`, `b`, `c` (or the foundation diagnostic) |
| `snapshot.models` | Existing `DirectoryModel` projections from `buildDirectoryModel` for **all included** catalog records; filter active lifecycle explicitly where appropriate |
| `snapshot.comparisonModels` | Existing `CompareModelProjection` objects, including endpoint rates, cache/batch/long-context terms, capabilities, licensing and evidence |
| `snapshot.timeline` | Existing `buildCatalogTimeline` results: releases, reviewed changes and source-qualified historical observations |
| `snapshot.releases` | Model slug, recorded release date and update date; these are different from verification dates |
| `snapshot.metadata` | Baseline main SHA, current checkout SHA, catalog SHA-256, deterministic projection-data SHA-256 |
| `platformUrl('/models')` | Absolute link to the separately running platform (default `http://localhost:3000`); absolute site paths only |

`shared/data.ts` is a Node-only adapter. The runner bundles it and runs it from an empty cache cwd, selecting catalog.ts's **existing bundled versioned fallback** instead of stale generated `public/data` or remote Turso. It calls synchronous existing accessors; it does not load `.env`, fetch live data, or change normalization. The child has no inherited environment. Data serialization happens once on startup, without timestamps or random values in the data digest. The checkout SHA may differ across competing branches; `catalogSha256` and `dataSha256` must match the foundation's recorded values. A dirty checkout is possible: record `git status --short` and any changes in the review evidence.

Browser utilities in `shared/client.ts` re-export the existing `evaluateModelForCompareWorkload`, `buildComparisonMatrix`, `formatCurrency` and their types. For pricing use these canonical functions and their returned unknown/context/evidence states. They transitively use the existing pricing/endpoint math, including PR #40's monthly-ratio correction. Do not write a second pricing formula. Pass monthly totals, cache/batch percentages and actual per-call counts when known; absent per-call counts use the engine's documented reference shape and do not prove real context fit. Restrict text-token estimation to appropriate billing units. Use canonical multimodal engines/data builders if extending beyond text; do not convert non-text units to tokens.

Server imports (`catalog.ts`, Turso, liveRegistryBridge or `src/data`) in browser bundles fail startup. Import `PreviewSnapshot` as a **type**; consume `context.snapshot` rather than embedding raw models. The adapter preserves existing evidence gaps; displaying an available number does not make it verified. Unknown is not zero, verified free differs from missing, unsupported differs from unknown. Benchmark comparisons need their own metric/unit/source; do not fabricate scores, usage, customer logos, testimonials or popularity. Every analytical visualization must state its source, date, units, scope and uncertainty and offer a readable nonvisual equivalent.

If a genuinely necessary extra field is missing, propose a small projection extension for **all three branches**, then rebaseline all competitors to the same new foundation commit. Never silently grant one branch different data.

## Independent work and comparison

Foundation baseline main: `11133f166b2d9c8a01d27924374f83ad724761c3` (verified remote main during Batch 6A). The foundation commit is the exact reviewed head of `design/p12-competitive-prototype-foundation` delivered with this batch, **not** the historical main SHA and not a moving main branch. The owner/reviewer must freeze one full 40-character foundation SHA in the three assignments before work begins.

For each agent, in a clean checkout, fetch and verify that agreed SHA before creating its branch. Do not create branches until work starts:

```sh
git fetch origin
# Substitute the same full foundation SHA from the Batch 6A delivery in every checkout.
FOUNDATION_SHA=<full-foundation-commit-sha>
git show --no-patch --format=fuller "$FOUNDATION_SHA"
git switch -c design/prototype-a-research-institution "$FOUNDATION_SHA"
# Other independent checkouts use ONE of these instead:
# git switch -c design/prototype-b-digital-observatory "$FOUNDATION_SHA"
# git switch -c design/prototype-c-intelligence-laboratory "$FOUNDATION_SHA"
```

| Batch / identity | Assigned model | Inspiration (original work, no proprietary assets) | Entry / command / local URL |
|---|---|---|---|
| 6B · A — The Research Institution | Codex Astra | Anthropic, Notion, Epoch AI, The Pudding; editorial, scientific, elegant | `a/main.tsx`; `npm run design:preview -- --prototype a --port 3101`; `http://127.0.0.1:3101/` |
| 6C · B — The Digital Observatory | Antigravity Neon | Active Theory, Locomotive, NASA Eyes; immersive, cinematic, exploratory | `b/main.tsx`; `npm run design:preview -- --prototype b --port 3102`; `http://127.0.0.1:3102/` |
| 6D · C — The Intelligence Laboratory | Antigravity Carbon | Hex, Observable, Dune, Artificial Analysis, Hugging Face; interactive, analytical | `c/main.tsx`; `npm run design:preview -- --prototype c --port 3103`; `http://127.0.0.1:3103/` |

These commands deliberately fail until the corresponding entry exists. No prototype branches or placeholder homepages were created in 6A. Assigned models are owner instructions for subsequent work; 6A has not invoked or verified those model environments.

Use three separate checkouts/worktrees of the **individual** prototype branches, each with its own locked dependencies, on ports 3101/3102/3103. Open three browser tabs side by side; do not merge experimental implementations together or into main. Each branch gets its own draft PR and evidence. For pre-existing platform links, optionally run `npm run dev -- --hostname 127.0.0.1 --port 3000` in a separate unchanged baseline checkout. Or pass `--platform-url http://127.0.0.1:3000` to each harness. The preview is a homepage replacement only; existing destination pages remain their production implementations. Worker-only APIs are not emulated by Next dev; do not enable live backends to make a demo work.

Keep visual assets, CSS, components, fonts and any optional visual dependency package/lockfile under the competitor's own directory (with an isolated local package if needed). The harness resolves imports from the entry's directory. Use existing root React; do not install a second incompatible React. Do not alter root dependencies/lockfile for prototype-specific libraries. esbuild handles CSS imports and local SVG/PNG/WebP/WOFF/WOFF2 imports; it does not implicitly copy `public/` or run Tailwind/PostCSS/Next plugins. Author plain CSS or configure any extra tooling only within that competitor's directory. No shared colors, typography, navigation, layout, animation or visual components are imposed.

## Equal acceptance criteria

Every prototype must deliver a complete homepage with original identity, distinctive header/navigation, interactive model discovery (including useful empty/unknown states), functional pricing estimation, meaningful analytical visualization and access to major existing platform features inventoried in [the phase document](../../docs/phases/P12-design.md). Preserve existing data/evidence, lifecycle, pricing, comparison/workload handoff and privacy semantics. Community/playground capabilities can link to the existing platform; mark API-dependent functionality honestly and do not fabricate live responses or votes.

Each must supply light and dark themes, original motion/interactions with reduced-motion alternatives, keyboard operation and visible focus, accessible contrast, and desktop/tablet/mobile behavior down to **320px**. Theme mechanism and all visual choices belong to each prototype. Do not import production global CSS or SiteShell by default as a competitive constraint.

Do not modify `src/`, catalog sources, canonical engines, Worker/infrastructure, production brand, domain, search/sitemap/navigation or root dependency versions. No production assets may import a prototype. No deploy, merge, live email/webhook/polling activation or paid dependencies/services.

## Required review evidence for each prototype

Commit a concise review report under `dev/prototypes/{id}/REVIEW.md`, linking screenshots/recordings in that branch's own evidence directory. Record:

- Exact full foundation SHA, prototype head SHA, clean/dirty status, startup command, actual verified local URL (or verified existing permitted hosted preview URL), platform-link startup/access instructions and runtime/tool versions.
- Interactive browser checks: discovery search/filter/empty state/reset, model and workload changes with canonical cost result, navigation and all major feature links, analytical controls, theme toggle and reload. Record browser errors, failed requests and unsupported API-dependent flows.
- **Six screenshots**: 1440×900 desktop, 768×1024 tablet, 390×844 mobile, each in light and dark. Name `desktop-light.png`, `desktop-dark.png`, `tablet-light.png`, `tablet-dark.png`, `mobile-light.png`, `mobile-dark.png`; state whether full-page or viewport. Check 320px minimum separately for overflow and operability. Capture both themes explicitly; do not infer one from a system setting.
- Motion demonstration or recording where supported, with the exact artifact path. If unavailable, state why and describe manually verified interactions; do not claim a recording exists. Also emulate `prefers-reduced-motion: reduce`, verify alternate states/controls and capture evidence. No critical information can depend solely on motion, hover, canvas or color.
- Keyboard Tab/Shift-Tab/Enter/Space/Escape, dialog/menu focus management and return, labels/landmarks, readable chart equivalent, contrast measurements (WCAG AA: normal text 4.5:1; large text and UI boundaries 3:1), zoom, theme contrast and any accessibility tooling/manual limits. Report actual failures honestly; automation alone is not a screen-reader audit.
- Performance: cold-start/build time, emitted JS/CSS and image/font byte sizes, browser load timings and any Lighthouse/Web Vitals measurements actually taken. Use the same browser/device/network settings for all three; label development measurements and avoid production-performance claims. State measurement method, known limitations and remaining regressions.

Foundation diagnostics are not a design submission and do not satisfy these screenshot/theme/motion requirements. No prototype preview, screenshots, recording, accessibility approval or winning design is claimed by Batch 6A.
