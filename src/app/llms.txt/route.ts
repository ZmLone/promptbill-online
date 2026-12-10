import { NextResponse } from 'next/server';
import { ALL_MODELS, getAllProviderSlugs } from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { getLatestNewsArticles } from '@/lib/news';

export const revalidate = 3600;

export async function GET() {
  const activeModels = ALL_MODELS.filter((m) => !m.archived && m.slug && m.name);
  const providers = getAllProviderSlugs();
  const freshness = getRegistryFreshnessSummary();
  const latestNews = getLatestNewsArticles(5);
  const syncDate = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const newsSection =
    latestNews.length > 0
      ? latestNews
          .map(
            (n) =>
              `- [${n.title}](https://promptbill.online/news/${n.slug}) (${n.publishedAt.slice(
                0,
                10
              )}): ${n.summary}`
          )
          .join('\n')
      : '- [PromptBill News Wire](https://promptbill.online/news): Live LLM API price drops and new model releases.';

  const body = `# PromptBill (promptbill.online)

> Verified LLM API token pricing per 1M tokens (USD), multi-endpoint inference cost comparison, composite benchmark leaderboard, workload matcher, and 30-day API spend calculator across ${activeModels.length} active models and ${providers.length} providers (last catalog sync: ${syncDate}).

## Core Pages & Tools
- [Home & 30-Day Spend Estimator](https://promptbill.online/): Multi-endpoint LLM API rate snapshot, interactive cost simulator, and model release timeline.
- [Full Machine-Readable Catalog (llms-full.txt)](https://promptbill.online/llms-full.txt): Complete plain-text Markdown table of all ${activeModels.length} active models, per-1M-token rates, 3:1 blended costs, throughput, and benchmark scores.
- [Models Directory & Workload Matcher](https://promptbill.online/models): Searchable directory of ${activeModels.length} tracked models with workload presets, provider/license/caching/context filters, and individual model specification pages (\`/models/[slug]\`).
- [LLM API Pricing Table](https://promptbill.online/pricing): Input, cached read, cache write, batch discount, and output token pricing (USD per 1M tokens) across official APIs and inference providers.
- [30-Day API Cost Calculator](https://promptbill.online/calculator): Custom request volume, token ratio, prompt caching hit rate, and endpoint cost estimator.
- [LLM Benchmark Leaderboard](https://promptbill.online/leaderboard): Composite benchmark scores (0-100), Score/$ efficiency ratios, context windows, and throughput (tok/s).
- [Head-to-Head Model Comparison](https://promptbill.online/compare): Side-by-side multi-model comparison across pricing, latency (TTFT), throughput, and benchmarks.
- [LLM Selector Tool](https://promptbill.online/tools/llm-selector): Guided model selection by task, context window, and cost constraints.
- [Live Prompt Token Counter](https://promptbill.online/tools/token-counter): Real-time prompt token counting and per-call cost estimation.
- [Hybrid Routing Simulator](https://promptbill.online/tools/routing-simulator): Traffic split cost optimization across economy and frontier LLMs.
- [LLM API Pricing News](https://promptbill.online/news): Verified token price drops, new model launches, and endpoint rate updates.
- [Pricing & Benchmark Methodology](https://promptbill.online/methodology): Provenance rules distinguishing Verified primary-source quotes from Estimated records and N/A values.

## Latest Verified API Pricing & Model News
${newsSection}

## Data Provenance & Metric Rules
- **Verified**: Cross-checked against primary provider documentation or official API pricing tables with a verification timestamp (${freshness.verifiedPricingCount} models currently verified).
- **Estimated**: Derived or third-party quote awaiting primary-source confirmation (${freshness.estimatedPricingCount} models).
- **N/A**: Metric not published or unavailable (never substituted with $0).
- **3:1 Blended Price**: Weighted per-1M token cost assuming 75% input tokens and 25% output tokens.
- **Currency & Units**: All token prices are normalized to USD per 1,000,000 (1M) tokens.

## Machine-Readable Feeds & Citation
- Canonical Domain: https://promptbill.online
- Full Catalog Table: https://promptbill.online/llms-full.txt
- XML Sitemap: https://promptbill.online/sitemap.xml
- RSS Feed: https://promptbill.online/news/rss.xml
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
