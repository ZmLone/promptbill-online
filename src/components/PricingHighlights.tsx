import Link from 'next/link';
import type { CatalogModel } from '../lib/catalog';
import { isActivelyTrackedModel } from '../lib/catalogClient';
import { pricingUnitLabel } from '../lib/modelTypes';

function formatRate(rate: number, precision: number): string {
  return `$${rate.toFixed(precision)}`;
}

function ratePrecision(rate: number): number {
  return rate > 0 && rate < 0.01 ? 4 : 2;
}

export function PricingHighlights({ models }: { models: CatalogModel[] }) {
  const activeModels = models.filter(isActivelyTrackedModel);
  const cheapest = activeModels
    .flatMap(model => {
      const { inputPer1M, outputPer1M } = model;
      if (model.pricingUnit !== 'per_1m_tokens' || !inputPer1M || !outputPer1M || inputPer1M < 0 || outputPer1M < 0) return [];
      return [{ model, rate: inputPer1M * 0.8 + outputPer1M * 0.2 }];
    })
    .sort((a, b) => a.rate - b.rate)[0];
  const bestBenchmarked = activeModels
    .filter((model) => typeof model.score === 'number' && Number.isFinite(model.score))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  const latestDrop = activeModels
    .flatMap((model) => {
      const history = [...model.priceHistory].sort((a, b) => a.date.localeCompare(b.date));
      const prior = history.length > 1 ? history[history.length - 2] : null;
      const latest = history[history.length - 1];
      if (!prior || !latest) return [];
      const previousRate = (prior.inputPer1M + prior.outputPer1M) / 2;
      const currentRate = (latest.inputPer1M + latest.outputPer1M) / 2;
      if (previousRate <= 0 || currentRate >= previousRate) return [];
      return [{
        model,
        change: ((previousRate - currentRate) / previousRate) * 100,
        date: latest.date,
      }];
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.change - a.change)[0];

  const cards = [
    {
      label: 'Lowest paid rate · 80% in / 20% out, uncached',
      value: cheapest
        ? `${formatRate(cheapest.rate, ratePrecision(cheapest.rate))} ${pricingUnitLabel(cheapest.model.pricingUnit).replace(/^\$/, "")}`
        : 'Rates pending',
      detail: cheapest ? cheapest.model.name : 'No comparable token rates',
      href: cheapest ? `/models/${cheapest.model.slug}` : undefined,
    },
    {
      label: 'Top Benchmarked Model',
      value: bestBenchmarked ? `${bestBenchmarked.score} score` : 'Benchmarks pending',
      detail: bestBenchmarked ? bestBenchmarked.name : 'No benchmark scores in this view',
      href: bestBenchmarked ? `/models/${bestBenchmarked.slug}` : undefined,
    },
    {
      label: 'Latest drop · 50% input / 50% output',
      value: latestDrop ? `↓ ${latestDrop.change.toFixed(1)}%` : 'No recorded drop',
      detail: latestDrop
        ? `${latestDrop.model.name} · ${latestDrop.date}`
        : 'Catalog history updates with tracked rate changes',
      href: latestDrop ? `/models/${latestDrop.model.slug}` : undefined,
    },
  ];

  return (
    <section className="grid divide-y overflow-hidden rounded-2xl border border-slate-200 bg-white divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {cards.map((card) => (
        <div key={card.label} className="grid grid-cols-2 items-center gap-x-2 px-4 py-3 sm:block">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{card.label}</p>
          <p className="row-span-2 col-start-2 row-start-1 text-right text-sm font-bold leading-snug text-emerald-900 sm:mt-1 sm:text-left sm:text-lg">{card.value}</p>
          {card.href ? (
            <Link prefetch={false} href={card.href} className="mt-1 inline-block text-xs text-slate-600 underline-offset-2 hover:underline">
              {card.detail}
            </Link>
          ) : (
            <p className="mt-1 text-xs text-slate-600">{card.detail}</p>
          )}
        </div>
      ))}
    </section>
  );
}
