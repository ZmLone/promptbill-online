'use client';

import { useState } from 'react';
import type { CompareModelProjection, CompareWorkloadInput } from '@/lib/compareEngine';
import { evaluateModelForCompareWorkload } from '@/lib/compareEngine';
import { formatTokenPrice } from '@/lib/formatPrice';

function DeploymentColumn({
  provider,
  models,
  workload,
}: {
  provider: string;
  models: CompareModelProjection[];
  workload: CompareWorkloadInput;
}) {
  const [selectedSlug, setSelectedSlug] = useState(models[0]?.slug ?? '');
  const selectedModel = models.find(({ slug }) => slug === selectedSlug);
  const quotes = selectedModel ? evaluateModelForCompareWorkload(selectedModel, workload, 'cheapest').deployments : [];

  return (
    <div className="min-w-0 space-y-3">
      <label className="grid gap-1 text-xs font-semibold">
        {provider} model
        <select
          className="pb-input"
          disabled={!models.length}
          value={selectedSlug}
          onChange={(event) => setSelectedSlug(event.target.value)}
        >
          {!models.length && <option value="">No token-priced text models</option>}
          {models.map((model) => <option key={model.slug} value={model.slug}>{model.name}</option>)}
        </select>
      </label>
      {quotes.length === 0 ? (
        <p className="text-sm text-[var(--pb-ink-muted)]">Deployment quotes unavailable for this selection.</p>
      ) : (
        <ul className="divide-y divide-[var(--pb-border)] border-y border-[var(--pb-border)] text-xs" aria-live="polite">
          {quotes.map((quote, index) => (
            <li key={`${quote.hostSlug}-${quote.modelId}-${index}`} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div>
                <p className="text-sm font-semibold">{quote.host}</p>
                <p className="mt-1 text-[var(--pb-ink-muted)]">
                  {quote.providerType} · {quote.evidenceStatus}
                  {quote.lastVerified ? ` · ${quote.lastVerified.slice(0, 10)}` : ''}
                  {quote.sourceUrl && (
                    <> · <a className="text-[var(--pb-accent-text)] underline" href={quote.sourceUrl}>Pricing source</a></>
                  )}
                </p>
              </div>
              <strong className="pb-mono">
                {quote.monthlyCost === null
                  ? 'Unavailable'
                  : quote.monthlyCost === 0 && quote.isFreeOffer
                    ? '$0 (Free)'
                    : formatTokenPrice(quote.monthlyCost)}
              </strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProviderDeployments({
  providers,
}: {
  providers: { name: string; models: CompareModelProjection[] }[];
}) {
  const [volume, setVolume] = useState(1);
  const workload = {
    monthlyInputTokens: volume * 750_000,
    monthlyOutputTokens: volume * 250_000,
    cacheHitPercent: 0,
    batchPercent: 0,
  };

  return (
    <section id="deployments" className="pb-panel space-y-4 p-4 sm:p-6" aria-labelledby="deployment-comparison-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="deployment-comparison-heading" className="text-lg font-semibold">Compare serving deployments</h2>
          <p className="mt-1 text-sm text-[var(--pb-ink-muted)]">
            Compare featured text models at standard API rates for {volume}M tokens, with three input tokens per output token.
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Deployment comparison total tokens">
          {[1, 10, 100].map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={value === volume}
              className={value === volume ? 'pb-btn-primary pb-btn-sm' : 'pb-btn-secondary pb-btn-sm'}
              onClick={() => setVolume(value)}
            >
              {value}M
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {providers.map(({ name, models }) => (
          <DeploymentColumn key={name} provider={name} models={models} workload={workload} />
        ))}
      </div>
    </section>
  );
}
