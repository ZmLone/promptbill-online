'use client';

import type { ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';
import type { ComparisonPriority } from '../../lib/compareEngine';

type Props = Omit<
  ComponentProps<typeof DynamicCompareClient>,
  | 'initialSlugs'
  | 'initialA'
  | 'initialB'
  | 'initialMode'
  | 'initialVolume'
  | 'workload'
  | 'initialCachePercent'
  | 'initialBatchPercent'
  | 'initialDiffOnly'
  | 'initialPriority'
>;

const VALID_PRIORITIES = new Set<string>([
  'all',
  'cost',
  'benchmarks',
  'capabilities',
  'hosting',
  'governance',
]);

export default function QuerySelection(props: Props) {
  const params = useSearchParams();
  const models = params
    .getAll('models')
    .join(',')
    .split(',')
    .map((slug) => slug.trim());
  const volume = Number(params.get('volume'));

  function amount(key: string) {
    const raw = params.get(key);
    const value = Number(raw);
    return raw !== null && Number.isFinite(value) && value >= 0 && value <= 1e15 ? value : null;
  }

  function percent(key: string) {
    const raw = params.get(key);
    const value = Number(raw);
    return raw !== null && Number.isFinite(value) && value >= 0 && value <= 100
      ? Math.round(value)
      : 0;
  }

  const input = amount('workloadInput');
  const output = amount('workloadOutput');
  const workload = input !== null && output !== null ? { input, output } : undefined;
  const mode = params.get('mode');
  const initialMode = mode === 'first-party' || mode === 'official' ? 'first-party' : 'cheapest';
  const initialVolume = [10, 100].includes(volume) ? volume : 1;
  const rawPriority = params.get('priority')?.trim() ?? 'all';
  const initialPriority: ComparisonPriority = VALID_PRIORITIES.has(rawPriority)
    ? (rawPriority as ComparisonPriority)
    : 'all';
  const initialDiffOnly = params.get('diffOnly') === '1' || params.get('diffOnly') === 'true';
  const initialCachePercent = percent('cache');
  const initialBatchPercent = percent('batch');

  const a = params.get('a')?.trim() || '';
  const b = params.get('b')?.trim() || '';
  const slugs = Array.from(
    new Set(
      [a, b, ...models].filter((slug) => slug && props.models.some((m) => m.slug === slug)),
    ),
  ).slice(0, 6);

  return (
    <DynamicCompareClient
      {...props}
      initialVolume={initialVolume}
      key={JSON.stringify([
        slugs,
        workload,
        initialMode,
        initialVolume,
        initialCachePercent,
        initialBatchPercent,
        initialDiffOnly,
        initialPriority,
      ])}
      workload={workload}
      initialMode={initialMode}
      initialCachePercent={initialCachePercent}
      initialBatchPercent={initialBatchPercent}
      initialDiffOnly={initialDiffOnly}
      initialPriority={initialPriority}
      initialSlugs={slugs}
      initialA={slugs[0]}
      initialB={slugs[1]}
    />
  );
}
