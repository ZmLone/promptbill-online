import { pricingUnitLabel } from '@/lib/modelTypes';
import { NextResponse } from 'next/server';
import { getIncludedCatalogModels, getModelLifecycleKey } from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { formatTokenPrice } from '@/lib/formatPrice';
import { normalizeProvider } from '@/lib/taxonomy';


export async function GET() {
  const activeModels = getIncludedCatalogModels().filter((m) => m.slug && m.name);
  const freshness = getRegistryFreshnessSummary();
  const syncDate = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : 'unknown';

  const sortedModels = [...activeModels].sort((a, b) => {
    const scoreDiff = (Number(b.score) || -1) - (Number(a.score) || -1);
    if (scoreDiff !== 0) return scoreDiff;
    return a.name.localeCompare(b.name);
  });

  const modelRows = sortedModels
    .map((m) => {
      const name = String(m.name);
      const provider = normalizeProvider(m.provider).name;
      const unit = m.pricingUnit ?? 'per_1m_tokens';
      const inRate = formatTokenPrice(m.inputPer1M);
      const outRate = formatTokenPrice(m.outputPer1M);
      const cachedRate = m.cachedInputPer1M != null ? formatTokenPrice(m.cachedInputPer1M) : 'N/A';
      const blended3to1 =
        unit === 'per_1m_tokens' && typeof m.inputPer1M === 'number' && typeof m.outputPer1M === 'number'
          ? formatTokenPrice((3 * m.inputPer1M + m.outputPer1M) / 4)
          : 'N/A';
      const ctx = m.contextWindow ? String(m.contextWindow) : 'N/A';
      const speed = m.isNonGenerative
        ? 'Single-pass'
        : m.tokPerSec != null
          ? `${m.tokPerSec} tok/s`
          : 'N/A';
      const score = m.score != null ? String(m.score) : 'N/A';
      const status = m.pricingProvenance?.status || 'Estimated';
      return `| [${name}](https://promptbill.online/models/${m.slug}) | ${provider} | ${getModelLifecycleKey(m)} | ${pricingUnitLabel(unit)} | ${inRate} | ${outRate} | ${cachedRate} | ${blended3to1} | ${ctx} | ${speed} | ${score} | ${status} | ${m.pricingProvenance?.lastVerified?.slice(0, 10) ?? 'N/A'} |`;
    })
    .join('\n');

  const body = `# PromptBill — Full LLM API Pricing, Caching & Benchmark Registry (${sortedModels.length} Models)

> Complete machine-readable catalog from PromptBill (https://promptbill.online), latest catalog verification ${syncDate}. Tracks API rates in USD per listed unit, prompt caching discounts, 3:1 blended rates, throughput (tokens/sec), context windows, and composite capability benchmarks across ${sortedModels.length} models across lifecycle states.

## Core Tools & Pages
- [Models Directory (${sortedModels.length} Models)](https://promptbill.online/models): Filterable catalog of LLM API rates, context windows, and benchmark scores.
- [LLM API Pricing Table](https://promptbill.online/pricing): Multi-endpoint input, cached read, cache write, batch, and output rates.
- [LLM Leaderboard](https://promptbill.online/leaderboard): Ranked comparison of quality scores, speed (tok/s), and price-to-performance efficiency.
- [Token Cost Calculator](https://promptbill.online/#estimator): Estimate monthly API spend with custom input/output token ratios, prompt cache hit rates, and batch discounts.
- [Head-to-Head Model Compare](https://promptbill.online/compare): Side-by-side pricing, latency, and benchmark comparisons.
- [LLM Workload Selector](https://promptbill.online/tools/llm-selector): Match coding, reasoning, agentic, and high-volume workloads to optimal models.
- [Methodology & Verification](https://promptbill.online/methodology): How PromptBill verifies official and third-party inference pricing.
## Complete Model Registry (${sortedModels.length} Models)
Use the linked model pages for endpoint details. The blended rate assumes 750,000 input and 250,000 output tokens. N/A means unavailable or inapplicable. Retired models are historical references.

| Model | Provider | Lifecycle | Unit | Input | Output | Cached input | 3:1 blend | Context | Speed | Score | Provenance | Price last checked |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${modelRows}

## Citation & Data Usage
- Canonical Domain: https://promptbill.online
- Concise Summary Index: https://promptbill.online/llms.txt
- Attribution: PromptBill Research (https://promptbill.online/methodology)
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


export const dynamic = 'force-static';
