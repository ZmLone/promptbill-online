import Link from 'next/link';
import type {
  CompatibleBenchmarkGroup,
  ModelIntelligenceProfile,
} from '@/lib/modelProfileServer';

export function ModelBenchmarkIntelligence({
  modelName,
  profile,
  compatiblePeers,
}: {
  modelName: string;
  profile: ModelIntelligenceProfile;
  compatiblePeers: CompatibleBenchmarkGroup[];
}) {
  const vendorEvals = profile.evaluations ?? [];
  const independent = profile.independentBenchmarks ?? [];
  if (vendorEvals.length === 0 && independent.length === 0) return null;

  return (
    <section
      id="verified-evaluations"
      className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="pb-eyebrow">Benchmark Intelligence</p>
          <h2 className="pb-h3 mt-1 text-lg sm:text-xl">
            Dated Evaluations &amp; Methodology
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {independent.length > 0 ? (
            <span className="pb-badge-verified">{independent.length} Independent</span>
          ) : (
            <span className="pb-badge-neutral">No independent runs yet</span>
          )}
          {vendorEvals.length > 0 ? (
            <span className="pb-badge-estimated">
              {vendorEvals.length} Vendor-reported
            </span>
          ) : null}
        </div>
      </div>

      {independent.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
            Independently Measured Benchmarks
          </h3>
          <div role="region" tabIndex={0} aria-label="Published independent benchmark runs" className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3.5 py-2.5">Benchmark</th>
                  <th className="px-3.5 py-2.5 text-right">Result</th>
                  <th className="px-3.5 py-2.5">Measured By</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Conditions &amp; Samples</th>
                  <th className="px-3.5 py-2.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {independent.map((b, i) => (
                  <tr key={`${b.name}-${b.date}-${i}`}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">{b.name}</td>
                    <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                      {b.value}
                      {b.unit === 'percent' ? '%' : ` ${b.unit}`}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">
                      {b.reportedBy}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-[var(--pb-ink-muted)]">{b.date}</td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">
                      {b.method} · {b.conditions} (n={b.samples})
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <a
                        href={b.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link"
                      >
                        Source ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {vendorEvals.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
              Dated Vendor-Reported Evaluations
            </h3>
            <p className="text-[11px] text-[var(--pb-ink-muted)]">
              Published by model developers — not independently audited or averaged into composite scores.
            </p>
          </div>
          <div role="region" tabIndex={0} aria-label="Published vendor benchmark runs" className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3.5 py-2.5">Benchmark</th>
                  <th className="px-3.5 py-2.5 text-right">Score</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Reported By</th>
                  <th className="px-3.5 py-2.5">Methodology / Harness</th>
                  <th className="px-3.5 py-2.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {vendorEvals.map((ev, idx) => (
                  <tr key={`${ev.name}-${ev.date}-${idx}`}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">{ev.name}</td>
                    <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                      {ev.value}
                      {ev.unit === 'percent' ? '%' : ` ${ev.unit}`}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-[var(--pb-ink-muted)]">{ev.date}</td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">
                      {ev.reportedBy}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">{ev.method}</td>
                    <td className="px-3.5 py-2.5 text-right">
                      <a
                        href={ev.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link whitespace-nowrap"
                      >
                        Ref ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {compatiblePeers.length > 0 ? (
        <details className="rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--pb-ink)]">
            Compare compatible results across models ({compatiblePeers.length} shared{' '}
            {compatiblePeers.length === 1 ? 'benchmark' : 'benchmarks'})
          </summary>
          <p className="mt-1.5 text-xs text-[var(--pb-ink-muted)]">
            Matched strictly by identical benchmark name and unit. Evaluation harnesses and report dates may still vary by publisher — verify each row&apos;s source before drawing conclusions.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {compatiblePeers.map((group) => (
              <div key={`${group.benchmark}-${group.unit}`} className="pb-panel p-3.5">
                <div className="flex items-baseline justify-between gap-2 border-b border-[var(--pb-border-hairline)] pb-2">
                  <span className="text-xs font-semibold text-[var(--pb-ink)]">
                    {group.benchmark}
                  </span>
                  <span className="text-[10px] uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                    {group.direction === 'lower' ? 'Lower better' : 'Higher better'}
                  </span>
                </div>
                <ul className="mt-2 divide-y divide-[var(--pb-border-hairline)] text-xs">
                  {group.rows.map((row) => (
                    <li
                      key={row.slug}
                      className={`flex items-center justify-between gap-2 py-1.5 ${
                        row.isCurrent ? 'font-semibold text-[var(--pb-ink)]' : 'text-[var(--pb-ink-secondary)]'
                      }`}
                    >
                      <div className="min-w-0 truncate">
                        {row.isCurrent ? (
                          <span>{modelName} (this model)</span>
                        ) : (
                          <Link prefetch={false} href={`/models/${row.slug}`} className="pb-link">
                            {row.name}
                          </Link>
                        )}
                        <span className="ml-1.5 text-[10px] text-[var(--pb-ink-muted)]">
                          {row.date}
                        </span>
                      </div>
                      <span className="pb-mono shrink-0">
                        {row.value}
                        {group.unit === 'percent' ? '%' : ` ${group.unit}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
