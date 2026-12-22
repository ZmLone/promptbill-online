# P00 — Establish an evidence-based issue inventory and usage baseline.

Status PARTIAL. Dependencies — None.

## Tasks

- **P00-01 · COMPLETED** — Full route, API, schema, storage, and data-pipeline inventory reconciled:
  - **Public App Router pages (41 routes):** core (`/`, `/calculator` redirect, `/about`, `/methodology`, `/contact`, `/enquiry`, `/advertise`, `/deals`, `/privacy-policy`, `/terms`), pricing (`/pricing`, `/pricing/cheapest-models`, `/pricing/ai-subscriptions`, `/pricing/image-models`, `/pricing/video-models`, `/pricing/price-history`), models & cost (`/models`, `/models/[slug]`, `/cost/[slug]`, `/providers/[provider]`), compare (`/compare`, `/compare/[slug]`, `/compare/providers/[slug]`), rankings & discovery (`/leaderboard`, `/best/[category]`, `/best-llms-for-coding`, `/best-open-weight-llms`, `/cheapest-llms-for-classification`, `/fastest-llms-tokens-per-second`, `/tiers/[tier]`), tools (`/tools`, `/tools/token-counter`, `/tools/llm-selector`, `/tools/routing-simulator`, `/tools/cache-batch-calculator`, `/tools/budget-margin-calculator`, `/tools/agent-rag-calculator`, `/tools/rate-limit-calculator`, `/tools/self-hosting-calculator`), playground (`/playground`), workspace (`/dashboard`, `/watchlist`, `/workloads`, `/updates`, `/alerts`), and `/admin`.
  - **SEO/discovery endpoints (5):** `sitemap.ts`, `robots.ts`, `llms.txt`, `llms-full.txt`, `.well-known/security.txt`.
  - **Worker API routes (14 in `src/app/_api/` + `worker/index.ts`):** `/api/health`, `/api/votes`, `/api/playground`, `/api/contact`, `/api/pricing-history`, `/api/cron/sync-openrouter-prices`, `/api/sync-openrouter-history`, `/api/indexnow`, 6 `/api/admin/*` routes, plus disabled-by-default `/api/alert-email/*`.
  - **Schemas & pipelines:** `src/data/models.json` + `catalog-updates.json` + `priceHistory*.ts` → `scripts/build-split-data.mjs` & `scripts/worker-catalog.mjs` → `public/data/*`; D1 schemas (`db/schema.sql`, `db/alert-email*.sql`, `db/alert-webhook.sql`); local workspace storage (`promptbill-workspace-v2`, `promptbill-alerts-v1`).
  - **Confirmed defects recorded & fixed in this batch:** (1) High / P01-04: duplicate output-only `score / outputPer1M` value logic in `src/app/page.tsx`, `src/lib/modelRegistry.ts`, `src/app/providers/[provider]/page.tsx`, and `src/app/models/[slug]/page.tsx` → unified onto shared `workloadValue` (`src/lib/ranking.ts`); (2) High / P01-04 & P01-05: null-rate fallback to `$0` in `src/app/_api/playground/route.ts` `costFor()` → guarded to return `null` when required rates are missing; (3) High / P02-04: incomplete canonical license/lifecycle normalization → added `src/lib/modelLicense.ts` reusing conservative Self-Hosting Calculator classification and wired `CatalogModel.licenseInfo`.

- **P00-02 · PENDING** — Establish privacy-conscious analytics baseline for calculation completion, workloads saved, change review, return within seven days and four-week repeat use. Segment operators from researchers. Exclude prompts, keys and filenames. Track discrepancies, muted alerts and unsubscribes.

## Acceptance and verification
An issue inventory names affected source, evidence, severity and acceptance tests. Analytics must distinguish real observed usage from estimates.

## Decisions and unresolved issues
The detailed earlier audit artifact exists only outside Git at /workspace/PromptBill-audit.md in this environment. Core findings are migrated here and in P01; do not require that artifact for recovery. Competitor research was public-page review, not verification of private dashboards or delivery quality.

## Competitor findings preserved
Public review suggested borrowing personalized alerts/digests from [LLM Price Watch](https://llmpricewatch.com/), capability filters/releases and later MCP from [Price Per Token](https://pricepertoken.com/), URL pins from [LLM Prices](https://llmprices.dev/), canonical identity/capabilities from [Models.dev](https://models.dev/), task/usage breakdowns from [OpenRouter rankings](https://openrouter.ai/rankings), fallback/price/latency policy controls from [OpenRouter routing](https://openrouter.ai/docs/features/provider-routing), task evidence from [LLM Stats](https://llm-stats.com/), reproducible calculators from [Helicone](https://www.helicone.ai/llm-cost), and sortable rates from [LLM Price Check](https://llmpricecheck.com/). These are historical research observations, not current independent verification or a requirement to copy every feature.

The product should answer which model fits, what it costs for this workload, whether comparable results cost less, what changed since the last visit, and where avoidable spending occurs. Measure retained useful actions and financial correctness rather than daily visits alone.
