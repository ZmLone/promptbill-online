// Canonical data architecture for P02-01:
// Separates developer (creator lab), family, version/snapshot, serving provider,
// endpoint, router/free offer, pricing tier, benchmark and history summaries
// without altering existing public slugs, routes, or flat CatalogModel fields.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from './labResolver.ts';
import { normalizeProvider, toSlug } from './taxonomy.ts';

export type CanonicalEntityKind =
  | 'canonical_model'
  | 'version_snapshot'
  | 'router_meta'
  | 'gateway_listing'
  | 'free_offer';

export type DeveloperResolutionSource =
  | 'creator_lab'
  | 'provider_taxonomy'
  | 'unknown';

export interface CanonicalDeveloperRef {
  name: string;
  slug: string;
  resolvedFrom: DeveloperResolutionSource;
}

export interface CanonicalFamilyRef {
  name: string | null;
  slug: string | null;
}

export interface CanonicalVersionRef {
  /** Exact version/snapshot discriminator used in canonicalVersionKey, or 'default'. */
  discriminator: string;
  /** Extracted ISO-like snapshot date (YYYY-MM-DD, YYYY-MM, or MMDD) when explicitly present. */
  snapshotDate: string | null;
  /** Explicit release or variant qualifier (e.g. 'preview', 'exp', 'chat', 'latest', 'abliterated', 'free'). */
  qualifiers: string[];
  isSnapshot: boolean;
  isPreview: boolean;
  isLatestAlias: boolean;
}

export interface CanonicalServingEndpoint {
  /** Deterministic key preventing accidental endpoint collisions on the same model. */
  endpointKey: string;
  servingProviderName: string;
  servingProviderSlug: string;
  providerType: 'Official API' | 'Router' | 'Inference Cloud';
  endpointModelId: string | null;
  isOfficialFirstParty: boolean;
  isRouter: boolean;
  isFreeOffer: boolean;
  hasTokenRates: boolean;
  pricingUnitRaw: string | null;
}

export interface CanonicalPricingTierSummary {
  tierLabel: string | null;
  isFreeOffer: boolean;
  hasStandardTokenRates: boolean;
  hasPromptCaching: boolean;
  hasCacheWrite: boolean;
  hasBatchPricing: boolean;
  hasLongContextTier: boolean;
}

export interface CanonicalBenchmarkSummary {
  hasCompositeScore: boolean;
  hasElo: boolean;
  hasSubBenchmarks: boolean;
  dimensionCount: number;
}

export interface CanonicalHistorySummary {
  entryCount: number;
  earliestDate: string | null;
  latestDate: string | null;
  distinctHosts: string[];
}

export interface CanonicalModelArchitecture {
  /** Conceptual model key shared by deployments/versions of the same base model. */
  canonicalModelKey: string;
  /** Version- and variant-preserving key preventing distinct versions from collapsing. */
  canonicalVersionKey: string;
  /** Entity kind separating canonical models from snapshots, routers, gateway wrappers, and free offers. */
  entityKind: CanonicalEntityKind;
  developer: CanonicalDeveloperRef;
  family: CanonicalFamilyRef;
  version: CanonicalVersionRef;
  endpoints: CanonicalServingEndpoint[];
  pricingTier: CanonicalPricingTierSummary;
  benchmarks: CanonicalBenchmarkSummary;
  history: CanonicalHistorySummary;
  relationships: {
    publicSlug: string;
    successorSlug: string | null;
    aliasCount: number;
    servingEndpointCount: number;
    officialEndpointCount: number;
    routerEndpointCount: number;
    inferenceCloudEndpointCount: number;
    freeOfferEndpointCount: number;
    isGatewayPrefixedSlug: boolean;
    gatewayHost: string | null;
  };
}

export interface CanonicalIdentityInput {
  id?: string | null;
  slug: string;
  name?: string | null;
  provider?: string | null;
  providerSlug?: string | null;
  modality?: string | null;
  pricingUnit?: string | null;
  family?: string | null;
  tier?: string | null;
  lifecycleStatus?: string | null;
  successorSlug?: string | null;
  aliases?: ReadonlyArray<{ slug: string }> | null;
  openrouterId?: string | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscount?: number | null;
  longContextThresholdTokens?: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  score?: number | null;
  elo?: number | null;
  ag?: number | null;
  co?: number | null;
  re?: number | null;
  mm?: number | null;
  kn?: number | null;
  ml?: number | null;
  if?: number | null;
  ma?: number | null;
  subBenchmarks?: Record<string, number | null> | null;
  notes?: string | null;
  priceHistory?: ReadonlyArray<{
    date?: string | null;
    host?: string | null;
    observation?: { host?: string | null; source?: string | null } | null;
  }> | null;
  hostingEndpoints?: ReadonlyArray<{
    host?: string | null;
    modelId?: string | null;
    providerType?: string | null;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    pricingUnit?: string | null;
    notes?: string | null;
  }> | null;
}

export type IdentityIssueSeverity = 'error' | 'warning';

export type IdentityIssueCode =
  | 'duplicate_slug'
  | 'duplicate_id'
  | 'duplicate_endpoint_key'
  | 'unlinked_version_collision'
  | 'broken_successor_slug'
  | 'successor_cycle'
  | 'router_mislabeled_official';

export interface CanonicalIdentityIssue {
  code: IdentityIssueCode;
  severity: IdentityIssueSeverity;
  slugs: string[];
  message: string;
}

export interface CanonicalIdentityValidationReport {
  totalModels: number;
  entityKindCounts: Record<CanonicalEntityKind, number>;
  uniqueCanonicalModels: number;
  uniqueCanonicalVersions: number;
  errorCount: number;
  warningCount: number;
  issues: CanonicalIdentityIssue[];
}

const KNOWN_ROUTER_HOST_PATTERN =
  /\b(openrouter|vercel\s*ai\s*gateway|kilo\s*gateway|llm\s*gateway|nanogpt|nano-?gpt|venice\s*ai|aimlapi|opencode|chutes|router)\b/i;

const GATEWAY_SLUG_PREFIX_PATTERN =
  /^(?:openrouter|vercel|kilo|venice|nanogpt|nano-gpt|opencode-go|opencode|llm-gateway|llmgateway|aimlapi|chutes)-/i;

const ROUTER_META_SLUGS = new Set(['free', 'openrouter-auto', 'auto']);

const QUALIFIER_TOKENS = [
  'preview',
  'latest',
  'exp',
  'experimental',
  'beta',
  'alpha',
  'chat',
  'instruct',
  'thinking',
  'reasoning',
  'free',
  'abliterated',
  'uncensored',
  'tee',
  'online',
  'exacto',
  'nitro',
  'floor',
  'contributor',
] as const;

function nonEmpty(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function extractSnapshotDate(slug: string, name: string | null): string | null {
  const combined = `${slug} ${name ?? ''}`;
  // YYYY-MM-DD (e.g. gpt-4o-2024-11-20)
  const isoMatch = combined.match(/\b(202[3-9])[-_/](\d{2})[-_/](\d{2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  // YYYYMMDD (e.g. qwen3-5-plus-20260420)
  const compactIso = combined.match(/\b(202[3-9])(\d{2})(\d{2})\b/);
  if (compactIso) {
    const month = Number(compactIso[2]);
    const day = Number(compactIso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${compactIso[1]}-${compactIso[2]}-${compactIso[3]}`;
    }
  }
  // MM-YYYY (e.g. command-r7b-12-2024)
  const mmYyyy = combined.match(/\b(0[1-9]|1[0-2])-(202[3-9])\b/);
  if (mmYyyy) {
    return `${mmYyyy[2]}-${mmYyyy[1]}`;
  }
  // YYMM at end of slug (e.g. mistral-large-2512, mistral-large-2407, voxtral-small-24b-2507)
  const yymm = slug.match(/-(2[4-9])(0[1-9]|1[0-2])(?:$|-)/);
  if (yymm) {
    return `20${yymm[1]}-${yymm[2]}`;
  }
  // MM-DD or MMDD trailing release stamp (e.g. qwen3-5-plus-02-15, deepseek-v4-flash-0731)
  const mmDdDash = slug.match(/-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:$|-)/);
  if (mmDdDash) {
    return `${mmDdDash[1]}-${mmDdDash[2]}`;
  }
  const mmDdCompact = slug.match(/-(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/);
  if (mmDdCompact) {
    return `${mmDdCompact[1]}-${mmDdCompact[2]}`;
  }
  return null;
}

function extractQualifiers(slug: string, name: string | null, openrouterId: string | null): string[] {
  const slugTokens = new Set(
    slug
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
  );
  const nameTokens = new Set(
    (name ?? '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
  );
  const found: string[] = [];
  for (const token of QUALIFIER_TOKENS) {
    if (slugTokens.has(token) || nameTokens.has(token)) {
      found.push(token);
    }
  }
  if (openrouterId && /:free\b/i.test(openrouterId) && !found.includes('free')) {
    found.push('free');
  }
  return found;
}

function isFreeOfferEndpoint(ep: {
  host?: string | null;
  modelId?: string | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  notes?: string | null;
}): boolean {
  if (ep.modelId && /:free\b/i.test(ep.modelId)) return true;
  if (ep.inputPer1M === 0 && ep.outputPer1M === 0) return true;
  if (ep.notes && /\bfree\s+tier\b|\bopenrouter\/free\b/i.test(ep.notes) && (ep.inputPer1M === 0 || ep.inputPer1M === null)) {
    return true;
  }
  return false;
}

function normalizeEndpointProviderType(
  raw: string | null | undefined,
  host: string
): 'Official API' | 'Router' | 'Inference Cloud' {
  if (raw === 'Official API' || raw === 'Router' || raw === 'Inference Cloud') {
    return raw;
  }
  if (KNOWN_ROUTER_HOST_PATTERN.test(host)) return 'Router';
  return 'Inference Cloud';
}

function resolveDeveloper(input: CanonicalIdentityInput, isRouterMeta: boolean): CanonicalDeveloperRef {
  if (isRouterMeta) {
    return {
      name: 'Router / Meta-Listing',
      slug: 'router-meta',
      resolvedFrom: 'unknown',
    };
  }
  const lab = resolveCreatorLab({
    id: input.id ?? undefined,
    slug: input.slug,
    name: input.name ?? undefined,
    family: input.family ?? undefined,
    provider: input.provider ?? undefined,
    providerSlug: input.providerSlug ?? undefined,
  });
  if (lab) {
    return {
      name: lab.provider,
      slug: lab.providersSlug,
      resolvedFrom: 'creator_lab',
    };
  }
  const rawProvider = nonEmpty(input.provider);
  if (rawProvider && !/^unknown\b|^independent\s*\/\s*stealth$/i.test(rawProvider)) {
    const canon = normalizeProvider(rawProvider);
    return {
      name: canon.name,
      slug: canon.slug,
      resolvedFrom: 'provider_taxonomy',
    };
  }
  return {
    name: rawProvider ?? 'Unknown Developer',
    slug: rawProvider ? toSlug(rawProvider) || 'unknown' : 'unknown',
    resolvedFrom: 'unknown',
  };
}

/**
 * Builds the canonical entity & relationship structure for a catalog record (P02-01).
 * Preserves existing public slug and never mutates input fields.
 */
export function buildCanonicalModelArchitecture(
  input: CanonicalIdentityInput
): CanonicalModelArchitecture {
  const slug = input.slug.trim();
  const name = nonEmpty(input.name);
  const openrouterId = nonEmpty(input.openrouterId);

  const gateway = extractGatewayEndpoint({
    id: input.id ?? undefined,
    slug,
    name: name ?? undefined,
    provider: input.provider ?? undefined,
    providerSlug: input.providerSlug ?? undefined,
  });
  const isGatewayPrefixedSlug = GATEWAY_SLUG_PREFIX_PATTERN.test(slug);
  const isRouterMeta =
    ROUTER_META_SLUGS.has(slug.toLowerCase()) ||
    (nonEmpty(input.tier)?.toLowerCase() === 'router' &&
      /\brouter\b/i.test(name ?? '') &&
      !/\b(claude|gpt|gemini|deepseek|qwen|llama|mistral|grok|glm|minimax|kimi)\b/i.test(
        `${slug} ${name ?? ''}`
      ));

  const developer = resolveDeveloper(input, isRouterMeta);
  const familyName = nonEmpty(input.family);
  const family: CanonicalFamilyRef = {
    name: familyName,
    slug: familyName ? toSlug(familyName) || null : null,
  };

  const snapshotDate = extractSnapshotDate(slug, name);
  const qualifiers = extractQualifiers(slug, name, openrouterId);
  const isPreview =
    qualifiers.includes('preview') ||
    qualifiers.includes('exp') ||
    qualifiers.includes('experimental') ||
    qualifiers.includes('beta') ||
    qualifiers.includes('alpha') ||
    nonEmpty(input.lifecycleStatus)?.toLowerCase() === 'preview';
  const isLatestAlias = qualifiers.includes('latest');
  const isSnapshot = snapshotDate !== null;

  // Preserve '+' tokens (e.g. "Command R+" vs "Command R") before normalization so distinct models never merge.
  const plusSafeName = name ? name.replace(/\+/g, ' plus ') : undefined;
  const rawBase =
    normalizeModelIdentity({
      id: input.id ?? undefined,
      slug,
      name: plusSafeName,
      provider: developer.name,
    }) || toSlug(slug);

  // Strip snapshot dates and trailing qualifier tokens ONLY for the conceptual canonicalModelKey;
  // keep them intact in canonicalVersionKey so distinct versions/variants NEVER collide.
  const strippedConceptualBase = rawBase
    .replace(/-(?:202[3-9]-\d{2}-\d{2}|202[3-9]\d{4}|(?:0[1-9]|1[0-2])-202[3-9]|(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])|2[4-9](?:0[1-9]|1[0-2]))(?=$|-)/g, '')
    .replace(/-(?:preview|latest|exp|experimental|beta|alpha|free)$/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || rawBase;

  const discriminatorParts: string[] = [];
  if (snapshotDate) discriminatorParts.push(snapshotDate);
  for (const q of qualifiers) {
    if (!discriminatorParts.includes(q)) discriminatorParts.push(q);
  }
  // Keep gateway wrapper distinct in version key when a separate gateway-prefixed record exists
  if (isGatewayPrefixedSlug && gateway) {
    const gwSlug = toSlug(gateway.host);
    if (gwSlug && !discriminatorParts.includes(`via-${gwSlug}`)) {
      discriminatorParts.push(`via-${gwSlug}`);
    }
  }
  const discriminator = discriminatorParts.length > 0 ? discriminatorParts.join('+') : 'default';

  const canonicalModelKey = `${developer.slug}::${strippedConceptualBase}`;
  const canonicalVersionKey = `${canonicalModelKey}@${discriminator}`;

  const endpoints: CanonicalServingEndpoint[] = (input.hostingEndpoints ?? [])
    .filter((ep): ep is NonNullable<typeof ep> => Boolean(ep && nonEmpty(ep.host)))
    .map((ep) => {
      const host = ep.host!.trim();
      const hostSlug = toSlug(host) || 'unknown-host';
      const providerType = normalizeEndpointProviderType(ep.providerType, host);
      const endpointModelId = nonEmpty(ep.modelId);
      const idSegment = endpointModelId ? toSlug(endpointModelId) : toSlug(slug);
      const endpointKey = `${hostSlug}::${toSlug(providerType)}::${idSegment}`;
      const isRouter = providerType === 'Router' || KNOWN_ROUTER_HOST_PATTERN.test(host);
      const isFree = isFreeOfferEndpoint(ep);
      return {
        endpointKey,
        servingProviderName: host,
        servingProviderSlug: hostSlug,
        providerType,
        endpointModelId,
        isOfficialFirstParty: providerType === 'Official API' && !isRouter,
        isRouter,
        isFreeOffer: isFree,
        hasTokenRates: isFiniteNonNeg(ep.inputPer1M) && isFiniteNonNeg(ep.outputPer1M),
        pricingUnitRaw: nonEmpty(ep.pricingUnit),
      };
    });

  const normalizedModality = nonEmpty(input.modality)?.toLowerCase() ?? 'text';
  const normalizedUnit = nonEmpty(input.pricingUnit)?.toLowerCase() ?? 'per_1m_tokens';
  const isFreeOfferModel =
    qualifiers.includes('free') ||
    (input.inputPer1M === 0 &&
      input.outputPer1M === 0 &&
      normalizedModality === 'text' &&
      normalizedUnit === 'per_1m_tokens');

  const entityKind: CanonicalEntityKind = isRouterMeta
    ? 'router_meta'
    : isFreeOfferModel
      ? 'free_offer'
      : isGatewayPrefixedSlug
        ? 'gateway_listing'
        : isSnapshot || isPreview || isLatestAlias
          ? 'version_snapshot'
          : 'canonical_model';

  const pricingTier: CanonicalPricingTierSummary = {
    tierLabel: nonEmpty(input.tier),
    isFreeOffer: isFreeOfferModel,
    hasStandardTokenRates: isFiniteNonNeg(input.inputPer1M) && isFiniteNonNeg(input.outputPer1M),
    hasPromptCaching: isFiniteNonNeg(input.cachedInputPer1M),
    hasCacheWrite: isFiniteNonNeg(input.cacheWritePer1M),
    hasBatchPricing: isFiniteNonNeg(input.batchDiscount) && input.batchDiscount > 0,
    hasLongContextTier:
      isFiniteNonNeg(input.longContextThresholdTokens) &&
      input.longContextThresholdTokens > 0 &&
      (isFiniteNonNeg(input.longContextMultiplierInput) ||
        isFiniteNonNeg(input.longContextMultiplierOutput)),
  };

  const dimensionValues = [
    input.ag,
    input.co,
    input.re,
    input.mm,
    input.kn,
    input.ml,
    input.if,
    input.ma,
  ].filter((v) => isFiniteNonNeg(v));
  const subBenchCount =
    input.subBenchmarks && typeof input.subBenchmarks === 'object'
      ? Object.values(input.subBenchmarks).filter((v) => isFiniteNonNeg(v)).length
      : 0;
  const benchmarks: CanonicalBenchmarkSummary = {
    hasCompositeScore: isFiniteNonNeg(input.score),
    hasElo: isFiniteNonNeg(input.elo),
    hasSubBenchmarks: subBenchCount > 0,
    dimensionCount: dimensionValues.length,
  };

  const historyList = Array.isArray(input.priceHistory) ? input.priceHistory : [];
  const historyDates = historyList
    .map((h) => nonEmpty(h.date)?.slice(0, 10) ?? null)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();
  const historyHosts = Array.from(
    new Set(
      historyList
        .map((h) => nonEmpty(h.observation?.host) ?? nonEmpty(h.host))
        .filter((h): h is string => Boolean(h))
    )
  ).sort();
  const history: CanonicalHistorySummary = {
    entryCount: historyList.length,
    earliestDate: historyDates[0] ?? null,
    latestDate: historyDates[historyDates.length - 1] ?? null,
    distinctHosts: historyHosts,
  };

  return {
    canonicalModelKey,
    canonicalVersionKey,
    entityKind,
    developer,
    family,
    version: {
      discriminator,
      snapshotDate,
      qualifiers,
      isSnapshot,
      isPreview,
      isLatestAlias,
    },
    endpoints,
    pricingTier,
    benchmarks,
    history,
    relationships: {
      publicSlug: slug,
      successorSlug: nonEmpty(input.successorSlug),
      aliasCount: Array.isArray(input.aliases) ? input.aliases.length : 0,
      servingEndpointCount: endpoints.length,
      officialEndpointCount: endpoints.filter((e) => e.providerType === 'Official API').length,
      routerEndpointCount: endpoints.filter((e) => e.providerType === 'Router').length,
      inferenceCloudEndpointCount: endpoints.filter((e) => e.providerType === 'Inference Cloud').length,
      freeOfferEndpointCount: endpoints.filter((e) => e.isFreeOffer).length,
      isGatewayPrefixedSlug,
      gatewayHost: gateway?.host ?? null,
    },
  };
}

/**
 * Validates the complete catalog's canonical identity and relationship graph:
 * - Duplicate slugs / IDs (errors)
 * - Duplicate endpoint keys on the same model (errors)
 * - Unlinked canonicalVersionKey collisions across distinct models (warnings)
 * - Broken successorSlug links (warnings) & successor cycles (errors)
 * - Router hosts mislabeled as Official API (warnings)
 */
export function validateCanonicalIdentityGraph(
  models: ReadonlyArray<CanonicalIdentityInput & { canonical?: CanonicalModelArchitecture }>
): CanonicalIdentityValidationReport {
  const issues: CanonicalIdentityIssue[] = [];
  const entityKindCounts: Record<CanonicalEntityKind, number> = {
    canonical_model: 0,
    version_snapshot: 0,
    router_meta: 0,
    gateway_listing: 0,
    free_offer: 0,
  };

  const slugCounts = new Map<string, number>();
  const idCounts = new Map<string, string[]>();
  const bySlug = new Map<string, CanonicalIdentityInput>();
  const versionBuckets = new Map<string, Array<{ slug: string; successorSlug: string | null }>>();
  const canonicalModelKeys = new Set<string>();

  for (const model of models) {
    const slug = model.slug.trim();
    const id = nonEmpty(model.id) ?? slug;
    slugCounts.set(slug, (slugCounts.get(slug) ?? 0) + 1);
    const idList = idCounts.get(id) ?? [];
    idList.push(slug);
    idCounts.set(id, idList);
    if (!bySlug.has(slug)) bySlug.set(slug, model);

    const arch = model.canonical ?? buildCanonicalModelArchitecture(model);
    entityKindCounts[arch.entityKind] += 1;
    canonicalModelKeys.add(arch.canonicalModelKey);

    const versionBucket = versionBuckets.get(arch.canonicalVersionKey) ?? [];
    versionBucket.push({ slug, successorSlug: arch.relationships.successorSlug });
    versionBuckets.set(arch.canonicalVersionKey, versionBucket);

    // Endpoint key collision check within a single model
    const seenEndpoints = new Set<string>();
    for (const ep of arch.endpoints) {
      if (seenEndpoints.has(ep.endpointKey)) {
        issues.push({
          code: 'duplicate_endpoint_key',
          severity: 'error',
          slugs: [slug],
          message: `Model "${slug}" contains duplicate serving endpoint key "${ep.endpointKey}".`,
        });
      }
      seenEndpoints.add(ep.endpointKey);

      if (ep.providerType === 'Official API' && KNOWN_ROUTER_HOST_PATTERN.test(ep.servingProviderName)) {
        issues.push({
          code: 'router_mislabeled_official',
          severity: 'warning',
          slugs: [slug],
          message: `Model "${slug}" lists router host "${ep.servingProviderName}" with providerType "Official API".`,
        });
      }
    }
  }

  for (const [slug, count] of slugCounts) {
    if (count > 1) {
      issues.push({
        code: 'duplicate_slug',
        severity: 'error',
        slugs: [slug],
        message: `Duplicate catalog slug "${slug}" appears ${count} times.`,
      });
    }
  }

  for (const [id, slugs] of idCounts) {
    if (slugs.length > 1) {
      issues.push({
        code: 'duplicate_id',
        severity: 'error',
        slugs,
        message: `Duplicate catalog id "${id}" shared by slugs: ${slugs.join(', ')}.`,
      });
    }
  }

  for (const [versionKey, entries] of versionBuckets) {
    if (entries.length <= 1) continue;
    const entrySlugSet = new Set(entries.map((e) => e.slug));
    // Check if records are already linked via successorSlug
    const allLinkedToGroup = entries.filter((e) => !e.successorSlug || !entrySlugSet.has(e.successorSlug)).length <= 1;
    if (!allLinkedToGroup) {
      issues.push({
        code: 'unlinked_version_collision',
        severity: 'warning',
        slugs: entries.map((e) => e.slug),
        message: `Multiple unlinked records share canonicalVersionKey "${versionKey}": ${entries.map((e) => e.slug).join(', ')}.`,
      });
    }
  }

  // Successor link & cycle validation
  for (const model of models) {
    const slug = model.slug.trim();
    const successor = nonEmpty(model.successorSlug);
    if (!successor) continue;
    if (!bySlug.has(successor)) {
      issues.push({
        code: 'broken_successor_slug',
        severity: 'warning',
        slugs: [slug],
        message: `Model "${slug}" references successorSlug "${successor}" which is not present in the catalog.`,
      });
      continue;
    }
    const visited = new Set<string>([slug]);
    let cursor: string | null = successor;
    while (cursor) {
      if (visited.has(cursor)) {
        issues.push({
          code: 'successor_cycle',
          severity: 'error',
          slugs: Array.from(visited),
          message: `Successor cycle detected involving "${slug}" -> "${cursor}".`,
        });
        break;
      }
      visited.add(cursor);
      cursor = nonEmpty(bySlug.get(cursor)?.successorSlug);
    }
  }

  return {
    totalModels: models.length,
    entityKindCounts,
    uniqueCanonicalModels: canonicalModelKeys.size,
    uniqueCanonicalVersions: versionBuckets.size,
    errorCount: issues.filter((i) => i.severity === 'error').length,
    warningCount: issues.filter((i) => i.severity === 'warning').length,
    issues,
  };
}
