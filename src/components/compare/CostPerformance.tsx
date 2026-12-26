import Link from 'next/link';
import { formatTokenPrice } from '@/lib/formatPrice';
import type { EvaluatedCompareModel } from '@/lib/compareEngine';
import { classifyModelTask } from '@/lib/comparisonModality';

export function CostPerformance({
  models,
  costComparable,
  benchmarkComparable,
}: {
  models: EvaluatedCompareModel[];
  costComparable: boolean;
  benchmarkComparable: boolean;
}) {
  const maxCost = Math.max(0, ...models.map(({ activeEndpoint }) => activeEndpoint.monthlyCost ?? 0));
  const maxScore = Math.max(0, ...models.map(({ model }) => model.score ?? 0));

  return (
    <div className="space-y-2">
      <p>
        {benchmarkComparable && maxScore > 0 && (
          <>A full benchmark bar represents the highest selected score ({maxScore} points).{' '}</>
        )}
        {costComparable && maxCost > 0 && (
          <>A full cost bar represents the highest selected workload estimate ({formatTokenPrice(maxCost)}).{' '}</>
        )}
        Scores and costs use separate scales. Labels show the recorded values and evidence status.
      </p>
      <ul className="divide-y divide-[var(--pb-border)] border-y border-[var(--pb-border)]" aria-live="polite">
        {models.map(({ model, activeEndpoint }) => {
          const { monthlyCost, isFreeOffer, host, evidenceStatus } = activeEndpoint;
          const task = classifyModelTask(model);
          const cost = task === 'text' || task === 'embedding' ? monthlyCost : null;
          const score = benchmarkComparable ? model.score : null;
          return (
            <li key={model.slug} className="cost-grid py-3 text-xs">
              <div>
                <Link prefetch={false} href={`/models/${model.slug}`} className="text-sm font-semibold hover:underline">
                  {model.name}
                </Link>
                <p>{host} · {evidenceStatus} endpoint evidence</p>
              </div>
              <div>
                <p>{task === 'embedding' ? 'Input-only cost (USD)' : 'Workload cost (USD)'}</p>
                <strong className="pb-mono">
                  {cost === null ? 'Unavailable' : cost === 0 && isFreeOffer ? '$0 (Free)' : formatTokenPrice(cost)}
                </strong>
                {costComparable && cost !== null && maxCost > 0 && (
                  <div className="cost-track" aria-hidden="true">
                    <i style={{ width: `${(cost / maxCost) * 100}%` }} />
                  </div>
                )}
              </div>
              <div>
                <p>Composite score</p>
                <strong className="pb-mono">
                  {score !== null ? score.toFixed(1) : benchmarkComparable ? 'Unavailable' : 'Not comparable'}
                </strong>
                {score !== null && (
                  <>
                    <span className="ml-2 text-[var(--pb-ink-muted)]">Benchmark evidence: {model.benchmarkStatus}</span>
                    {maxScore > 0 && (
                      <div className="cost-track cost-track--score" aria-hidden="true">
                        <i style={{ width: `${(score / maxScore) * 100}%` }} />
                      </div>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
