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
    .flatMap((model) =>
      [model.inputPer1M, model.outputPer1M]
        .filter((rate): rate is number => typeof rate === 'number' && Number.isFinite(rate) && rate >= 0)
        .map((rate) => ({ model, rate }))
    )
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
      label: 'Cheapest Listed Rate',
      value: cheapest
        ? `${formatRate(cheapest.rate, ratePrecision(cheapest.rate))} ${pricingUnitLabel(cheapest.model.pricingUnit)}`
        : 'Rates pending',
      detail: cheapest ? cheapest.model.name : 'No priced models in this view',
      href: cheapest ? `/models/${cheapest.model.slug}` : undefined,
      color: 'border-lime-200 bg-lime-50/70',
    },
    {
      label: 'Top Benchmarked Model',
      value: bestBenchmarked ? `${bestBenchmarked.score} score` : 'Benchmarks pending',
      detail: bestBenchmarked ? bestBenchmarked.name : 'No benchmark scores in this view',
      href: bestBenchmarked ? `/models/${bestBenchmarked.slug}` : undefined,
      color: 'border-indigo-200 bg-indigo-50/70',
    },
    {
      label: 'Latest Price Drop',
      value: latestDrop ? `↓ ${latestDrop.change.toFixed(1)}%` : 'No recorded drop',
      detail: latestDrop
        ? `${latestDrop.model.name} · ${latestDrop.date}`
        : 'Catalog history updates with tracked rate changes',
      href: latestDrop ? `/models/${latestDrop.model.slug}` : undefined,
      color: 'border-amber-200 bg-amber-50/70',
    },
  ];

  return (
    <section aria-label="Pricing highlights" className="grid gap-3 sm:grid-cols-3">
      {cards.map((card) => (
        <div key={card.label} className={`rounded-2xl border p-4 shadow-sm ${card.color}`}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{card.label}</p>
          <p className="mt-2 text-lg font-extrabold leading-snug text-slate-950">{card.value}</p>
          {card.href ? (
            <Link href={card.href} className="mt-1 inline-block text-xs text-slate-600 underline-offset-2 hover:underline">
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
