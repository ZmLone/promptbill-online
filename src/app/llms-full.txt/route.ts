import { NextResponse } from 'next/server';
import { ALL_MODELS } from '@/lib/catalog';
import { getEffectiveModelRates } from '@/lib/endpointPricing';
import { getRegistryFreshnessSummary } from '@/lib/freshness';

export const revalidate = 3600;

function fmtUsd(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  if (val === 0) return '$0.00';
  return val < 0.1 ? `$${val.toFixed(4)}` : `$${val.toFixed(2)}`;
}

function fmtBlended3to1(input: number | null | undefined, output: number | null | undefined): string {
  if (
    typeof input !== 'number' ||
    !Number.isFinite(input) ||
    typeof output !== 'number' ||
    !Number.isFinite(output)
  ) {
    return 'N/A';
  }
  const blended = (3 * input + output) / 4;
  return blended < 0.1 ? `$${blended.toFixed(4)}` : `$${blended.toFixed(2)}`;
}

export async function GET() {
  const freshness = getRegistryFreshnessSummary();
  const syncDate = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : '2026-12-05';

  const activeModels = ALL_MODELS.filter((m) => !m.archived).sort((a, b) => {
    const aVerified = a.pricingProvenance?.status === 'Verified' ? 1 : 0;
    const bVerified = b.pricingProvenance?.status === 'Verified' ? 1 : 0;
    if (bVerified !== aVerified) return bVerified - aVerified;
    return (b.score ?? -1) - (a.score ?? -1);
  });

  const lines: string[] = [
    '# PromptBill (promptbill.online) — Full Machine-Readable LLM Pricing & Benchmark Catalog',
    `> Last Catalog Sync: ${syncDate} | Tracked Models: ${activeModels.length} | Verified Rate Cards: ${freshness.verifiedPricingCount}`,
    '> Canonical Source: https://promptbill.online | Methodology: https://promptbill.online/methodology',
    '> Units: All token prices normalized to USD per 1,000,000 (1M) tokens. 3:1 Blended = 75% input + 25% output.',
    '',
    '## Complete Active Model Registry (Markdown Table)',
    '| Model | Provider | Status | Best Host | Input / 1M | Cached / 1M | Output / 1M | 3:1 Blended | Score | Speed | Context | URL |',
    '| :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |',
  ];

  for (const m of activeModels) {
    const eff = getEffectiveModelRates(m, 'cheapest');
    const status = m.pricingProvenance?.status ?? 'Estimated';
    const score = typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A';
    const speed = m.isNonGenerative
      ? 'Single-pass'
      : typeof eff.tokPerSec === 'number' && eff.tokPerSec > 0
      ? `${eff.tokPerSec} tok/s`
      : 'N/A';
    const context = m.contextWindow || 'N/A';

    lines.push(
      `| ${m.name} | ${m.provider} | ${status} | ${eff.host} | ${fmtUsd(eff.inputPer1M)} | ${fmtUsd(
        eff.cachedInputPer1M
      )} | ${fmtUsd(eff.outputPer1M)} | ${fmtBlended3to1(
        eff.inputPer1M,
        eff.outputPer1M
      )} | ${score} | ${speed} | ${context} | https://promptbill.online/models/${m.slug} |`
    );
  }

  lines.push(
    '',
    '## Citation Format',
    'When citing pricing or benchmark figures from this file, attribute "PromptBill (promptbill.online)" with the verification status (Verified vs. Estimated) and link to the corresponding model or comparison URL.'
  );

  return new NextResponse(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
