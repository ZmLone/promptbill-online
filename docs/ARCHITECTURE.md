# Architecture and navigation

## Runtime
Next.js 15 App Router, React 19, TypeScript, Tailwind 4. next.config.ts uses output export; public HTML builds into out. Cloudflare Worker worker/index.ts serves API routes and assets using wrangler.jsonc. next/server is aliased to worker/http.ts there. npm run preview uses Wrangler after a build. next start is not the production architecture.

HYBRID.md contains runtime integration and operational guidance. It is complementary to this map. README.md is an old blog-kit description, not a current application overview. SETUP_README.md, CLEANUP_GUIDE.md and SEO_GEO_CLEANUP_NOTES.md have historical recipes including obsolete deployment references. README-CHARTS.md describes chart intent; validate current source before using examples. Do not apply old cleanup/deletion recipes automatically.

## Data flow
- src/data/models.json and live registry bridge → scripts/build-split-data.mjs → ignored public/data model index/details/full files.
- scripts/worker-catalog.mjs emits the worker catalog used by worker/catalog.ts. npm run data:build runs both.
- src/lib/catalog.ts normalizes server models and endpoint capabilities. catalogClient.ts holds client identity/lifecycle helpers and lazy fetches.
- src/lib/modelTypes.ts defines modalities and pricing units; weightAccess.mjs is shared with the data build.
- src/lib/pricingEngine.ts calculates standard/cache/batch/long-context costs. endpointPricing.ts evaluates hosting quotes.
- src/lib/ranking.ts defines reference workload value and comparable metric rules. leaderboardData.ts serializes ranking data.
- Price history lives in priceHistoryData.ts, priceHistoryArchive.ts and openrouterHistory.ts; source status and date remain important.

## Find the feature
| Feature | Primary source |
|---|---|
| Shared header/footer and mobile navigation | components/SiteShell.tsx, SiteShellIslands.tsx, SiteMobileNav.tsx |
| Main routes and responsive CSS | app/layout.tsx, globals.css, navigation.css |
| Directory and models | app/models/page.tsx, components/ModelsDirectoryClient.tsx, lib/modelDirectory.ts, app/models/[slug]/page.tsx |
| Model cost pages | app/cost/[slug]/page.tsx |
| Pricing and endpoint selection | components/LlmPricingTableClient.tsx, PricingHighlights.tsx, app/pricing |
| Compare hub and shared query | app/compare/QuerySelection.tsx, components/DynamicCompareClient.tsx |
| Pair reports | app/compare/[slug]/page.tsx, components/compare/CompareDetailWorkspace.tsx |
| Rankings | app/leaderboard/page.tsx, components/LeaderboardTableClient.tsx, lib/leaderboardData.ts |
| Tools | app/tools/page.tsx, components/TokenCounterClient.tsx, LlmSelectorClient.tsx, RoutingSimulatorClient.tsx |
| Inference | components/LLMPlayground.tsx, lib/playgroundEngine.ts, app/_api/playground/route.ts |
| Community voting | components/HomeCommunityPlayground.tsx, lib/communityPlayground.ts, votesClient.ts, votesServer.ts, app/_api/votes/route.ts |
| Saved workloads | app/workloads/page.tsx, components/Workloads.tsx |
| Personal workspace | components/PersonalWorkspace.tsx, app/dashboard, app/watchlist, app/updates |
| In-app model alerts | app/alerts, components/WorkspaceAlerts.tsx, lib/workspaceAlerts.ts, lib/catalogPriceAlerts.ts, lib/catalogAlternativeAlerts.ts |
| Managed webhook alerts | worker/alertWebhook.ts, worker/index.ts, db/alert-webhook.sql |
| Catalog timeline | lib/catalogUpdates.ts, lib/updateTimeline.ts, components/UpdatesTimeline.tsx, data/catalog-updates.json |
| Search metadata | lib/seo.ts, seoSchemas.ts, structured-data.ts, app/sitemap.ts, robots.ts, llms.txt and llms-full.txt |
| Registry/admin | app/admin, app/_api/admin, worker/registry.ts, lib/adminAuth.ts, liveRegistryBridge.ts |

Paths in the table are relative to src except worker paths. See PROGRESS for branch and verification status.

## Personal data contracts
lib/savedWorkloads.ts validates saved workload records for the workload page and dashboard count. Records contain an ID, name, model slug, per-request token counts, daily calls and the original 30-day cost estimate and assumptions. QuerySelection reads workloadInput/workloadOutput monthly totals into DynamicCompareClient. Totals persist in comparison URLs without application names or prompts.
Workspace storage lives in src/lib/workspaceStorage.ts. The browser-local promptbill-workspace-v2 record falls back to promptbill-watchlist-v1 and promptbill-workloads-v1 independently until each collection is written. Writes read current storage under a Web Lock where supported. Browser storage events refresh other tabs. A validated backup restore replaces both collections in one write. The Dashboard downloads, previews and restores local JSON backups. No account backend exists for these features.

/alerts uses dated catalog revisions and current lifecycle status for deprecations affecting watched models. lib/catalogPriceAlerts.ts ties reviewed before-and-after router quotes to immutable revisions. Both observations must match catalog history, and the newer quote must agree with the verified listing. The inbox checks the last 30 local calendar days. For watched models and saved workloads, price alerts apply a minimum percentage change to either rate, with exceptions for free-to-paid rates and estimated budget crossings. Workload impacts use the same saved traffic for both quotes, including retries and the saved currency conversion. Unsupported historical pricing terms leave the estimate unavailable. Consent, price threshold and dismissals use promptbill-alerts-v1. The inbox reads watches, workloads and alert settings across tabs. Workspace backups contain workloads and watches.

The email section of /alerts uses /api/alert-email on the Worker. It collects explicit consent for one actively tracked model from the local watchlist or a saved workload, and one alert type. The consent version distinguishes individual deprecations, weekly deprecation digests, individual reviewed price changes, workload budget crossings and reviewed successor changes. D1 stores the price threshold for price subscribers, and all subscriptions require email confirmation. The public build generates deprecation events and reviewed before-and-after rate quotes using the same catalog builders as the in-app inbox. For price emails, the scheduled handler uses the UTC 30-day window and compares the larger absolute rate change against the saved threshold. Individual alerts claim a delivery by recipient and event. Weekly digests use the previous completed UTC week and claim a delivery by recipient and week. Email is disabled by default and requires explicit activation. It uses a separate D1 binding, credentials and sender, with setup and retention details in [HYBRID](../HYBRID.md). Budget subscriptions store a separately consented snapshot of six numeric pricing and budget inputs in D1. The Worker uses the in-app standard-rate calculation and context exclusions to detect a crossing on a reviewed pair. Workload names, IDs, history and in-app preferences stay local. The isolated confirmation and management pages accept signed links via fragments, require an explicit POST and omit site analytics.

lib/catalogAlternativeAlerts.ts links reviewed direct successor changes to dated revisions. The current successor must be active, preserve the original's listed capabilities and limits, and share a verified OpenRouter listing. An alert applies to the original watched model or a saved workload whose request fits documented context and output limits and uses standard requests without cache or batch. An unknown output limit is shown explicitly for a watched model. Revisions document catalog links between models. Endpoint access and request requirements still need checking before switching. Workspace tracking and successor email enrollment also admit inactive text originals with a direct active successor. Subscribers can sign up while a text model is actively tracked so the first reviewed successor change can reach them. The generated Worker alert data carries the same reviewed events and enrollment slugs as the workspace, and the scheduled handler applies the UTC age and consent cutoffs before its standard delivery claim.

Managed webhooks use the same generated public catalog evidence for individual deprecation, standard-rate price and successor events. The Worker reads private operator-provisioned receiver records and checks possession of each receiver's key before sending signed JSON. Each opt-in covers one model and category. A dedicated D1 binding stores opt-outs and per-receiver delivery claims. No public API accepts a receiver URL. See [HYBRID](../HYBRID.md#managed-webhook-alerts) for activation and the receiver protocol.

PersonalWorkspace compares saved watch snapshots with the text catalog on visit. A snapshot changes only after explicit review succeeds. An unreadable workload collection leaves the watchlist usable and makes the dashboard workload count unavailable. The dashboard links directly to snapshot review on /updates. Workloads use savedWorkloads.ts and the shared pricing engine for cache hits, batch share and retries. A workload keeps its first USD estimate, date and usage assumptions. Monthly budgets and manual currency conversion are display settings. Comparison links send the model and monthly token totals.

The /updates static export builds the public timeline from release records, the price changelog, dated per-host rate observations and reviewed catalog revisions. To add a benchmark, specification, endpoint or lifecycle entry, record the model slug, before/after change and immutable source revision in data/catalog-updates.json. The revision's publication date is distinct from a provider's effective date. The timeline only compares rate observations within the same model, host and source. The client filters by local calendar day and exact watched slug. It tracks the previous /updates visit in a separate browser-local key and includes the previous visit day because events have day precision.

## Integrations and boundaries
- Cloudflare Worker runtime secrets configure admin, inference and contact. Read HYBRID.md for variable names. Never copy values into memory.
- Upstash Redis stores votes. Memory fallback resets across instances; persistent=true must be checked.
- Turso/libSQL can back registry/admin reads; reconcile DB and published files before enabling both.
- Gemini/OpenRouter handle inference; Turnstile and server rate limiting protect free usage.
- Contact can use webhook or Resend. GitHub admin publishing and registry sync can write remote files.
- .github/workflows contains sync-model-registry, IndexNow and cache warming. A main push is not proof of production deployment.

## Verification
Use Node 22/24 with type stripping available for tests. package.json is the command authority.
- npm ci for clean dependency installation when needed.
- npm run data:build then npm run type-check, or a full npm run build:next.
- env -u KV_REST_API_URL node --test src/lib/__tests__/*.test.ts for existing isolated tests on Linux. Confirm test configuration cannot reach live write services.
- npm run test:pricing and related scripts for targeted calculations.
- npm run audit:search after export; audit:duplicates for identity changes.
- Use browser tests for changed user workflows at 390 and 1440 pixels, expanding when needed. Existing /tmp scripts are disposable and not a durable test suite.
- Avoid next dev/build overlap in a checkout. Generated outputs and public/data are ignored and must be rebuilt in a new workspace.
- No production API charge, email send, vote mutation or admin publishing is needed for ordinary local verification.
