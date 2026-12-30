'use client';

import { lazy, Suspense, useState } from 'react';
import type { ChartModelPoint } from '@/components/models/ModelChartsSuite';

const Charts = lazy(() => import('@/components/models/ModelChartsSuite').then((module) => ({
  default: module.ModelChartsSuite,
})));

export function AdditionalPerformance({ slug, models }: { slug: string; models: ChartModelPoint[] }) {
  const [opened, setOpened] = useState(false);

  return (
    <details className="pb-brief-disclosure" id="benchmarks-charts" onToggle={(event) => {
      if (event.currentTarget.open) setOpened(true);
    }}>
      <summary>Explore latency, throughput and workload comparisons</summary>
      <p className="pb-brief-caption">These catalog observations can reflect different providers and measurement conditions.</p>
      {opened ? <Suspense fallback={<p role="status">Loading performance charts…</p>}><Charts primarySlug={slug} models={models} /></Suspense> : null}
    </details>
  );
}
