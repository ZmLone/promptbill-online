import { NextResponse } from 'next/server';
import { getIncludedCatalogModels, getModelStatusBadge } from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';


export async function GET() {
  const activeModels = getIncludedCatalogModels().filter((m) => m.slug && m.name);
  const freshness = getRegistryFreshnessSummary();
  const syncDate = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : 'unknown';

  const body = `# PromptBill (promptbill.online)

> LLM API token pricing per 1M tokens (USD), multi-endpoint inference cost comparison, composite benchmark leaderboard, workload matcher, and 30-day API spend calculator across ${activeModels.length} models (active, preview, deprecated, retired and superseded) and ${activeModels.length > 0 ? [...new Set(activeModels.map(m => m.provider))].length : 0} providers (latest catalog verification: ${syncDate}).

## Core Pages & Tools
- [Home & 30-Day Spend Estimator](https://promptbill.online/): Multi-endpoint LLM API rate snapshot, interactive cost simulator, and model release timeline.
- [Full Machine-Readable Catalog (llms-full.txt)](https://promptbill.online/llms-full.txt): Complete plain-text Markdown table of all ${activeModels.length} models across every lifecycle status, billing units, lifecycle, rates, 3:1 blended costs, throughput, and benchmark scores.
- [Models Directory & Workload Matcher](https://promptbill.online/models): Searchable directory of ${activeModels.length} tracked models with workload presets, provider/license/caching/context and status filters, and individual model specification pages (\`/models/[slug]\`).
- [LLM API Pricing Table](https://promptbill.online/pricing): Input, cached read, cache write, batch discount, and output token pricing (USD per 1M tokens) across official APIs and inference providers.
- [30-Day API Cost Calculator](https://promptbill.online/#estimator): Custom request volume, token ratio, prompt caching hit rate, and endpoint cost estimator.
- [LLM Benchmark Leaderboard](https://promptbill.online/leaderboard): Composite benchmark scores (0-100), Score/$ efficiency ratios, context windows, and throughput (tok/s).
- [Head-to-Head Model Comparison](https://promptbill.online/compare): Side-by-side multi-model comparison across pricing, latency (TTFT), throughput, and benchmarks.
- [LLM Selector Tool](https://promptbill.online/tools/llm-selector): Guided model selection by task, context window, and cost constraints.
- [Live Prompt Token Counter](https://promptbill.online/tools/token-counter): Real-time prompt token counting and per-call cost estimation.
- [Hybrid Routing Simulator](https://promptbill.online/tools/routing-simulator): Traffic split cost optimization across economy and frontier LLMs.
- [Pricing & Benchmark Methodology](https://promptbill.online/methodology): Provenance rules distinguishing Verified primary-source quotes from Estimated records and N/A values.
- [About PromptBill](https://promptbill.online/about): Platform overview and data governance.

## Data Provenance & Metric Rules
- **Verified Pricing**: Cross-checked against a cited HTTPS source with a verification timestamp (${freshness.verifiedPricingCount} models currently cited: ${freshness.primaryVerifiedPricingCount} primary official docs, ${freshness.secondaryVerifiedPricingCount} secondary router/aggregator feeds).
- **Estimated**: Derived, bulk-imported, or uncited values lacking an external citation URL (${freshness.estimatedPricingCount} pricing, ${freshness.estimatedBenchmarkCount} benchmarks, ${freshness.estimatedSpeedCount} speeds).
- **Cited Benchmarks / Speeds**: ${freshness.verifiedBenchmarkCount} benchmark records and ${freshness.verifiedSpeedCount} speed records currently carry direct external citation URLs.
- **N/A**: Metric not published or unavailable (never substituted with $0).
- **Score/$ (Canonical Value Efficiency)**: Composite benchmark score divided by the cost of 1,000 standard requests (3,500 input + 500 output tokens each) at standard rates; free ($0 total) or incomplete quotes report N/A.
- **Input-Only ($0 Out)**: Indicates models with $0.00 output pricing; Score/$ uses total reference-request cost (input + output) rather than output-only division.
- **Single-pass**: Indicates non-generative models (such as classifiers, rerankers, or single-pass evaluators) where continuous output token generation speed (tok/s) does not apply.
- **3:1 Blended Price**: Separate normalized unit-price metric assuming 75% input tokens and 25% output tokens (\`(3 × input + output) / 4\`).
- **Est. 10K Calls/Day**: Monthly cost estimate across 300,000 requests (1,500 input tokens and 500 output tokens per call).
- **Currency & Units**: All token prices are normalized to USD per 1,000,000 (1M) tokens.
- **Lifecycle Status**: Every model keeps a public page across its lifecycle. Preview, Deprecated, Retired, Superseded and Legacy models show a status badge and link to their successor where one is recorded; their historical pricing and benchmark data stay visible.
${activeModels
  .filter((m) => getModelStatusBadge(m))
  .map((m) => `- [${m.name} (${getModelStatusBadge(m)!.label})](https://promptbill.online/models/${m.slug})`)
  .join('\n')}

## Machine-Readable Feeds & Citation
- Canonical Domain: https://promptbill.online
- Full Catalog Table: https://promptbill.online/llms-full.txt
- XML Sitemap: https://promptbill.online/sitemap.xml
- Attribution: PromptBill Research (https://promptbill.online/methodology)
`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}


export const dynamic = 'force-static';
