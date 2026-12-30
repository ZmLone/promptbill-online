import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Code2, GitCompareArrows } from 'lucide-react';
import { getModelCapabilityProfile, getModelEvidenceProfile, getModelLifecycleKey, isActivelyTrackedModel, type CatalogModel } from '@/lib/catalog';
import { comparisonLink } from '@/lib/comparisonLinks';
import { formatTokenPrice } from '@/lib/formatPrice';
import { BILLING_UNIT_META } from '@/lib/multimodalPricingEngine';
import { isStructuredBillingUnit } from '@/lib/structuredPricing';
import type { CompatibleBenchmarkGroup, ModelIntelligenceProfile, ModelLineage } from '@/lib/modelProfileServer';
import { buildCrossToolUrl, type CalculatorRouteInfo } from '@/lib/calculatorShare';
import { normalizeProvider } from '@/lib/taxonomy';
import { GeneratedPageShell } from '@/components/shell/GeneratedPageShell';
import { ProviderLogo } from '@/components/ProviderLogo';
import { JsonLd } from '@/components/JsonLd';
import { ModelVoteButton } from '@/components/ModelVoteButton';
import { MarkdownContent } from '@/components/MarkdownContent';
import { CopyApiIdButton } from '../CopyApiIdButton';
import { ModelStickyNav } from '../ModelStickyNav';
import { ModelPricingIntelligence } from '../ModelPricingIntelligence';
import { LazyProvidersAndEndpoints } from '../LazyProvidersAndEndpoints';
import { ModelBenchmarkIntelligence } from '../ModelBenchmarkIntelligence';
import { ModelTechnicalSpecs, formatOutputLimitDisplay } from '../ModelTechnicalSpecs';
import { ModelDeploymentAndLifecycle } from '../ModelDeploymentAndLifecycle';
import { ModelEvidencePanel } from '../ModelEvidencePanel';
import { ModelFaqSection, type ModelFaqEntry } from '../ModelFaqSection';
import { ShareChartAction } from '../ShareChartAction';
import type { ChartModelPoint } from '../ModelChartsSuite';
import { AdditionalPerformance } from './AdditionalPerformance';
import { BenchmarkExplorer } from './BenchmarkExplorer';
import { buildBenchmarkViews } from './benchmarkData';
import { buildBriefWorkload } from './workloadData';
import { WorkloadEstimate } from './WorkloadEstimate';
import './model-brief.css';

const MODALITY_LABEL = {
  text: 'Language model', image: 'Image generation', video: 'Video generation',
  audio: 'Audio & speech', embedding: 'Embeddings',
};

type Props = {
  model: CatalogModel;
  profile: ModelIntelligenceProfile;
  peers: CatalogModel[];
  benchmarkPeers: CompatibleBenchmarkGroup[];
  chartModels: ChartModelPoint[];
  lineage: ModelLineage;
  successor: CatalogModel | null;
  calculators: readonly CalculatorRouteInfo[];
  reportSlugSet: Set<string>;
  faqs: ModelFaqEntry[];
  schema: Record<string, unknown>;
  summary: string;
  status: string;
  hasRates: boolean;
  hasLifecycle: boolean;
};

function ProfileHeading({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="pb-brief-section-head">
      <h2 id={id}>{title}</h2>
      {children}
    </header>
  );
}

function unitLabel(unit: string) {
  return isStructuredBillingUnit(unit) ? BILLING_UNIT_META[unit].shortLabel : unit.replaceAll('_', ' ');
}

function EvidenceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className="pb-brief-inline-link" href={href}>{children}<ArrowUpRight size={15} aria-hidden="true" /></a>;
}

export function ModelBrief({
  model, profile, peers, benchmarkPeers, chartModels, lineage, successor, calculators,
  reportSlugSet, faqs, schema, summary, status, hasRates, hasLifecycle,
}: Props) {
  const { direct, router } = profile;
  const apiId = direct?.apiId ?? router?.id;
  const capabilities = getModelCapabilityProfile(model).modalities;
  const recordedInputs = [
    ...(capabilities.text === 'supported' && model.modality !== 'audio' ? ['text'] : []),
    ...(capabilities.imageInput === 'supported' ? ['image'] : []),
    ...(capabilities.videoInput === 'supported' ? ['video'] : []),
    ...(capabilities.speechRecognition === 'supported' ? ['audio'] : []),
  ];
  const recordedOutputs = [
    ...(capabilities.embeddings === 'supported' ? ['embeddings'] : []),
    ...(capabilities.imageGeneration === 'supported' ? ['image'] : []),
    ...(capabilities.videoGeneration === 'supported' ? ['video'] : []),
    ...(capabilities.speechGeneration === 'supported' ? ['audio'] : []),
    ...(capabilities.speechRecognition === 'supported' ? ['transcript'] : []),
  ];
  const inputs = direct?.inputs ?? router?.inputs ?? recordedInputs;
  const outputs = direct?.outputs ?? router?.outputs ?? recordedOutputs;
  const context = direct?.context ? `${direct.context.toLocaleString('en-US')} tokens` : model.contextWindow && `${model.contextWindow} tokens`;
  const isActive = isActivelyTrackedModel(model);
  const isText = model.modality === 'text';
  const workload = buildBriefWorkload(model, profile);
  const charts = buildBenchmarkViews(model, profile, peers, benchmarkPeers);
  const hasDatedBenchmarks = Boolean(profile.evaluations?.length || profile.independentBenchmarks?.length);
  const firstRate = profile.unitOffers[0];
  const pricingSource = direct?.quote?.url ?? firstRate?.source ?? model.pricingProvenance.sourceUrl;
  const priceChecked = (direct?.quote || firstRate ? profile.observed : model.pricingProvenance.lastVerified)?.slice(0, 10);
  const help = model.blogPost?.published && model.blogPost.content.trim() ? model.blogPost : null;
  const modality = isText && (inputs?.some((input) => input !== 'text') || model.modalities.length > 1)
    ? 'Multimodal language model' : MODALITY_LABEL[model.modality];
  const facts: Array<{label: string; value: string; source?: string}> = [
    ...(inputs?.length ? [{ label: 'Accepts', value: inputs.join(', ') }] : []),
    ...(outputs?.length ? [{ label: 'Returns', value: outputs.join(', ') }] : []),
    ...(context ? [{ label: model.modality === 'embedding' ? 'Input limit' : 'Context', value: context }] : []),
    ...(profile.license ? [{ label: 'Weights license', value: profile.license.name, source: profile.license.url }] : []),
    ...(!context && firstRate ? [{ label: 'Billing basis', value: unitLabel(firstRate.unit) }] : []),
  ];
  const showcase = facts.length ? facts : [{ label: 'Modality', value: modality }];
  const sections = [
    { id: 'overview', label: 'Overview' }, { id: 'brief-pricing', label: 'Pricing' },
    { id: 'brief-benchmarks', label: 'Benchmarks' }, { id: 'peer-comparisons', label: 'Alternatives' },
    { id: 'brief-deployment', label: 'Deployment' }, { id: 'brief-developer', label: 'API & specs' },
    { id: 'brief-evidence', label: 'Sources' },
  ];
  const preferredTool = calculators.find((route) => isText ? route.id === 'cache-batch' : route.category !== 'fine_tuning');
  const detailLink = !isText && preferredTool
    ? buildCrossToolUrl(preferredTool.path, model.slug) : `/cost/${model.slug}`;
  const nextPricing = [...(direct?.quote?.scheduledQuotes ?? [])]
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0];
  const routes = model.hostingEndpoints;
  const familyModels = [...lineage.previousVersions, ...lineage.sameFamily]
    .filter((item, index, all) => item.slug !== successor?.slug && all.findIndex((other) => other.slug === item.slug) === index);
  const statusKey = getModelLifecycleKey(model);

  return (
    <GeneratedPageShell
      currentPath={`/models/${model.slug}`}
      breadcrumbs={[
        { label: 'Models', href: '/models' },
        { label: model.provider, href: `/providers/${model.providerSlug}` },
        { label: model.name },
      ]}
    >
      <article className="pb-brief">
        <JsonLd data={schema} />
        <section className="pb-brief-hero" id="overview" aria-labelledby="brief-name">
          <div className="pb-brief-identity">
            <div className="pb-brief-byline">
              <Link prefetch={false} href={`/providers/${model.providerSlug}`}>
                <span className="pb-brief-logo"><ProviderLogo provider={model.provider} providerSlug={model.providerSlug} modelSlug={model.slug} size="sm" /></span>
                {model.provider}
              </Link>
              <span className="pb-brief-byline-dot" aria-hidden="true" />
              <span>{modality}</span>
            </div>
            <h1 id="brief-name" data-hero-heading="true">{model.name}</h1>
            <div className="pb-brief-status-row">
              <a className="pb-brief-status" href="#brief-deployment" data-status={statusKey}>
                {statusKey === 'active' ? <Check size={13} aria-hidden="true" /> : <span aria-hidden="true" />}{status}
              </a>
              {profile.release ? <time dateTime={profile.release.date}>Released {profile.release.date}</time> : null}
              {apiId ? <CopyApiIdButton apiId={apiId} label={direct ? 'API ID' : 'Router ID'} /> : null}
            </div>
            {model.bestFor ? (
              <p className="pb-brief-lede"><strong>Best for</strong> {model.bestFor.replace(/[.\s]+$/, '')}.</p>
            ) : null}
            {profile.shutdown || profile.earliestShutdown || successor || nextPricing ? (
              <div className="pb-brief-notice">
                {profile.shutdown ? <p>Shutdown confirmed for <a href={profile.shutdown.url}>{profile.shutdown.date}</a>.</p> :
                  profile.earliestShutdown ? <p>Earliest retirement <a href={profile.earliestShutdown.url}>{profile.earliestShutdown.date}</a>.</p> : null}
                {successor ? <p>Successor <Link prefetch={false} href={`/models/${successor.slug}`}>{successor.name}</Link>.</p> : null}
                {nextPricing ? <p>Rate update scheduled for <a href="#pricing-schedules">{nextPricing.effectiveFrom}</a>.</p> : null}
              </div>
            ) : null}
            <div className="pb-brief-cta">
              <a href="#brief-pricing" className="pb-brief-primary">Pricing & rates <ArrowDown size={16} aria-hidden="true" /></a>
              <a href="#peer-comparisons" className="pb-brief-button"><GitCompareArrows size={16} aria-hidden="true" /> Alternatives</a>
              {isActive && isText ? <Link prefetch={false} href={`/playground?models=${model.slug}`} className="pb-brief-inline-link">Playground <ArrowUpRight size={15} aria-hidden="true" /></Link> : null}
            </div>
          </div>
          <WorkloadEstimate workload={workload} detailLink={detailLink} />
          <dl className="pb-brief-facts" data-key-facts="true">
            {showcase.map(({label, value, source}) => (
              <div key={label}><dt>{label}</dt><dd>{source ? <EvidenceLink href={source}>{value}</EvidenceLink> : value}</dd></div>
            ))}
          </dl>
        </section>

        <div className="pb-brief-nav">
          <ModelStickyNav items={sections} ariaLabel="Model sections" useAnchorOffset />
        </div>

        <section id="brief-pricing" className="pb-brief-section" aria-labelledby="brief-pricing-title">
          <ProfileHeading id="brief-pricing-title" title="Pricing">
            {pricingSource ? <EvidenceLink href={pricingSource}>{priceChecked ? `Source checked ${priceChecked}` : 'Pricing source'}</EvidenceLink> : null}
          </ProfileHeading>
          {model.notes && !/review .*before publishing|discovered via openrouter/i.test(model.notes) ?
            <p className="pb-brief-section-copy">{model.notes}</p> : null}
          {hasRates ? <div className="pb-brief-record"><ModelPricingIntelligence profile={profile} /></div> :
            <p className="pb-brief-caption">No detailed rate schedule has been reviewed for this model.</p>}
          <div className="pb-brief-toolstrip">
            <Link prefetch={false} href={`/cost/${model.slug}`} className="pb-brief-inline-link">Cost breakdown <ArrowRight size={16} aria-hidden="true" /></Link>
            {calculators.map((route) => (
              <Link key={route.id} href={buildCrossToolUrl(route.path, model.slug)} prefetch={false}>{route.shortLabel}</Link>
            ))}
          </div>
        </section>

        <section id="brief-benchmarks" className="pb-brief-section" aria-labelledby="brief-benchmark-title">
          <ProfileHeading id="brief-benchmark-title" title="Benchmarks">
            <Link prefetch={false} href="/methodology" className="pb-brief-inline-link">Methodology <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </ProfileHeading>
          {charts.length ? (
            <div id="capability-breakdown">
              <BenchmarkExplorer views={charts} />
              <div className="pb-brief-chart-actions">
                <ShareChartAction targetId="capability-breakdown" fileName={`${model.slug}-benchmarks`} shareTitle={`${model.name} benchmarks`} shareText="PromptBill model benchmarks" />
              </div>
            </div>
          ) : <p className="pb-brief-caption">No reviewed benchmark runs are available for this model.</p>}
          {hasDatedBenchmarks ? (
            <div className="pb-brief-record"><ModelBenchmarkIntelligence modelName={model.name} profile={profile} compatiblePeers={benchmarkPeers} /></div>
          ) : null}
          {isText && chartModels.length > 1 ? <AdditionalPerformance slug={model.slug} models={chartModels} /> : null}
        </section>

        <section id="peer-comparisons" className="pb-brief-section" aria-labelledby="brief-alternatives-title">
          <ProfileHeading id="brief-alternatives-title" title="Alternatives">
            <Link prefetch={false} className="pb-brief-inline-link" href={`/alternatives/${model.slug}`}>All alternatives <ArrowRight size={16} aria-hidden="true" /></Link>
          </ProfileHeading>
          {peers.length ? (
            <ul className="pb-brief-peer-list">
              {[model, ...peers].map((peer) => {
                const current = peer.slug === model.slug;
                return (
                  <li key={peer.slug} data-current={current || undefined}>
                    <div className="pb-brief-peer-name">
                      <ProviderLogo provider={peer.provider} providerSlug={peer.providerSlug} modelSlug={peer.slug} />
                      <div>
                        {current ? <strong>{peer.name}</strong> : <Link prefetch={false} href={`/models/${peer.slug}`}>{peer.name}</Link>}
                        <small>{current ? 'You are viewing this model' : normalizeProvider(peer.provider).name}</small>
                      </div>
                    </div>
                    <span>{isText && peer.outputPer1M !== null ? `${formatTokenPrice(peer.outputPer1M)} / 1M output` : peer.contextWindow ? `${peer.contextWindow} context` : MODALITY_LABEL[peer.modality]}</span>
                    {!current && isText ? <Link prefetch={false} className="pb-brief-inline-link" aria-label={`Compare ${model.name} with ${peer.name}`} href={comparisonLink(reportSlugSet, model.slug, peer.slug)}>Compare <ArrowRight size={15} aria-hidden="true" /></Link> :
                      !current ? <Link prefetch={false} className="pb-brief-inline-link" href={`/models/${peer.slug}#brief-pricing`} aria-label={`Rates for ${peer.name}`}>Details <ArrowRight size={15} aria-hidden="true" /></Link> : <span />}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {isText ? <Link prefetch={false} href={`/compare?a=${model.slug}`} className="pb-brief-inline-link">Choose a model to compare <ArrowRight size={15} aria-hidden="true" /></Link> : null}
          {familyModels.length ? (
            <p className="pb-brief-family"><strong>Model family</strong>{familyModels.map((peer) => <Link key={peer.slug} prefetch={false} href={`/models/${peer.slug}`}>{peer.name}</Link>)}</p>
          ) : null}
        </section>

        <section id="brief-deployment" className="pb-brief-section" aria-labelledby="brief-deployment-title">
          <ProfileHeading id="brief-deployment-title" title="Deployment & lifecycle">
            {profile.license ? <EvidenceLink href={profile.license.url}>Weights & license</EvidenceLink> : null}
          </ProfileHeading>
          {routes.length ? (
            <ul className="pb-brief-host-list">
              {routes.map((route, index) => (
                <li key={`${route.host}-${index}`}>
                  <strong>{route.host || model.provider}</strong>
                  <span>{route.providerType || 'Listed endpoint'}</span>
                  <span>{route.evidenceStatus || 'Review status unavailable'}</span>
                  {route.sourceUrl ? <EvidenceLink href={route.sourceUrl}>Source</EvidenceLink> : null}
                </li>
              ))}
            </ul>
          ) : <p className="pb-brief-caption">No hosted routes are listed in the catalog.</p>}
          {routes.length > 0 ? (
            <details className="pb-brief-disclosure">
              <summary>Inspect endpoints and compare deployment costs</summary>
              <div className="pb-brief-record"><LazyProvidersAndEndpoints model={model} /></div>
            </details>
          ) : null}
          {hasLifecycle ? <div className="pb-brief-record"><ModelDeploymentAndLifecycle model={model} profile={profile} successor={successor} /></div> :
            <p className="pb-brief-caption">Catalog status: {status}. A dated lifecycle event is unavailable.</p>}
          {model.aliases.length ? (
            <details className="pb-brief-disclosure" id="aliases">
              <summary>Aliases and endpoint variants ({model.aliases.length})</summary>
              <ul className="pb-brief-aliases">
                {model.aliases.map((alias) => (
                  <li key={alias.slug}>
                    <Link prefetch={false} href={`/models/${alias.slug}`}>{alias.name ?? alias.slug}</Link>
                    <code>{alias.openrouterId || alias.slug}</code>
                    {alias.inputPrice !== model.inputPer1M || alias.outputPrice !== model.outputPer1M ?
                      <span>{formatTokenPrice(alias.inputPrice)} input · {formatTokenPrice(alias.outputPrice)} output</span> : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>

        <section id="brief-developer" className="pb-brief-section" aria-labelledby="brief-developer-title">
          <ProfileHeading id="brief-developer-title" title="API & specifications">
            {direct ? <EvidenceLink href={direct.url}>Developer documentation</EvidenceLink> :
              router ? <EvidenceLink href={router.url}>Router listing</EvidenceLink> : null}
          </ProfileHeading>
          {apiId ? (
            <div className="pb-brief-api">
              <Code2 size={19} aria-hidden="true" />
              <CopyApiIdButton apiId={apiId} label={direct ? 'Direct API ID' : 'Router ID'} />
              {direct?.snapshot && direct.snapshot !== apiId ? <CopyApiIdButton apiId={direct.snapshot} label="Snapshot" /> : null}
            </div>
          ) : null}
          <div className="pb-brief-record"><ModelTechnicalSpecs model={model} profile={profile} statusLabel={status} successor={successor} directions={{ inputs, outputs }} /></div>
        </section>

        <section id="brief-evidence" className="pb-brief-section" aria-labelledby="brief-evidence-title">
          <ProfileHeading id="brief-evidence-title" title="Sources & evidence">
            <Link prefetch={false} href="/methodology" className="pb-brief-inline-link">How we verify <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </ProfileHeading>
          <div className="pb-brief-record"><ModelEvidencePanel model={model} profile={profile} evidenceProfile={getModelEvidenceProfile(model)} /></div>
          {help ? (
            <section id="model-blog-post" className="pb-brief-editorial">
              <h3>{help.title || `${model.name} deep dive`}</h3>
              {help.summary ? <p>{help.summary}</p> : null}
              <MarkdownContent markdown={help.content} />
            </section>
          ) : null}
          <div className="pb-brief-record">
            <ModelFaqSection modelName={model.name} modelSlug={model.slug} provider={model.provider} summaryText={summary} faqs={faqs} />
          </div>
          <div className="pb-brief-community">
            <span>Community votes</span>
            <ModelVoteButton slug={model.slug} modelName={model.name} size="sm" />
          </div>
        </section>
      </article>
    </GeneratedPageShell>
  );
}

export function briefFaqs(model: CatalogModel, profile: ModelIntelligenceProfile, status: string, peers: CatalogModel[]): ModelFaqEntry[] {
  const rate = profile.unitOffers[0];
  return [
    {
      question: `How is ${model.name} billed?`,
      answer: rate
        ? `${rate.metric} is listed at ${formatTokenPrice(rate.amount)} ${unitLabel(rate.unit)} on the ${rate.tier} tier. Billing conditions appear in Pricing.`
        : profile.direct?.quote?.standard[0]
          ? `The published direct schedule starts at ${formatTokenPrice(profile.direct.quote.standard[0].input)} input and ${formatTokenPrice(profile.direct.quote.standard[0].output)} output per million tokens. The request size and service tier can change the applicable rate.`
          : 'See the rate schedule for the listed providers and any documented billing conditions.',
    },
    {
      question: `What should I check before integrating ${model.name}?`,
      answer: [
        `Its catalog lifecycle status is ${status}.`,
        profile.shutdown ? `The published shutdown date is ${profile.shutdown.date}.` : '',
        profile.direct?.context ? `The direct context window is ${profile.direct.context.toLocaleString('en-US')} tokens.` : '',
        model.modality === 'text' && profile.direct ? `Output limit: ${formatOutputLimitDisplay(model, profile)}.` : '',
        peers.length ? `Related catalog models include ${peers.slice(0, 3).map((peer) => peer.name).join(', ')}.` : '',
      ].filter(Boolean).join(' '),
    },
  ];
}
