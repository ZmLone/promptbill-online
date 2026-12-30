import Link from 'next/link';
import type { CatalogModel } from '@/lib/catalog';
import type { ModelIntelligenceProfile } from '@/lib/modelProfileServer';

interface TimelineEvent {
  date: string;
  label: string;
  detail: string;
  tone: 'neutral' | 'info' | 'warning' | 'danger';
  url?: string;
}

const TONE_DOT: Record<TimelineEvent['tone'], string> = {
  neutral: 'bg-[var(--pb-border-strong)]',
  info: 'bg-[var(--pb-info)]',
  warning: 'bg-[var(--pb-estimated)]',
  danger: 'bg-[var(--pb-danger)]',
};

export function ModelDeploymentAndLifecycle({
  model,
  profile,
  successor,
}: {
  model: CatalogModel;
  profile: ModelIntelligenceProfile;
  successor?: { slug: string; name: string } | null;
}) {
  const events: TimelineEvent[] = [];

  if (profile.release) {
    events.push({
      date: profile.release.date,
      label: 'Released',
      detail: profile.release.apiId
        ? `Official launch (${profile.release.apiId})`
        : 'Official release recorded',
      tone: 'info',
      url: profile.release.url,
    });
  } else if (model.releaseDate) {
    events.push({
      date: model.releaseDate.slice(0, 10),
      label: 'Released',
      detail: 'Recorded catalog release date',
      tone: 'info',
    });
  }

  for (const c of profile.claims) {
    if (c.field === 'deprecated' && typeof c.value === 'string') {
      events.push({
        date: c.value,
        label: 'Deprecated',
        detail: `Marked deprecated (${c.endpoint})`,
        tone: 'warning',
        url: c.source,
      });
    }
  }

  for (const sq of profile.direct?.quote?.scheduledQuotes ?? []) {
    events.push({
      date: sq.effectiveFrom,
      label: 'Scheduled pricing update',
      detail: `New standard direct rate schedule effective ${sq.effectiveFrom}`,
      tone: 'warning',
      url: sq.url,
    });
  }

  if (profile.inactiveRoute) {
    events.push({
      date: profile.inactiveRoute.inactiveSince,
      label: `Withdrawn from ${profile.inactiveRoute.host}`,
      detail: 'Third-party gateway/router listing removed',
      tone: 'warning',
      url: profile.inactiveRoute.url,
    });
  }

  if (profile.earliestShutdown) {
    events.push({
      date: profile.earliestShutdown.date,
      label: 'Earliest possible retirement',
      detail:
        'Minimum support guarantee ("not sooner than") — NOT a confirmed shutdown date.',
      tone: 'neutral',
      url: profile.earliestShutdown.url,
    });
  }

  if (profile.shutdown) {
    events.push({
      date: profile.shutdown.date,
      label: 'Confirmed retirement / shutdown',
      detail: profile.shutdown.replacementId
        ? `Confirmed end-of-life; suggested replacement: ${profile.shutdown.replacementId}`
        : 'Confirmed end-of-life date from publisher',
      tone: 'danger',
      url: profile.shutdown.url,
    });
  }

  if (profile.redirect) {
    events.push({
      date: profile.redirect.effective ?? profile.observed,
      label: 'Alias redirect',
      detail: `Redirects to ${profile.redirect.replacementId}`,
      tone: 'warning',
      url: profile.redirect.url,
    });
  }

  events.sort((a, b) => a.date.localeCompare(b.date));

  const hasDeployment =
    Boolean(profile.availability) ||
    Boolean(profile.license) ||
    Boolean(profile.gateway) ||
    Boolean(profile.router?.weightsId) ||
    Boolean(profile.inactiveRoute);

  if (!hasDeployment && events.length === 0) return null;

  return (
    <section
      id="lifecycle-deployment"
      className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-5"
    >
      <div>
        <p className="pb-eyebrow">Availability, Licensing &amp; Lifecycle</p>
        <h2 className="pb-h3 mt-1 text-lg sm:text-xl">
          Deployment Options &amp; Lifecycle Timeline
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Deployment & Licensing */}
        {hasDeployment ? (
          <div className="pb-panel p-4 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
              Availability &amp; Licensing
            </h3>
            <dl className="space-y-2.5">
              {profile.availability ? (
                <div className="flex items-baseline justify-between gap-3 border-b border-[var(--pb-border-hairline)] pb-2">
                  <dt className="text-[var(--pb-ink-muted)]">Official API Status</dt>
                  <dd className="text-right">
                    <span className="font-semibold text-[var(--pb-ink)]">
                      {profile.availability.status}
                    </span>{' '}
                    <a
                      href={profile.availability.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pb-link"
                    >
                      Source ↗
                    </a>
                  </dd>
                </div>
              ) : null}

              {profile.license ? (
                <div className="flex items-baseline justify-between gap-3 border-b border-[var(--pb-border-hairline)] pb-2">
                  <dt className="shrink-0 text-[var(--pb-ink-muted)]">Weight License</dt>
                  <dd className="text-right">
                    <span className="font-semibold text-[var(--pb-ink)]">
                      {profile.license.name}
                    </span>
                    {profile.license.scope ? (
                      <span className="block text-[11px] text-[var(--pb-ink-muted)]">
                        {profile.license.scope}
                      </span>
                    ) : null}{' '}
                    <a
                      href={profile.license.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pb-link"
                    >
                      License ↗
                    </a>
                  </dd>
                </div>
              ) : (
                <div className="flex items-baseline justify-between gap-3 border-b border-[var(--pb-border-hairline)] pb-2">
                  <dt className="text-[var(--pb-ink-muted)]">License</dt>
                  <dd className="text-right font-medium text-[var(--pb-ink)]">
                    {model.licenseLabel || model.license || 'Not specified'}
                  </dd>
                </div>
              )}

              {profile.router?.weightsId ? (
                <div className="flex items-baseline justify-between gap-3 border-b border-[var(--pb-border-hairline)] pb-2">
                  <dt className="text-[var(--pb-ink-muted)]">Open Weights Ref</dt>
                  <dd className="pb-mono text-right text-[var(--pb-ink)]">
                    {profile.router.weightsId}
                  </dd>
                </div>
              ) : null}

              {profile.gateway ? (
                <div className="flex items-baseline justify-between gap-3 border-b border-[var(--pb-border-hairline)] pb-2">
                  <dt className="text-[var(--pb-ink-muted)]">Gateway Listing</dt>
                  <dd className="text-right">
                    <code className="pb-mono text-[var(--pb-ink)]">
                      {profile.gateway.gateway}/{profile.gateway.listing}
                    </code>
                    {profile.gateway.status ? (
                      <span className="ml-1.5 pb-badge-estimated">{profile.gateway.status}</span>
                    ) : null}{' '}
                    <a
                      href={profile.gateway.source}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pb-link"
                    >
                      TOML ↗
                    </a>
                  </dd>
                </div>
              ) : null}

              {profile.inactiveRoute ? (
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[var(--pb-ink-muted)]">Withdrawn Route</dt>
                  <dd className="text-right text-[var(--pb-ink-secondary)]">
                    {profile.inactiveRoute.host} (since {profile.inactiveRoute.inactiveSince}){' '}
                    <a
                      href={profile.inactiveRoute.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pb-link"
                    >
                      Record ↗
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : null}

        {/* Chronological Lifecycle Timeline */}
        {events.length > 0 ? (
          <div className="pb-panel p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--pb-ink)]">Lifecycle Timeline</h3>
            <ol className="relative ml-2 border-l border-[var(--pb-border)] pl-5 space-y-3.5 text-xs">
              {events.map((ev, i) => (
                <li key={`${ev.label}-${ev.date}-${i}`} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--pb-surface)] ${TONE_DOT[ev.tone]}`}
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-[var(--pb-ink)]">{ev.label}</span>
                    <span className="pb-mono text-[11px] text-[var(--pb-ink-muted)]">
                      {ev.date}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--pb-ink-secondary)]">
                    {ev.detail}{' '}
                    {ev.url ? (
                      <a
                        href={ev.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link"
                      >
                        Ref ↗
                      </a>
                    ) : null}
                  </p>
                </li>
              ))}
            </ol>
            {successor ? (
              <p className="border-t border-[var(--pb-border-hairline)] pt-2.5 text-xs text-[var(--pb-ink-secondary)]">
                Recommended successor:{' '}
                <Link prefetch={false} href={`/models/${successor.slug}`} className="pb-link">
                  {successor.name} →
                </Link>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
