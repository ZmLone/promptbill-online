import { NextResponse } from 'next/server';
import { ALL_MODELS } from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { getLatestNewsArticles, formatUsdPer1M } from '@/lib/news';
import { normalizeProvider } from '@/lib/taxonomy';

export const revalidate = 3600;

export async function GET() {
  const activeModels = ALL_MODELS.filter((m) => !m.archived && m.slug && m.name);
  const freshness = getRegistryFreshnessSummary();
  const syncDate = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const sortedModels = [...activeModels].sort((a, b) => {
    const scoreDiff = (Number(b.score) || -1) - (Number(a.score) || -1);
    if (scoreDiff !== 0) return scoreDiff;
    return a.name.localeCompare(b.name);
  });

  const latestNews = getLatestNewsArticles(12);

  const modelRows = sortedModels
    .map((m) => {
      const name = String(m.name);
      const provider = normalizeProvider(m.provider).name;
      const inRate = formatUsdPer1M(m.inputPer1M);
      const outRate = formatUsdPer1M(m.outputPer1M);
      const cachedRate = m.cachedInputPer1M != null ? formatUsdPer1M(m.cachedInputPer1M) : 'N/A';
      const blended3to1 =
        typeof m.inputPer1M === 'number' && typeof m.outputPer1M === 'number'
          ? formatUsdPer1M((3 * m.inputPer1M + m.outputPer1M) / 4)
          : 'N/A';
      const ctx = m.contextWindow ? String(m.contextWindow) : 'N/A';
      const speed = m.isNonGenerative
        ? 'Single-pass'
        : m.tokPerSec != null
          ? `${m.tokPerSec} tok/s`
          : 'N/A';
      const score = m.score != null ? String(m.score) : 'N/A';
      const status = m.pricingProvenance?.status || 'Estimated';
      return `| [${name}](https://promptbill.online/models/${m.slug}) | ${provider} | ${inRate} | ${outRate} | ${cachedRate} | ${blended3to1} | ${ctx} | ${speed} | ${score} | ${status} |`;
    })
    .join('\n');

  const newsLines =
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

  const body = `# PromptBill — Full Verified LLM API Pricing, Caching & Benchmark Registry (${sortedModels.length} Active Models)

> Complete machine-readable catalog from PromptBill (https://promptbill.online), last synced ${syncDate}. Tracks per-1M token API pricing (USD), prompt caching discounts, 3:1 blended rates, throughput (tokens/sec), context windows, and composite capability benchmarks across ${sortedModels.length} active large language models.

## Core Tools & Pages
- [Models Directory (${sortedModels.length} Live Models)](https://promptbill.online/models): Filterable catalog of LLM API rates, context windows, and benchmark scores.
- [LLM API Pricing Table](https://promptbill.online/pricing): Multi-endpoint input, cached read, cache write, batch, and output rates.
- [LLM Leaderboard](https://promptbill.online/leaderboard): Ranked comparison of quality scores, speed (tok/s), and price-to-performance efficiency.
- [Token Cost Calculator](https://promptbill.online/calculator): Estimate monthly API spend with custom input/output token ratios, prompt cache hit rates, and batch discounts.
- [Head-to-Head Model Compare](https://promptbill.online/compare): Side-by-side pricing, latency, and benchmark comparisons.
- [LLM Workload Selector](https://promptbill.online/tools/llm-selector): Match coding, reasoning, agentic, and high-volume workloads to optimal models.
- [LLM API Pricing News](https://promptbill.online/news): Verified token price drops, model launches, and endpoint rate updates.
- [Methodology & Verification](https://promptbill.online/methodology): How PromptBill verifies official and third-party inference pricing.

## Complete Active Model Registry (${sortedModels.length} Models)
| Model | Provider | Input / 1M | Output / 1M | Cached In / 1M | 3:1 Blended / 1M | Context | Speed | Score | Provenance |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${modelRows}

## Latest Verified API Pricing & Model News
${newsLines}

## Citation & Data Usage
- Canonical Domain: https://promptbill.online
- Concise Summary Index: https://promptbill.online/llms.txt
- Attribution: PromptBill Research (https://promptbill.online/methodology)
- RSS Feed: https://promptbill.online/news/rss.xml
- XML Sitemap: https://promptbill.online/sitemap.xml
`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
