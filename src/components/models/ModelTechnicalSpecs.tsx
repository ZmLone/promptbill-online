import type { CatalogModel } from '@/lib/catalog';
import { formatTokenPrice } from '@/lib/formatPrice';
import type { ModelIntelligenceProfile } from '@/lib/modelProfileServer';

export function formatOutputLimitDisplay(
  model: CatalogModel,
  profile: ModelIntelligenceProfile,
): string {
  const d = profile.direct;
  if (d?.outputLimitMode === 'not_applicable') {
    return 'Not applicable (decision / single-pass model)';
  }
  if (d?.outputLimitMode === 'shared_with_context') {
    if (d.outputLimit) {
      return `${d.outputLimit.toLocaleString('en-US')} default (shared ${d.context.toLocaleString('en-US')} ctx)`;
    }
    return `No separate cap (shared ${d.context.toLocaleString('en-US')} ctx)`;
  }
  if (d?.outputLimit) {
    return `${d.outputLimit.toLocaleString('en-US')} tokens${
      d.outputLimitMode === 'fixed' ? ' (fixed cap)' : ''
    }`;
  }
  if (model.isNonGenerative) return 'Single-pass (non-generative)';
  if (model.maxOutputTokens) return model.maxOutputTokens;
  return 'Not listed';
}

export function ModelTechnicalSpecs({
  model,
  profile,
  statusLabel,
  successor,
  directions,
}: {
  model: CatalogModel;
  profile: ModelIntelligenceProfile;
  statusLabel: string;
  successor?: { slug: string; name: string } | null;
  directions?: { inputs: string[]; outputs: string[] };
}) {
  const d = profile.direct;
  const router = profile.router;
  const inputs = directions?.inputs ?? d?.inputs ?? router?.inputs ?? model.modalities;
  const outputs = directions?.outputs ?? d?.outputs ?? router?.outputs ?? (model.isNonGenerative ? [] : ['text']);
  const usageTiers = d?.usageTiers ?? [];
  const deprecatedParams = d?.deprecatedParameters ?? [];
  const supportedParams = router?.parameters ?? [];
  const cutoff = d?.cutoff ?? d?.knowledgeCutoff ?? router?.reportedCutoff ?? null;
  const reasoningEfforts = router?.reasoning?.supported_efforts ?? [];

  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Provider', value: model.provider },
    ...(model.family ? [{ label: 'Model Family', value: model.family }] : []),
    ...(d?.apiId ? [{ label: 'Official API ID', value: d.apiId, mono: true }] : []),
    ...(d?.snapshot ? [{ label: 'Pinned Snapshot', value: d.snapshot, mono: true }] : []),
    {
      label: 'Context Window',
      value: d?.context
        ? `${d.context.toLocaleString('en-US')} tokens`
        : model.contextWindow || 'Not listed',
      mono: true,
    },
    {
      label: 'Max Output Limit',
      value: formatOutputLimitDisplay(model, profile),
      mono: Boolean(d?.outputLimit || model.maxOutputTokens),
    },
    ...(d?.longDecodeLimit
      ? [
          {
            label: 'Long Decode Limit',
            value: `${d.longDecodeLimit.toLocaleString('en-US')} tokens`,
            mono: true,
          },
        ]
      : []),
    ...(cutoff ? [{ label: 'Knowledge Cutoff', value: cutoff, mono: true }] : []),
    ...(router?.tokenizer ? [{ label: 'Tokenizer', value: router.tokenizer, mono: true }] : []),
    ...(d?.tools !== undefined
      ? [{ label: 'Tool Calling (Direct)', value: d.tools ? 'Supported' : 'Unsupported' }]
      : []),
    ...(d?.jsonSchema !== undefined
      ? [
          {
            label: 'Structured JSON Schema',
            value: d.jsonSchema ? 'Supported' : 'Unsupported',
          },
        ]
      : []),
    ...(reasoningEfforts.length > 0
      ? [
          {
            label: 'Reasoning Efforts',
            value: reasoningEfforts.join(', ') +
              (router?.reasoning?.default_effort
                ? ` (default: ${router.reasoning.default_effort})`
                : ''),
            mono: true,
          },
        ]
      : []),
    ...(model.cachedInputPer1M !== null
      ? [{ label: 'Cached Input / 1M', value: formatTokenPrice(model.cachedInputPer1M), mono: true }]
      : []),
    ...(model.cacheWritePer1M !== null
      ? [{ label: 'Cache Write / 1M', value: formatTokenPrice(model.cacheWritePer1M), mono: true }]
      : []),
    ...(model.batchDiscount !== null
      ? [{ label: 'Batch Discount', value: `${Math.round(model.batchDiscount * 100)}%`, mono: true }]
      : []),
    ...(model.elo !== null ? [{ label: 'Arena Elo', value: String(model.elo), mono: true }] : []),
    ...(!usageTiers.length && (model.rpmLimit || model.tpmLimit)
      ? [
          {
            label: 'RPM / TPM Limits',
            value: `${model.rpmLimit || '—'} / ${model.tpmLimit || '—'}`,
            mono: true,
          },
        ]
      : []),
    {
      label: 'Lifecycle Status',
      value: successor ? `${statusLabel} → ${successor.name}` : statusLabel,
    },
    ...(model.tier ? [{ label: 'Tier', value: model.tier }] : []),
  ];

  return (
    <section
      id="specifications"
      className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="pb-eyebrow">Specifications &amp; API Contract</p>
          <h2 className="pb-h3 mt-1 text-lg sm:text-xl">
            Technical Specifications &amp; Supported Features
          </h2>
        </div>
        {d?.url ? (
          <a
            href={d.url}
            target="_blank"
            rel="noopener noreferrer"
            className="pb-link text-xs"
          >
            Official spec docs ↗
          </a>
        ) : null}
      </div>

      {/* Directional Input -> Output Modalities */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-[var(--pb-ink-muted)]">Modalities:</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {inputs.length === 0 ? <span>Input types unavailable</span> : null}
          {inputs.map((inp) => (
            <span key={`in-${inp}`} className="pb-badge-neutral capitalize">
              {inp === 'embedding' ? 'Embeddings' : inp}
            </span>
          ))}
        </div>
        {outputs.length > 0 ? (
          <>
            <span aria-hidden="true" className="text-[var(--pb-ink-muted)]">
              →
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {outputs.map((out) => (
                <span key={`out-${out}`} className="pb-badge-info capitalize">
                  {out === 'embedding' ? 'Embeddings' : out}
                </span>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* Core spec grid */}
      <dl className="grid grid-cols-1 gap-x-8 gap-y-1 text-sm sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-baseline justify-between gap-4 border-b border-[var(--pb-border-hairline)] py-2.5"
          >
            <dt className="shrink-0 text-xs text-[var(--pb-ink-muted)]">{r.label}</dt>
            <dd
              className={`min-w-0 break-words text-right text-sm font-medium text-[var(--pb-ink)] ${
                r.mono ? 'pb-mono text-xs' : ''
              }`}
            >
              {r.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Architecture / Limit Notes */}
      {d?.note ? (
        <p className="rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-4 py-3 text-xs leading-relaxed text-[var(--pb-ink-secondary)]">
          {d.note}
        </p>
      ) : null}

      {/* Deprecated / Fixed Parameters Warning */}
      {deprecatedParams.length > 0 ? (
        <div
          role="note"
          className="rounded-[var(--pb-radius-md)] border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] p-4 text-xs space-y-2"
        >
          <p className="font-semibold text-[var(--pb-estimated)]">
            Deprecated or fixed API parameters
          </p>
          {deprecatedParams.map((dp, i) => (
            <div key={`${dp.effectiveDate}-${i}`} className="space-y-1 text-[var(--pb-ink-secondary)]">
              <p>
                <strong className="pb-mono text-[var(--pb-ink)]">
                  {dp.parameters.join(', ')}
                </strong>{' '}
                — effective <span className="pb-mono">{dp.effectiveDate}</span>: {dp.behavior}{' '}
                <a
                  href={dp.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pb-link"
                >
                  Docs ↗
                </a>
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {/* Verified Account Tier Rate Limits */}
      {usageTiers.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
            Official Account Tier Rate Limits
          </h3>
          <div role="region" tabIndex={0} aria-label="Account tier limits" className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <table className="w-full min-w-[480px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3.5 py-2.5">Tier</th>
                  <th className="px-3.5 py-2.5 text-right">RPM</th>
                  <th className="px-3.5 py-2.5 text-right">TPM</th>
                  <th className="px-3.5 py-2.5 text-right">Batch Queue Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {usageTiers.map((t) => (
                  <tr key={t.tier}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">{t.tier}</td>
                    <td className="pb-mono px-3.5 py-2.5 text-right text-[var(--pb-ink-secondary)]">
                      {t.rpm != null ? t.rpm.toLocaleString('en-US') : '—'}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-right text-[var(--pb-ink-secondary)]">
                      {t.tpm != null ? t.tpm.toLocaleString('en-US') : '—'}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-right text-[var(--pb-ink-secondary)]">
                      {t.batchQueue != null ? t.batchQueue.toLocaleString('en-US') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Progressive disclosures for parameters & safe example */}
      {(supportedParams.length > 0 || d?.example) ? (
        <div className="space-y-3">
          {supportedParams.length > 0 ? (
            <details className="rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 text-xs">
              <summary className="cursor-pointer font-semibold text-[var(--pb-ink)]">
                Supported router API parameters ({supportedParams.length})
              </summary>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {supportedParams.map((p) => (
                  <code
                    key={p}
                    className="pb-mono rounded border border-[var(--pb-border)] bg-[var(--pb-surface)] px-2 py-0.5 text-[11px] text-[var(--pb-ink-secondary)]"
                  >
                    {p}
                  </code>
                ))}
              </div>
              {router?.apiPaths?.length ? (
                <p className="mt-2.5 text-[11px] text-[var(--pb-ink-muted)]">
                  Endpoints: <code className="pb-mono">{router.apiPaths.join(', ')}</code>
                </p>
              ) : null}
            </details>
          ) : null}

          {d?.example ? (
            <details className="rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 text-xs">
              <summary className="cursor-pointer font-semibold text-[var(--pb-ink)]">
                Example API request ({d.example.method} {d.example.path})
              </summary>
              <pre role="region" tabIndex={0} aria-label="API request example" className="pb-mono mt-2.5 overflow-x-auto rounded-[var(--pb-radius-sm)] border border-[var(--pb-border)] bg-[var(--pb-surface)] p-3 text-[11px] leading-relaxed text-[var(--pb-ink)]">
                {`${d.example.method} ${d.example.path}\n${JSON.stringify(d.example.body, null, 2)}`}
              </pre>
              <a
                href={d.example.documentation}
                target="_blank"
                rel="noopener noreferrer"
                className="pb-link mt-2 inline-block text-[11px]"
              >
                API integration quickstart ↗
              </a>
            </details>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
