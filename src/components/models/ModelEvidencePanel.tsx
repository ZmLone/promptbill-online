import Link from 'next/link';
import type { CanonicalEvidenceProfile } from '@/lib/evidenceProvenance';
import type { CatalogModel } from '@/lib/catalog';
import type { ModelIntelligenceProfile } from '@/lib/modelProfileServer';

function badgeClass(status: string | null | undefined): string {
  const s = (status ?? '').toLowerCase();
  if (s === 'verified') return 'pb-badge-verified';
  if (s === 'estimated' || s === 'vendor-reported') return 'pb-badge-estimated';
  return 'pb-badge-neutral';
}

const ROUTE_WARNING_LABELS: Record<string, string> = {
  exceeds_direct_output:
    'Reports a higher max output than the official publisher cap — quarantined so third-party settings never override first-party limits.',
  exceeds_route_context:
    'Reports a max output exceeding its own context window — quarantined for review.',
  provider_status:
    'Non-zero provider status code observed in the pinned OpenRouter snapshot (degraded or offline route).',
  variable_rate:
    'Dynamic router tariff varies by selected underlying model — excluded from deterministic cost quotes.',
};

export function ModelEvidencePanel({
  model,
  profile,
  evidenceProfile,
}: {
  model: CatalogModel;
  profile: ModelIntelligenceProfile;
  evidenceProfile: CanonicalEvidenceProfile;
}) {
  const evalCount = profile.evaluations?.length ?? 0;
  const indepCount = profile.independentBenchmarks?.length ?? 0;
  const quarantinedRoutes = (profile.routes ?? []).filter((r) => r.review.length > 0);
  const hasAmbiguousTpd =
    model.tpdLimit !== null &&
    /^\d+$/.test(String(model.tpdLimit).trim()) &&
    model.providerSlug === 'google';

  const hasDisputes =
    quarantinedRoutes.length > 0 ||
    Boolean(profile.identityReview) ||
    Boolean(profile.routeReview) ||
    Boolean(profile.router?.variableRate) ||
    hasAmbiguousTpd;

  const cards = [
    {
      label: 'API Pricing',
      status:
        evidenceProfile.fields.pricing.verificationStatus === 'verified'
          ? 'Verified'
          : evidenceProfile.fields.pricing.verificationStatus === 'estimated'
            ? 'Estimated'
            : 'Unavailable',
      tier:
        evidenceProfile.fields.pricing.sourceTier === 'primary'
          ? 'Primary official docs'
          : evidenceProfile.fields.pricing.sourceTier === 'secondary'
            ? 'Secondary router/feed'
            : 'Unclassified source',
      checked: model.pricingProvenance.lastVerified?.slice(0, 10) ?? null,
      note: model.pricingProvenance.conditions ?? null,
      url:
        profile.direct?.quote?.url ??
        (evidenceProfile.fields.pricing.sourceUrl?.startsWith('https://')
          ? evidenceProfile.fields.pricing.sourceUrl
          : null),
      linkLabel:
        profile.direct?.quote?.url || evidenceProfile.fields.pricing.sourceTier === 'primary'
          ? 'Primary official source ↗'
          : 'Cited feed source ↗',
    },
    ...(profile.direct
      ? [
          {
            label: 'Direct Specification',
            status: 'Verified',
            tier: 'Publisher API docs',
            checked: profile.observed,
            note: profile.direct.snapshot
              ? `Snapshot: ${profile.direct.snapshot}`
              : `API ID: ${profile.direct.apiId}`,
            url: profile.direct.url,
            linkLabel: 'Official model docs ↗',
          },
        ]
      : []),
    {
      label: 'Quality Benchmarks',
      status:
        indepCount > 0
          ? 'Verified'
          : evidenceProfile.fields.benchmarks.verificationStatus === 'verified'
            ? 'Verified'
            : evalCount > 0
              ? 'Vendor-reported'
              : evidenceProfile.fields.benchmarks.verificationStatus === 'estimated'
                ? 'Estimated'
                : 'Unavailable',
      tier:
        indepCount > 0
          ? `${indepCount} independent run${indepCount === 1 ? '' : 's'}`
          : evalCount > 0
            ? `${evalCount} dated publisher eval${evalCount === 1 ? '' : 's'}`
            : evidenceProfile.fields.benchmarks.verificationStatus === 'estimated'
              ? 'Legacy estimate (no citation URL)'
              : 'Not yet recorded',
      checked:
        model.benchmarkProvenance.lastVerified?.slice(0, 10) ??
        (evalCount > 0 ? profile.observed : null),
      note: null,
      url:
        evidenceProfile.fields.benchmarks.sourceUrl?.startsWith('https://')
          ? evidenceProfile.fields.benchmarks.sourceUrl
          : profile.evaluations?.[0]?.url ?? null,
      linkLabel: 'Benchmark source ↗',
    },
    {
      label: 'Speed & Latency',
      status:
        evidenceProfile.fields.speed.verificationStatus === 'verified'
          ? 'Verified'
          : evidenceProfile.fields.speed.verificationStatus === 'estimated'
            ? 'Estimated'
            : 'Unavailable',
      tier:
        evidenceProfile.fields.speed.verificationStatus === 'verified'
          ? 'Verified measurement'
          : evidenceProfile.fields.speed.verificationStatus === 'estimated'
            ? 'Estimated (not independently measured)'
            : 'No independent measurement',
      checked: model.speedProvenance.lastVerified?.slice(0, 10) ?? null,
      note: null,
      url: evidenceProfile.fields.speed.sourceUrl?.startsWith('https://')
        ? evidenceProfile.fields.speed.sourceUrl
        : null,
      linkLabel: 'Telemetry source ↗',
    },
  ];

  return (
    <section id="evidence" className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="pb-eyebrow">Evidence &amp; Transparency</p>
          <h2 className="pb-h3 mt-1 text-lg">Source Attribution &amp; Freshness</h2>
        </div>
        <Link prefetch={false} href="/methodology" className="pb-link text-xs">
          Verification methodology →
        </Link>
      </div>

      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          cards.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        }`}
      >
        {cards.map((c) => (
          <div key={c.label} className="pb-panel flex flex-col justify-between gap-2 p-3.5 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--pb-ink)]">{c.label}</span>
                <span className={badgeClass(c.status)}>{c.status}</span>
              </div>
              <p className="text-[11px] font-medium text-[var(--pb-ink-secondary)]">{c.tier}</p>
              <p className="pb-mono text-[11px] text-[var(--pb-ink-muted)]">
                {c.checked ? `Checked ${c.checked}` : 'Verification date not recorded'}
              </p>
              {c.note ? (
                <p className="text-[11px] text-[var(--pb-ink-secondary)]">{c.note}</p>
              ) : null}
            </div>
            {c.url ? (
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="pb-link inline-block text-[11px]"
              >
                {c.linkLabel}
              </a>
            ) : (
              <span className="block text-[11px] text-[var(--pb-ink-muted)]">
                No direct source URL listed
              </span>
            )}
          </div>
        ))}
      </div>

      {hasDisputes ? (
        <details className="rounded-[var(--pb-radius-md)] border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] p-4 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--pb-estimated)]">
            Conflicting or quarantined evidence notes (
            {quarantinedRoutes.length +
              (profile.identityReview ? 1 : 0) +
              (profile.routeReview ? 1 : 0) +
              (profile.router?.variableRate ? 1 : 0) +
              (hasAmbiguousTpd ? 1 : 0)}{' '}
            item
            {quarantinedRoutes.length +
              (profile.identityReview ? 1 : 0) +
              (profile.routeReview ? 1 : 0) +
              (profile.router?.variableRate ? 1 : 0) +
              (hasAmbiguousTpd ? 1 : 0) ===
            1
              ? ''
              : 's'}
            )
          </summary>
          <ul className="mt-2.5 space-y-2 text-[var(--pb-ink-secondary)]">
            {profile.identityReview ? (
              <li>
                <span className="font-semibold text-[var(--pb-ink)]">Shared listing identity:</span>{' '}
                This catalog URL refers to the same underlying publisher model as{' '}
                <Link prefetch={false} href={`/models/${profile.identityReview}`} className="pb-link">
                  {profile.identityReview}
                </Link>
                . Both URLs stay active while pricing and direct quotes remain strictly scoped.
              </li>
            ) : null}
            {profile.routeReview ? (
              <li>
                <span className="font-semibold text-[var(--pb-ink)]">Router revision redirect:</span>{' '}
                Third-party router listing resolves to{' '}
                <code className="pb-mono">{profile.routeReview.resolvedListing ?? 'a newer model'}</code>
                , which differs from this retired revision.
              </li>
            ) : null}
            {profile.router?.variableRate ? (
              <li>
                <span className="font-semibold text-[var(--pb-ink)]">Dynamic variable tariff:</span>{' '}
                This meta-router selects among multiple underlying models per request, so deterministic fixed token quotes are withheld.
              </li>
            ) : null}
            {hasAmbiguousTpd ? (
              <li>
                <span className="font-semibold text-[var(--pb-ink)]">Ambiguous daily quota unit:</span>{' '}
                Legacy <code className="pb-mono">tpdLimit=&quot;{model.tpdLimit}&quot;</code> lacks authoritative provider unit verification (requests/day vs. tokens/day) and is excluded from quota calculations.
              </li>
            ) : null}
            {quarantinedRoutes.length > 0 ? (
              <li>
                <span className="font-semibold text-[var(--pb-ink)]">
                  Quarantined third-party routes ({quarantinedRoutes.length}):
                </span>{' '}
                {quarantinedRoutes
                  .slice(0, 6)
                  .map((r) => `${r.host} (${r.tag}: ${r.review.join(', ')})`)
                  .join('; ')}
                {quarantinedRoutes.length > 6 ? `; +${quarantinedRoutes.length - 6} more` : ''}.{' '}
                {Array.from(new Set(quarantinedRoutes.flatMap((r) => r.review)))
                  .map((code) => ROUTE_WARNING_LABELS[code])
                  .filter(Boolean)
                  .join(' ')}
              </li>
            ) : null}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
