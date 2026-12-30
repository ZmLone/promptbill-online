import { weightAccess } from './weightAccess.mjs';
import { classifyCanonicalLicense, type CanonicalLicenseInfo } from './modelLicense';
import {
  buildCanonicalModelArchitecture,
  type CanonicalModelArchitecture,
} from './canonicalIdentity';
import {
  classifyCanonicalUseCases,
  type CanonicalUseCaseProfile,
} from './modelUseCases';
import {
  normalizeCanonicalCapabilities,
  type CanonicalCapabilityProfile,
  type CapabilityNormalizationInput,
} from './modelCapabilities';
import {
  buildStructuredPricingSchedule,
  type StructuredPriceRate,
  type StructuredPricingSchedule,
} from './structuredPricing';
import {
  buildCanonicalEvidenceProfile,
  type CanonicalEvidenceProfile,
  type FieldProvenanceInput,
} from './evidenceProvenance';
import fs from 'node:fs';
import path from 'node:path';
import featuredPairsFallback from '../data/featured-compare-pairs.json';
import publishedComparisonsJson from '../data/published-comparisons.json';
import {
  resolvePublishedComparisonBySlug,
  resolvePublishedComparisons,
  type ComparisonRegistryFile,
} from './comparisonRegistry';
import { evaluateComparisonCompatibility } from './comparisonModality';
import {
  applyLiveRegistryPricing,
  getAllLiveRegistryRecords,
  priceObservation,
  type LiveModelRecord,
  type FieldProvenance,
} from './liveRegistryBridge';
import { getTursoClient, tursoQuery } from './turso';
import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from './labResolver';
import { normalizeProvider, humanizeInlineTagsInText } from './taxonomy';
import {
  normalizeModelModality,
  normalizeModelModalities,
  normalizeModelPricingUnit,
  normalizeModelIconKey,
  type ModelBlogPost,
  type ModelCapabilities,
  type ModelModality,
  type ModelModalities,
  type ModelPricingUnit,
  type ModelIconKey,
} from './modelTypes';

export type { FieldProvenance };

// Server-side catalog data is read from Turso (or filesystem fallback)
// instead of bundling src/data/models.json, so client bundles stay slim.
// `models-full.json` carries every source record verbatim, preserving ALL_MODELS
// behavior exactly; if it is missing we fall back to the per-model detail files.
export {
  loadCatalogIndex,
  loadModelDetail,
  loadModalitySlice,
  loadCategorySlice,
  getActivelyTrackedModels,
  isActivelyTrackedModel,
  isVisibleCatalogModel,
  catalogLifecycleStatus,
  getModelLifecycleKey,
  normalizeLifecycleKey,
  getModelStatusBadge,
  EXCLUDED_LIFECYCLE_STATUSES,
  findMatchedAlias,
  type CatalogIndexEntry,
  type CatalogLifecycleRecord,
  type ModelAlias,
} from './catalogClient';
import {
  getActivelyTrackedModels,
  isActivelyTrackedModel,
  isVisibleCatalogModel,
  type CatalogLifecycleRecord,
  type ModelAlias,
} from './catalogClient';

export interface PriceHistoryEntry {
  date: string;
  inputPer1M: number;
  outputPer1M: number;
  note: string;
  observation?: { host: string; source: string } | null;
  sourceUrl?: string | null;
}

export interface CatalogHostingEndpoint {
  host: string;
  modelId?: string | null;
  providerType: 'Official API' | 'Router' | 'Inference Cloud';
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec?: number | null;
  latencyMs?: number | null;
  notes?: string | null;
  currency?: string;
  pricingUnit?: string;
  sourceUrl?: string | null;
  lastVerified?: string | null;
  evidenceStatus?: 'Verified' | 'Estimated' | 'Unavailable';
  contextWindow?: string | null;
  maxOutputTokens?: string | null;
  reasoning?: boolean | null;
  toolCall?: boolean | null;
  structuredOutput?: boolean | null;
  temperature?: boolean | null;
}

export interface CatalogModel extends CatalogLifecycleRecord {
  id: string;
  slug: string;
  rank: number | null;
  name: string;
  modality: ModelModality;
  modalities: ModelModalities;
  pricingUnit: ModelPricingUnit;
  logoUrl: string | null;
  iconKey: ModelIconKey | null;
  featured: boolean;
  provider: string;
  providerSlug: string;
  family: string | null;
  releaseDate?: string | null;
  lastVerified?: string | null;
  blogPost?: ModelBlogPost | null;
  capabilities?: ModelCapabilities | null;
  updatedAt?: string | null;
  successorSlug?: string | null;
  /**
   * Canonical aliases resolved through successorSlug chains (non-active
   * records whose chain terminates at this actively-tracked keeper).
   * Computed by scripts/build-split-data.mjs and mirrored here so server
   * pages work even against stale slices. Empty for non-keepers.
   */
  aliases: ModelAlias[];
  /** Derived OpenRouter variant id (explicit field, endpoint modelId, or notes provenance). */
  openrouterId?: string | null;
  license: 'Open' | 'Closed' | null;
  licenseLabel: string | null;
  licenseInfo: CanonicalLicenseInfo;
  lifecycleStatus: string | null;
  evidence: 'Verified' | 'Estimated' | 'Unavailable';
  score: number | null;
  qualityScore: number | null;
  interval: string | null;
  elo: number | null;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  longContextMultiplierInput: number | null;
  longContextMultiplierOutput: number | null;
  longContextThresholdTokens: number | null;
  longContextThresholdInclusive?: boolean | null;
  contextWindow: string | null;
  maxOutputTokens: string | null;
  tokPerSec: number | null;
  tokensPerSecond: number | null;
  speedTokensPerSec: number | null;
  isNonGenerative: boolean;
  ag: number | null;
  co: number | null;
  re: number | null;
  mm: number | null;
  kn: number | null;
  ml: number | null;
  if: number | null;
  ma: number | null;
  subBenchmarks: Record<string, number | null> | null;
  rpmLimit: string | null;
  tpmLimit: string | null;
  rpdLimit: string | null;
  tpdLimit: string | null;
  batchDiscount: number | null;
  tier: string | null;
  bestFor: string | null;
  notes: string | null;
  archived?: boolean;
  pricingProvenance: FieldProvenance;
  benchmarkProvenance: FieldProvenance;
  speedProvenance: FieldProvenance;
  priceHistory: PriceHistoryEntry[];
  hostingEndpoints: CatalogHostingEndpoint[];
}

export interface CanonicalModelProfiles {
  canonical: CanonicalModelArchitecture;
  useCaseProfile: CanonicalUseCaseProfile;
  capabilityProfile: CanonicalCapabilityProfile;
  structuredPricing: StructuredPricingSchedule;
  evidenceProfile: CanonicalEvidenceProfile;
}

export type ModelEntry = CatalogModel;

export interface ComparisonPair {
  slug: string;
  modelA: CatalogModel;
  modelB: CatalogModel;
}

export interface ProviderSummary {
  providerSlug: string;
  providerName: string;
  modelCount: number;
}

export function isNonGenerativeModel(rec: {
  slug?: string | null;
  id?: string | null;
  name?: string | null;
  family?: string | null;
  tier?: string | null;
  bestFor?: string | null;
  notes?: string | null;
  maxOutputTokens?: string | null;
  outputPer1M?: number | null;
  tokPerSec?: number | null;
  isNonGenerative?: boolean | null;
}): boolean {
  if (rec.isNonGenerative === true) return true;
  const maxOut = String(rec.maxOutputTokens ?? '').trim().toLowerCase();
  if (maxOut === '0' || maxOut === '0 tokens' || maxOut === 'n/a (classifier)' || maxOut === 'single-pass') {
    return true;
  }
  const blob = [rec.slug, rec.id, rec.name, rec.family, rec.tier, rec.bestFor, rec.notes]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const hasClassifierKeyword =
    /\b(decision|classifier|classification|rerank|reranker|embedding|embeddings|moderation|reward[- ]?model|guard|detector|scoring[- ]?model|single[- ]?pass)\b/.test(
      blob
    ) || /\bd1\.3\b/.test(blob);

  if (hasClassifierKeyword && (rec.outputPer1M === 0 || rec.outputPer1M === null || rec.tokPerSec === null)) {
    return true;
  }
  return false;
}

function toSlug(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^[^/]+\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function finiteNonNegOrNull(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return null;
  return val;
}

function positiveFiniteOrNull(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return val;
}

function normalizeMaxOutputTokens(val: unknown): string | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : null;
  }
  return nonEmptyStringOrNull(val);
}

function nonEmptyStringOrNull(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cleanCatalogText(val: unknown): string | null {
  const raw = nonEmptyStringOrNull(val);
  if (!raw) return null;
  const cleaned = raw
    .replace(/Discovered via OpenRouter[^.]*\.?/gi, '')
    .replace(/review official API pricing and benchmarks before publishing\.?/gi, '')
    .replace(/Added manually via PromptBill Admin\.?/gi, '')
    .replace(/[,;]+$/g, '')
    .trim();
  if (!cleaned) return null;
  const humanized = humanizeInlineTagsInText(cleaned)
    .replace(/[,;]+$/g, '')
    .replace(/\.{2,}$/g, '.')
    .trim();
  return humanized.length > 0 ? humanized : null;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeBlogPost(value: unknown): ModelBlogPost | null {
  const rec = asObject(value);
  if (!rec) return null;
  const title = nonEmptyStringOrNull(rec.title) || '';
  const summary = nonEmptyStringOrNull(rec.summary) || '';
  const content = typeof rec.content === 'string' ? rec.content : '';
  if (!title && !summary && !content.trim()) return null;
  return { title, summary, content, published: rec.published === true };
}

function normalizeCapabilities(
  value: unknown,
  rec: LiveModelRecord,
  modalities: ModelModalities
): ModelCapabilities {
  const caps = asObject(value);
  const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
  const licenseText = nonEmptyStringOrNull(rec.license) || '';
  const inferredOpen = weightAccess(licenseText, caps?.openWeight ?? rec.openWeight) ?? false;
  return {
    reasoning: bool(caps?.reasoning) ?? bool(rec.reasoning) ?? false,
    toolCall: bool(caps?.toolCall) ?? bool(rec.toolCall) ?? inferToolCall(rec) ?? false,
    structuredOutput: bool(caps?.structuredOutput) ?? bool(rec.structuredOutput) ?? inferStructuredOutput(rec) ?? false,
    vision:
      bool(caps?.vision) ?? (modalities.includes('image') || modalities.includes('video')),
    openWeight: inferredOpen,
  };
}

function firstBoolean(value: unknown, keys: string[]): boolean | null {
  const record = asObject(value);
  if (!record) return null;
  for (const key of keys) {
    if (typeof record[key] === 'boolean') return record[key] as boolean;
  }
  return null;
}

function recordCapability(
  endpoint: unknown,
  model: LiveModelRecord,
  keys: string[],
  inferred: boolean | null = null
): boolean | null {
  return firstBoolean(endpoint, keys) ?? firstBoolean(model, keys) ?? inferred;
}

function inferToolCall(model: LiveModelRecord): boolean | null {
  const description = `${model.name} ${model.family || ''} ${model.bestFor || ''} ${model.notes || ''}`;
  return /\b(tool[- ]?(?:call|use|calling)|function[- ]?call|json[- ]?schema tools)\b/i.test(
    description
  )
    ? true
    : null;
}

function inferStructuredOutput(model: LiveModelRecord): boolean | null {
  const description = `${model.name} ${model.family || ''} ${model.bestFor || ''} ${model.notes || ''}`;
  return /\b(structured[- ]output|json[- ]mode|json[- ]schema|strict[- ]schema)\b/i.test(
    description
  )
    ? true
    : null;
}

function cleanEndpointModelId(rawId: string, providerSlug: string): string {
  let modelId = rawId.trim();
  const gatewayPathPrefix =
    /^(?:openrouter|vercel|kilo|venice|nano-?gpt|opencode(?:-go)?|llm-gateway|llmgateway|aimlapi|chutes)(?:\/|-)/i;

  while (gatewayPathPrefix.test(modelId)) {
    modelId = modelId.replace(gatewayPathPrefix, '');
  }

  const pathSegments = modelId.split('/').filter(Boolean);
  if (pathSegments.length > 1 && pathSegments[0].toLowerCase() === providerSlug.toLowerCase()) {
    pathSegments.shift();
    modelId = pathSegments.join('/');
  }

  const escapedProviderSlug = providerSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  modelId = modelId.replace(new RegExp(`^${escapedProviderSlug}[-/]`, 'i'), '');
  return modelId || rawId.trim();
}

function resolverInput(rec: LiveModelRecord) {
  return {
    id: rec.id,
    modelId: rec.modelId,
    canonicalModelId: rec.canonicalModelId,
    canonical_model_id: rec.canonical_model_id,
    slug: rec.slug,
    name: rec.name,
    family: rec.family,
    provider: rec.provider,
    providerSlug: rec.providerSlug,
    inputPer1M: rec.inputPer1M,
    cachedInputPer1M: rec.cachedInputPer1M,
    cacheWritePer1M: rec.cacheWritePer1M,
    outputPer1M: rec.outputPer1M,
    batchDiscount: rec.batchDiscount,
    tokPerSec: rec.tokPerSec,
    tokensPerSecond: rec.tokensPerSecond,
    speedTokensPerSec: rec.speedTokensPerSec,
  };
}

function recordIdentity(rec: LiveModelRecord): string {
  return normalizeModelIdentity({
    id: rec.canonicalModelId || rec.canonical_model_id || rec.id,
    modelId: rec.modelId,
    slug: rec.slug,
    provider: resolveCreatorLab(resolverInput(rec))?.provider || rec.provider,
  });
}

function creatorSlug(rec: LiveModelRecord): string {
  return resolveCreatorLab(resolverInput(rec))?.providersSlug || normalizeProvider(rec.provider).slug;
}

function readRecordEndpoints(rec: LiveModelRecord): unknown[] {
  return [
    ...(Array.isArray(rec.hostingEndpoints) ? rec.hostingEndpoints : []),
    ...(Array.isArray(rec.endpoints) ? rec.endpoints : []),
  ];
}

function normalizeCatalogEndpoint(
  endpointValue: unknown,
  owner: LiveModelRecord,
  providerSlug: string,
  useOwnerPrices = false
): CatalogHostingEndpoint | null {
  const endpoint = asObject(endpointValue);
  const host = nonEmptyStringOrNull(endpoint?.host) || '';
  if (!host) return null;

  const rawModelId =
    nonEmptyStringOrNull(endpoint?.modelId) ||
    nonEmptyStringOrNull(owner.canonicalModelId) ||
    nonEmptyStringOrNull(owner.canonical_model_id) ||
    nonEmptyStringOrNull(owner.modelId) ||
    nonEmptyStringOrNull(owner.id) ||
    nonEmptyStringOrNull(owner.slug) ||
    '';
  const reasoningInference =
    typeof owner.re === 'number' && Number.isFinite(owner.re) ? true : null;
  const providerType =
    endpoint?.providerType === 'Official API' ||
    endpoint?.providerType === 'Router' ||
    endpoint?.providerType === 'Inference Cloud'
      ? endpoint.providerType
      : 'Inference Cloud';

  return {
    host,
    modelId: cleanEndpointModelId(rawModelId, providerSlug),
    providerType,
    inputPer1M:
      finiteNonNegOrNull(endpoint?.inputPer1M) ??
      (useOwnerPrices ? finiteNonNegOrNull(owner.inputPer1M) : null),
    cachedInputPer1M:
      finiteNonNegOrNull(endpoint?.cachedInputPer1M) ??
      (useOwnerPrices ? finiteNonNegOrNull(owner.cachedInputPer1M) : null),
    cacheWritePer1M:
      finiteNonNegOrNull(endpoint?.cacheWritePer1M) ??
      (useOwnerPrices ? finiteNonNegOrNull(owner.cacheWritePer1M) : null),
    outputPer1M:
      finiteNonNegOrNull(endpoint?.outputPer1M) ??
      (useOwnerPrices ? finiteNonNegOrNull(owner.outputPer1M) : null),
    batchDiscount:
      finiteNonNegOrNull(endpoint?.batchDiscount) ??
      (useOwnerPrices ? finiteNonNegOrNull(owner.batchDiscount) : null),
    tokPerSec: positiveFiniteOrNull(endpoint?.tokPerSec ?? endpoint?.speedTokensPerSec),
    latencyMs: positiveFiniteOrNull(endpoint?.latencyMs),
    notes: cleanCatalogText(endpoint?.notes),
    currency: nonEmptyStringOrNull(endpoint?.currency) || 'USD',
    pricingUnit: nonEmptyStringOrNull(endpoint?.pricingUnit) || 'per 1M tokens',
    sourceUrl: nonEmptyStringOrNull(endpoint?.sourceUrl),
    lastVerified: nonEmptyStringOrNull(endpoint?.lastVerified),
    evidenceStatus:
      endpoint?.evidenceStatus === 'Verified' ||
      endpoint?.evidenceStatus === 'Estimated' ||
      endpoint?.evidenceStatus === 'Unavailable'
        ? endpoint.evidenceStatus
        : 'Estimated',
    contextWindow:
      nonEmptyStringOrNull(endpoint?.contextWindow) ||
      nonEmptyStringOrNull(owner.contextWindow),
    maxOutputTokens:
      endpoint?.maxOutputTokens !== undefined && endpoint.maxOutputTokens !== null
        ? String(endpoint.maxOutputTokens)
        : nonEmptyStringOrNull(owner.maxOutputTokens),
    reasoning: recordCapability(
      endpointValue,
      owner,
      ['reasoning', 'supportsReasoning', 'supports_reasoning'],
      reasoningInference
    ),
    toolCall: recordCapability(
      endpointValue,
      owner,
      ['toolCall', 'tool_call', 'toolCalling', 'supportsTools', 'supportsToolCalling'],
      inferToolCall(owner)
    ),
    structuredOutput: recordCapability(
      endpointValue,
      owner,
      ['structuredOutput', 'structured_output', 'supportsStructuredOutput', 'jsonMode', 'jsonSchema'],
      inferStructuredOutput(owner)
    ),
    temperature: recordCapability(
      endpointValue,
      owner,
      ['temperature', 'supportsTemperature', 'supports_temperature']
    ),
  };
}

function matchingGatewayEndpoints(
  model: LiveModelRecord,
  providerSlug: string,
  relatedRecords: LiveModelRecord[]
): CatalogHostingEndpoint[] {
  const identity = recordIdentity(model);
  if (!identity) return [];

  const modelLab = creatorSlug(model);
  const matchingRecords = relatedRecords.filter(
    (candidate) =>
      candidate !== model &&
      creatorSlug(candidate) === modelLab &&
      recordIdentity(candidate) === identity
  );
  const results: CatalogHostingEndpoint[] = [];

  for (const candidate of matchingRecords) {
    const candidateEndpoints = readRecordEndpoints(candidate);
    const routerEndpoints = candidateEndpoints.filter((value) => {
      const endpoint = asObject(value);
      return (
        endpoint?.providerType === 'Router' ||
        Boolean(extractGatewayEndpoint({ ...candidate, ...endpoint }))
      );
    });

    for (const value of routerEndpoints) {
      const endpoint = normalizeCatalogEndpoint(value, candidate, providerSlug);
      if (endpoint) results.push(endpoint);
    }

    const gateway = extractGatewayEndpoint(resolverInput(candidate));
    if (gateway && !routerEndpoints.some((value) => asObject(value)?.host === gateway.host)) {
      const endpoint = normalizeCatalogEndpoint(
        {
          ...gateway,
          inputPer1M: candidate.inputPer1M,
          outputPer1M: candidate.outputPer1M,
          cachedInputPer1M: candidate.cachedInputPer1M,
          cacheWritePer1M: candidate.cacheWritePer1M,
          batchDiscount: candidate.batchDiscount,
          contextWindow: candidate.contextWindow,
          maxOutputTokens: candidate.maxOutputTokens,
          providerType: 'Router',
        },
        candidate,
        providerSlug,
        true
      );
      if (endpoint) results.push(endpoint);
    }
  }

  return results;
}

function normalizeRecord(
  rec: LiveModelRecord,
  index: number,
  relatedRecords: LiveModelRecord[]
): CatalogModel {
  const slug = toSlug(rec.slug || rec.id || rec.name);
  const rawProvider = nonEmptyStringOrNull(rec.provider) || 'Unknown Provider';
  const canonicalProvider = normalizeProvider(rawProvider);
  const provider = canonicalProvider.name;
  const providerSlug = canonicalProvider.slug;

  const cleanBestFor = cleanCatalogText(rec.bestFor);
  const cleanNotes = cleanCatalogText(rec.notes);

  const rawEndpoints = readRecordEndpoints(rec);
  const endpoints: CatalogHostingEndpoint[] = rawEndpoints
    .map((endpoint) => normalizeCatalogEndpoint(endpoint, rec, providerSlug))
    .filter((endpoint): endpoint is CatalogHostingEndpoint => Boolean(endpoint));
  const matchedGatewayEndpoints = matchingGatewayEndpoints(rec, providerSlug, relatedRecords);
  const endpointKeys = new Set(
    endpoints.map((endpoint) => endpoint.host.toLowerCase().replace(/[^a-z0-9]/g, ''))
  );
  for (const endpoint of matchedGatewayEndpoints) {
    const key = endpoint.host.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!endpointKeys.has(key)) {
      endpoints.push(endpoint);
      endpointKeys.add(key);
    }
  }

  if (rawEndpoints.length === 0) {
    const gateway = extractGatewayEndpoint(resolverInput(rec));
    const hasPrimaryPricing = rec.inputPer1M !== null || rec.outputPer1M !== null;
    let fallbackEndpoint: CatalogHostingEndpoint | null = null;
    if (gateway) {
      fallbackEndpoint = normalizeCatalogEndpoint(
        {
          ...gateway,
          inputPer1M: rec.inputPer1M,
          outputPer1M: rec.outputPer1M,
          cachedInputPer1M: rec.cachedInputPer1M,
          cacheWritePer1M: rec.cacheWritePer1M,
          batchDiscount: rec.batchDiscount,
          contextWindow: rec.contextWindow,
          maxOutputTokens: rec.maxOutputTokens,
          providerType: 'Router',
        },
        rec,
        providerSlug,
        true
      );
    } else if (hasPrimaryPricing) {
      fallbackEndpoint = normalizeCatalogEndpoint(
        {
          host: `${provider} API`,
          providerType: 'Official API',
          inputPer1M: rec.inputPer1M,
          cachedInputPer1M: rec.cachedInputPer1M,
          cacheWritePer1M: rec.cacheWritePer1M,
          outputPer1M: rec.outputPer1M,
          batchDiscount: rec.batchDiscount,
          contextWindow: rec.contextWindow,
          maxOutputTokens: rec.maxOutputTokens,
        },
        rec,
        providerSlug,
        true
      );
    }
    if (fallbackEndpoint) endpoints.unshift(fallbackEndpoint);
  }

  const hostingEndpoints = endpoints;

  const officialEndpoint = hostingEndpoints.find((e) => e.providerType === 'Official API');
  const inputPer1M = officialEndpoint
    ? finiteNonNegOrNull(officialEndpoint.inputPer1M)
    : finiteNonNegOrNull(rec.inputPer1M);
  const outputPer1M = officialEndpoint
    ? finiteNonNegOrNull(officialEndpoint.outputPer1M)
    : finiteNonNegOrNull(rec.outputPer1M);
  const cachedInputPer1M = officialEndpoint
    ? finiteNonNegOrNull(officialEndpoint.cachedInputPer1M)
    : finiteNonNegOrNull(rec.cachedInputPer1M);
  const cacheWritePer1M = officialEndpoint
    ? finiteNonNegOrNull(officialEndpoint.cacheWritePer1M)
    : finiteNonNegOrNull(rec.cacheWritePer1M);
  const batchDiscount = officialEndpoint
    ? finiteNonNegOrNull(officialEndpoint.batchDiscount)
    : finiteNonNegOrNull(rec.batchDiscount);

  const score = finiteNonNegOrNull(rec.score) ?? finiteNonNegOrNull(rec.qualityScore);
  const rawTokPerSec =
    positiveFiniteOrNull(officialEndpoint?.tokPerSec) ??
    positiveFiniteOrNull(rec.tokPerSec) ??
    positiveFiniteOrNull(rec.speedTokensPerSec);

  const nonGen = isNonGenerativeModel({
    slug,
    id: rec.id,
    name: rec.name,
    family: rec.family,
    tier: rec.tier,
    bestFor: cleanBestFor,
    notes: cleanNotes,
    maxOutputTokens: normalizeMaxOutputTokens(rec.maxOutputTokens),
    outputPer1M,
    tokPerSec: rawTokPerSec,
  });

  const tokPerSec = nonGen ? null : rawTokPerSec;
  const sanitizedEndpoints = nonGen
    ? hostingEndpoints.map((ep) => ({ ...ep, tokPerSec: null }))
    : hostingEndpoints;

  const elo = finiteNonNegOrNull(rec.elo);

  const pricingProvenance: FieldProvenance = rec.pricingProvenance ?? {
    status: inputPer1M !== null && outputPer1M !== null ? 'Estimated' : 'Unavailable',
    sourceUrl: officialEndpoint?.sourceUrl ?? null,
    lastVerified: officialEndpoint?.lastVerified ?? null,
    currency: 'USD',
    pricingUnit: 'per 1M tokens',
    notes: officialEndpoint
      ? `Primary official endpoint: ${officialEndpoint.host}`
      : 'No official endpoint verified; check source records.',
  };

  const benchmarkProvenance: FieldProvenance = rec.benchmarkProvenance ?? {
    status: score !== null ? 'Estimated' : 'Unavailable',
    sourceUrl: null,
    lastVerified: null,
    notes: score !== null ? 'Benchmark score without external citation URL.' : 'No benchmark score recorded.',
  };

  const speedProvenance: FieldProvenance = rec.speedProvenance ?? {
    status: nonGen ? 'Unavailable' : tokPerSec !== null ? 'Estimated' : 'Unavailable',
    sourceUrl: null,
    lastVerified: null,
    hardwareOrProvider: officialEndpoint?.host ?? null,
    conditions: null,
    notes: nonGen
      ? 'Non-generative single-pass model; autoregressive token throughput is not applicable.'
      : tokPerSec !== null
      ? 'Speed value without measured test log.'
      : 'No speed measurement recorded.',
  };

  const evidenceStatus: 'Verified' | 'Estimated' | 'Unavailable' =
    rec.evidence === 'Verified' || rec.evidence === 'Estimated' || rec.evidence === 'Unavailable'
      ? rec.evidence
      : pricingProvenance.status === 'Verified' && benchmarkProvenance.status === 'Verified'
      ? 'Verified'
      : inputPer1M !== null || score !== null || tokPerSec !== null
      ? 'Estimated'
      : 'Unavailable';

  const updatedAt =
    nonEmptyStringOrNull(rec.lastVerified) ||
    nonEmptyStringOrNull(rec.updatedAt) ||
    [
      rec.pricingProvenance?.lastVerified,
      rec.benchmarkProvenance?.lastVerified,
      rec.speedProvenance?.lastVerified,
    ]
      .filter((date): date is string => typeof date === 'string' && date.length > 0)
      .sort()
      .at(-1) ||
    null;

  const access = weightAccess(nonEmptyStringOrNull(rec.license) ?? '', asObject(rec.capabilities)?.openWeight ?? rec.openWeight);
  const rawRec = rec as unknown as Record<string, unknown>;
  const baseModel: CatalogModel = {
    id: nonEmptyStringOrNull(rec.id) || slug || `model-${index + 1}`,
    slug,
    rank: finiteNonNegOrNull(rec.rank),
    name: nonEmptyStringOrNull(rec.name) || slug || `Model ${index + 1}`,
    modality: normalizeModelModality(rec.modality),
    modalities: normalizeModelModalities(rec.modalities, rec.modality),
    pricingUnit: normalizeModelPricingUnit(rec.pricingUnit),
    logoUrl: typeof rec.logoUrl === 'string' ? rec.logoUrl.trim() || null : null,
    iconKey: normalizeModelIconKey(rec.iconKey),
    featured: rec.featured === true,
    provider,
    providerSlug,
    family: nonEmptyStringOrNull(rec.family),
    releaseDate: nonEmptyStringOrNull(rec.releaseDate),
    lastVerified: nonEmptyStringOrNull(rec.lastVerified) || updatedAt,
    blogPost: normalizeBlogPost(rec.blogPost),
    capabilities: normalizeCapabilities(rec.capabilities, rec, normalizeModelModalities(rec.modalities, rec.modality)),
    updatedAt,
    successorSlug: nonEmptyStringOrNull(
      (rec as { successorSlug?: unknown }).successorSlug,
    ),
    aliases: [],
    openrouterId: deriveOpenrouterId(rec),
    license: access === null ? null : access ? 'Open' : 'Closed',
    licenseLabel: nonEmptyStringOrNull(rec.license),
    licenseInfo: classifyCanonicalLicense(
      nonEmptyStringOrNull(rec.license),
      access === null ? null : access ? 'Open' : 'Closed'
    ),
    lifecycleStatus:
      [rec.lifecycleStatus, rec.lifecycle, rec.status, rec.modelStatus, rec.availability]
        .find((value) => typeof value === 'string' && value.trim().length > 0)
        ?.trim() ??
      (typeof rec.tier === 'string' && rec.tier.trim().toLowerCase() === 'legacy'
        ? 'Legacy'
        : null),
    evidence: evidenceStatus,
    score,
    qualityScore: score,
    interval: nonEmptyStringOrNull(rec.interval),
    elo,
    inputPer1M,
    cachedInputPer1M,
    cacheWritePer1M,
    outputPer1M,
    longContextMultiplierInput: finiteNonNegOrNull(rec.longContextMultiplierInput),
    longContextMultiplierOutput: finiteNonNegOrNull(rec.longContextMultiplierOutput),
    longContextThresholdTokens: finiteNonNegOrNull(rec.longContextThresholdTokens),
    longContextThresholdInclusive:
      rec.longContextThresholdInclusive === true
        ? true
        : rec.longContextThresholdInclusive === false
          ? false
          : null,
    contextWindow: nonEmptyStringOrNull(rec.contextWindow),
    maxOutputTokens: normalizeMaxOutputTokens(rec.maxOutputTokens),
    tokPerSec,
    tokensPerSecond: nonGen ? null : positiveFiniteOrNull(rec.tokensPerSecond) ?? tokPerSec,
    speedTokensPerSec: tokPerSec,
    isNonGenerative: nonGen,
    ag: finiteNonNegOrNull(rec.ag),
    co: finiteNonNegOrNull(rec.co),
    re: finiteNonNegOrNull(rec.re),
    mm: finiteNonNegOrNull(rec.mm),
    kn: finiteNonNegOrNull(rec.kn),
    ml: finiteNonNegOrNull(rec.ml),
    if: finiteNonNegOrNull(rec.if),
    ma: finiteNonNegOrNull(rec.ma),
    subBenchmarks:
      rec.subBenchmarks && typeof rec.subBenchmarks === 'object'
        ? Object.entries(rec.subBenchmarks).reduce<Record<string, number | null>>(
            (subBenchmarks, [key, value]) => {
              subBenchmarks[key] = finiteNonNegOrNull(value);
              return subBenchmarks;
            },
            {}
          )
        : null,
    rpmLimit: nonEmptyStringOrNull(rec.rpmLimit),
    tpmLimit: nonEmptyStringOrNull(rec.tpmLimit),
    rpdLimit: nonEmptyStringOrNull(rec.rpdLimit),
    tpdLimit: nonEmptyStringOrNull(rec.tpdLimit),
    batchDiscount,
    tier: nonEmptyStringOrNull(rec.tier),
    bestFor: cleanBestFor,
    notes: cleanNotes,
    archived: Boolean((rec as { archived?: unknown }).archived),
    pricingProvenance,
    benchmarkProvenance,
    speedProvenance,
    priceHistory: Array.isArray(rec.priceHistory)
      ? rec.priceHistory
          .filter((h: { date?: unknown; inputPer1M?: unknown; outputPer1M?: unknown; note?: unknown; sourceUrl?: unknown }) => h && typeof h.date === 'string' && typeof h.inputPer1M === 'number' && typeof h.outputPer1M === 'number')
          .map((h: { date: string; inputPer1M: number; outputPer1M: number; note?: unknown; host?: unknown; source?: unknown; sourceUrl?: unknown }) => ({
            date: h.date,
            inputPer1M: h.inputPer1M,
            outputPer1M: h.outputPer1M,
            note: cleanCatalogText(h.note) || 'Recorded price change',
            ...priceObservation(h),
            sourceUrl: nonEmptyStringOrNull(h.sourceUrl),
          }))
      : [],
    hostingEndpoints: sanitizedEndpoints,
  };

  const merged = applyLiveRegistryPricing(baseModel);
  const reCanon = normalizeProvider(merged.provider);
  const finalModel: CatalogModel = merged.isNonGenerative
    ? {
        ...merged,
        provider: reCanon.name,
        providerSlug: reCanon.slug,
        tokPerSec: null,
        speedTokensPerSec: null,
      }
    : {
        ...merged,
        provider: reCanon.name,
        providerSlug: reCanon.slug,
      };

  const explicitUseCases = Array.isArray(rawRec.useCases)
    ? rawRec.useCases.filter((item): item is string => typeof item === 'string')
    : null;
  const explicitUnsupportedUseCases = Array.isArray(rawRec.unsupportedUseCases)
    ? rawRec.unsupportedUseCases.filter((item): item is string => typeof item === 'string')
    : null;
  const explicitModalityStates = asObject(rawRec.modalityStates) as
    | CapabilityNormalizationInput['modalityStates']
    | null;
  const explicitCapabilityStates = asObject(rawRec.capabilityStates) as
    | CapabilityNormalizationInput['capabilityStates']
    | null;
  const explicitStructuredRates = Array.isArray(rawRec.structuredRates)
    ? (rawRec.structuredRates as StructuredPriceRate[])
    : null;
  const explicitCapabilityProvenance = asObject(rawRec.capabilityProvenance) as
    | FieldProvenanceInput
    | null;
  const explicitRateLimitProvenance = asObject(rawRec.rateLimitProvenance) as
    | FieldProvenanceInput
    | null;
  const explicitLifecycleProvenance = asObject(rawRec.lifecycleProvenance) as
    | FieldProvenanceInput
    | null;
  const explicitLicenseProvenance = asObject(rawRec.licenseProvenance) as
    | FieldProvenanceInput
    | null;

  if (
    explicitUseCases ||
    explicitUnsupportedUseCases ||
    explicitModalityStates ||
    explicitCapabilityStates ||
    explicitStructuredRates ||
    explicitCapabilityProvenance ||
    explicitRateLimitProvenance ||
    explicitLifecycleProvenance ||
    explicitLicenseProvenance
  ) {
    rawCanonicalExtrasBySlug.set(finalModel.slug, {
      useCases: explicitUseCases,
      unsupportedUseCases: explicitUnsupportedUseCases,
      modalityStates: explicitModalityStates,
      capabilityStates: explicitCapabilityStates,
      structuredRates: explicitStructuredRates,
      capabilityProvenance: explicitCapabilityProvenance,
      rateLimitProvenance: explicitRateLimitProvenance,
      lifecycleProvenance: explicitLifecycleProvenance,
      licenseProvenance: explicitLicenseProvenance,
    });
  }

  return finalModel;
}

interface RawCanonicalExtras {
  useCases: string[] | null;
  unsupportedUseCases: string[] | null;
  modalityStates: CapabilityNormalizationInput['modalityStates'] | null;
  capabilityStates: CapabilityNormalizationInput['capabilityStates'] | null;
  structuredRates: StructuredPriceRate[] | null;
  capabilityProvenance: FieldProvenanceInput | null;
  rateLimitProvenance: FieldProvenanceInput | null;
  lifecycleProvenance: FieldProvenanceInput | null;
  licenseProvenance: FieldProvenanceInput | null;
}

const rawCanonicalExtrasBySlug = new Map<string, RawCanonicalExtras>();
const canonicalArchCache = new WeakMap<CatalogModel, CanonicalModelArchitecture>();
const useCaseProfileCache = new WeakMap<CatalogModel, CanonicalUseCaseProfile>();
const capabilityProfileCache = new WeakMap<CatalogModel, CanonicalCapabilityProfile>();
const structuredPricingCache = new WeakMap<CatalogModel, StructuredPricingSchedule>();
const evidenceProfileCache = new WeakMap<CatalogModel, CanonicalEvidenceProfile>();

/** Lazy, WeakMap-memoized P02-01 canonical identity/version/endpoint architecture (zero RSC payload cost). */
export function getModelCanonicalArchitecture(model: CatalogModel): CanonicalModelArchitecture {
  const cached = canonicalArchCache.get(model);
  if (cached) return cached;
  const computed = buildCanonicalModelArchitecture(model);
  canonicalArchCache.set(model, computed);
  return computed;
}

/** Lazy, WeakMap-memoized P02-02 independent use-case classification (zero RSC payload cost). */
export function getModelUseCaseProfile(model: CatalogModel): CanonicalUseCaseProfile {
  const cached = useCaseProfileCache.get(model);
  if (cached) return cached;
  const extras = rawCanonicalExtrasBySlug.get(model.slug);
  const computed = classifyCanonicalUseCases({
    bestFor: model.bestFor,
    useCases: extras?.useCases ?? null,
    unsupportedUseCases: extras?.unsupportedUseCases ?? null,
    isNonGenerative: model.isNonGenerative,
  });
  useCaseProfileCache.set(model, computed);
  return computed;
}

/** Lazy, WeakMap-memoized P02-03 tri-state modality & capability profile (zero RSC payload cost). */
export function getModelCapabilityProfile(model: CatalogModel): CanonicalCapabilityProfile {
  const cached = capabilityProfileCache.get(model);
  if (cached) return cached;
  const extras = rawCanonicalExtrasBySlug.get(model.slug);
  const computed = normalizeCanonicalCapabilities({
    modality: model.modality,
    modalities: model.modalities,
    isNonGenerative: model.isNonGenerative,
    legacyCapabilities: model.capabilities,
    modalityStates: extras?.modalityStates ?? null,
    capabilityStates: extras?.capabilityStates ?? null,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    batchDiscount: model.batchDiscount,
    hostingEndpoints: model.hostingEndpoints,
    bestFor: model.bestFor,
  });
  capabilityProfileCache.set(model, computed);
  return computed;
}

/** Lazy accessor for raw verified structuredRates stored outside serialized CatalogModel objects. */
export function getModelStructuredRates(slug: string): StructuredPriceRate[] | null {
  return rawCanonicalExtrasBySlug.get(slug)?.structuredRates ?? null;
}

/** Lazy, WeakMap-memoized P02-03 structured multi-modality & fine-tuning pricing schedule (zero RSC payload cost). */
export function getModelStructuredPricing(model: CatalogModel): StructuredPricingSchedule {
  const cached = structuredPricingCache.get(model);
  if (cached) return cached;
  const extras = rawCanonicalExtrasBySlug.get(model.slug);
  const computed = buildStructuredPricingSchedule({
    slug: model.slug,
    modality: model.modality,
    modalities: model.modalities,
    isNonGenerative: model.isNonGenerative,
    pricingUnit: model.pricingUnit,
    provider: model.provider,
    evidence: model.evidence,
    inputPer1M: model.inputPer1M,
    outputPer1M: model.outputPer1M,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    batchDiscount: model.batchDiscount,
    longContextThresholdTokens: model.longContextThresholdTokens,
    longContextMultiplierInput: model.longContextMultiplierInput,
    longContextMultiplierOutput: model.longContextMultiplierOutput,
    bestFor: model.bestFor,
    notes: model.notes,
    structuredRates: extras?.structuredRates ?? null,
    hostingEndpoints: model.hostingEndpoints,
  });
  structuredPricingCache.set(model, computed);
  return computed;
}

/** Lazy, WeakMap-memoized P02-05 field-level provenance & confidence profile (zero RSC payload cost). */
export function getModelEvidenceProfile(model: CatalogModel): CanonicalEvidenceProfile {
  const cached = evidenceProfileCache.get(model);
  if (cached) return cached;
  const extras = rawCanonicalExtrasBySlug.get(model.slug);
  const computed = buildCanonicalEvidenceProfile({
    slug: model.slug,
    evidence: model.evidence,
    lastVerified: model.lastVerified,
    releaseDate: model.releaseDate,
    inputPer1M: model.inputPer1M,
    outputPer1M: model.outputPer1M,
    pricingUnit: model.pricingUnit,
    structuredRates: extras?.structuredRates ?? null,
    score: model.score,
    tokPerSec: model.tokPerSec,
    isNonGenerative: model.isNonGenerative,
    rpmLimit: model.rpmLimit,
    tpmLimit: model.tpmLimit,
    rpdLimit: model.rpdLimit,
    tpdLimit: model.tpdLimit,
    license: model.license,
    licenseLabel: model.licenseLabel,
    openWeight: model.capabilities?.openWeight ?? null,
    lifecycleStatus: model.lifecycleStatus,
    archived: model.archived,
    pricingProvenance: model.pricingProvenance,
    benchmarkProvenance: model.benchmarkProvenance,
    speedProvenance: model.speedProvenance,
    capabilityProvenance: extras?.capabilityProvenance ?? null,
    rateLimitProvenance: extras?.rateLimitProvenance ?? null,
    lifecycleProvenance: extras?.lifecycleProvenance ?? null,
    licenseProvenance: extras?.licenseProvenance ?? null,
    priceHistory: model.priceHistory,
    hostingEndpoints: model.hostingEndpoints,
  });
  evidenceProfileCache.set(model, computed);
  return computed;
}

/** Returns all P02 canonical profiles on demand without attaching heavy nested objects to serialized CatalogModel props. */
export function getModelCanonicalProfiles(model: CatalogModel): CanonicalModelProfiles {
  return {
    canonical: getModelCanonicalArchitecture(model),
    useCaseProfile: getModelUseCaseProfile(model),
    capabilityProfile: getModelCapabilityProfile(model),
    structuredPricing: getModelStructuredPricing(model),
    evidenceProfile: getModelEvidenceProfile(model),
  };
}

// No top-level openrouterId field exists in the source data, so derive the
// OpenRouter variant id from (in order): an explicit field, an OpenRouter
// hosting endpoint's modelId, or the "Discovered via OpenRouter (vendor/id)"
// provenance embedded in notes. Mirrors scripts/build-split-data.mjs.
function deriveOpenrouterId(rec: LiveModelRecord): string | null {
  const record = rec as unknown as Record<string, unknown>;
  for (const key of ['openrouterId', 'openRouterId', 'endpointId']) {
    const value = nonEmptyStringOrNull(record[key]);
    if (value) return value;
  }
  const endpoints = Array.isArray(rec.hostingEndpoints) ? rec.hostingEndpoints : [];
  for (const endpoint of endpoints) {
    const ep = asObject(endpoint);
    if (ep && /openrouter/i.test(String(ep.host ?? ''))) {
      const value = nonEmptyStringOrNull(ep.modelId);
      if (value) return value;
    }
  }
  const match = /Discovered via OpenRouter \(([^)]+)\)/.exec(String(rec.notes ?? ''));
  return match ? match[1].trim() || null : null;
}

function normalizeAliasList(value: unknown): ModelAlias[] | null {
  if (!Array.isArray(value)) return null;
  const out: ModelAlias[] = [];
  for (const item of value) {
    const alias = asObject(item);
    if (!alias) continue;
    const slug = nonEmptyStringOrNull(alias.slug);
    if (!slug) continue;
    out.push({
      slug,
      name: nonEmptyStringOrNull(alias.name),
      provider: nonEmptyStringOrNull(alias.provider),
      inputPrice: finiteNonNegOrNull(alias.inputPrice),
      outputPrice: finiteNonNegOrNull(alias.outputPrice),
      openrouterId: nonEmptyStringOrNull(alias.openrouterId),
    });
  }
  return out;
}

/**
 * Attach canonical aliases to keeper (actively-tracked) models. Mirrors
 * buildAliasMap in scripts/build-split-data.mjs: a non-actively-tracked
 * record whose successorSlug chain resolves to an actively-tracked keeper
 * becomes a compact alias of that keeper. Prefers the `aliases` already
 * computed into models-full.json by the data build; recomputes from the
 * normalized records when absent (stale slices). Alias records themselves
 * stay in ALL_MODELS — only search/directory surfaces dedupe their cards.
 */
export function attachCanonicalAliases(models: CatalogModel[]): CatalogModel[] {
  if (models.length === 0) return models;
  const bySlug = new Map<string, CatalogModel>();
  for (const model of models) {
    if (model.slug && !bySlug.has(model.slug)) bySlug.set(model.slug, model);
  }

  const resolveKeeperSlug = (record: CatalogModel): string | null => {
    let current: CatalogModel | undefined = record;
    const visited = new Set<string>();
    while (current) {
      if (current.slug) {
        if (visited.has(current.slug)) return null;
        visited.add(current.slug);
      }
      const next = current.successorSlug?.trim();
      if (!next) return null;
      const successor = bySlug.get(next);
      if (!successor) return null;
      if (isActivelyTrackedModel(successor)) return successor.slug || null;
      current = successor;
    }
    return null;
  };

  const computed = new Map<string, ModelAlias[]>();
  for (const model of models) {
    if (isActivelyTrackedModel(model)) continue;
    const keeperSlug = resolveKeeperSlug(model);
    if (!keeperSlug || keeperSlug === model.slug) continue;
    const list = computed.get(keeperSlug) ?? [];
    list.push({
      slug: model.slug,
      name: model.name || null,
      provider: normalizeProvider(model.provider).name || model.provider || null,
      inputPrice: model.inputPer1M,
      outputPrice: model.outputPer1M,
      openrouterId: model.openrouterId ?? null,
    });
    computed.set(keeperSlug, list);
  }
  for (const [keeperSlug, list] of computed) {
    const seen = new Set<string>();
    const deduped = list.filter((alias) => {
      if (seen.has(alias.slug)) return false;
      seen.add(alias.slug);
      return true;
    });
    deduped.sort(
      (a, b) => a.slug.localeCompare(b.slug) || String(a.name ?? '').localeCompare(String(b.name ?? '')),
    );
    computed.set(keeperSlug, deduped);
  }

  return models.map((model) => {
    if (!isActivelyTrackedModel(model)) return model;
    const precomputed = normalizeAliasList(
      (model as unknown as Record<string, unknown>).aliases,
    );
    const aliases = precomputed && precomputed.length > 0 ? precomputed : computed.get(model.slug) ?? [];
    return aliases.length > 0 ? { ...model, aliases } : model;
  });
}

function blendedCostSortKey(m: CatalogModel): number {
  if (
    typeof m.inputPer1M === 'number' &&
    Number.isFinite(m.inputPer1M) &&
    typeof m.outputPer1M === 'number' &&
    Number.isFinite(m.outputPer1M)
  ) {
    return (3 * m.inputPer1M + m.outputPer1M) / 4;
  }
  return Number.POSITIVE_INFINITY;
}

export function computeCanonicalScoreRanks(models: CatalogModel[]): CatalogModel[] {
  const scoredActive = models
    .filter((m) => isActivelyTrackedModel(m) && typeof m.score === 'number' && Number.isFinite(m.score))
    .sort((a, b) => {
      const scoreDiff = (b.score ?? -Infinity) - (a.score ?? -Infinity);
      if (scoreDiff !== 0) return scoreDiff;
      const costDiff = blendedCostSortKey(a) - blendedCostSortKey(b);
      if (costDiff !== 0) return costDiff;
      return a.slug.localeCompare(b.slug);
    });

  const rankById = new Map<string, number>();
  scoredActive.forEach((m, idx) => {
    rankById.set(m.id, idx + 1);
  });

  return models.map((m) => ({
    ...m,
    rank: rankById.get(m.id) ?? null,
  }));
}

// Server-side catalog data is read synchronously from public/data/ (written by
// scripts/build-split-data.mjs during prebuild) instead of bundling
// src/data/models.json, so client bundles stay slim. `models-full.json` carries
// every source record verbatim, preserving ALL_MODELS behavior exactly; if it is
// missing we fall back to the per-model detail files.
const PUBLIC_DATA_DIR = path.join(process.cwd(), 'public', 'data');

function readJsonFileSync(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadServerCatalogRecords(): LiveModelRecord[] {
  // Prefer pre-split public/data files when available (Node build/SSG),
  // and gracefully fall back to the bundled catalog in Cloudflare Workers
  // where public/ assets are not exposed on a local filesystem.
  try {
    const fullPath = path.join(PUBLIC_DATA_DIR, 'models-full.json');
    if (fs.existsSync(fullPath)) {
      const parsed = readJsonFileSync(fullPath);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as unknown as LiveModelRecord[];
      }
    }
    const modelsDir = path.join(PUBLIC_DATA_DIR, 'models');
    if (fs.existsSync(modelsDir)) {
      const files = fs
        .readdirSync(modelsDir)
        .filter((name: string) => name.endsWith('.json'))
        .sort();
      if (files.length > 0) {
        return files.map(
          (name: string) => readJsonFileSync(path.join(modelsDir, name)) as unknown as LiveModelRecord
        );
      }
    }
  } catch {
    // Expected in edge/Cloudflare Workers isolates where fs has no public/data dir.
  }

  const fallback = getAllLiveRegistryRecords();
  if (Array.isArray(fallback) && fallback.length > 0) {
    return fallback;
  }

  return [];
}

export async function loadServerCatalogRecordsAsync(): Promise<LiveModelRecord[]> {
  try {
    if (getTursoClient()) {
      const res = await tursoQuery('SELECT data_json FROM models WHERE status != ?', ['archived']);
      const rows = (res.rows ?? [])
        .map((r) => {
          const row = r as { data_json?: unknown };
          if (typeof row?.data_json !== 'string' || !row.data_json.trim()) return null;
          try {
            return JSON.parse(row.data_json) as LiveModelRecord;
          } catch {
            return null;
          }
        })
        .filter((m): m is LiveModelRecord => Boolean(m));
      if (rows.length > 0) return rows;
    }
  } catch {
    // Fall back to static/bundled catalog cleanly.
  }
  return loadServerCatalogRecords();
}

const rawRecords = loadServerCatalogRecords();
const normalizedRecords = rawRecords.map((record, index) =>
  normalizeRecord(record, index, rawRecords)
);

export const ALL_MODELS: CatalogModel[] = computeCanonicalScoreRanks(
  attachCanonicalAliases(normalizedRecords),
).sort((a, b) => {
  if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
  if (a.rank !== null) return -1;
  if (b.rank !== null) return 1;
  return a.name.localeCompare(b.name);
});

export function getAllCatalogModels(): CatalogModel[] {
  return ALL_MODELS;
}

/**
 * Every catalog record is publicly visible, whatever its lifecycle status.
 * Active, Preview, Deprecated, Retired, Superseded and Legacy models each
 * render a full /models/[slug] page (never a redirect), appear in the
 * directory, provider pages and search, and are listed in the sitemap.
 * Non-active models carry a status badge and link to their successor.
 * The predicate lives in ./catalogClient (browser-safe) so server pages,
 * client components, and scripts/build-split-data.mjs apply the same rule.
 */
export function isCatalogIncluded(m: CatalogModel): boolean {
  return isVisibleCatalogModel(m);
}

/** Every model in the catalog, across all lifecycle statuses. */
export function getIncludedCatalogModels(): CatalogModel[] {
  return ALL_MODELS.filter(isVisibleCatalogModel);
}

/** Currently-active subset used for rankings and recommendation pools. */
export function getActivelyTrackedCatalogModels(): CatalogModel[] {
  return getActivelyTrackedModels(ALL_MODELS);
}

/** Visible model lookup for public pages (detail, cost, compare). */
export function getIncludedModelBySlug(slug: string): CatalogModel | undefined {
  return getModelBySlug(slug);
}

/**
 * Resolve a model's direct successorSlug to a catalog record. Returns null
 * when no successor is recorded or the slug is not in the catalog. Used to
 * link legacy/preview models to their newer replacement while their own
 * page stays fully visible.
 */
export function getSuccessorModel(slug: string): CatalogModel | null {
  const direct = getModelBySlug(slug)?.successorSlug?.trim();
  if (!direct) return null;
  return getModelBySlug(direct) ?? null;
}

/**
 * Follow successorSlug chains until an actively-tracked model is found.
 * Kept for internal ranking helpers; public pages link one step to the
 * direct successor instead of redirecting.
 */
export function getActiveSuccessorSlug(slug: string): string | null {
  let current = getModelBySlug(slug);
  const visited = new Set<string>();
  while (current && !isActivelyTrackedModel(current)) {
    if (visited.has(current.slug)) return null;
    visited.add(current.slug);
    const next = current.successorSlug?.trim();
    if (!next) return null;
    current = getModelBySlug(next);
    if (!current) return null;
  }
  return current?.slug ?? null;
}

export function getModelBySlug(slug: string): CatalogModel | undefined {
  const normalized = toSlug(slug);
  return ALL_MODELS.find(
    (m) => m.slug === slug || m.slug === normalized || m.id === slug || toSlug(m.id) === normalized
  );
}

export function getModelsByProvider(providerSlug: string): CatalogModel[] {
  const canonicalSlug = normalizeProvider(providerSlug).slug;
  const fallbackSlug = toSlug(providerSlug);
  return ALL_MODELS.filter(
    (m) =>
      isCatalogIncluded(m) &&
      (m.providerSlug === providerSlug ||
        m.providerSlug === canonicalSlug ||
        m.providerSlug === fallbackSlug ||
        normalizeProvider(m.provider).slug === canonicalSlug)
  );
}

export function getModelsByProviderSlug(providerSlug: string): CatalogModel[] {
  return getModelsByProvider(providerSlug);
}

export function getAllProviderSlugs(): ProviderSummary[] {
  const map = new Map<string, ProviderSummary>();
  for (const m of getIncludedCatalogModels()) {
    const canon = normalizeProvider(m.provider);
    const key = canon.slug || m.providerSlug;
    if (!key) continue;
    const existing = map.get(key);
    if (existing) {
      existing.modelCount += 1;
    } else {
      map.set(key, {
        providerSlug: key,
        providerName: canon.name,
        modelCount: 1,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.modelCount - a.modelCount || a.providerName.localeCompare(b.providerName)
  );
}

function blendedCostForPair(m: CatalogModel): number | null {
  if (
    typeof m.inputPer1M === 'number' &&
    Number.isFinite(m.inputPer1M) &&
    typeof m.outputPer1M === 'number' &&
    Number.isFinite(m.outputPer1M)
  ) {
    return (3 * m.inputPer1M + m.outputPer1M) / 4;
  }
  return null;
}

export function isEligibleForAutoCompare(m: CatalogModel): boolean {
  if (!m || !isCatalogIncluded(m)) return false;
  if (!m.slug || !m.slug.trim()) return false;
  return true;
}

function isSameModality(a: CatalogModel, b: CatalogModel): boolean {
  return evaluateComparisonCompatibility(a, b).compatible;
}

function loadFeaturedPairs(): { pinnedPairs?: unknown } {
  try {
    const pairsPath = path.join(PUBLIC_DATA_DIR, 'featured-compare-pairs.json');
    if (fs.existsSync(pairsPath)) {
      const parsed = readJsonFileSync(pairsPath);
      if (parsed && typeof parsed === 'object') {
        return parsed as { pinnedPairs?: unknown };
      }
    }
  } catch {
    // Fall back to bundled JSON in edge/Workers environments.
  }
  return featuredPairsFallback && typeof featuredPairsFallback === 'object'
    ? (featuredPairsFallback as { pinnedPairs?: unknown })
    : {};
}

export function getPinnedComparisonSlugs(): string[] {
  const featuredPairsJson = loadFeaturedPairs();
  const raw = Array.isArray(featuredPairsJson.pinnedPairs) ? featuredPairsJson.pinnedPairs : [];
  return raw
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().toLowerCase());
}

export function getPublishedComparisonPairs(): ComparisonPair[] {
  return resolvePublishedComparisons(
    publishedComparisonsJson as ComparisonRegistryFile,
    ALL_MODELS,
    { strict: true },
  ).map(({ slug, modelA, modelB }) => ({ slug, modelA, modelB }));
}

export function getPublishedComparisonBySlug(slug: string): ComparisonPair | null {
  const match = resolvePublishedComparisonBySlug(
    publishedComparisonsJson as ComparisonRegistryFile,
    ALL_MODELS,
    slug,
  );
  return match ? { slug: match.slug, modelA: match.modelA, modelB: match.modelB } : null;
}

export function getAutoComparisonPairs(limit = 120): ComparisonPair[] {
  const eligible = getIncludedCatalogModels().filter(isEligibleForAutoCompare);
  if (eligible.length < 2) return [];

  const seenKeys = new Set<string>();
  const pairs: ComparisonPair[] = [];

  const addPair = (a: CatalogModel, b: CatalogModel) => {
    if (a.slug === b.slug) return;
    if (!isEligibleForAutoCompare(a) || !isEligibleForAutoCompare(b)) return;
    if (!isSameModality(a, b)) return;

    const key = [a.slug, b.slug].sort().join('::');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const rankA = a.rank ?? 999999;
    const rankB = b.rank ?? 999999;
    const [first, second] =
      rankA !== rankB
        ? rankA < rankB
          ? [a, b]
          : [b, a]
        : [a.slug, b.slug].sort()[0] === a.slug
        ? [a, b]
        : [b, a];

    pairs.push({
      slug: `${first.slug}-vs-${second.slug}`,
      modelA: first,
      modelB: second,
    });
  };

  for (const pinnedSlug of getPinnedComparisonSlugs()) {
    const parsed = parseComparisonSlug(pinnedSlug);
    if (parsed) addPair(parsed.modelA, parsed.modelB);
  }

  // Successor matchups first, so older models are compared against the
  // model that replaced them (old-vs-successor pages are crawlable too).
  for (const m of ALL_MODELS) {
    if (pairs.length >= limit) break;
    const successor = m.successorSlug?.trim();
    if (!successor || successor === m.slug) continue;
    const succ = getModelBySlug(successor);
    if (succ) addPair(m, succ);
  }

  const topPool = eligible
    .filter((m) => !m.isNonGenerative && isActivelyTrackedModel(m))
    .slice(0, 12);
  const topCap = Math.min(limit, Math.max(60, Math.floor(limit * 0.5)));
  for (let i = 0; i < topPool.length && pairs.length < topCap; i++) {
    for (let j = i + 1; j < topPool.length && pairs.length < topCap; j++) {
      addPair(topPool[i], topPool[j]);
    }
  }

  const byProvider = new Map<string, CatalogModel[]>();
  for (const m of eligible) {
    const arr = byProvider.get(m.providerSlug) || [];
    arr.push(m);
    byProvider.set(m.providerSlug, arr);
  }
  for (const [, group] of byProvider) {
    for (let i = 0; i < group.length && pairs.length < limit; i++) {
      for (let j = i + 1; j < group.length && pairs.length < limit; j++) {
        const sameFamily =
          group[i].family &&
          group[j].family &&
          group[i].family!.toLowerCase() === group[j].family!.toLowerCase();
        if (sameFamily || j <= i + 2) {
          addPair(group[i], group[j]);
        }
      }
    }
  }

  for (const m of eligible) {
    if (pairs.length >= limit) break;

    if (typeof m.score === 'number' && Number.isFinite(m.score)) {
      const byScore = eligible
        .filter(
          (other) =>
            other.slug !== m.slug &&
            isSameModality(m, other) &&
            typeof other.score === 'number' &&
            Number.isFinite(other.score)
        )
        .sort(
          (x, y) =>
            Math.abs((x.score ?? 0) - (m.score ?? 0)) -
            Math.abs((y.score ?? 0) - (m.score ?? 0))
        )
        .slice(0, 2);
      for (const n of byScore) addPair(m, n);
    }

    const costM = blendedCostForPair(m);
    if (costM !== null) {
      const byCost = eligible
        .filter(
          (other) =>
            other.slug !== m.slug &&
            isSameModality(m, other) &&
            blendedCostForPair(other) !== null
        )
        .sort(
          (x, y) =>
            Math.abs((blendedCostForPair(x) ?? Infinity) - costM) -
            Math.abs((blendedCostForPair(y) ?? Infinity) - costM)
        )
        .slice(0, 2);
      for (const n of byCost) addPair(m, n);
    }
  }

  return pairs.slice(0, limit);
}

export function parseComparisonSlug(
  pairSlug: string
): { modelA: CatalogModel; modelB: CatalogModel; slug: string } | null {
  if (!pairSlug) return null;
  const clean = pairSlug.toLowerCase();

  for (const a of ALL_MODELS) {
    const prefix = `${a.slug}-vs-`;
    if (clean.startsWith(prefix)) {
      const rest = clean.slice(prefix.length);
      const b = getIncludedModelBySlug(rest);
      if (b && b.slug !== a.slug) {
        return { modelA: a, modelB: b, slug: `${a.slug}-vs-${b.slug}` };
      }
    }
  }

  const parts = clean.split('-vs-');
  if (parts.length === 2) {
    const a = getIncludedModelBySlug(parts[0]);
    const b = getIncludedModelBySlug(parts[1]);
    if (a && b && a.slug !== b.slug) {
      return { modelA: a, modelB: b, slug: `${a.slug}-vs-${b.slug}` };
    }
  }

  return null;
}

export interface ProviderMatchup {
  slug: string;
  providerASlug: string;
  providerBSlug: string;
  providerAName: string;
  providerBName: string;
}

export function getProviderMatchups(): ProviderMatchup[] {
  const providers = getAllProviderSlugs().filter((p) => p.modelCount >= 1);
  const prioritySlugs = [
    'openai-vs-anthropic',
    'google-vs-openai',
    'deepseek-vs-openai',
    'anthropic-vs-google',
    'deepseek-vs-anthropic',
    'mistral-vs-openai',
    'qwen-vs-openai',
    'xai-vs-openai',
  ];

  const bySlug = new Map(providers.map((p) => [p.providerSlug, p]));
  const result: ProviderMatchup[] = [];
  const seen = new Set<string>();

  const pushMatchup = (aSlug: string, bSlug: string) => {
    if (aSlug === bSlug) return;
    const pA = bySlug.get(aSlug);
    const pB = bySlug.get(bSlug);
    if (!pA || !pB) return;
    const key = [aSlug, bSlug].sort().join('::');
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      slug: `${aSlug}-vs-${bSlug}`,
      providerASlug: aSlug,
      providerBSlug: bSlug,
      providerAName: pA.providerName,
      providerBName: pB.providerName,
    });
  };

  for (const s of prioritySlugs) {
    const [a, b] = s.split('-vs-');
    if (a && b) pushMatchup(a, b);
  }

  const topProvs = providers.slice(0, 6);
  for (let i = 0; i < topProvs.length && result.length < 15; i++) {
    for (let j = i + 1; j < topProvs.length && result.length < 15; j++) {
      pushMatchup(topProvs[i].providerSlug, topProvs[j].providerSlug);
    }
  }

  return result;
}
