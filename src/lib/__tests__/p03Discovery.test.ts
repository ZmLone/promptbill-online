import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildCanonicalModelArchitecture } from '../canonicalIdentity.ts';
import { classifyCanonicalUseCases } from '../modelUseCases.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import { classifyCanonicalLicense, normalizeCanonicalLifecycle } from '../modelLicense.ts';
import { normalizeModelModalities, normalizeModelModality, normalizeModelPricingUnit } from '../modelTypes.ts';
import { parseContextTokens } from '../pricingEngine.ts';
import { slugifyProvider } from '../hubs.ts';
import { workloadValue } from '../ranking.ts';
import {
  areModalitiesComparable,
  arePricingUnitsComparable,
  compareNullableMetric,
  computeTokenBlended3to1,
  formatTriStateLabel,
  getSupportedInputModalities,
  getSupportedOutputModalities,
  isVerifiedFreeTokenOffer,
  type CompactEndpointRate,
} from '../discoveryFoundation.ts';
import {
  buildDirectoryQueryString,
  DEFAULT_DIRECTORY_FILTERS,
  filterAndSortDirectoryModels,
  parseDirectorySearchParams,
} from '../discoveryDirectory.ts';
import type { DirectoryModel } from '../modelDirectory.ts';
import {
  DEFAULT_SELECTOR_REQUIREMENTS,
  evaluateLlmSelector,
} from '../llmSelectorEngine.ts';
import type { LlmSelectorModel } from '../llmSelectorData.ts';
import {
  buildComparisonCsv,
  buildComparisonMatrix,
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
} from '../compareEngine.ts';
import {
  deleteSavedComparisonRecord,
  parseSavedComparisons,
  readSavedComparisons,
  saveComparisonRecord,
} from '../savedComparisons.ts';
import {
  DEFAULT_ALTERNATIVES_WORKLOAD,
  evaluateAlternatives,
  selectAlternativeCandidatePool,
} from '../alternativesEngine.ts';

interface RawModelRecord {
  id?: string;
  slug: string;
  name?: string;
  provider?: string;
  providerSlug?: string;
  family?: string | null;
  modality?: string;
  modalities?: string[];
  pricingUnit?: string;
  isNonGenerative?: boolean;
  lifecycleStatus?: string | null;
  archived?: boolean;
  deprecated?: boolean;
  active?: boolean;
  successorSlug?: string | null;
  license?: 'Open' | 'Closed' | null;
  licenseLabel?: string | null;
  score?: number | null;
  qualityScore?: number | null;
  rank?: number | null;
  co?: number | null;
  re?: number | null;
  ag?: number | null;
  ma?: number | null;
  mm?: number | null;
  kn?: number | null;
  ml?: number | null;
  if?: number | null;
  elo?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscount?: number | null;
  longContextThresholdTokens?: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  contextWindow?: string | null;
  maxOutputTokens?: string | null;
  tokPerSec?: number | null;
  rpmLimit?: string | null;
  tpmLimit?: string | null;
  rpdLimit?: string | null;
  tpdLimit?: string | null;
  bestFor?: string | null;
  notes?: string | null;
  evidence?: string | null;
  lastVerified?: string | null;
  capabilities?: {
    reasoning?: boolean | null;
    toolCall?: boolean | null;
    structuredOutput?: boolean | null;
    vision?: boolean | null;
    openWeight?: boolean | null;
  } | null;
  hostingEndpoints?: Array<{
    host: string;
    modelId?: string | null;
    providerType?: 'Official API' | 'Router' | 'Inference Cloud';
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    cachedInputPer1M?: number | null;
    cacheWritePer1M?: number | null;
    batchDiscount?: number | null;
    tokPerSec?: number | null;
    latencyMs?: number | null;
    evidenceStatus?: 'Verified' | 'Estimated' | 'Unavailable';
    sourceUrl?: string | null;
    lastVerified?: string | null;
    contextWindow?: string | null;
    maxOutputTokens?: string | null;
    reasoning?: boolean | null;
    toolCall?: boolean | null;
    structuredOutput?: boolean | null;
  }>;
  pricingProvenance?: { status?: 'Verified' | 'Estimated' | 'Unavailable'; sourceUrl?: string | null; lastVerified?: string | null };
  benchmarkProvenance?: { status?: 'Verified' | 'Estimated' | 'Unavailable'; sourceUrl?: string | null; lastVerified?: string | null };
  speedProvenance?: { status?: 'Verified' | 'Estimated' | 'Unavailable'; sourceUrl?: string | null; lastVerified?: string | null };
}

function loadRawCatalog(): RawModelRecord[] {
  const filePath = path.join(process.cwd(), 'src', 'data', 'models.json');
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return Array.isArray(parsed) ? parsed : (parsed.models ?? []);
}

function projectRawToCompareAndSelector(raw: RawModelRecord): {
  directory: DirectoryModel;
  selector: LlmSelectorModel;
  compare: CompareModelProjection;
} {
  const modality = normalizeModelModality(raw.modality);
  const modalities = normalizeModelModalities(raw.modalities, modality);
  const pricingUnit = normalizeModelPricingUnit(raw.pricingUnit);
  const isNonGen = Boolean(raw.isNonGenerative);
  const arch = buildCanonicalModelArchitecture({
    ...raw,
    modality,
    pricingUnit,
  });
  const cap = normalizeCanonicalCapabilities({
    modality,
    modalities,
    isNonGenerative: isNonGen,
    legacyCapabilities: raw.capabilities ?? null,
    cachedInputPer1M: raw.cachedInputPer1M ?? null,
    cacheWritePer1M: raw.cacheWritePer1M ?? null,
    batchDiscount: raw.batchDiscount ?? null,
    hostingEndpoints: raw.hostingEndpoints ?? [],
    bestFor: raw.bestFor ?? null,
  });
  const useCases = classifyCanonicalUseCases({
    bestFor: raw.bestFor ?? null,
    isNonGenerative: isNonGen,
  });
  const license = classifyCanonicalLicense(raw.licenseLabel, raw.license ?? raw.capabilities?.openWeight ?? null);
  const lifecycle = normalizeCanonicalLifecycle(raw);
  const ev = buildCanonicalEvidenceProfile({
    slug: raw.slug,
    evidence: raw.evidence ?? null,
    lastVerified: raw.lastVerified ?? null,
    inputPer1M: raw.inputPer1M ?? null,
    outputPer1M: raw.outputPer1M ?? null,
    pricingUnit,
    score: raw.score ?? null,
    tokPerSec: raw.tokPerSec ?? null,
    isNonGenerative: isNonGen,
    rpmLimit: raw.rpmLimit ?? null,
    tpmLimit: raw.tpmLimit ?? null,
    rpdLimit: raw.rpdLimit ?? null,
    tpdLimit: raw.tpdLimit ?? null,
    license: raw.license ?? null,
    licenseLabel: raw.licenseLabel ?? null,
    lifecycleStatus: raw.lifecycleStatus ?? null,
    archived: raw.archived ?? null,
    pricingProvenance: raw.pricingProvenance ?? null,
    benchmarkProvenance: raw.benchmarkProvenance ?? null,
    speedProvenance: raw.speedProvenance ?? null,
    hostingEndpoints: raw.hostingEndpoints ?? [],
  });

  const hasFree = isVerifiedFreeTokenOffer({
    pricingUnit,
    inputPer1M: raw.inputPer1M ?? null,
    outputPer1M: raw.outputPer1M ?? null,
    isFreeOfferTier: arch.pricingTier.isFreeOffer,
    freeOfferEndpointCount: arch.relationships.freeOfferEndpointCount,
    pricingStatus: ev.fields.pricing.verificationStatus,
  });

  const endpoints: CompactEndpointRate[] = (raw.hostingEndpoints ?? []).map((ep) => ({
    host: ep.host,
    hostSlug: slugifyProvider(ep.host),
    modelId: ep.modelId ?? null,
    providerType: ep.providerType ?? 'Official API',
    inputPer1M: ep.inputPer1M ?? null,
    cachedInputPer1M: ep.cachedInputPer1M ?? null,
    cacheWritePer1M: ep.cacheWritePer1M ?? null,
    outputPer1M: ep.outputPer1M ?? null,
    batchDiscount: ep.batchDiscount ?? null,
    tokPerSec: typeof ep.tokPerSec === 'number' && ep.tokPerSec > 0 ? ep.tokPerSec : null,
    latencyMs: typeof ep.latencyMs === 'number' && ep.latencyMs > 0 ? ep.latencyMs : null,
    evidenceStatus: ep.evidenceStatus ?? 'Estimated',
    sourceUrl: ep.sourceUrl ?? null,
    lastVerified: ep.lastVerified ?? null,
    contextWindow: ep.contextWindow ?? null,
    maxOutputTokens: ep.maxOutputTokens ?? null,
    reasoning: typeof ep.reasoning === 'boolean' ? ep.reasoning : null,
    toolCall: typeof ep.toolCall === 'boolean' ? ep.toolCall : null,
    structuredOutput: typeof ep.structuredOutput === 'boolean' ? ep.structuredOutput : null,
    isFreeOffer:
      pricingUnit === 'per_1m_tokens' &&
      ep.inputPer1M === 0 &&
      ep.outputPer1M === 0 &&
      ep.evidenceStatus !== 'Unavailable',
  }));

  const servingHosts = arch.endpoints.map((e) => ({
    name: e.servingProviderName,
    slug: e.servingProviderSlug,
    providerType: e.providerType,
    isOfficialFirstParty: e.isOfficialFirstParty,
    isRouter: e.isRouter,
    isFreeOffer: e.isFreeOffer,
  }));

  const blended3to1 = computeTokenBlended3to1(pricingUnit, raw.inputPer1M ?? null, raw.outputPer1M ?? null);
  const directory: DirectoryModel = {
    id: raw.id ?? raw.slug,
    slug: raw.slug,
    name: raw.name ?? raw.slug,
    provider: arch.developer.name,
    providerSlug: arch.developer.slug,
    family: arch.family.name,
    familySlug: arch.family.slug,
    entityKind: arch.entityKind,
    canonicalModelKey: arch.canonicalModelKey,
    snapshotDate: arch.version.snapshotDate,
    servingHosts,
    modalities,
    primaryModality: modality,
    inputModalities: getSupportedInputModalities(cap.modalities),
    outputModalities: getSupportedOutputModalities(cap.modalities, isNonGen),
    useCases: useCases.verifiedUseCases,
    contextWindow: raw.contextWindow ?? null,
    contextTokens: parseContextTokens(raw.contextWindow ?? null),
    maxOutputTokens: raw.maxOutputTokens ?? null,
    pricingUnit,
    inputPer1M: raw.inputPer1M ?? null,
    outputPer1M: raw.outputPer1M ?? null,
    blended3to1,
    hasVerifiedFreeOffer: hasFree,
    hostingProviderCount: endpoints.length,
    score: raw.score ?? null,
    co: raw.co ?? null,
    re: raw.re ?? null,
    tokPerSec: !isNonGen && typeof raw.tokPerSec === 'number' && raw.tokPerSec > 0 ? raw.tokPerSec : null,
    scorePerDollar: pricingUnit === 'per_1m_tokens' ? workloadValue(raw.score ?? null, raw.inputPer1M ?? null, raw.outputPer1M ?? null) : null,
    access: raw.license ?? 'Unknown',
    licenseCategory: license.category,
    licenseLabel: license.rawLicense,
    selfHostable: license.selfHostable,
    isOpenWeight: license.isOpenWeightFilterEligible,
    reasoningState: cap.capabilities.reasoning,
    toolCallState: cap.capabilities.tools,
    structuredOutputState: cap.capabilities.structuredOutput,
    batchState: cap.capabilities.batch,
    cachingState: cap.capabilities.caching,
    lifecycleStatus: raw.lifecycleStatus ?? null,
    lifecycleKey: lifecycle.key,
    isActiveLifecycle: lifecycle.isActive,
    successorSlug: raw.successorSlug ?? null,
    evidenceStatus: ev.overallStatus,
    evidenceConfidence: ev.overallConfidence,
    pricingSourceTier: ev.fields.pricing.sourceTier,
    aliases: [],
  };

  const selector: LlmSelectorModel = {
    id: raw.id ?? raw.slug,
    slug: raw.slug,
    rank: raw.rank ?? null,
    name: raw.name ?? raw.slug,
    modality,
    modalities,
    pricingUnit,
    provider: arch.developer.name,
    providerSlug: arch.developer.slug,
    family: arch.family.name,
    entityKind: arch.entityKind,
    hasVerifiedFreeOffer: hasFree,
    servingHosts,
    license: raw.license ?? null,
    licenseLabel: license.rawLicense,
    licenseCategory: license.category,
    selfHostable: license.selfHostable,
    isOpenWeight: license.isOpenWeightFilterEligible,
    nonCommercialOrResearch: license.nonCommercialOrResearch,
    lifecycleStatus: raw.lifecycleStatus ?? null,
    lifecycleKey: lifecycle.key,
    isActiveLifecycle: lifecycle.isActive,
    successorSlug: raw.successorSlug ?? null,
    score: raw.score ?? null,
    qualityScore: raw.qualityScore ?? null,
    inputPer1M: raw.inputPer1M ?? null,
    cachedInputPer1M: raw.cachedInputPer1M ?? null,
    cacheWritePer1M: raw.cacheWritePer1M ?? null,
    outputPer1M: raw.outputPer1M ?? null,
    batchDiscount: raw.batchDiscount ?? null,
    longContextMultiplierInput: raw.longContextMultiplierInput ?? null,
    longContextMultiplierOutput: raw.longContextMultiplierOutput ?? null,
    longContextThresholdTokens: raw.longContextThresholdTokens ?? null,
    contextWindow: raw.contextWindow ?? null,
    contextTokens: parseContextTokens(raw.contextWindow ?? null),
    maxOutputTokens: raw.maxOutputTokens ?? null,
    tokPerSec: !isNonGen && typeof raw.tokPerSec === 'number' && raw.tokPerSec > 0 ? raw.tokPerSec : null,
    co: raw.co ?? null,
    re: raw.re ?? null,
    ag: raw.ag ?? null,
    mm: raw.mm ?? null,
    kn: raw.kn ?? null,
    ml: raw.ml ?? null,
    if: raw.if ?? null,
    ma: raw.ma ?? null,
    elo: raw.elo ?? null,
    isNonGenerative: isNonGen,
    bestFor: raw.bestFor ?? null,
    canonicalModalities: cap.modalities,
    canonicalCapabilities: cap.capabilities,
    useCases: useCases.verifiedUseCases,
    unsupportedUseCases: useCases.unsupportedUseCases,
    evidenceStatus: ev.overallStatus,
    evidenceConfidence: ev.overallConfidence,
    pricingSourceTier: ev.fields.pricing.sourceTier,
    pricingVerifiedDate: ev.fields.pricing.verificationDate,
    benchmarkProvenance: { status: raw.benchmarkProvenance?.status ?? 'Estimated' },
    speedProvenance: { status: raw.speedProvenance?.status ?? 'Estimated' },
    readyCategories: [],
    endpoints,
  };

  const compare: CompareModelProjection = {
    id: raw.id ?? raw.slug,
    slug: raw.slug,
    name: raw.name ?? raw.slug,
    provider: arch.developer.name,
    providerSlug: arch.developer.slug,
    family: arch.family.name,
    entityKind: arch.entityKind,
    versionDiscriminator: arch.version.discriminator,
    snapshotDate: arch.version.snapshotDate,
    hasVerifiedFreeOffer: hasFree,
    modality,
    pricingUnit,
    isNonGenerative: isNonGen,
    lifecycleStatus: raw.lifecycleStatus ?? null,
    lifecycleKey: lifecycle.key,
    isActiveLifecycle: lifecycle.isActive,
    archived: raw.archived,
    deprecated: raw.deprecated,
    active: raw.active,
    successorSlug: raw.successorSlug ?? null,
    score: raw.score ?? null,
    qualityScore: raw.qualityScore ?? null,
    co: raw.co ?? null,
    re: raw.re ?? null,
    ag: raw.ag ?? null,
    ma: raw.ma ?? null,
    mm: raw.mm ?? null,
    kn: raw.kn ?? null,
    ml: raw.ml ?? null,
    if: raw.if ?? null,
    elo: raw.elo ?? null,
    bestFor: raw.bestFor ?? null,
    contextWindow: raw.contextWindow ?? null,
    maxOutputTokens: raw.maxOutputTokens ?? null,
    inputPer1M: raw.inputPer1M ?? null,
    cachedInputPer1M: raw.cachedInputPer1M ?? null,
    cacheWritePer1M: raw.cacheWritePer1M ?? null,
    outputPer1M: raw.outputPer1M ?? null,
    batchDiscount: raw.batchDiscount ?? null,
    longContextThresholdTokens: raw.longContextThresholdTokens ?? null,
    longContextMultiplierInput: raw.longContextMultiplierInput ?? null,
    longContextMultiplierOutput: raw.longContextMultiplierOutput ?? null,
    tokPerSec: !isNonGen && typeof raw.tokPerSec === 'number' && raw.tokPerSec > 0 ? raw.tokPerSec : null,
    rpmLimit: raw.rpmLimit ?? null,
    tpmLimit: raw.tpmLimit ?? null,
    rpdLimit: raw.rpdLimit ?? null,
    tpdLimit: raw.tpdLimit ?? null,
    canonicalModalities: cap.modalities,
    canonicalCapabilities: cap.capabilities,
    useCases: useCases.verifiedUseCases,
    licenseCategory: license.category,
    licenseLabel: license.rawLicense,
    selfHostable: license.selfHostable,
    nonCommercialOrResearch: license.nonCommercialOrResearch,
    evidenceStatus: ev.overallStatus,
    evidenceConfidence: ev.overallConfidence,
    pricingSourceTier: ev.fields.pricing.sourceTier,
    pricingSourceUrl: ev.fields.pricing.sourceUrl,
    pricingVerifiedDate: ev.fields.pricing.verificationDate,
    benchmarkStatus: ev.fields.benchmarks.verificationStatus,
    speedStatus: ev.fields.speed.verificationStatus,
    ambiguousDailyLimitRaw: ev.ambiguousDailyLimitRaw,
    priceHistorySummary: {
      entryCount: arch.history.entryCount,
      earliestDate: arch.history.earliestDate,
      latestDate: arch.history.latestDate,
      distinctHosts: arch.history.distinctHosts.slice(0, 6),
    },
    readyCategories: [],
    endpoints,
  };

  return { directory, selector, compare };
}

function makeMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeDirectoryFixture(overrides: Partial<DirectoryModel>): DirectoryModel {
  return {
    id: 'test/model',
    slug: 'test-model',
    name: 'Test Model',
    provider: 'Acme Lab',
    providerSlug: 'acme-lab',
    family: 'Acme 2',
    familySlug: 'acme-2',
    entityKind: 'canonical_model',
    canonicalModelKey: 'acme-lab/test-model',
    snapshotDate: null,
    servingHosts: [
      {
        name: 'Acme API',
        slug: 'acme-api',
        providerType: 'Official API',
        isOfficialFirstParty: true,
        isRouter: false,
        isFreeOffer: false,
      },
    ],
    modalities: ['text'],
    primaryModality: 'text',
    inputModalities: ['text'],
    outputModalities: ['text'],
    useCases: ['coding'],
    contextWindow: '128K',
    contextTokens: 128_000,
    maxOutputTokens: '16K',
    pricingUnit: 'per_1m_tokens',
    inputPer1M: 1,
    outputPer1M: 3,
    blended3to1: 1.5,
    hasVerifiedFreeOffer: false,
    hostingProviderCount: 1,
    score: 80,
    co: 82,
    re: 79,
    tokPerSec: 120,
    scorePerDollar: 16,
    access: 'Closed',
    licenseCategory: 'closed',
    licenseLabel: 'Proprietary',
    selfHostable: 'no',
    isOpenWeight: false,
    reasoningState: 'supported',
    toolCallState: 'supported',
    structuredOutputState: 'unknown',
    batchState: 'supported',
    cachingState: 'unsupported',
    lifecycleStatus: 'Active',
    lifecycleKey: 'active',
    isActiveLifecycle: true,
    successorSlug: null,
    evidenceStatus: 'verified',
    evidenceConfidence: 'high',
    pricingSourceTier: 'primary',
    aliases: [],
    ...overrides,
  };
}

const RAW_CATALOG = loadRawCatalog();
const PROJECTED_CATALOG = RAW_CATALOG.map(projectRawToCompareAndSelector);

test('discoveryFoundation distinguishes verified free offers from missing prices and incompatible units', () => {
  assert.equal(
    isVerifiedFreeTokenOffer({
      pricingUnit: 'per_1m_tokens',
      inputPer1M: null,
      outputPer1M: null,
      pricingStatus: 'verified',
    }),
    false,
  );
  assert.equal(
    isVerifiedFreeTokenOffer({
      pricingUnit: 'per_1m_tokens',
      inputPer1M: 0,
      outputPer1M: 0,
      pricingStatus: 'verified',
    }),
    true,
  );
  assert.equal(
    isVerifiedFreeTokenOffer({
      pricingUnit: 'per_1m_tokens',
      inputPer1M: 0,
      outputPer1M: 0,
      pricingStatus: 'unavailable',
    }),
    false,
  );
  assert.equal(arePricingUnitsComparable('per_1m_tokens', 'per_1m_tokens'), true);
  assert.equal(arePricingUnitsComparable('per_1m_tokens', 'per_image'), false);
  assert.equal(arePricingUnitsComparable('unknown', 'unknown'), false);
  assert.equal(areModalitiesComparable('text', 'text'), true);
  assert.equal(areModalitiesComparable('text', 'image'), false);
  assert.equal(formatTriStateLabel('supported'), 'Supported');
  assert.equal(formatTriStateLabel('unsupported'), 'Unsupported');
  assert.equal(formatTriStateLabel('unknown'), 'Unknown');
  assert.equal(computeTokenBlended3to1('per_image', 1, 2), null);
  assert.equal(computeTokenBlended3to1('per_1m_tokens', null, 2), null);
  assert.equal(computeTokenBlended3to1('per_1m_tokens', 2, 6), 3);

  const vals = [null, 10, 5, null, 20];
  assert.deepEqual([...vals].sort((a, b) => compareNullableMetric(a, b, 'asc')), [5, 10, 20, null, null]);
  assert.deepEqual([...vals].sort((a, b) => compareNullableMetric(a, b, 'desc')), [20, 10, 5, null, null]);
});

test('discoveryDirectory combined filters preserve unknown vs unsupported, verified free vs missing, and deterministic sorting', () => {
  const models: DirectoryModel[] = [
    makeDirectoryFixture({
      slug: 'paid-coder',
      name: 'Paid Coder',
      toolCallState: 'supported',
      structuredOutputState: 'unknown',
      inputPer1M: 2,
      outputPer1M: 6,
      blended3to1: 3,
      score: 85,
    }),
    makeDirectoryFixture({
      slug: 'free-open-model',
      name: 'Free Open Model',
      provider: 'Open Lab',
      providerSlug: 'open-lab',
      servingHosts: [
        {
          name: 'OpenRouter',
          slug: 'openrouter',
          providerType: 'Router',
          isOfficialFirstParty: false,
          isRouter: true,
          isFreeOffer: true,
        },
      ],
      inputPer1M: 0,
      outputPer1M: 0,
      blended3to1: 0,
      hasVerifiedFreeOffer: true,
      licenseCategory: 'open_permissive',
      selfHostable: 'yes_permissive',
      isOpenWeight: true,
      toolCallState: 'unsupported',
      structuredOutputState: 'supported',
      score: null,
    }),
    makeDirectoryFixture({
      slug: 'unpriced-legacy',
      name: 'Unpriced Legacy',
      inputPer1M: null,
      outputPer1M: null,
      blended3to1: null,
      hasVerifiedFreeOffer: false,
      lifecycleKey: 'deprecated',
      lifecycleStatus: 'Deprecated',
      isActiveLifecycle: false,
      score: 70,
    }),
  ];

  const structuredOnly = filterAndSortDirectoryModels(models, {
    ...DEFAULT_DIRECTORY_FILTERS,
    requiredCaps: ['structuredOutput'],
  });
  assert.deepEqual(structuredOnly.map((m) => m.slug), ['free-open-model']);

  const freeOnly = filterAndSortDirectoryModels(models, {
    ...DEFAULT_DIRECTORY_FILTERS,
    pricing: 'free',
  });
  assert.deepEqual(freeOnly.map((m) => m.slug), ['free-open-model']);

  const missingOnly = filterAndSortDirectoryModels(models, {
    ...DEFAULT_DIRECTORY_FILTERS,
    pricing: 'missing',
  });
  assert.deepEqual(missingOnly.map((m) => m.slug), ['unpriced-legacy']);

  const byHost = filterAndSortDirectoryModels(models, {
    ...DEFAULT_DIRECTORY_FILTERS,
    host: 'openrouter',
  });
  assert.deepEqual(byHost.map((m) => m.slug), ['free-open-model']);

  const byCost = filterAndSortDirectoryModels(models, {
    ...DEFAULT_DIRECTORY_FILTERS,
    sort: 'cost_asc',
  });
  assert.deepEqual(byCost.map((m) => m.slug), ['free-open-model', 'paid-coder', 'unpriced-legacy']);

  const byScore = filterAndSortDirectoryModels(models, {
    ...DEFAULT_DIRECTORY_FILTERS,
    sort: 'score_desc',
  });
  assert.deepEqual(byScore.map((m) => m.slug), ['paid-coder', 'unpriced-legacy', 'free-open-model']);
});

test('discoveryDirectory URL parser round-trips valid state, preserves legacy aliases, and rejects malformed params', () => {
  const validOptions = {
    labs: new Set(['openai', 'anthropic']),
    hosts: new Set(['openrouter', 'openai']),
    families: new Set(['gpt-5']),
  };

  const state = {
    ...DEFAULT_DIRECTORY_FILTERS,
    q: 'claude',
    lab: 'anthropic',
    host: 'openrouter',
    useCase: 'coding' as const,
    requiredCaps: ['toolCall' as const, 'caching' as const],
    minContext: 128_000,
    pricing: 'under_1' as const,
    license: 'open_permissive' as const,
    sort: 'value_desc' as const,
  };

  const qs = buildDirectoryQueryString(state);
  const parsed = parseDirectorySearchParams(qs, validOptions);
  assert.deepEqual(parsed.state, state);
  assert.deepEqual(parsed.ignoredParams, []);

  const legacy = parseDirectorySearchParams('?provider=openai&access=Open', validOptions);
  assert.equal(legacy.state.lab, 'openai');
  assert.equal(legacy.state.license, 'open_any');
  assert.deepEqual(legacy.ignoredParams, []);

  const bad = parseDirectorySearchParams(
    '?lab=nonexistent&minCtx=99999&sort=invalid&sort=cost_asc&obsoleteParam=1&caps=toolCall,bogus',
    validOptions,
  );
  assert.equal(bad.state.lab, 'all');
  assert.equal(bad.state.minContext, 0);
  assert.equal(bad.state.sort, 'default');
  assert.deepEqual(bad.state.requiredCaps, ['toolCall']);
  assert.ok(bad.ignoredParams.includes('lab'));
  assert.ok(bad.ignoredParams.includes('minCtx'));
  assert.ok(bad.ignoredParams.includes('sort'));
  assert.ok(bad.ignoredParams.includes('obsoleteParam'));
  assert.ok(bad.ignoredParams.includes('caps'));

  const huge = parseDirectorySearchParams(`?q=${'a'.repeat(3000)}`, validOptions);
  assert.deepEqual(huge.ignoredParams, ['__query__']);
});

test('llmSelectorEngine enforces hard constraints, explains exclusions, never treats unknown capabilities as supported, and gates inactive lifecycle models', () => {
  const selectorModels = PROJECTED_CATALOG.map((p) => p.selector);
  assert.equal(selectorModels.length, RAW_CATALOG.length);

  const defaultRes = evaluateLlmSelector(selectorModels, DEFAULT_SELECTOR_REQUIREMENTS);
  assert.ok(defaultRes.recommendations.length > 0);
  for (const rec of defaultRes.recommendations) {
    assert.ok(
      rec.model.lifecycleKey === 'active' || rec.model.lifecycleKey === 'preview',
      `Inactive model ${rec.model.slug} (${rec.model.lifecycleKey}) must not be recommended by default`,
    );
    assert.equal(rec.model.canonicalModalities.text, 'supported');
    assert.equal(rec.model.isNonGenerative, false);
  }
  assert.ok(
    defaultRes.exclusionSummary.some((e) => e.code === 'lifecycle_inactive'),
    'Inactive lifecycle exclusions should be transparently reported',
  );

  const toolsRes = evaluateLlmSelector(selectorModels, {
    ...DEFAULT_SELECTOR_REQUIREMENTS,
    requiredCapabilities: ['tools'],
  });
  for (const rec of toolsRes.recommendations) {
    assert.equal(rec.model.canonicalCapabilities.tools, 'supported');
  }

  const withInactive = evaluateLlmSelector(selectorModels, {
    ...DEFAULT_SELECTOR_REQUIREMENTS,
    lifecyclePolicy: 'include_all_with_warnings',
    maxOutputPricePer1M: null,
  });
  const firstInactiveIdx = withInactive.recommendations.findIndex((r) => !r.model.isActiveLifecycle);
  const lastActiveIdx = withInactive.recommendations.reduce(
    (last, r, idx) => (r.model.isActiveLifecycle ? idx : last),
    -1,
  );
  if (firstInactiveIdx !== -1 && lastActiveIdx !== -1) {
    assert.ok(lastActiveIdx < firstInactiveIdx);
    assert.ok(withInactive.recommendations[firstInactiveIdx].warnings.length > 0);
  }

  const budgetRes = evaluateLlmSelector(selectorModels, {
    ...DEFAULT_SELECTOR_REQUIREMENTS,
    maxMonthlyBudgetUsd: 50,
  });
  for (const rec of budgetRes.recommendations) {
    assert.equal(rec.endpoint.hasPricingData, true);
    assert.ok(rec.endpoint.monthlyTotalCost !== null && rec.endpoint.monthlyTotalCost <= 50);
  }

  const imageRes = evaluateLlmSelector(selectorModels, {
    ...DEFAULT_SELECTOR_REQUIREMENTS,
    requiredInputs: ['text'],
    requiredOutputs: ['image'],
    maxOutputPricePer1M: null,
  });
  for (const rec of imageRes.recommendations) {
    assert.equal(rec.model.canonicalModalities.imageGeneration, 'supported');
  }

  const run2 = evaluateLlmSelector(selectorModels, DEFAULT_SELECTOR_REQUIREMENTS);
  assert.deepEqual(
    defaultRes.recommendations.map((r) => r.model.slug),
    run2.recommendations.map((r) => r.model.slug),
  );
});

test('compareEngine re-evaluates endpoints dynamically for the actual workload (P03-04), enforces unit/modality guards, and matches CSV export', () => {
  const baseProj = PROJECTED_CATALOG[0].compare;
  const multiEndpointModel: CompareModelProjection = {
    ...baseProj,
    slug: 'dual-host-llm',
    name: 'Dual Host LLM',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    isNonGenerative: false,
    score: 88,
    endpoints: [
      {
        host: 'Official API',
        hostSlug: 'official-api',
        modelId: 'dual-host-v1',
        providerType: 'Official API',
        inputPer1M: 4.0,
        cachedInputPer1M: 0.4,
        cacheWritePer1M: null,
        outputPer1M: 8.0,
        batchDiscount: 0.5,
        tokPerSec: 90,
        latencyMs: 320,
        evidenceStatus: 'Verified',
        sourceUrl: 'https://example.com/official',
        lastVerified: '2026-12-01',
        contextWindow: '200K',
        maxOutputTokens: '16K',
        reasoning: true,
        toolCall: true,
        structuredOutput: true,
        isFreeOffer: false,
      },
      {
        host: 'FastCloud',
        hostSlug: 'fastcloud',
        modelId: 'fast/dual-host-v1',
        providerType: 'Inference Cloud',
        inputPer1M: 3.0,
        cachedInputPer1M: null,
        cacheWritePer1M: null,
        outputPer1M: 6.0,
        batchDiscount: null,
        tokPerSec: 210,
        latencyMs: 140,
        evidenceStatus: 'Verified',
        sourceUrl: 'https://example.com/fastcloud',
        lastVerified: '2026-12-01',
        contextWindow: '200K',
        maxOutputTokens: '16K',
        reasoning: true,
        toolCall: true,
        structuredOutput: true,
        isFreeOffer: false,
      },
    ],
  };

  const noCacheEval = evaluateModelForCompareWorkload(
    multiEndpointModel,
    {
      monthlyInputTokens: 9_000_000,
      monthlyOutputTokens: 1_000_000,
      inputTokensPerCall: 9_000,
      outputTokensPerCall: 1_000,
      cacheHitPercent: 0,
      batchPercent: 0,
    },
    'cheapest',
  );
  assert.equal(noCacheEval.activeEndpoint.host, 'FastCloud');

  const highCacheEval = evaluateModelForCompareWorkload(
    multiEndpointModel,
    {
      monthlyInputTokens: 9_000_000,
      monthlyOutputTokens: 1_000_000,
      inputTokensPerCall: 9_000,
      outputTokensPerCall: 1_000,
      cacheHitPercent: 90,
      batchPercent: 0,
    },
    'cheapest',
  );
  assert.equal(highCacheEval.activeEndpoint.host, 'Official API');
  assert.ok(
    (highCacheEval.activeEndpoint.monthlyCost ?? Infinity) <
      (noCacheEval.activeEndpoint.monthlyCost ?? 0),
  );

  const imageModel: CompareModelProjection = {
    ...baseProj,
    slug: 'image-gen-model',
    name: '=FormulaInjectModel',
    modality: 'image',
    pricingUnit: 'per_image',
    score: 92,
    endpoints: [],
  };

  const evalImage = evaluateModelForCompareWorkload(
    imageModel,
    { monthlyInputTokens: 750_000, monthlyOutputTokens: 250_000, cacheHitPercent: 0, batchPercent: 0 },
    'cheapest',
  );
  const crossMatrix = buildComparisonMatrix([noCacheEval, evalImage], {
    priority: 'cost',
    diffOnly: true,
  });
  assert.equal(crossMatrix.leaders.costComparable, false);
  assert.equal(crossMatrix.leaders.benchmarkComparable, false);
  assert.equal(crossMatrix.leaders.costLeaderSlug, null);
  assert.equal(crossMatrix.leaders.benchmarkLeaderSlug, null);
  assert.ok(crossMatrix.leaders.incompatibilityNotes.length >= 2);
  assert.ok(crossMatrix.rows.every((r) => r.hasDifference));

  const csv = buildComparisonCsv(crossMatrix.rows, [noCacheEval, evalImage], {
    endpointMode: 'cheapest',
    diffOnly: true,
  });
  assert.ok(csv.includes("'=FormulaInjectModel"));
  for (const row of crossMatrix.rows) {
    assert.ok(csv.includes(row.label), `CSV must contain displayed row ${row.label}`);
  }
});

test('savedComparisons round-trips and validates browser-local comparison bookmarks', () => {
  const storage = makeMockStorage();
  const saved = saveComparisonRecord(storage, {
    name: 'Coding Finalists',
    slugs: ['gpt-6-2-astra', 'claude-fable-5-2'],
    labels: ['GPT-6.2 Astra', 'Claude Fable 5.2'],
    endpointMode: 'cheapest',
    volumeM: 10,
    workloadInput: null,
    workloadOutput: null,
    cacheHitPercent: 50,
    batchPercent: 25,
    priority: 'cost',
    diffOnly: true,
    href: '/compare?models=gpt-6-2-astra,claude-fable-5-2&mode=cheapest',
  });
  assert.equal(saved.length, 1);
  assert.equal(readSavedComparisons(storage)[0].name, 'Coding Finalists');
  assert.equal(readSavedComparisons(storage)[0].cacheHitPercent, 50);

  const bad = parseSavedComparisons([
    {
      id: 'bad',
      name: 'XSS',
      slugs: ['a', 'b'],
      labels: ['A', 'B'],
      href: 'https://evil.example/compare',
      savedAt: new Date().toISOString(),
    },
  ]);
  assert.equal(bad.length, 0);

  const afterDelete = deleteSavedComparisonRecord(storage, saved[0].id);
  assert.equal(afterDelete.length, 0);
});

test('alternativesEngine prioritizes direct successor, flags capability downgrades/unknowns, and evaluates workload cost deltas', () => {
  const projected = PROJECTED_CATALOG.map((p) => p.compare);
  const withSuccessor = projected.find(
    (m) => m.successorSlug && projected.some((p) => p.slug === m.successorSlug && p.isActiveLifecycle),
  );
  assert.ok(withSuccessor, 'Catalog should contain at least one model with an active direct successor');

  const pool = selectAlternativeCandidatePool(withSuccessor, projected, 12);
  assert.ok(pool.length > 0);
  assert.equal(pool[0].slug, withSuccessor.successorSlug);

  const res = evaluateAlternatives(withSuccessor, pool, {
    workload: DEFAULT_ALTERNATIVES_WORKLOAD,
    endpointMode: 'cheapest',
  });
  assert.ok(res.alternatives.length > 0);
  assert.equal(res.alternatives[0].isDirectSuccessor, true);

  const targetWithTools: CompareModelProjection = {
    ...projected[0],
    slug: 'target-tools',
    canonicalCapabilities: { ...projected[0].canonicalCapabilities, tools: 'supported' },
  };
  const candUnknownTools: CompareModelProjection = {
    ...projected[1],
    slug: 'cand-unknown-tools',
    isActiveLifecycle: true,
    modality: targetWithTools.modality,
    pricingUnit: targetWithTools.pricingUnit,
    canonicalCapabilities: { ...projected[1].canonicalCapabilities, tools: 'unknown' },
  };
  const capRes = evaluateAlternatives(targetWithTools, [candUnknownTools], {
    workload: DEFAULT_ALTERNATIVES_WORKLOAD,
    endpointMode: 'cheapest',
  });
  assert.ok(
    capRes.alternatives[0].capabilityGaps.some(
      (g) => g.capability === 'tools' && g.severity === 'unknown',
    ),
  );
});

test('catalog-wide 323-model sweep verifies all projections, public slugs, and compact comparison payload budget', () => {
  assert.ok(RAW_CATALOG.length >= 323, `Expected >= 323 catalog models, got ${RAW_CATALOG.length}`);
  const seenSlugs = new Set<string>();

  let maxCompareProjectionBytes = 0;
  for (const entry of PROJECTED_CATALOG) {
    assert.ok(entry.directory.slug && !seenSlugs.has(entry.directory.slug));
    seenSlugs.add(entry.directory.slug);
    assert.equal(entry.compare.slug, entry.directory.slug);
    assert.equal(entry.selector.slug, entry.directory.slug);

    const bytes = Buffer.byteLength(JSON.stringify(entry.compare), 'utf8');
    if (bytes > maxCompareProjectionBytes) maxCompareProjectionBytes = bytes;
  }

  // Task 6 comparison payload regression guard: each CompareModelProjection must stay compact (< 25 KiB)
  assert.ok(
    maxCompareProjectionBytes < 25_000,
    `CompareModelProjection exceeded compact budget: ${maxCompareProjectionBytes} bytes`,
  );
});

test('monthly pricing retains token ratios, cache/batch policies, zero sides and eligible deployments', () => {
  const base: CompareModelProjection = { ...PROJECTED_CATALOG.find(p => p.compare.slug === 'gpt-4o')!.compare,
    inputPer1M: 2.5, outputPer1M: 10, cachedInputPer1M: 1.25, batchDiscount: 0.5,
    endpoints: [], longContextThresholdTokens: null };
  const workload = { monthlyInputTokens: 750000, monthlyOutputTokens: 250000, cacheHitPercent: 0, batchPercent: 0 };
  const price = (patch = {}, model: CompareModelProjection = base) => evaluateModelForCompareWorkload(model, { ...workload, ...patch }, 'cheapest').activeEndpoint.monthlyCost;
  assert.equal(price(), 4.375);
  assert.equal(price({ inputTokensPerCall: 3000, outputTokensPerCall: 1000 }), 4.375);
  assert.equal(price({ monthlyInputTokens: 0 }), 2.5);
  assert.equal(price({ monthlyOutputTokens: 0 }), 1.875);
  assert.equal(price({ monthlyInputTokens: 0, monthlyOutputTokens: 0 }), 0);
  assert.equal(price({ cacheHitPercent: 100 }), 3.4375);
  assert.equal(price({ batchPercent: 100 }), 2.1875);
  assert.equal(price({ cacheHitPercent: 100, batchPercent: 100 }), 1.7188);
  assert.equal(price({}, { ...base, inputPer1M: 0, outputPer1M: 0, hasVerifiedFreeOffer: true }), 0);
  assert.equal(price({}, { ...base, inputPer1M: null }), null);
  assert.equal(price({}, { ...base, inputPer1M: -1 }), null);
  assert.equal(price({}, { ...base, outputPer1M: NaN }), null);
  assert.equal(price({}, { ...base, pricingUnit: 'per_image' }), null);
  const ep = (host: string, input: number | null, output: number, contextWindow = '128K'): CompactEndpointRate => ({
    ...PROJECTED_CATALOG.find(p => p.compare.endpoints.length)!.compare.endpoints[0],
    host, hostSlug: host, providerType: 'Official API' as const, inputPer1M: input, outputPer1M: output, contextWindow,
  });
  const model = { ...base, slug: 'alternative-fixture', endpoints: [ep('input-cheap', 0, 20), ep('output-cheap', 5, 0), ep('missing', null, 0), ep('too-small', 0, 0, '1K')] };
  const result = evaluateModelForCompareWorkload(model, workload, 'cheapest');
  assert.equal(result.activeEndpoint.host, 'output-cheap');
  assert.equal(result.activeEndpoint.monthlyCost, 3.75);
  assert.equal(result.deployments.find(d => d.host === 'missing')!.monthlyCost, null);
  const matrix = buildComparisonMatrix([evaluateModelForCompareWorkload(base, workload, 'cheapest'), result], { priority: 'all', diffOnly: false });
  assert.equal(matrix.leaders.costLeaderSlug, model.slug);
});
