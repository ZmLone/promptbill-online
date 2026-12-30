'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { BenchmarkView } from './benchmarkData';

export function BenchmarkExplorer({ views }: { views: BenchmarkView[] }) {
  const [selected, setSelected] = useState(0);
  const view = views[selected];

  return (
    <figure className="pb-brief-benchmark" aria-labelledby="evaluation-title">
      <div className="pb-brief-benchmark-head">
        <div>
          <h3 id="evaluation-title">{view.kind}</h3>
          <p>{view.method}</p>
        </div>
        <label className="pb-brief-benchmark-select">
          <span>Metric</span>
          <select value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
            {views.map((group, i) => <option key={group.id} value={i}>{group.label}</option>)}
          </select>
        </label>
      </div>
      <figcaption className="pb-brief-chart-caption">
        {view.label} · {view.direction === 'higher' ? 'Higher' : 'Lower'} is better
        {view.axis === 100 ? ' · 0–100 scale' : ''}
      </figcaption>
      <ul className="pb-brief-bars">
        {view.rows.map((row) => (
          <li key={row.slug} data-current={row.current || undefined}>
            <div className="pb-brief-bar-label">
              {row.current ? <strong>{row.name}</strong> : <a href={`/models/${row.slug}`}>{row.name}</a>}
              {row.evidence ? <small>{row.evidence}</small> : null}
            </div>
            <div className="pb-brief-bar-track" aria-hidden="true">
              <div style={{ width: `${Math.max(0, Math.min(100, row.value / view.axis * 100))}%` }} />
            </div>
            <span className="pb-brief-bar-number">{row.value}{view.unit === 'percent' ? '%' : view.unit ? ` ${view.unit}` : ''}</span>
            {row.source ? <a className="pb-brief-row-source" href={row.source} aria-label={`${row.name} benchmark source`}><ArrowUpRight size={16} aria-hidden="true" /></a> : null}
          </li>
        ))}
      </ul>
      {view.rows.length === 1 ? <p className="pb-brief-chart-caption">One result is available for this evaluation setup.</p> : null}
    </figure>
  );
}
