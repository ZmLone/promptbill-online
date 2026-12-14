'use client';

import React, { useState, useMemo } from 'react';
import type {
  EditableEndpointFormRow,
  EndpointProviderType,
  HostingEndpoint,
} from '@/lib/catalogEndpoints';
import { normalizeEndpointForSave } from '@/lib/catalogEndpoints';
import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from '@/lib/labResolver';
import { toAdminParityRecord } from '@/lib/adminModelSchema';
import type { AdminSiteUpdate } from '@/lib/adminModelSchema';
import {
  buildDedupeIndex,
  describeDuplicateMatch,
  findDuplicateClusters,
  findDuplicatesForCandidate,
  hasBlockingDuplicate,
  normalizeDedupeRecord,
  strongestTier,
  type DuplicateTier,
  type ModelDuplicateMatch,
} from '@/lib/modelDedupe';
import { AdminSiteUpdatesEditor } from './admin/AdminSiteUpdatesEditor';
import { cleanOfficialModelName } from '@/lib/modelNameCleanup';

export interface PendingQueueItem {
  queueId: string;
  type: 'new_model' | 'price_update' | 'benchmark_update';
  detectedAt: string;
  modelId: string;
  modelSlug: string;
  modelName: string;
  provider: string;
  /** Raw upstream title retained when the display name was AI-cleaned; dedupe sees both. */
  rawName?: string | null;
  sourceUrl?: string | null;
  summary: string;
  currentValues?: Record<string, unknown>;
  proposedValues?: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  draftModel?: Record<string, any>;
}

export interface PendingQueuePayload {
  updatedAt: string | null;
  items: PendingQueueItem[];
}

interface EditableOverrides {
  displayName: string;
  score: string;
  tokPerSec: string;
  officialInput: string;
  officialOutput: string;
  cachedInput: string;
  cacheWrite: string;
  routerInput: string;
  routerOutput: string;
  batchDiscount: string;
  contextWindow: string;
  markVerified: boolean;
}

interface LiveEditState {
  name: string;
  slug: string;
  provider: string;
  modality: string;
  pricingUnit: string;
  releaseDate: string;
  lastVerified: string;
  score: string;
  tokPerSec: string;
  inputPer1M: string;
  outputPer1M: string;
  cachedInputPer1M: string;
  cacheWritePer1M: string;
  batchInputPricePer1M: string;
  batchOutputPricePer1M: string;
  batchDiscount: string;
  rpmLimit: string;
  tpmLimit: string;
  contextWindow: string;
  maxOutputTokens: string;
  license: string;
  bestFor: string;
  notes: string;
  lifecycleStatus: string;
  successorSlug: string;
  archived: boolean;
  ag: string;
  co: string;
  re: string;
  mm: string;
  kn: string;
  ml: string;
  ifScore: string;
  ma: string;
  capReasoning: boolean;
  capToolCall: boolean;
  capStructuredOutput: boolean;
  capVision: boolean;
  capOpenWeight: boolean;
  blogTitle: string;
  blogSummary: string;
  blogContent: string;
  blogPublished: boolean;
  verified: boolean;
  hostingEndpoints: EditableEndpointFormRow[];
}

interface NewManualModelState {
  name: string;
  slug: string;
  provider: string;
  modality: string;
  pricingUnit: string;
  releaseDate: string;
  license: string;
  contextWindow: string;
  maxOutputTokens: string;
  inputPer1M: string;
  outputPer1M: string;
  cachedInputPer1M: string;
  cacheWritePer1M: string;
  batchInputPricePer1M: string;
  batchOutputPricePer1M: string;
  batchDiscount: string;
  score: string;
  tokPerSec: string;
  ag: string;
  co: string;
  re: string;
  mm: string;
  kn: string;
  ml: string;
  ifScore: string;
  ma: string;
  capReasoning: boolean;
  capToolCall: boolean;
  capStructuredOutput: boolean;
  capVision: boolean;
  capOpenWeight: boolean;
  rpmLimit: string;
  tpmLimit: string;
  bestFor: string;
  notes: string;
  blogTitle: string;
  blogSummary: string;
  blogContent: string;
  blogPublished: boolean;
  verified: boolean;
  hostingEndpoints: EditableEndpointFormRow[];
}

interface BulkImportPatch {
  keyRaw: string;
  slugGuess: string;
  matchedSlug: string | null;
  matchedName: string | null;
  fields: Record<string, string | number>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawModelObj: Record<string, any> | null;
  endpoints: HostingEndpoint[];
}

const WRAPPER_WORDS = new Set([
  'abliterated',
  'uncensored',
  'non-zdr',
  'non',
  'zdr',
  'tee',
  'free',
  'stealth',
  'preview',
  'latest',
  'instruct',
  'chat',
  'base',
  'gguf',
  'awq',
  'gptq',
  'fp8',
  'fp16',
  'bf16',
  'int4',
  'int8',
]);

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^[^/]+\//, '')
    .replace(/[._\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function toCanonicalModelKey(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /^(llmgateway|providers|morph|alibaba|nano-gpt|astorias|vercel|chutes|opencode|huggingface|hf|openrouter|openai|anthropic|google|meta-llama|mistralai|qwen|deepseek-ai|deepseek|xai|cohere|z-ai|moonshotai)[/:_-]+/g,
      ''
    )
    .split(/[^a-z0-9]+/)
    .filter((token) => token && !WRAPPER_WORDS.has(token))
    .join('-');

  return cleaned.replace(
    /^(llmgateway|providers|morph|alibaba|nano-gpt|astorias|vercel|chutes|opencode)-+/,
    ''
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeFullModelSchema(raw: Record<string, any>, fallbackRank = 1): Record<string, any> {
  const nowIso = new Date().toISOString();
  const cleanName = String(raw.name || raw.modelName || raw.slug || raw.id || 'Unnamed Model').trim();
  const normalizedIdentity = normalizeModelIdentity({ ...raw, name: cleanName });
  const resolvedSlug = slugify(String(raw.slug || raw.id || cleanName)) || normalizedIdentity;
  const resolvedId = String(raw.id || resolvedSlug || cleanName);
  const creatorLab = resolveCreatorLab({ ...raw, name: cleanName });
  const gatewayEndpoint = extractGatewayEndpoint({ ...raw, name: cleanName });
  const rawProvider = String(raw.provider || 'Unknown').trim() || 'Unknown';
  const providerClean =
    creatorLab?.provider || (gatewayEndpoint ? 'Independent / Stealth' : rawProvider);
  const providerSlug =
    creatorLab?.providersSlug ||
    (gatewayEndpoint ? slugify(providerClean) : String(raw.providerSlug || slugify(providerClean)));
  const evidenceStatus =
    raw.evidence === 'Verified' || raw.evidence === 'Estimated' || raw.evidence === 'Unavailable'
      ? raw.evidence
      : 'Estimated';

  const toNumOrNull = (val: unknown): number | null => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };

  const scoreVal = toNumOrNull(raw.score ?? raw.qualityScore);
  const speedVal = toNumOrNull(raw.tokPerSec ?? raw.tokensPerSecond ?? raw.speedTokensPerSecond);
  const inVal = toNumOrNull(raw.inputPer1M);
  const outVal = toNumOrNull(raw.outputPer1M);
  const cachedInVal = toNumOrNull(raw.cachedInputPer1M);
  const cacheWrVal = toNumOrNull(raw.cacheWritePer1M);
  const batchVal = toNumOrNull(raw.batchDiscount);

  const modalities =
    Array.isArray(raw.modalities) && raw.modalities.length > 0
      ? raw.modalities
      : typeof raw.modality === 'string' && raw.modality
      ? [raw.modality]
      : ['text'];

  const endpoints = Array.isArray(raw.hostingEndpoints)
    ? [...raw.hostingEndpoints]
    : Array.isArray(raw.endpoints)
    ? [...raw.endpoints]
    : [];
  if (gatewayEndpoint) {
    const gatewayHostKey = gatewayEndpoint.host.toLowerCase().replace(/[^a-z0-9]/g, '');
    const existingGatewayIndex = endpoints.findIndex(
      (endpoint: Record<string, unknown>) =>
        String(endpoint?.host || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '') ===
        gatewayHostKey
    );
    if (existingGatewayIndex >= 0) {
      endpoints[existingGatewayIndex] = {
        ...endpoints[existingGatewayIndex],
        providerType: 'Router',
        modelId: endpoints[existingGatewayIndex].modelId || gatewayEndpoint.modelId,
      };
    } else {
      endpoints.push({
        ...gatewayEndpoint,
        latencyMs: null,
        notes: `Gateway listing for ${gatewayEndpoint.modelId || resolvedId}`,
        currency: 'USD',
        pricingUnit: 'per 1M tokens',
        sourceUrl: raw.sourceUrl ?? null,
        lastVerified: nowIso,
        evidenceStatus: evidenceStatus === 'Unavailable' ? 'Estimated' : evidenceStatus,
      });
    }
  }

  return {
    ...raw,
    id: resolvedId,
    slug: resolvedSlug,
    rank: typeof raw.rank === 'number' && Number.isFinite(raw.rank) ? raw.rank : fallbackRank,
    name: cleanName,
    provider: providerClean,
    providerSlug,
    family: raw.family ?? null,
    license: raw.license ?? null,
    evidence: evidenceStatus,
    lifecycleStatus: raw.lifecycleStatus || 'Active',
    successorSlug: raw.successorSlug ?? null,
    archived: Boolean(raw.archived),
    score: scoreVal,
    qualityScore: scoreVal,
    interval: raw.interval ?? null,
    elo: toNumOrNull(raw.elo),
    inputPer1M: inVal,
    cachedInputPer1M: cachedInVal,
    cacheWritePer1M: cacheWrVal,
    outputPer1M: outVal,
    longContextMultiplierInput: toNumOrNull(raw.longContextMultiplierInput),
    longContextMultiplierOutput: toNumOrNull(raw.longContextMultiplierOutput),
    longContextThresholdTokens: toNumOrNull(raw.longContextThresholdTokens),
    contextWindow: raw.contextWindow !== undefined && raw.contextWindow !== '' ? raw.contextWindow : null,
    maxOutputTokens: toNumOrNull(raw.maxOutputTokens),
    tokPerSec: speedVal,
    tokensPerSecond: speedVal,
    speedTokensPerSecond: toNumOrNull(raw.speedTokensPerSecond),
    ag: toNumOrNull(raw.ag),
    co: toNumOrNull(raw.co),
    re: toNumOrNull(raw.re),
    mm: toNumOrNull(raw.mm),
    kn: toNumOrNull(raw.kn),
    ml: toNumOrNull(raw.ml),
    if: toNumOrNull(raw.if),
    ma: toNumOrNull(raw.ma),
    rpmLimit: raw.rpmLimit ?? null,
    tpmLimit: raw.tpmLimit ?? null,
    tpdLimit: raw.tpdLimit ?? null,
    batchDiscount: batchVal,
    tier: raw.tier ?? null,
    bestFor: raw.bestFor ?? null,
    notes: raw.notes ?? null,
    pricingProvenance:
      raw.pricingProvenance && typeof raw.pricingProvenance === 'object'
        ? raw.pricingProvenance
        : {
            status: inVal !== null || outVal !== null ? evidenceStatus : 'Unavailable',
            sourceUrl: raw.sourceUrl ?? null,
            lastVerified: nowIso,
            currency: 'USD',
            pricingUnit: 'per 1M tokens',
            notes: raw.notes ?? 'Synced via PromptBill Admin',
          },
    benchmarkProvenance:
      raw.benchmarkProvenance && typeof raw.benchmarkProvenance === 'object'
        ? raw.benchmarkProvenance
        : {
            status: scoreVal !== null ? evidenceStatus : 'Unavailable',
            sourceUrl: null,
            lastVerified: scoreVal !== null ? nowIso : null,
            notes: scoreVal !== null ? 'Synced via PromptBill Admin' : 'No benchmark score recorded.',
          },
    speedProvenance:
      raw.speedProvenance && typeof raw.speedProvenance === 'object'
        ? raw.speedProvenance
        : {
            status: speedVal !== null ? evidenceStatus : 'Unavailable',
            sourceUrl: null,
            lastVerified: speedVal !== null ? nowIso : null,
            hardwareOrProvider: null,
            conditions: null,
            notes: speedVal !== null ? 'Synced via PromptBill Admin' : 'No speed measurement recorded.',
          },
    priceHistory: Array.isArray(raw.priceHistory) ? raw.priceHistory : [],
    hostingEndpoints: endpoints,
    modality: String(raw.modality || modalities[0] || 'text'),
    pricingUnit: String(raw.pricingUnit || 'per_1m_tokens'),
    subBenchmarks: raw.subBenchmarks ?? null,
    modalities,
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl.trim() || null : null,
    iconKey: raw.iconKey ?? null,
    releaseDate: typeof raw.releaseDate === 'string' && raw.releaseDate.trim() ? raw.releaseDate.trim() : null,
    lastVerified: typeof raw.lastVerified === 'string' && raw.lastVerified.trim() ? raw.lastVerified.trim() : null,
    blogPost: raw.blogPost && typeof raw.blogPost === 'object' ? { title: String(raw.blogPost.title || ''), summary: String(raw.blogPost.summary || ''), content: typeof raw.blogPost.content === 'string' ? raw.blogPost.content : '', published: raw.blogPost.published === true } : null,
    capabilities: (() => { const c = raw.capabilities && typeof raw.capabilities === 'object' ? raw.capabilities : {}; const b = (v: unknown) => typeof v === 'boolean' ? v : null; return { reasoning: b(c.reasoning) ?? b(raw.reasoning) ?? (toNumOrNull(raw.re) !== null ? (toNumOrNull(raw.re) as number) >= 60 : false), toolCall: b(c.toolCall) ?? b(raw.toolCall) ?? (toNumOrNull(raw.ag) !== null ? (toNumOrNull(raw.ag) as number) >= 60 : false), structuredOutput: b(c.structuredOutput) ?? b(raw.structuredOutput) ?? false, vision: b(c.vision) ?? (modalities.includes('image') || modalities.includes('video')), openWeight: b(c.openWeight) ?? /open[-\s]?weights?|apache|mit|modified mit|cc-?by|mpl|bsd/i.test(String(raw.license || '')) }; })(),
    featured: raw.featured === true,
  };
}

// Convert a PendingQueueItem into a 100% pure models.json-shaped object for unified export
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- retained for parity reference; superseded by normalizeFullModelSchema flows
function pendingItemToUnifiedModel(
  item: PendingQueueItem,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  liveModels: any[],
  index: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Record<string, any> {
  const existingLive = liveModels.find(
    (m) => m.slug === item.modelSlug || m.id === item.modelId || slugify(m.slug) === slugify(item.modelSlug)
  );
  const prop = item.proposedValues || {};
  const draft = item.draftModel || {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const base: Record<string, any> = {
    ...(existingLive || {}),
    ...draft,
    id: String(draft.id || existingLive?.id || item.modelId || item.modelSlug),
    slug: String(draft.slug || existingLive?.slug || item.modelSlug || slugify(item.modelName)),
    name: String(draft.name || existingLive?.name || item.modelName),
    provider: String(draft.provider || existingLive?.provider || item.provider),
  };

  if (prop.inputPer1M !== undefined && prop.inputPer1M !== null) base.inputPer1M = prop.inputPer1M;
  if (prop.outputPer1M !== undefined && prop.outputPer1M !== null) base.outputPer1M = prop.outputPer1M;
  if (prop.routerInputPer1M !== undefined && prop.routerInputPer1M !== null) {
    base.inputPer1M = prop.routerInputPer1M;
  }
  if (prop.routerOutputPer1M !== undefined && prop.routerOutputPer1M !== null) {
    base.outputPer1M = prop.routerOutputPer1M;
  }
  if (prop.contextWindow !== undefined && prop.contextWindow !== null) {
    base.contextWindow = prop.contextWindow;
  }
  if (prop.score !== undefined && prop.score !== null) {
    base.score = prop.score;
    base.qualityScore = prop.score;
  }
  if (prop.tokPerSec !== undefined && prop.tokPerSec !== null) {
    base.tokPerSec = prop.tokPerSec;
    base.tokensPerSecond = prop.tokPerSec;
  }
  if (item.sourceUrl && !base.sourceUrl) {
    base.sourceUrl = item.sourceUrl;
  }
  if (item.summary && !base.notes) {
    base.notes = item.summary;
  }

  return normalizeFullModelSchema(base, liveModels.length + index + 1);
}

function detectDuplicateReason(
  item: PendingQueueItem,
  allPending: PendingQueueItem[],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  liveModels: any[]
): string | null {
  if (item.type !== 'new_model') return null;

  const itemSlug = slugify(String(item.modelSlug || item.draftModel?.slug || item.modelName || ''));
  const itemCanon = toCanonicalModelKey(
    String(item.modelName || item.modelSlug || item.draftModel?.name || '')
  );
  const itemIdentity = normalizeModelIdentity({
    ...item.draftModel,
    id: item.modelId,
    slug: item.modelSlug,
    name: item.modelName,
    provider: item.provider,
  });

  for (const live of liveModels || []) {
    const liveSlug = slugify(String(live?.slug || live?.id || ''));
    const liveCanon = toCanonicalModelKey(String(live?.name || live?.slug || live?.id || ''));
    const liveIdentity = normalizeModelIdentity(live);
    if (
      (itemSlug && liveSlug && itemSlug === liveSlug) ||
      (itemIdentity && liveIdentity && itemIdentity === liveIdentity) ||
      (itemCanon && liveCanon && itemCanon === liveCanon)
    ) {
      return `Already in catalog (${String(live?.name || live?.slug)})`;
    }
  }

  for (const other of allPending) {
    if (other.queueId === item.queueId || other.type !== 'new_model') continue;
    const otherCanon = toCanonicalModelKey(
      String(other.modelName || other.modelSlug || other.draftModel?.name || '')
    );
    const otherIdentity = normalizeModelIdentity({
      ...other.draftModel,
      id: other.modelId,
      slug: other.modelSlug,
      name: other.modelName,
      provider: other.provider,
    });
    if (
      (itemIdentity && otherIdentity && itemIdentity === otherIdentity) ||
      (itemCanon && otherCanon && itemCanon === otherCanon)
    ) {
      const myIdx = allPending.findIndex((p) => p.queueId === item.queueId);
      const otherIdx = allPending.findIndex((p) => p.queueId === other.queueId);
      if (otherIdx < myIdx) {
        return `Duplicate variant of "${other.modelName}"`;
      }
    }
  }

  return null;
}

function emptyEndpointRow(
  providerType: EndpointProviderType = 'Inference Cloud',
  host = '',
  defaultVerified = true
): EditableEndpointFormRow {
  return {
    host,
    providerType,
    inputPer1M: '',
    outputPer1M: '',
    cachedInputPer1M: '',
    cacheWritePer1M: '',
    batchDiscount: '',
    latencyMs: '',
    tokPerSec: '',
    notes: '',
    sourceUrl: '',
    evidenceStatus: defaultVerified ? 'Verified' : 'Estimated',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRecordEndpointsToRows(endpoints: any[], defaultVerified = true): EditableEndpointFormRow[] {
  if (!Array.isArray(endpoints) || endpoints.length === 0) return [];
  return endpoints.map((ep) => ({
    host: String(ep?.host ?? ''),
    modelId: ep?.modelId ? String(ep.modelId) : '',
    providerType:
      ep?.providerType === 'Official API' ||
      ep?.providerType === 'Router' ||
      ep?.providerType === 'Inference Cloud'
        ? ep.providerType
        : 'Inference Cloud',
    inputPer1M: ep?.inputPer1M !== null && ep?.inputPer1M !== undefined ? String(ep.inputPer1M) : '',
    outputPer1M: ep?.outputPer1M !== null && ep?.outputPer1M !== undefined ? String(ep.outputPer1M) : '',
    cachedInputPer1M:
      ep?.cachedInputPer1M !== null && ep?.cachedInputPer1M !== undefined ? String(ep.cachedInputPer1M) : '',
    cacheWritePer1M:
      ep?.cacheWritePer1M !== null && ep?.cacheWritePer1M !== undefined ? String(ep.cacheWritePer1M) : '',
    batchDiscount:
      ep?.batchDiscount !== null && ep?.batchDiscount !== undefined
        ? String(
            Number(ep.batchDiscount) <= 1
              ? Math.round(Number(ep.batchDiscount) * 10000) / 100
              : Number(ep.batchDiscount)
          )
        : '',
    latencyMs: ep?.latencyMs !== null && ep?.latencyMs !== undefined ? String(ep.latencyMs) : '',
    tokPerSec:
      ep?.tokPerSec !== null && ep?.tokPerSec !== undefined
        ? String(ep.tokPerSec)
        : ep?.speedTokensPerSec !== null && ep?.speedTokensPerSec !== undefined
        ? String(ep.speedTokensPerSec)
        : '',
    notes: ep?.notes ? String(ep.notes) : '',
    sourceUrl: ep?.sourceUrl ? String(ep.sourceUrl) : '',
    evidenceStatus:
      ep?.evidenceStatus === 'Verified' ||
      ep?.evidenceStatus === 'Estimated' ||
      ep?.evidenceStatus === 'Unavailable'
        ? ep.evidenceStatus
        : defaultVerified
        ? 'Verified'
        : 'Estimated',
  }));
}

const COLUMN_ALIASES: Record<string, string> = {
  model: 'model',
  modelslug: 'model',
  slug: 'slug',
  id: 'slug',
  name: 'name',
  modelname: 'name',
  provider: 'provider',
  providerslug: 'providerSlug',
  family: 'family',
  evidence: 'evidence',
  benchmarkscore: 'score',
  score: 'score',
  qualityscore: 'score',
  elo: 'elo',
  interval: 'interval',
  speed: 'tokPerSec',
  speedtoks: 'tokPerSec',
  tokpersec: 'tokPerSec',
  tokenspersecond: 'tokPerSec',
  speedtokenspersecond: 'speedTokensPerSecond',
  throughput: 'tokPerSec',
  rpmlimit: 'rpmLimit',
  rpm: 'rpmLimit',
  tpmlimit: 'tpmLimit',
  tpm: 'tpmLimit',
  tpdlimit: 'tpdLimit',
  tpd: 'tpdLimit',
  license: 'license',
  bestfor: 'bestFor',
  bestforworkloadtags: 'bestFor',
  workloadtags: 'bestFor',
  tags: 'bestFor',
  notes: 'notes',
  tier: 'tier',
  modality: 'modality',
  pricingunit: 'pricingUnit',
  contextwindow: 'contextWindow',
  context: 'contextWindow',
  maxoutputtokens: 'maxOutputTokens',
  maxoutput: 'maxOutputTokens',
  officialin: 'inputPer1M',
  officialin1m: 'inputPer1M',
  inputper1m: 'inputPer1M',
  input: 'inputPer1M',
  officialout: 'outputPer1M',
  officialout1m: 'outputPer1M',
  outputper1m: 'outputPer1M',
  output: 'outputPer1M',
  cachedread: 'cachedInputPer1M',
  cachedread1m: 'cachedInputPer1M',
  cachedinputper1m: 'cachedInputPer1M',
  cached: 'cachedInputPer1M',
  cachewrite: 'cacheWritePer1M',
  cachewrite1m: 'cacheWritePer1M',
  cachewriteper1m: 'cacheWritePer1M',
  batchdiscount: 'batchDiscount',
  batch: 'batchDiscount',
  longcontextmultiplierinput: 'longContextMultiplierInput',
  longcontextmultiplieroutput: 'longContextMultiplierOutput',
  longcontextthresholdtokens: 'longContextThresholdTokens',
  lifecyclestatus: 'lifecycleStatus',
  lifecycle: 'lifecycleStatus',
  successorslug: 'successorSlug',
  successor: 'successorSlug',
  ag: 'ag',
  agagentic: 'ag',
  agentic: 'ag',
  co: 'co',
  cocoding: 'co',
  coding: 'co',
  re: 're',
  rereasoning: 're',
  reasoning: 're',
  mm: 'mm',
  mmmultimodal: 'mm',
  multimodal: 'mm',
  kn: 'kn',
  knknowledge: 'kn',
  knowledge: 'kn',
  ml: 'ml',
  mlmultilingual: 'ml',
  multilingual: 'ml',
  if: 'if',
  ifinstruction: 'if',
  instruction: 'if',
  ma: 'ma',
  mamath: 'ma',
  math: 'ma',
};

function canonicalColKey(rawHeader: string): string | null {
  const cleaned = rawHeader
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (COLUMN_ALIASES[cleaned]) return COLUMN_ALIASES[cleaned];
  const fullCleaned = rawHeader.toLowerCase().replace(/[^a-z0-9]/g, '');
  return COLUMN_ALIASES[fullCleaned] || null;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCellValue(field: string, rawVal: string): string | number | null {
  const v = rawVal.trim();
  if (!v || /^n\/?a$/i.test(v) || v === '-' || v === '—') return null;

  const numericFields = new Set([
    'score',
    'qualityScore',
    'elo',
    'tokPerSec',
    'tokensPerSecond',
    'speedTokensPerSecond',
    'maxOutputTokens',
    'inputPer1M',
    'outputPer1M',
    'cachedInputPer1M',
    'cacheWritePer1M',
    'batchDiscount',
    'longContextMultiplierInput',
    'longContextMultiplierOutput',
    'longContextThresholdTokens',
    'ag',
    'co',
    're',
    'mm',
    'kn',
    'ml',
    'if',
    'ma',
  ]);

  if (numericFields.has(field)) {
    const cleaned = v.replace(/[$,%]/g, '').replace(/,/g, '').trim();
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return null;
    if (field === 'batchDiscount' && num > 1) return Number((num / 100).toFixed(4));
    return num;
  }

  return v;
}

function extractModelKeyAndSlug(
  rawModelCell: string,
  explicitSlugCell?: string
): {
  keyRaw: string;
  slugGuess: string;
} {
  const trimmed = rawModelCell.trim();
  if (explicitSlugCell && explicitSlugCell.trim()) {
    return { keyRaw: trimmed || explicitSlugCell.trim(), slugGuess: slugify(explicitSlugCell) };
  }
  const parenMatch = trimmed.match(/\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1]) {
    return {
      keyRaw: trimmed.replace(/\([^)]+\)\s*$/, '').trim() || parenMatch[1].trim(),
      slugGuess: slugify(parenMatch[1]),
    };
  }
  return { keyRaw: trimmed, slugGuess: slugify(trimmed) };
}


function EndpointEditorList({
  rows,
  onAdd,
  onUpdate,
  onRemove,
}: {
  rows: EditableEndpointFormRow[];
  onAdd: (presetType?: EndpointProviderType, presetHost?: string) => void;
  onUpdate: (index: number, patch: Partial<EditableEndpointFormRow>) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900 text-xs">
            Provider Endpoints ({rows.length})
          </div>
          <p className="text-[11px] text-slate-600">
            Configure Official API, Inference Cloud (DeepInfra, Together AI, Fireworks, Groq, Bedrock), and Router endpoints with TTFT latency, throughput, token rates, and cache/batch terms.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onAdd('Official API')}
            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Official API
          </button>
          <button
            type="button"
            onClick={() => onAdd('Inference Cloud')}
            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Inference Cloud
          </button>
          <button
            type="button"
            onClick={() => onAdd('Router', 'OpenRouter')}
            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Router
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded border border-dashed border-slate-200 p-3 text-[11px] text-slate-500">
          No explicit endpoint rows added yet. Saving top-level Official In / Out pricing will still sync the primary Official API endpoint.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((ep, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-700 block">
                    Endpoint / Host Name
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. DeepSeek Official API, Fireworks AI, Together AI"
                    value={ep.host}
                    onChange={(e) => onUpdate(idx, { host: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Endpoint Type</span>
                  <select
                    value={ep.providerType}
                    onChange={(e) =>
                      onUpdate(idx, { providerType: e.target.value as EndpointProviderType })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="Official API">Official API</option>
                    <option value="Inference Cloud">Inference Cloud</option>
                    <option value="Router">Router</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Status</span>
                  <select
                    value={ep.evidenceStatus}
                    onChange={(e) =>
                      onUpdate(idx, {
                        evidenceStatus: e.target.value as 'Verified' | 'Estimated' | 'Unavailable',
                      })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="Verified">Verified</option>
                    <option value="Estimated">Estimated</option>
                    <option value="Unavailable">Unavailable</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">In / 1M ($)</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.30"
                    value={ep.inputPer1M}
                    onChange={(e) => onUpdate(idx, { inputPer1M: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Out / 1M ($)</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="1.20"
                    value={ep.outputPer1M}
                    onChange={(e) => onUpdate(idx, { outputPer1M: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Cached / 1M ($)</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.0068"
                    value={ep.cachedInputPer1M}
                    onChange={(e) => onUpdate(idx, { cachedInputPer1M: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Batch Disc (%)</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="50"
                    value={ep.batchDiscount}
                    onChange={(e) => onUpdate(idx, { batchDiscount: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">TTFT (ms)</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="175"
                    value={ep.latencyMs}
                    onChange={(e) => onUpdate(idx, { latencyMs: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Speed (tok/s)</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="140"
                    value={ep.tokPerSec}
                    onChange={(e) => onUpdate(idx, { tokPerSec: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => onRemove(idx)}
                    className="w-full rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Endpoint notes (e.g. 90% cache hit discount, serverless FP8)"
                  value={ep.notes}
                  onChange={(e) => onUpdate(idx, { notes: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
                />
                <input
                  type="url"
                  placeholder="Verification source URL (https://...)"
                  value={ep.sourceUrl}
                  onChange={(e) => onUpdate(idx, { sourceUrl: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
import { AdminChunkTransfer } from './admin/AdminChunkTransfer';

const ADMIN_DRAFT_STORAGE_KEY = 'promptbill_admin_staged_draft_v1';

export function AdminRegistryClient({
  initialModels,
  initialPending,
  initialSiteUpdates,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  initialModels: any[];
  initialPending: PendingQueuePayload;
  initialSiteUpdates?: AdminSiteUpdate[];
}) {

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [models, setModels] = useState<any[]>(initialModels);
  const [pendingItems, setPendingItems] = useState<PendingQueueItem[]>(initialPending.items || []);
  const [siteUpdates, setSiteUpdates] = useState<AdminSiteUpdate[]>(initialSiteUpdates || []);
  const [activeTab, setActiveTab] = useState<
    | 'all'
    | 'new_model'
    | 'price_update'
    | 'benchmark_update'
    | 'catalog'
    | 'duplicates'
    | 'bulk_import'
    | 'manual_add'
    | 'site_updates'
  >('all');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState<boolean>(false);

  const [overrides, setOverrides] = useState<Record<string, EditableOverrides>>({});
  const [dismissedCount, setDismissedCount] = useState<number>(0);
  const [statusLog, setStatusLog] = useState<string[]>([]);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [publishBanner, setPublishBanner] = useState<{
    type: 'success' | 'error' | 'warn';
    text: string;
  } | null>(null);
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState<boolean>(false);

  const [bulkRawInput, setBulkRawInput] = useState<string>('');
  const [bulkMarkVerified, setBulkMarkVerified] = useState<boolean>(true);
  const [bulkSourceUrl, setBulkSourceUrl] = useState<string>('');
  const [bulkPreview, setBulkPreview] = useState<BulkImportPatch[]>([]);
  const [bulkParseError, setBulkParseError] = useState<string | null>(null);

  const [editingLiveSlug, setEditingLiveSlug] = useState<string | null>(null);
  const [liveEditForm, setLiveEditForm] = useState<LiveEditState>({
    name: '',
    slug: '',
    provider: '',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    releaseDate: '',
    lastVerified: '',
    score: '',
    tokPerSec: '',
    inputPer1M: '',
    outputPer1M: '',
    cachedInputPer1M: '',
    cacheWritePer1M: '',
    batchInputPricePer1M: '',
    batchOutputPricePer1M: '',
    batchDiscount: '',
    rpmLimit: '',
    tpmLimit: '',
    contextWindow: '',
    maxOutputTokens: '',
    license: '',
    bestFor: '',
    notes: '',
    lifecycleStatus: 'Active',
    successorSlug: '',
    archived: false,
    ag: '',
    co: '',
    re: '',
    mm: '',
    kn: '',
    ml: '',
    ifScore: '',
    ma: '',
    capReasoning: false,
    capToolCall: false,
    capStructuredOutput: false,
    capVision: false,
    capOpenWeight: false,
    blogTitle: '',
    blogSummary: '',
    blogContent: '',
    blogPublished: false,
    verified: true,
    hostingEndpoints: [],
  });

  const [manualForm, setManualForm] = useState<NewManualModelState>({
    name: '',
    slug: '',
    provider: 'OpenAI',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    releaseDate: '',
    license: 'Proprietary',
    contextWindow: '128K',
    maxOutputTokens: '16384',
    inputPer1M: '',
    outputPer1M: '',
    cachedInputPer1M: '',
    cacheWritePer1M: '',
    batchInputPricePer1M: '',
    batchOutputPricePer1M: '',
    batchDiscount: '',
    score: '',
    tokPerSec: '',
    ag: '',
    co: '',
    re: '',
    mm: '',
    kn: '',
    ml: '',
    ifScore: '',
    ma: '',
    capReasoning: false,
    capToolCall: false,
    capStructuredOutput: false,
    capVision: false,
    capOpenWeight: false,
    rpmLimit: '',
    tpmLimit: '',
    bestFor: '',
    notes: '',
    blogTitle: '',
    blogSummary: '',
    blogContent: '',
    blogPublished: false,
    verified: true,
    hostingEndpoints: [],
  });

  const [draftRestored, setDraftRestored] = useState<boolean>(false);
  // Hydration gate (#418 fix): false during SSR and the first client render,
  // flipped by a mount effect AFTER hydration completes. Values that can
  // differ server-vs-browser (locale dates, restored drafts, clocks) render
  // only once mounted, so first client render matches SSR byte-for-byte.
  const [mounted, setMounted] = useState<boolean>(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [dedupeOverrides, setDedupeOverrides] = useState<Record<string, boolean>>({});
  const [pendingAiVerdicts, setPendingAiVerdicts] = useState<Record<string, unknown>>({});
  const [aiCheckLoading, setAiCheckLoading] = useState<Record<string, boolean>>({});
  const [nameCleanLoading, setNameCleanLoading] = useState<Record<string, boolean>>({});
  const [historySnapshot, setHistorySnapshot] = useState<Record<string, unknown> | null>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (draftRestored) return;
    try {
      const raw = window.localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved.models) && saved.models.length > 0) {
          setModels(saved.models);
        }
        if (Array.isArray(saved.pendingItems)) {
          setPendingItems(saved.pendingItems);
        }
        if (saved.overrides && typeof saved.overrides === 'object') {
          setOverrides(saved.overrides);
        }
        if (saved.dedupeOverrides && typeof saved.dedupeOverrides === 'object') {
          setDedupeOverrides(saved.dedupeOverrides as Record<string, boolean>);
        }
        if (typeof saved.dismissedCount === 'number') {
          setDismissedCount(saved.dismissedCount);
        }
        if (Array.isArray(saved.siteUpdates)) {
          setSiteUpdates(saved.siteUpdates);
        }
        if (typeof saved.hasUnpublishedChanges === 'boolean') {
          setHasUnpublishedChanges(saved.hasUnpublishedChanges);
        }
        if (typeof saved.savedAt === 'number') setDraftSavedAt(saved.savedAt);
        if (saved.history && typeof saved.history === 'object') setHistorySnapshot(saved.history);
        if (saved.hasUnpublishedChanges) {
          setStatusLog((prev) => [
            'Restored unpublished staged changes from browser storage',
            ...prev,
          ]);
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setDraftRestored(true);
    }
  }, [draftRestored]);

  React.useEffect(() => {
    if (!draftRestored) return;
    try {
      if (!hasUnpublishedChanges && dismissedCount === 0 && Object.keys(dedupeOverrides).length === 0) {
        window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
        return;
      }
      // Persist a freshness snapshot so a later reload can detect that the
      // server catalog/queue moved on since this draft was staged.
      setHistorySnapshot((prev) =>
        prev === null
          ? {
              models: models.length,
              pending: pendingItems.length,
              pendingUpdatedAt: initialPending.updatedAt,
              capturedAt: new Date().toISOString(),
            }
          : prev,
      );
      window.localStorage.setItem(
        ADMIN_DRAFT_STORAGE_KEY,
        JSON.stringify({
          models,
          pendingItems,
          overrides,
          dismissedCount,
          hasUnpublishedChanges,
          siteUpdates,
          dedupeOverrides,
          savedAt: Date.now(),
          history: historySnapshot,
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [
    draftRestored,
    hasUnpublishedChanges,
    models,
    pendingItems,
    overrides,
    dismissedCount,
    siteUpdates,
    dedupeOverrides,
    historySnapshot,
    initialPending.updatedAt,
  ]);

  const allProviders = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (m?.provider) set.add(String(m.provider));
    }
    for (const p of pendingItems) {
      if (p?.provider) set.add(String(p.provider));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [models, pendingItems]);

  const dedupeIndex = useMemo(() => buildDedupeIndex(models), [models]);

  // Stage-1 duplicate matches per pending queue item (memoized index).
  const duplicateMatchesByQueueId = useMemo(() => {
    const map = new Map<string, ModelDuplicateMatch[]>();
    for (const item of pendingItems) {
      const matches = findDuplicatesForCandidate(item, dedupeIndex);
      if (matches.length > 0) map.set(item.queueId, matches);
      // Legacy identical-identity signals still count as exact duplicates.
      const legacyReason = detectDuplicateReason(item, pendingItems, models);
      if (legacyReason && !hasBlockingDuplicate(matches)) {
        const live = models.find((m) => slugify(m.slug) === slugify(item.modelSlug || item.modelId || ''));
        if (live) {
          map.set(item.queueId, [
            {
              tier: 'exact_duplicate',
              slug: String(live.slug || ''),
              id: String(live.id || ''),
              name: String(live.name || live.slug || ''),
              provider: String(live.provider || ''),
              providerKey: '',
              reasons: [legacyReason],
              scores: { jaccard: 1, levenshteinRatio: 1, fingerprintMatch: false },
              record: normalizeDedupeRecord(live),
            },
            ...matches,
          ]);
        }
      }
    }
    return map;
  }, [pendingItems, models, dedupeIndex]);

  const duplicateReasonByQueueId = useMemo(() => {
    const map = new Map<string, string>();
    for (const [queueId, matches] of duplicateMatchesByQueueId.entries()) {
      if (hasBlockingDuplicate(matches)) map.set(queueId, describeDuplicateMatch(matches[0]));
    }
    return map;
  }, [duplicateMatchesByQueueId]);

  const pendingDupTierByQueueId = useMemo(() => {
    const map = new Map<string, DuplicateTier>();
    for (const [queueId, matches] of duplicateMatchesByQueueId.entries()) {
      const tier = strongestTier(matches);
      if (tier) map.set(queueId, tier);
    }
    return map;
  }, [duplicateMatchesByQueueId]);

  const isPendingBlocked = React.useCallback(
    (item: PendingQueueItem): boolean => {
      if (item.type !== 'new_model') return false;
      if (dedupeOverrides[item.queueId]) return false;
      return duplicateReasonByQueueId.has(item.queueId);
    },
    [dedupeOverrides, duplicateReasonByQueueId],
  );

  const duplicateClusters = useMemo(() => findDuplicateClusters(models), [models]);

  // Stale-draft guard: warn when a restored local draft predates the
  // latest server sync (the daily 04:00 UTC commit may have moved on).
  const serverSyncedAt = initialPending.updatedAt ? Date.parse(initialPending.updatedAt) : NaN;
  const draftLooksStale = Boolean(
    draftSavedAt && Number.isFinite(serverSyncedAt) && draftSavedAt < serverSyncedAt,
  );

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { savedAt?: unknown };
      if (typeof saved.savedAt !== 'number') setDraftSavedAt(Date.now());
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    if (!hasUnpublishedChanges) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [hasUnpublishedChanges]);

  function findModelMatch(keyRaw: string, slugGuess: string) {
    const normName = slugify(keyRaw);
    const normCanon = toCanonicalModelKey(keyRaw);
    const normIdentity = normalizeModelIdentity({
      id: slugGuess,
      slug: slugGuess,
      name: keyRaw,
    });
    return (
      models.find(
        (m) =>
          m.slug === slugGuess ||
          m.id === slugGuess ||
          (normIdentity && normalizeModelIdentity(m) === normIdentity) ||
          slugify(m.slug) === slugGuess ||
          slugify(m.name) === normName ||
          slugify(m.name) === slugGuess ||
          (normCanon && toCanonicalModelKey(String(m.name || m.slug || '')) === normCanon)
      ) || null
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- retained upload path; superseded by AdminChunkTransfer
function handlePendingJsonUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const content = typeof reader.result === 'string' ? reader.result : '';
        const parsed = JSON.parse(content);
        const rawList = Array.isArray(parsed)
          ? parsed
          : parsed && Array.isArray(parsed.items)
          ? parsed.items
          : parsed && Array.isArray(parsed.models)
          ? parsed.models
          : null;

        if (!rawList) {
          setPublishBanner({
            type: 'error',
            text: 'Uploaded JSON must be an array [...] of models (models.json format) or { "items": [...] }.',
          });
          return;
        }

        const nowIso = new Date().toISOString();
        const convertedItems: PendingQueueItem[] = [];

        for (const entry of rawList) {
          if (!entry || typeof entry !== 'object') continue;

          // Case A: Already a PendingQueueItem object ({ queueId, type, modelSlug, ... })
          if ('queueId' in entry && 'type' in entry && ('modelSlug' in entry || 'modelName' in entry)) {
            const qItem = entry as PendingQueueItem;
            const draftSource = {
              ...(qItem.draftModel || {}),
              id: qItem.draftModel?.id || qItem.modelId,
              slug: qItem.draftModel?.slug || qItem.modelSlug,
              name: qItem.draftModel?.name || qItem.modelName,
              provider: qItem.provider || qItem.draftModel?.provider,
            };
            const creatorLab = resolveCreatorLab(draftSource);
            const gatewayEndpoint = extractGatewayEndpoint(draftSource);
            const normalizedDraft =
              qItem.draftModel || (gatewayEndpoint && qItem.type === 'new_model')
                ? normalizeFullModelSchema(
                    draftSource,
                    models.length + convertedItems.length + 1
                  )
                : undefined;
            convertedItems.push({
              ...qItem,
              provider:
                creatorLab?.provider ||
                (gatewayEndpoint ? 'Independent / Stealth' : qItem.provider),
              draftModel: normalizedDraft,
            });
            continue;
          }

          // Case B: Pure models.json object format
          const fullModel = normalizeFullModelSchema(entry, models.length + convertedItems.length + 1);
          const existingMatch = findModelMatch(fullModel.name, fullModel.slug);
          const itemType: PendingQueueItem['type'] = existingMatch
            ? existingMatch.inputPer1M !== fullModel.inputPer1M ||
              existingMatch.outputPer1M !== fullModel.outputPer1M
              ? 'price_update'
              : 'benchmark_update'
            : 'new_model';

          convertedItems.push({
            queueId: `${itemType === 'new_model' ? 'new' : itemType === 'price_update' ? 'price' : 'bench'}:${fullModel.slug}`,
            type: itemType,
            detectedAt: nowIso,
            modelId: fullModel.id,
            modelSlug: fullModel.slug,
            modelName: fullModel.name,
            provider: fullModel.provider,
            sourceUrl:
              fullModel.pricingProvenance?.sourceUrl ||
              fullModel.benchmarkProvenance?.sourceUrl ||
              null,
            summary:
              fullModel.notes ||
              `Uploaded JSON: ${fullModel.name} (${fullModel.provider}) — $${fullModel.inputPer1M ?? 'N/A'}/$${fullModel.outputPer1M ?? 'N/A'} per 1M`,
            currentValues: existingMatch
              ? {
                  routerInputPer1M: existingMatch.inputPer1M,
                  routerOutputPer1M: existingMatch.outputPer1M,
                  score: existingMatch.score,
                  tokPerSec: existingMatch.tokPerSec,
                }
              : {},
            proposedValues: {
              inputPer1M: fullModel.inputPer1M,
              outputPer1M: fullModel.outputPer1M,
              routerInputPer1M: fullModel.inputPer1M,
              routerOutputPer1M: fullModel.outputPer1M,
              contextWindow: fullModel.contextWindow,
              score: fullModel.score,
              tokPerSec: fullModel.tokPerSec,
              lastVerified: nowIso,
            },
            draftModel: fullModel,
          });
        }

        setPendingItems(convertedItems);
        setHasUnpublishedChanges(true);
        setPublishBanner({
          type: 'success',
          text: `Loaded ${convertedItems.length} item(s) into the Pending Approval Queue from ${file.name}.`,
        });
        setStatusLog((prev) => [
          `Uploaded ${convertedItems.length} pending item(s) from ${file.name}`,
          ...prev,
        ]);
      } catch (err) {
        setPublishBanner({
          type: 'error',
          text: `Failed to parse uploaded JSON: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function parseBulkText(rawText: string) {
    setBulkParseError(null);
    const trimmed = rawText.trim();
    if (!trimmed) {
      setBulkPreview([]);
      return;
    }

    const patches: BulkImportPatch[] = [];
    const nowIso = new Date().toISOString();

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        const rows = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.models)
          ? parsed.models
          : Array.isArray(parsed.items)
          ? parsed.items
          : [parsed];

        for (const rawEntry of rows) {
          if (!rawEntry || typeof rawEntry !== 'object') continue;
          // Unwrap if a legacy { queueId, draftModel } wrapper was pasted
          const row =
            rawEntry.draftModel && typeof rawEntry.draftModel === 'object'
              ? { ...rawEntry.draftModel, ...(rawEntry.proposedValues || {}) }
              : rawEntry;

          const rawIdentifier = String(row.slug || row.id || row.model || row.name || row.modelName || '');
          if (!rawIdentifier) continue;
          const { keyRaw, slugGuess } = extractModelKeyAndSlug(
            String(row.name || row.modelName || row.model || rawIdentifier),
            row.slug || row.id ? String(row.slug || row.id) : undefined
          );

          const fields: Record<string, string | number> = {};
          for (const [k, v] of Object.entries(row)) {
            if (k === 'hostingEndpoints' || k === 'endpoints') continue;
            const mapped = canonicalColKey(k);
            if (!mapped || mapped === 'model' || mapped === 'slug' || mapped === 'name') continue;
            if (v === null || v === undefined || v === '') continue;
            const parsedVal = parseCellValue(mapped, String(v));
            if (parsedVal !== null) fields[mapped] = parsedVal;
          }

          const rawEps = Array.isArray(row.hostingEndpoints)
            ? row.hostingEndpoints
            : Array.isArray(row.endpoints)
            ? row.endpoints
            : [];
          const endpoints: HostingEndpoint[] = [];
          for (const ep of rawEps) {
            if (!ep || typeof ep !== 'object') continue;
            const normalized = normalizeEndpointForSave(
              {
                host: String(ep.host || ''),
                modelId: ep.modelId ? String(ep.modelId) : '',
                providerType:
                  ep.providerType === 'Official API' ||
                  ep.providerType === 'Router' ||
                  ep.providerType === 'Inference Cloud'
                    ? ep.providerType
                    : 'Inference Cloud',
                inputPer1M:
                  ep.inputPer1M !== null && ep.inputPer1M !== undefined ? String(ep.inputPer1M) : '',
                outputPer1M:
                  ep.outputPer1M !== null && ep.outputPer1M !== undefined
                    ? String(ep.outputPer1M)
                    : '',
                cachedInputPer1M:
                  ep.cachedInputPer1M !== null && ep.cachedInputPer1M !== undefined
                    ? String(ep.cachedInputPer1M)
                    : '',
                cacheWritePer1M:
                  ep.cacheWritePer1M !== null && ep.cacheWritePer1M !== undefined
                    ? String(ep.cacheWritePer1M)
                    : '',
                batchDiscount:
                  ep.batchDiscount !== null && ep.batchDiscount !== undefined
                    ? String(ep.batchDiscount)
                    : '',
                latencyMs:
                  ep.latencyMs !== null && ep.latencyMs !== undefined ? String(ep.latencyMs) : '',
                tokPerSec:
                  ep.tokPerSec !== null && ep.tokPerSec !== undefined ? String(ep.tokPerSec) : '',
                notes: ep.notes ? String(ep.notes) : '',
                sourceUrl: ep.sourceUrl ? String(ep.sourceUrl) : bulkSourceUrl.trim(),
                evidenceStatus:
                  ep.evidenceStatus === 'Verified' ||
                  ep.evidenceStatus === 'Estimated' ||
                  ep.evidenceStatus === 'Unavailable'
                    ? ep.evidenceStatus
                    : bulkMarkVerified
                    ? 'Verified'
                    : 'Estimated',
              },
              nowIso,
              bulkMarkVerified ? 'Verified' : 'Estimated'
            );
            if (normalized) endpoints.push(normalized);
          }

          const matched = findModelMatch(keyRaw, slugGuess);
          patches.push({
            keyRaw,
            slugGuess,
            matchedSlug: matched ? matched.slug : null,
            matchedName: matched ? matched.name : null,
            fields,
            rawModelObj: row,
            endpoints,
          });
        }
        setBulkPreview(patches);
        return;
      } catch (err) {
        setBulkParseError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        setBulkPreview([]);
        return;
      }
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^\|?[\s:-]+\|[\s|:-]*$/.test(l));

    if (lines.length < 2) {
      setBulkParseError(
        'Paste at least a header row and one model row (CSV, TSV, Markdown table, or JSON).'
      );
      setBulkPreview([]);
      return;
    }

    const headerLine = lines[0];
    const delimiter = headerLine.includes('|') ? '|' : headerLine.includes('\t') ? '\t' : ',';

    const rawHeaders = splitDelimitedLine(headerLine, delimiter).filter(
      (h, idx, arr) => !(delimiter === '|' && h === '' && (idx === 0 || idx === arr.length - 1))
    );
    const mappedHeaders = rawHeaders.map((h) => canonicalColKey(h));

    const modelColIdx = mappedHeaders.findIndex((h) => h === 'model' || h === 'name');
    const slugColIdx = mappedHeaders.findIndex((h) => h === 'slug');
    const primaryKeyIdx = modelColIdx >= 0 ? modelColIdx : slugColIdx >= 0 ? slugColIdx : 0;

    for (let r = 1; r < lines.length; r++) {
      const rawCells = splitDelimitedLine(lines[r], delimiter).filter(
        (c, idx, arr) => !(delimiter === '|' && c === '' && (idx === 0 || idx === arr.length - 1))
      );
      if (rawCells.length === 0) continue;

      const primaryRaw = rawCells[primaryKeyIdx] || '';
      const explicitSlug =
        slugColIdx >= 0 && slugColIdx !== primaryKeyIdx ? rawCells[slugColIdx] : undefined;
      const { keyRaw, slugGuess } = extractModelKeyAndSlug(primaryRaw, explicitSlug);
      if (!slugGuess) continue;

      const fields: Record<string, string | number> = {};
      for (let c = 0; c < mappedHeaders.length; c++) {
        const field = mappedHeaders[c];
        if (!field || field === 'model' || field === 'slug' || field === 'name') continue;
        if (c >= rawCells.length) continue;
        const val = parseCellValue(field, rawCells[c]);
        if (val !== null) fields[field] = val;
      }

      const matched = findModelMatch(keyRaw, slugGuess);
      patches.push({
        keyRaw,
        slugGuess,
        matchedSlug: matched ? matched.slug : null,
        matchedName: matched ? matched.name : null,
        fields,
        rawModelObj: null,
        endpoints: [],
      });
    }

    if (patches.length === 0) {
      setBulkParseError(
        'Could not detect any model rows. Make sure the first row has column headers like Model, AG, CO, RE or Benchmark Score.'
      );
    }
    setBulkPreview(patches);
  }

  function handleBulkFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setBulkRawInput(content);
      parseBulkText(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function applyBulkPatches() {
    const actionablePatches = bulkPreview.filter(
      (p) =>
        (p.matchedSlug && (Object.keys(p.fields).length > 0 || p.endpoints.length > 0)) ||
        (!p.matchedSlug && p.rawModelObj !== null)
    );
    if (actionablePatches.length === 0) return;

    // Duplicate guard for brand-new JSON rows: warn on exact/probable
    // matches against the live catalog instead of silently appending.
    const duplicateNewRows = actionablePatches.filter((p) => {
      if (p.matchedSlug || !p.rawModelObj) return false;
      const candidate = {
        slug: p.slugGuess,
        id: p.slugGuess,
        name: String(p.rawModelObj.name || p.keyRaw || p.slugGuess),
        provider: String(p.rawModelObj.provider || ''),
        inputPer1M: p.rawModelObj.inputPer1M ?? p.fields.inputPer1M ?? null,
        outputPer1M: p.rawModelObj.outputPer1M ?? p.fields.outputPer1M ?? null,
        contextWindow: p.rawModelObj.contextWindow ?? null,
      };
      return hasBlockingDuplicate(findDuplicatesForCandidate(candidate, dedupeIndex));
    });
    if (duplicateNewRows.length > 0) {
      const ok = window.confirm(
        `${duplicateNewRows.length} new import row(s) look like duplicates of existing catalog models:\n${duplicateNewRows
          .slice(0, 6)
          .map((p) => `• ${p.keyRaw} (${p.slugGuess})`)
          .join('\n')}\n\nImport anyway?`,
      );
      if (!ok) return;
    }

    const nowIso = new Date().toISOString();
    const status = bulkMarkVerified ? 'Verified' : 'Estimated';
    const patchBySlug = new Map<
      string,
      {
        fields: Record<string, string | number>;
        endpoints: HostingEndpoint[];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rawModelObj: Record<string, any> | null;
      }
    >();
    const newModelsToInsert: BulkImportPatch[] = [];

    for (const p of actionablePatches) {
      if (p.matchedSlug) {
        const existing = patchBySlug.get(p.matchedSlug) || {
          fields: {},
          endpoints: [],
          rawModelObj: null,
        };
        patchBySlug.set(p.matchedSlug, {
          fields: { ...existing.fields, ...p.fields },
          endpoints: p.endpoints.length > 0 ? p.endpoints : existing.endpoints,
          rawModelObj: p.rawModelObj ? { ...(existing.rawModelObj || {}), ...p.rawModelObj } : existing.rawModelObj,
        });
      } else if (p.rawModelObj) {
        newModelsToInsert.push(p);
      }
    }

    setModels((prev) => {
      const updatedExisting = prev.map((m) => {
        const entry = patchBySlug.get(m.slug);
        if (!entry) return m;
        const { fields: patch, endpoints: incomingEndpoints, rawModelObj } = entry;

        const next = normalizeFullModelSchema(
          { ...m, ...(rawModelObj || {}), ...patch },
          m.rank
        );
        if (patch.score !== undefined) {
          next.score = Number(patch.score);
          next.qualityScore = Number(patch.score);
          next.benchmarkProvenance = {
            ...(m.benchmarkProvenance || {}),
            status,
            sourceUrl: bulkSourceUrl.trim() || m.benchmarkProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            notes: 'Imported via PromptBill Admin Bulk Importer',
          };
        }
        if (
          patch.ag !== undefined ||
          patch.co !== undefined ||
          patch.re !== undefined ||
          patch.mm !== undefined ||
          patch.kn !== undefined ||
          patch.ml !== undefined ||
          patch.if !== undefined ||
          patch.ma !== undefined
        ) {
          next.benchmarkProvenance = {
            ...(next.benchmarkProvenance || m.benchmarkProvenance || {}),
            status,
            sourceUrl: bulkSourceUrl.trim() || m.benchmarkProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            notes: 'Capability scores imported via PromptBill Admin Bulk Importer',
          };
        }
        if (patch.tokPerSec !== undefined) {
          next.tokPerSec = Number(patch.tokPerSec);
          next.tokensPerSecond = Number(patch.tokPerSec);
          next.speedTokensPerSec = Number(patch.tokPerSec);
          next.speedProvenance = {
            ...(m.speedProvenance || {}),
            status,
            sourceUrl: bulkSourceUrl.trim() || m.speedProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            notes: 'Speed imported via PromptBill Admin Bulk Importer',
          };
        }

        const endpoints =
          incomingEndpoints.length > 0
            ? incomingEndpoints
            : Array.isArray(next.hostingEndpoints)
            ? [...next.hostingEndpoints]
            : [];

        if (
          patch.inputPer1M !== undefined ||
          patch.outputPer1M !== undefined ||
          patch.cachedInputPer1M !== undefined ||
          patch.cacheWritePer1M !== undefined ||
          patch.batchDiscount !== undefined
        ) {
          next.pricingProvenance = {
            ...(m.pricingProvenance || {}),
            status,
            sourceUrl: bulkSourceUrl.trim() || m.pricingProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            notes: 'Pricing imported via PromptBill Admin Bulk Importer',
          };
          const offIdx = endpoints.findIndex((ep) => ep && ep.providerType === 'Official API');
          if (offIdx >= 0) {
            endpoints[offIdx] = {
              ...endpoints[offIdx],
              ...(patch.inputPer1M !== undefined ? { inputPer1M: Number(patch.inputPer1M) } : {}),
              ...(patch.outputPer1M !== undefined ? { outputPer1M: Number(patch.outputPer1M) } : {}),
              ...(patch.cachedInputPer1M !== undefined
                ? { cachedInputPer1M: Number(patch.cachedInputPer1M) }
                : {}),
              ...(patch.cacheWritePer1M !== undefined
                ? { cacheWritePer1M: Number(patch.cacheWritePer1M) }
                : {}),
              ...(patch.batchDiscount !== undefined
                ? { batchDiscount: Number(patch.batchDiscount) }
                : {}),
              lastVerified: nowIso,
              evidenceStatus: status,
            };
          }
        }

        next.hostingEndpoints = endpoints;
        if (bulkMarkVerified) next.evidence = 'Verified';
        return next;
      });

      const appendedNew = newModelsToInsert.map((item, idx) => {
        const normalized = normalizeFullModelSchema(
          {
            ...(item.rawModelObj || {}),
            ...item.fields,
            ...(item.endpoints.length > 0 ? { hostingEndpoints: item.endpoints } : {}),
            ...(bulkMarkVerified ? { evidence: 'Verified' } : {}),
          },
          updatedExisting.length + idx + 1
        );
        return normalized;
      });

      return [...updatedExisting, ...appendedNew];
    });

    // Remove any imported models from pending queue if they were waiting there
    const importedSlugs = new Set<string>([
      ...Array.from(patchBySlug.keys()),
      ...newModelsToInsert.map((n) => n.slugGuess),
    ]);
    setPendingItems((prev) =>
      prev.filter((item) => !importedSlugs.has(slugify(item.modelSlug || item.modelId)))
    );

    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [
      `Bulk-imported ${patchBySlug.size} updated and ${newModelsToInsert.length} new model(s)`,
      ...prev,
    ]);
    setBulkRawInput('');
    setBulkPreview([]);
    setActiveTab('catalog');
  }

  function downloadSampleCsvTemplate() {
    const sample = [
      'Model,Slug,Benchmark Score,Speed (tok/s),RPM Limit,License,AG,CO,RE,MM,KN,ML,IF,MA,Best For',
      ...models.slice(0, 5).map(
        (m) =>
          `"${m.name}",${m.slug},${m.score ?? ''},${m.tokPerSec ?? ''},"${m.rpmLimit ?? ''}",${
            m.license ?? 'Proprietary'
          },${m.ag ?? ''},${m.co ?? ''},${m.re ?? ''},${m.mm ?? ''},${m.kn ?? ''},${m.ml ?? ''},${
            m.if ?? ''
          },${m.ma ?? ''},"${m.bestFor ?? ''}"`
      ),
    ].join('\n');
    const blob = new Blob([sample + '\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'promptbill-bulk-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function getItemEdits(item: PendingQueueItem): EditableOverrides {
    if (overrides[item.queueId]) return overrides[item.queueId];
    const draft = item.draftModel || {};
    const proposed = item.proposedValues || {};
    return {
      displayName:
        typeof item.modelName === 'string' && item.modelName
          ? item.modelName
          : typeof draft.name === 'string' && draft.name
          ? draft.name
          : '',
      score:
        item.type === 'benchmark_update'
          ? String(proposed.score ?? draft.score ?? '')
          : draft.score !== null && draft.score !== undefined
          ? String(draft.score)
          : '',
      tokPerSec:
        item.type === 'benchmark_update'
          ? String(proposed.tokPerSec ?? draft.tokPerSec ?? '')
          : draft.tokPerSec !== null && draft.tokPerSec !== undefined
          ? String(draft.tokPerSec)
          : '',
      officialInput:
        item.type === 'new_model' && draft.inputPer1M !== null && draft.inputPer1M !== undefined
          ? String(draft.inputPer1M)
          : '',
      officialOutput:
        item.type === 'new_model' && draft.outputPer1M !== null && draft.outputPer1M !== undefined
          ? String(draft.outputPer1M)
          : '',
      cachedInput:
        draft.cachedInputPer1M !== null && draft.cachedInputPer1M !== undefined
          ? String(draft.cachedInputPer1M)
          : '',
      cacheWrite:
        draft.cacheWritePer1M !== null && draft.cacheWritePer1M !== undefined
          ? String(draft.cacheWritePer1M)
          : '',
      routerInput:
        item.type === 'price_update'
          ? String(proposed.routerInputPer1M ?? proposed.inputPer1M ?? '')
          : draft.inputPer1M !== null && draft.inputPer1M !== undefined
          ? String(draft.inputPer1M)
          : '',
      routerOutput:
        item.type === 'price_update'
          ? String(proposed.routerOutputPer1M ?? proposed.outputPer1M ?? '')
          : draft.outputPer1M !== null && draft.outputPer1M !== undefined
          ? String(draft.outputPer1M)
          : '',
      batchDiscount:
        draft.batchDiscount !== null && draft.batchDiscount !== undefined
          ? String(Math.round(Number(draft.batchDiscount) * 100))
          : '',
      contextWindow: draft.contextWindow ? String(draft.contextWindow) : '',
      markVerified: draft.evidence === 'Verified',
    };
  }

  function updateItemEdit(queueId: string, patch: Partial<EditableOverrides>, item: PendingQueueItem) {
    const current = getItemEdits(item);
    setOverrides((prev) => ({
      ...prev,
      [queueId]: { ...current, ...patch },
    }));
  }

  function parseOptionalNum(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function parseOptionalDiscount(raw: string): number | null {
    const n = parseOptionalNum(raw);
    if (n === null) return null;
    return n > 1 ? Number((n / 100).toFixed(4)) : Number(n.toFixed(4));
  }

  function approveItem(item: PendingQueueItem, opts?: { force?: boolean }) {
    if (!opts?.force && isPendingBlocked(item)) {
      const tier = pendingDupTierByQueueId.get(item.queueId) || 'exact_duplicate';
      const matches = duplicateMatchesByQueueId.get(item.queueId) || [];
      const top = matches[0];
      const ok = window.confirm(
        `This looks like a ${tier.replace('_', ' ')}${top ? ` of "${top.name}" (${top.slug})` : ''}.\n\nApprove anyway? Duplicate models in the published catalog are hard to clean up later.`,
      );
      if (!ok) return;
    }
    const edits = getItemEdits(item);
    const nowIso = new Date().toISOString();
    const provStatus = edits.markVerified ? 'Verified' : 'Estimated';

    setModels((prevModels) => {
      const next = [...prevModels];

      if (item.type === 'new_model' && item.draftModel) {
        const scoreVal = parseOptionalNum(edits.score);
        const speedVal = parseOptionalNum(edits.tokPerSec);
        const offIn = parseOptionalNum(edits.officialInput);
        const offOut = parseOptionalNum(edits.officialOutput);
        const cachedIn = parseOptionalNum(edits.cachedInput);
        const cacheWr = parseOptionalNum(edits.cacheWrite);
        const rIn = parseOptionalNum(edits.routerInput);
        const rOut = parseOptionalNum(edits.routerOutput);
        const batchDisc = parseOptionalDiscount(edits.batchDiscount);
        const ctxVal = edits.contextWindow.trim() || item.draftModel.contextWindow || null;
        const editedDisplayName =
          edits.displayName.trim() || String(item.modelName || item.draftModel.name || '');

        const endpoints: HostingEndpoint[] = Array.isArray(item.draftModel.hostingEndpoints)
          ? [...item.draftModel.hostingEndpoints]
          : [];
        if (endpoints.length === 0) {
          if (offIn !== null && offOut !== null) {
            endpoints.push({
              host: `${item.provider} Official API`,
              providerType: 'Official API',
              inputPer1M: offIn,
              cachedInputPer1M: cachedIn,
              cacheWritePer1M: cacheWr,
              outputPer1M: offOut,
              batchDiscount: batchDisc,
              latencyMs: null,
              notes: 'Approved via PromptBill Admin',
              currency: 'USD',
              pricingUnit: 'per 1M tokens',
              sourceUrl: item.sourceUrl || null,
              lastVerified: nowIso,
              evidenceStatus: provStatus,
            });
          }
          if (rIn !== null && rOut !== null && (rIn !== offIn || rOut !== offOut)) {
            endpoints.push({
              host: 'OpenRouter',
              providerType: 'Router',
              inputPer1M: rIn,
              cachedInputPer1M: null,
              cacheWritePer1M: null,
              outputPer1M: rOut,
              batchDiscount: null,
              latencyMs: null,
              notes: 'Synced from OpenRouter & approved via Admin',
              currency: 'USD',
              pricingUnit: 'per 1M tokens',
              sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
              lastVerified: nowIso,
              evidenceStatus: 'Verified',
            });
          }
        }

        const resolvedSlug = String(item.draftModel.slug || item.modelSlug || item.modelId);
        const resolvedId = String(item.draftModel.id || item.modelId || resolvedSlug);
        const resolvedCanon = toCanonicalModelKey(String(item.modelName || resolvedSlug));

        const newRecord = normalizeFullModelSchema(
          {
            ...item.draftModel,
            id: resolvedId,
            slug: resolvedSlug,
            name: editedDisplayName,
            rank: next.length + 1,
            evidence: provStatus,
            lifecycleStatus: item.draftModel.lifecycleStatus || 'Active',
            archived: false,
            score: scoreVal,
            qualityScore: scoreVal,
            tokPerSec: speedVal,
            tokensPerSecond: speedVal,
            speedTokensPerSec: speedVal,
            contextWindow: ctxVal,
            inputPer1M: offIn ?? rIn,
            cachedInputPer1M: cachedIn,
            cacheWritePer1M: cacheWr,
            outputPer1M: offOut ?? rOut,
            batchDiscount: batchDisc,
            pricingProvenance: {
              ...(item.draftModel.pricingProvenance || {}),
              status: (offIn ?? rIn) !== null ? provStatus : 'Unavailable',
              sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
              lastVerified: nowIso,
              currency: 'USD',
              pricingUnit: 'per 1M tokens',
              notes: 'Approved via PromptBill Admin',
            },
            benchmarkProvenance: {
              ...(item.draftModel.benchmarkProvenance || {}),
              status: scoreVal !== null ? provStatus : 'Unavailable',
              sourceUrl: null,
              lastVerified: scoreVal !== null ? nowIso : null,
              notes: scoreVal !== null ? 'Approved via PromptBill Admin' : 'No benchmark score recorded.',
            },
            speedProvenance: {
              ...(item.draftModel.speedProvenance || {}),
              status: speedVal !== null ? provStatus : 'Unavailable',
              sourceUrl: null,
              lastVerified: speedVal !== null ? nowIso : null,
              hardwareOrProvider: null,
              conditions: null,
              notes: speedVal !== null ? 'Approved via PromptBill Admin' : 'No speed measurement recorded.',
            },
            hostingEndpoints: endpoints,
          },
          next.length + 1
        );
        const newIdentity = normalizeModelIdentity(newRecord);
        const existingIdx = next.findIndex(
          (m) =>
            m.slug === resolvedSlug ||
            m.id === resolvedId ||
            (newIdentity && normalizeModelIdentity(m) === newIdentity) ||
            (resolvedCanon && toCanonicalModelKey(String(m.name || m.slug || '')) === resolvedCanon)
        );
        if (existingIdx >= 0) {
          next[existingIdx] = newRecord;
        } else {
          next.push(newRecord);
        }
      } else if (item.type === 'price_update') {
        const idx = next.findIndex((m) => m.slug === item.modelSlug || m.id === item.modelId);
        if (idx >= 0) {
          const target = { ...(item.draftModel || {}), ...next[idx] };
          const editedDisplayName = edits.displayName.trim();
          if (editedDisplayName) target.name = editedDisplayName;
          const rIn = parseOptionalNum(edits.routerInput);
          const rOut = parseOptionalNum(edits.routerOutput);
          const cachedIn = parseOptionalNum(edits.cachedInput);
          const cacheWr = parseOptionalNum(edits.cacheWrite);
          const batchDisc = parseOptionalDiscount(edits.batchDiscount);
          if (cachedIn !== null) target.cachedInputPer1M = cachedIn;
          if (cacheWr !== null) target.cacheWritePer1M = cacheWr;
          if (batchDisc !== null) target.batchDiscount = batchDisc;

          const endpoints = Array.isArray(target.hostingEndpoints) ? [...target.hostingEndpoints] : [];
          const routerIdx = endpoints.findIndex(
            (ep) => ep && (ep.providerType === 'Router' || /openrouter/i.test(String(ep.host || '')))
          );
          if (rIn !== null && rOut !== null) {
            const updatedEp = {
              ...(routerIdx >= 0 ? endpoints[routerIdx] : {}),
              host: 'OpenRouter',
              providerType: 'Router',
              inputPer1M: rIn,
              outputPer1M: rOut,
              currency: 'USD',
              pricingUnit: 'per 1M tokens',
              sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
              lastVerified: nowIso,
              evidenceStatus: 'Verified',
            };
            if (routerIdx >= 0) endpoints[routerIdx] = updatedEp;
            else endpoints.push(updatedEp);
          }
          target.hostingEndpoints = endpoints;
          next[idx] = target;
        }
      } else if (item.type === 'benchmark_update') {
        const idx = next.findIndex((m) => m.slug === item.modelSlug || m.id === item.modelId);
        if (idx >= 0) {
          const target = { ...(item.draftModel || {}), ...next[idx] };
          const editedDisplayName = edits.displayName.trim();
          if (editedDisplayName) target.name = editedDisplayName;
          const scoreVal = parseOptionalNum(edits.score);
          const speedVal = parseOptionalNum(edits.tokPerSec);
          if (scoreVal !== null) {
            target.score = scoreVal;
            target.qualityScore = scoreVal;
            target.benchmarkProvenance = {
              status: provStatus,
              sourceUrl: item.sourceUrl || target.benchmarkProvenance?.sourceUrl || null,
              lastVerified: nowIso,
              notes: 'Benchmark update approved via PromptBill Admin',
            };
          }
          if (speedVal !== null) {
            target.tokPerSec = speedVal;
            target.tokensPerSecond = speedVal;
            target.speedTokensPerSec = speedVal;
            target.speedProvenance = {
              status: provStatus,
              sourceUrl: item.sourceUrl || target.speedProvenance?.sourceUrl || null,
              lastVerified: nowIso,
              hardwareOrProvider: target.speedProvenance?.hardwareOrProvider || null,
              conditions: null,
              notes: 'Speed update approved via PromptBill Admin',
            };
          }
          if (edits.markVerified) target.evidence = 'Verified';
          next[idx] = target;
        }
      }

      return next;
    });


    setPendingItems((prev) => prev.filter((p) => p.queueId !== item.queueId));
    setHasUnpublishedChanges(true);
    const approvedName = edits.displayName.trim() || item.modelName;
    setStatusLog((prev) => [
      `Approved: ${approvedName} (${item.type.replace('_', ' ')})`,
      ...prev,
    ]);
  }

  function rejectItem(item: PendingQueueItem) {
    setPendingItems((prev) => prev.filter((p) => p.queueId !== item.queueId));
    setDismissedCount((c) => c + 1);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Dismissed: ${item.modelName}`, ...prev]);
  }

  function dismissVisibleDuplicates() {
    const dupIds = new Set(
      filteredPending
        .filter((item) => isPendingBlocked(item))
        .map((item) => item.queueId)
    );
    if (dupIds.size === 0) return;
    setPendingItems((prev) => prev.filter((p) => !dupIds.has(p.queueId)));
    setDismissedCount((c) => c + dupIds.size);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Auto-dismissed ${dupIds.size} duplicate item(s)`, ...prev]);
  }

  function approveAllVisible() {
    const nonDuplicates = filteredPending.filter((item) => !isPendingBlocked(item));
    for (const item of nonDuplicates) {
      approveItem(item, { force: true });
    }
  }

  function slimDedupeRecord(record: Record<string, unknown>) {
    const n = normalizeDedupeRecord(record);
    return {
      slug: n.slug,
      id: n.id,
      name: n.name,
      provider: n.provider,
      providerSlug: n.providerKey,
      inputPer1M: n.fingerprint.inputPer1M,
      outputPer1M: n.fingerprint.outputPer1M,
      contextWindow: n.fingerprint.contextWindow,
    };
  }

  async function runAiDuplicateCheck(item: PendingQueueItem) {
    const matches = duplicateMatchesByQueueId.get(item.queueId) || [];
    if (matches.length === 0) return;
    setAiCheckLoading((prev) => ({ ...prev, [item.queueId]: true }));
    try {
      const slimMatches = matches.slice(0, 8).map((m) =>
        slimDedupeRecord(models.find((x) => x.slug === m.slug) || m.record.source || {}),
      );
      const res = await fetch('/api/admin/dedupe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate: slimDedupeRecord(item as unknown as Record<string, unknown>),
          matches: slimMatches,
          queueId: item.queueId,
        }),
      });
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!data) throw new Error('No response from dedupe service.');
      setPendingAiVerdicts((prev) => ({ ...prev, [item.queueId]: data }));
    } catch (err) {
      setPendingAiVerdicts((prev) => ({
        ...prev,
        [item.queueId]: {
          configured: true,
          available: false,
          error: err instanceof Error ? err.message : 'AI check failed.',
        },
      }));
    } finally {
      setAiCheckLoading((prev) => ({ ...prev, [item.queueId]: false }));
    }
  }

  async function runAiNameCleanup(item: PendingQueueItem) {
    const rawName =
      String(item.rawName || item.draftModel?.rawName || '').trim() ||
      String(item.modelName || '').trim();
    if (!rawName) return;
    setNameCleanLoading((prev) => ({ ...prev, [item.queueId]: true }));
    try {
      const res = await fetch('/api/admin/clean-name', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editsNameFor(item), rawName, queueId: item.queueId }),
      });
      const data = (await res.json().catch(() => null)) as {
        cleanedName?: string;
        name?: string;
        source?: string;
        configured?: boolean;
        error?: string;
        failureKind?: string;
        providerModel?: string;
        providerErrorCode?: string | number | null;
      } | null;
      if (!data) throw new Error('No response from name cleanup service.');
      const cleanedName = String(data.cleanedName || data.name || '').trim();
      if (cleanedName) {
        updateItemEdit(item.queueId, { displayName: cleanedName }, item);
        setHasUnpublishedChanges(true);
        setStatusLog((prev) => [
          `Name cleanup (${data.source || 'deterministic'}): "${rawName}" -> "${cleanedName}"`,
          ...prev,
        ]);
      } else {
        setStatusLog((prev) => [
          `Name cleanup returned no usable name for "${rawName}".`,
          ...prev,
        ]);
      }
    } catch (err) {
      const fallback = cleanOfficialModelName(rawName);
      if (fallback && fallback !== rawName) {
        updateItemEdit(item.queueId, { displayName: fallback }, item);
        setHasUnpublishedChanges(true);
      }
      setStatusLog((prev) => [
        `AI name cleanup failed (${err instanceof Error ? err.message : 'network error'}); deterministic cleanup applied where possible.`,
        ...prev,
      ]);
    } finally {
      setNameCleanLoading((prev) => ({ ...prev, [item.queueId]: false }));
    }
  }

  function editsNameFor(item: PendingQueueItem): string {
    return getItemEdits(item).displayName.trim() || item.modelName || '';
  }

  function archiveClusterDuplicates(clusterSlugs: string[], keeperSlug: string | null) {
    if (!keeperSlug) return;
    const targets = new Set(clusterSlugs.filter((s) => s !== keeperSlug));
    if (targets.size === 0) return;
    setModels((prev) =>
      prev.map((m) =>
        targets.has(m.slug)
          ? { ...m, archived: true, successorSlug: keeperSlug, lifecycleStatus: 'Superseded' }
          : m,
      ),
    );
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [
      `Staged archive of ${targets.size} duplicate(s) into ${keeperSlug}. Publish to apply.`,
      ...prev,
    ]);
  }

  function dismissAllVisible() {
    if (filteredPending.length === 0) return;
    const ok = window.confirm(`Dismiss all ${filteredPending.length} visible pending item(s)?`);
    if (!ok) return;
    const ids = new Set(filteredPending.map((i) => i.queueId));
    setPendingItems((prev) => prev.filter((p) => !ids.has(p.queueId)));
    setDismissedCount((c) => c + ids.size);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Dismissed ${ids.size} visible pending item(s)`, ...prev]);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function startEditingLiveModel(m: any) {
    setEditingLiveSlug(m.slug);
    const caps = m.capabilities && typeof m.capabilities === 'object' ? m.capabilities : {};
    const blog = m.blogPost && typeof m.blogPost === 'object' ? m.blogPost : {};
    const numOrStr = (v: unknown) => (v !== null && v !== undefined ? String(v) : '');
    setLiveEditForm({
      name: m.name ? String(m.name) : '',
      slug: m.slug ? String(m.slug) : '',
      provider: m.provider ? String(m.provider) : '',
      modality: m.modality ? String(m.modality) : 'text',
      pricingUnit: m.pricingUnit ? String(m.pricingUnit) : 'per_1m_tokens',
      releaseDate: m.releaseDate ? String(m.releaseDate).slice(0, 10) : '',
      lastVerified: m.lastVerified ? String(m.lastVerified) : '',
      score: numOrStr(m.score),
      tokPerSec: numOrStr(m.throughputTokPerSec ?? m.tokPerSec),
      inputPer1M: numOrStr(m.inputPricePer1M ?? m.inputPer1M),
      outputPer1M: numOrStr(m.outputPricePer1M ?? m.outputPer1M),
      cachedInputPer1M: numOrStr(m.cachedInputPricePer1M ?? m.cachedInputPer1M),
      cacheWritePer1M: numOrStr(m.cacheWritePer1M),
      batchInputPricePer1M: numOrStr(m.batchInputPricePer1M),
      batchOutputPricePer1M: numOrStr(m.batchOutputPricePer1M),
      batchDiscount:
        m.batchDiscount !== null && m.batchDiscount !== undefined
          ? String(Math.round(Number(m.batchDiscount) * 100))
          : '',
      rpmLimit: m.rpmLimit ? String(m.rpmLimit) : '',
      tpmLimit: m.tpmLimit ? String(m.tpmLimit) : '',
      contextWindow: m.contextWindow ? String(m.contextWindow) : '',
      maxOutputTokens:
        m.maxOutputTokens !== null && m.maxOutputTokens !== undefined ? String(m.maxOutputTokens) : '',
      license: m.licenseLabel ? String(m.licenseLabel) : m.license ? String(m.license) : '',
      bestFor: m.bestFor ? String(m.bestFor) : '',
      notes: m.notes ? String(m.notes) : '',
      lifecycleStatus: m.lifecycleStatus || m.status ? String(m.lifecycleStatus || m.status) : 'Active',
      successorSlug: m.successorSlug ? String(m.successorSlug) : '',
      archived: Boolean(m.archived),
      ag: numOrStr(m.ag),
      co: numOrStr(m.co),
      re: numOrStr(m.re),
      mm: numOrStr(m.mm),
      kn: numOrStr(m.kn),
      ml: numOrStr(m.ml),
      ifScore: numOrStr(m.if),
      ma: numOrStr(m.ma),
      capReasoning: caps.reasoning === true,
      capToolCall: caps.toolCall === true,
      capStructuredOutput: caps.structuredOutput === true,
      capVision: caps.vision === true,
      capOpenWeight: caps.openWeight === true,
      blogTitle: blog.title ? String(blog.title) : '',
      blogSummary: blog.summary ? String(blog.summary) : '',
      blogContent: blog.content ? String(blog.content) : '',
      blogPublished: blog.published === true,
      verified: m.evidence === 'Verified',
      hostingEndpoints: mapRecordEndpointsToRows(
        m.hostingEndpoints,
        m.evidence === 'Verified'
      ),
    });
  }

  function updateLiveEndpointRow(index: number, patch: Partial<EditableEndpointFormRow>) {
    setLiveEditForm((prev) => ({
      ...prev,
      hostingEndpoints: prev.hostingEndpoints.map((row, i) =>
        i === index ? { ...row, ...patch } : row
      ),
    }));
  }

  function addLiveEndpointRow(
    presetType: EndpointProviderType = 'Inference Cloud',
    presetHost = ''
  ) {
    setLiveEditForm((prev) => ({
      ...prev,
      hostingEndpoints: [
        ...prev.hostingEndpoints,
        emptyEndpointRow(presetType, presetHost, prev.verified),
      ],
    }));
  }

  function removeLiveEndpointRow(index: number) {
    setLiveEditForm((prev) => ({
      ...prev,
      hostingEndpoints: prev.hostingEndpoints.filter((_, i) => i !== index),
    }));
  }

  function saveLiveModelEdit(slug: string) {
    const nowIso = new Date().toISOString();
    const scoreVal = parseOptionalNum(liveEditForm.score);
    const speedVal = parseOptionalNum(liveEditForm.tokPerSec);
    const inVal = parseOptionalNum(liveEditForm.inputPer1M);
    const outVal = parseOptionalNum(liveEditForm.outputPer1M);
    const cachedInVal = parseOptionalNum(liveEditForm.cachedInputPer1M);
    const cacheWrVal = parseOptionalNum(liveEditForm.cacheWritePer1M);
    const batchInVal = parseOptionalNum(liveEditForm.batchInputPricePer1M);
    const batchOutVal = parseOptionalNum(liveEditForm.batchOutputPricePer1M);
    const batchVal = parseOptionalDiscount(liveEditForm.batchDiscount);
    const status = liveEditForm.verified ? 'Verified' : 'Estimated';
    const cleanSlug = slugify(liveEditForm.slug.trim() || liveEditForm.name) || slug;

    setModels((prev) =>
      prev.map((m) => {
        if (m.slug !== slug) return m;

        const normalizedEndpoints: HostingEndpoint[] = [];
        for (const row of liveEditForm.hostingEndpoints) {
          const ep = normalizeEndpointForSave(row, nowIso, status);
          if (ep) normalizedEndpoints.push(ep);
        }

        const offIdx = normalizedEndpoints.findIndex((ep) => ep.providerType === 'Official API');
        if (offIdx >= 0 && (inVal !== null || outVal !== null)) {
          normalizedEndpoints[offIdx] = {
            ...normalizedEndpoints[offIdx],
            ...(inVal !== null ? { inputPer1M: inVal } : {}),
            ...(outVal !== null ? { outputPer1M: outVal } : {}),
            ...(cachedInVal !== null ? { cachedInputPer1M: cachedInVal } : {}),
            ...(cacheWrVal !== null ? { cacheWritePer1M: cacheWrVal } : {}),
            ...(batchVal !== null ? { batchDiscount: batchVal } : {}),
            lastVerified: nowIso,
            evidenceStatus: status,
          };
        } else if (offIdx === -1 && inVal !== null && outVal !== null && normalizedEndpoints.length === 0) {
          normalizedEndpoints.push({
            host: `${liveEditForm.provider.trim() || m.provider} Official API`,
            providerType: 'Official API',
            inputPer1M: inVal,
            outputPer1M: outVal,
            cachedInputPer1M: cachedInVal,
            cacheWritePer1M: cacheWrVal,
            batchDiscount: batchVal,
            latencyMs: null,
            notes: 'Updated via PromptBill Admin',
            currency: 'USD',
            pricingUnit: 'per 1M tokens',
            sourceUrl: m.pricingProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            evidenceStatus: status,
          });
        }

        const hasBlog =
          liveEditForm.blogTitle.trim() ||
          liveEditForm.blogSummary.trim() ||
          liveEditForm.blogContent.trim();
        const merged = {
          ...m,
          name: liveEditForm.name.trim() || m.name,
          slug: cleanSlug,
          id: cleanSlug,
          provider: liveEditForm.provider.trim() || m.provider,
          modality: liveEditForm.modality,
          pricingUnit: liveEditForm.pricingUnit,
          releaseDate: liveEditForm.releaseDate.trim() || null,
          lastVerified: liveEditForm.lastVerified.trim() || null,
          evidence: status,
          score: scoreVal,
          qualityScore: scoreVal,
          tokPerSec: speedVal,
          tokensPerSecond: speedVal,
          speedTokensPerSec: speedVal,
          throughputTokPerSec: speedVal,
          inputPer1M: inVal,
          inputPricePer1M: inVal,
          outputPer1M: outVal,
          outputPricePer1M: outVal,
          cachedInputPer1M: cachedInVal,
          cachedInputPricePer1M: cachedInVal,
          cacheWritePer1M: cacheWrVal,
          batchInputPricePer1M: batchInVal,
          batchOutputPricePer1M: batchOutVal,
          batchDiscount: batchVal,
          maxOutputTokens: parseOptionalNum(liveEditForm.maxOutputTokens),
          rpmLimit: liveEditForm.rpmLimit.trim() || null,
          tpmLimit: liveEditForm.tpmLimit.trim() || null,
          contextWindow: liveEditForm.contextWindow.trim() || null,
          license: liveEditForm.license.trim() || null,
          bestFor: liveEditForm.bestFor.trim() || null,
          notes: liveEditForm.notes.trim() || null,
          lifecycleStatus: liveEditForm.lifecycleStatus || 'Active',
          status: liveEditForm.lifecycleStatus || 'Active',
          successorSlug: liveEditForm.successorSlug.trim() || null,
          archived: liveEditForm.archived,
          ag: parseOptionalNum(liveEditForm.ag),
          co: parseOptionalNum(liveEditForm.co),
          re: parseOptionalNum(liveEditForm.re),
          mm: parseOptionalNum(liveEditForm.mm),
          kn: parseOptionalNum(liveEditForm.kn),
          ml: parseOptionalNum(liveEditForm.ml),
          if: parseOptionalNum(liveEditForm.ifScore),
          ma: parseOptionalNum(liveEditForm.ma),
          capabilities: {
            reasoning: liveEditForm.capReasoning,
            toolCall: liveEditForm.capToolCall,
            structuredOutput: liveEditForm.capStructuredOutput,
            vision: liveEditForm.capVision,
            openWeight: liveEditForm.capOpenWeight,
          },
          blogPost: hasBlog
            ? {
                title: liveEditForm.blogTitle.trim(),
                summary: liveEditForm.blogSummary.trim(),
                content: liveEditForm.blogContent,
                published: liveEditForm.blogPublished,
              }
            : null,
          pricingProvenance: {
            ...(m.pricingProvenance || {}),
            status: inVal !== null && outVal !== null ? status : 'Unavailable',
            lastVerified: nowIso,
          },
          benchmarkProvenance: {
            ...(m.benchmarkProvenance || {}),
            status: scoreVal !== null ? status : 'Unavailable',
            lastVerified: scoreVal !== null ? nowIso : null,
          },
          speedProvenance: {
            ...(m.speedProvenance || {}),
            status: speedVal !== null ? status : 'Unavailable',
            lastVerified: speedVal !== null ? nowIso : null,
          },
          hostingEndpoints: normalizedEndpoints,
        };
        return normalizeFullModelSchema(merged, m.rank);
      })
    );

    setEditingLiveSlug(null);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Updated live model: ${slug}`, ...prev]);
  }

  function handleAddManualModel(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = manualForm.name.trim();
    if (!cleanName) return;
    const resolvedSlug = slugify(manualForm.slug.trim() || cleanName);
    if (!resolvedSlug) return;

    // Duplicate guard: exact/probable matches need explicit confirmation.
    const manualMatches = findDuplicatesForCandidate(
      {
        id: resolvedSlug,
        slug: resolvedSlug,
        name: cleanName,
        provider: manualForm.provider.trim() || 'Unknown',
        inputPer1M: parseOptionalNum(manualForm.inputPer1M),
        outputPer1M: parseOptionalNum(manualForm.outputPer1M),
        contextWindow: manualForm.contextWindow.trim() || null,
      },
      dedupeIndex,
    );
    if (hasBlockingDuplicate(manualMatches)) {
      const top = manualMatches[0];
      const ok = window.confirm(
        `This looks like a ${top.tier.replace('_', ' ')} of "${top.name}" (${top.slug}).\n\nAdd anyway?`,
      );
      if (!ok) return;
    }

    const nowIso = new Date().toISOString();
    const status = manualForm.verified ? 'Verified' : 'Estimated';
    const inVal = parseOptionalNum(manualForm.inputPer1M);
    const outVal = parseOptionalNum(manualForm.outputPer1M);
    const cachedInVal = parseOptionalNum(manualForm.cachedInputPer1M);
    const cacheWrVal = parseOptionalNum(manualForm.cacheWritePer1M);
    const batchVal = parseOptionalDiscount(manualForm.batchDiscount);
    const scoreVal = parseOptionalNum(manualForm.score);
    const speedVal = parseOptionalNum(manualForm.tokPerSec);
    const maxOutVal = parseOptionalNum(manualForm.maxOutputTokens);
    const manualIdentity = {
      id: resolvedSlug,
      slug: resolvedSlug,
      name: cleanName,
      provider: manualForm.provider.trim() || 'Unknown',
      inputPer1M: inVal,
      cachedInputPer1M: cachedInVal,
      cacheWritePer1M: cacheWrVal,
      outputPer1M: outVal,
      batchDiscount: batchVal,
      tokPerSec: speedVal,
    };
    const creatorLab = resolveCreatorLab(manualIdentity);
    const gatewayEndpoint = extractGatewayEndpoint(manualIdentity);
    const providerClean =
      creatorLab?.provider ||
      (gatewayEndpoint ? 'Independent / Stealth' : manualIdentity.provider);

    const customEndpoints: HostingEndpoint[] = [];
    for (const row of manualForm.hostingEndpoints) {
      const ep = normalizeEndpointForSave(row, nowIso, status);
      if (ep) customEndpoints.push(ep);
    }

    const hasOfficialEp = customEndpoints.some((ep) => ep.providerType === 'Official API');
    const finalEndpoints: HostingEndpoint[] = [...customEndpoints];
    if (gatewayEndpoint) {
      const gatewayHostKey = gatewayEndpoint.host.toLowerCase().replace(/[^a-z0-9]/g, '');
      const existingGatewayIndex = finalEndpoints.findIndex(
        (endpoint) =>
          endpoint.host.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === gatewayHostKey
      );
      if (existingGatewayIndex >= 0) {
        finalEndpoints[existingGatewayIndex] = {
          ...finalEndpoints[existingGatewayIndex],
          providerType: 'Router',
          modelId: gatewayEndpoint.modelId,
        };
      } else {
        finalEndpoints.push({
          ...gatewayEndpoint,
          latencyMs: null,
          notes: `Gateway listing for ${gatewayEndpoint.modelId || resolvedSlug}`,
          currency: 'USD',
          pricingUnit: 'per 1M tokens',
          sourceUrl: null,
          lastVerified: nowIso,
          evidenceStatus: status,
        });
      }
    }
    if (!hasOfficialEp && !gatewayEndpoint && inVal !== null && outVal !== null) {
      finalEndpoints.unshift(
        {
          host: `${providerClean} Official API`,
          providerType: 'Official API',
          inputPer1M: inVal,
          cachedInputPer1M: cachedInVal,
          cacheWritePer1M: cacheWrVal,
          outputPer1M: outVal,
          batchDiscount: batchVal,
          latencyMs: null,
          notes: 'Added via PromptBill Admin',
          currency: 'USD',
          pricingUnit: 'per 1M tokens',
          sourceUrl: null,
          lastVerified: nowIso,
          evidenceStatus: status,
        }
      );
    }

    const newRecord = normalizeFullModelSchema(
      {
        id: resolvedSlug,
        slug: resolvedSlug,
        rank: models.length + 1,
        name: cleanName,
        provider: providerClean,
        providerSlug: creatorLab?.providersSlug || slugify(providerClean),
        license: manualForm.license.trim() || null,
        evidence: status,
        lifecycleStatus: 'Active',
        archived: false,
        score: scoreVal,
        qualityScore: scoreVal,
        inputPer1M: inVal,
        cachedInputPer1M: cachedInVal,
        cacheWritePer1M: cacheWrVal,
        outputPer1M: outVal,
        contextWindow: manualForm.contextWindow.trim() || null,
        maxOutputTokens: maxOutVal,
        tokPerSec: speedVal,
        tokensPerSecond: speedVal,
        speedTokensPerSec: speedVal,
        rpmLimit: manualForm.rpmLimit.trim() || null,
        batchDiscount: batchVal,
        bestFor: manualForm.bestFor.trim() || null,
        notes: manualForm.notes.trim() || 'Added manually via PromptBill Admin.',
        modality: manualForm.modality,
        pricingUnit: manualForm.pricingUnit,
        releaseDate: manualForm.releaseDate.trim() || null,
        ag: parseOptionalNum(manualForm.ag),
        co: parseOptionalNum(manualForm.co),
        re: parseOptionalNum(manualForm.re),
        mm: parseOptionalNum(manualForm.mm),
        kn: parseOptionalNum(manualForm.kn),
        ml: parseOptionalNum(manualForm.ml),
        if: parseOptionalNum(manualForm.ifScore),
        ma: parseOptionalNum(manualForm.ma),
        batchInputPricePer1M: parseOptionalNum(manualForm.batchInputPricePer1M),
        batchOutputPricePer1M: parseOptionalNum(manualForm.batchOutputPricePer1M),
        tpmLimit: manualForm.tpmLimit.trim() || null,
        capabilities: {
          reasoning: manualForm.capReasoning,
          toolCall: manualForm.capToolCall,
          structuredOutput: manualForm.capStructuredOutput,
          vision: manualForm.capVision,
          openWeight: manualForm.capOpenWeight,
        },
        blogPost:
          manualForm.blogTitle.trim() || manualForm.blogSummary.trim() || manualForm.blogContent.trim()
            ? {
                title: manualForm.blogTitle.trim(),
                summary: manualForm.blogSummary.trim(),
                content: manualForm.blogContent,
                published: manualForm.blogPublished,
              }
            : null,
        hostingEndpoints: finalEndpoints,
      },
      models.length + 1
    );

    setModels((prev) => {
      const newIdentity = normalizeModelIdentity(newRecord);
      const idx = prev.findIndex(
        (m) =>
          m.slug === resolvedSlug ||
          m.id === resolvedSlug ||
          (newIdentity && normalizeModelIdentity(m) === newIdentity)
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = newRecord;
        return copy;
      }
      return [...prev, newRecord];
    });

    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Added manual model: ${cleanName} (${resolvedSlug})`, ...prev]);
    setManualForm({
      name: '',
      slug: '',
      provider: providerClean,
      modality: 'text',
      pricingUnit: 'per_1m_tokens',
      releaseDate: '',
      license: 'Proprietary',
      contextWindow: '128K',
      maxOutputTokens: '16384',
      inputPer1M: '',
      outputPer1M: '',
      cachedInputPer1M: '',
      cacheWritePer1M: '',
      batchInputPricePer1M: '',
      batchOutputPricePer1M: '',
      batchDiscount: '',
      score: '',
      tokPerSec: '',
      ag: '',
      co: '',
      re: '',
      mm: '',
      kn: '',
      ml: '',
      ifScore: '',
      ma: '',
      capReasoning: false,
      capToolCall: false,
      capStructuredOutput: false,
      capVision: false,
      capOpenWeight: false,
      rpmLimit: '',
      tpmLimit: '',
      bestFor: '',
      notes: '',
      blogTitle: '',
      blogSummary: '',
      blogContent: '',
      blogPublished: false,
      verified: true,
      hostingEndpoints: [],
    });
    setActiveTab('catalog');
  }

  async function handleLock() {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // Session cookie clears on reload if this request fails.
    }
    window.location.reload();
  }

  function openCatalogForItem(modelSlug: string) {
    const key = slugify(modelSlug);
    setSearchQuery('');
    setProviderFilter('ALL');
    setActiveTab('catalog');
    const target = models.find((m) => slugify(String(m.slug || m.id || '')) === key);
    if (target) {
      startEditingLiveModel(target);
    } else {
      setEditingLiveSlug(key);
    }
    setStatusLog((prev) => [`Opened catalog record for ${key}. Save edits, then publish.`, ...prev]);
  }

  async function publishToGitHub() {
    // Pre-publish diff preview against the pristine server payload.
    const baseBySlug = new Map<string, Record<string, unknown>>();
    for (const m of initialModels as Record<string, unknown>[]) {
      if (m && typeof m.slug === 'string') baseBySlug.set(m.slug, m);
    }
    const workingSlugs = new Set<string>();
    let added = 0;
    let priceChanged = 0;
    let otherChanged = 0;
    let nameChanged = 0;
    for (const m of models as Record<string, unknown>[]) {
      const slug = typeof m.slug === 'string' ? m.slug : '';
      if (!slug) continue;
      workingSlugs.add(slug);
      const base = baseBySlug.get(slug);
      if (!base) {
        added += 1;
      } else if (base.inputPer1M !== m.inputPer1M || base.outputPer1M !== m.outputPer1M) {
        priceChanged += 1;
      } else if (base.name !== m.name) {
        nameChanged += 1;
      } else if (JSON.stringify(base) !== JSON.stringify(m)) {
        otherChanged += 1;
      }
    }
    let removed = 0;
    for (const slug of baseBySlug.keys()) if (!workingSlugs.has(slug)) removed += 1;
    const blockingPending = pendingItems.filter((item) => isPendingBlocked(item)).length;
    const diffText =
      `Publish preview\n` +
      `• Models: ${models.length} (added ${added}, price-changed ${priceChanged}, name-changed ${nameChanged}, other-changed ${otherChanged}${removed ? `, removed ${removed}` : ''})\n` +
      `• Pending queue items: ${pendingItems.length}` +
      (blockingPending > 0 ? ` — ${blockingPending} blocked duplicate(s) still pending` : '') +
      `\n• Site updates: ${siteUpdates.filter((u) => u.active).length} active`;
    if (!window.confirm(`${diffText}\n\nPublish to GitHub now? Render will rebuild automatically.`)) {
      return;
    }

    setPublishing(true);
    setPublishBanner(null);

    const modelsRecords = models.map((m, idx) =>
      toAdminParityRecord(normalizeFullModelSchema(m, m.rank ?? idx + 1))
    );
    const pendingRecords = pendingItems.map((item) => {
      const editedName = getItemEdits(item).displayName.trim();
      const nextItem = editedName ? { ...item, modelName: editedName } : item;
      return {
        ...nextItem,
        draftModel: item.draftModel
          ? toAdminParityRecord(
              editedName ? { ...item.draftModel, name: editedName } : item.draftModel,
            )
          : item.draftModel,
      };
    });

    try {
      const res = await fetch('/api/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelsRecords, pendingRecords, siteUpdatesRecords: siteUpdates }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setHasUnpublishedChanges(false);
        setDismissedCount(0);
        setDedupeOverrides({});
        setHistorySnapshot(null);
        try {
          window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        setPublishBanner({ type: 'success', text: data.message });
      } else {
        const guardMsg = Array.isArray(data.violations)
          ? `\n${(data.violations as string[]).slice(0, 8).join('\n')}`
          : '';
        setPublishBanner({
          type: data.needsSetup ? 'warn' : 'error',
          text: `${data.error || 'Could not publish automatically.'}${guardMsg}`,
        });
      }
    } catch {
      setPublishBanner({
        type: 'error',
        text: 'Network error while publishing. Chunk downloads below still have the latest data.',
      });
    } finally {
      setPublishing(false);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- retained download helper; superseded by AdminChunkTransfer
  function downloadJsonFile(filename: string, content: string) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredPending = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pendingItems.filter((item) => {
      if (
        activeTab !== 'all' &&
        activeTab !== 'catalog' &&
        activeTab !== 'duplicates' &&
        activeTab !== 'bulk_import' &&
        activeTab !== 'manual_add' &&
        activeTab !== 'site_updates' &&
        item.type !== activeTab
      ) {
        return false;
      }
      if (providerFilter !== 'ALL' && item.provider !== providerFilter) return false;
      if (q) {
        const hay = `${item.modelName} ${item.modelSlug} ${item.provider} ${item.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pendingItems, activeTab, providerFilter, searchQuery]);

  const visibleDuplicateCount = useMemo(
    () => filteredPending.filter((item) => isPendingBlocked(item)).length,
    [filteredPending, isPendingBlocked]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (!showArchived && m.archived) return false;
      if (providerFilter !== 'ALL' && m.provider !== providerFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.slug} ${m.provider} ${m.bestFor || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [models, showArchived, providerFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      all: pendingItems.length,
      new_model: pendingItems.filter((i) => i.type === 'new_model').length,
      price_update: pendingItems.filter((i) => i.type === 'price_update').length,
      benchmark_update: pendingItems.filter((i) => i.type === 'benchmark_update').length,
      duplicates: pendingItems.filter((i) => isPendingBlocked(i)).length,
      possibleVariants: pendingItems.filter(
        (i) =>
          pendingDupTierByQueueId.get(i.queueId) === 'possible_variant' ||
          pendingDupTierByQueueId.get(i.queueId) === 'near_candidate',
      ).length,
      clusterCount: duplicateClusters.length,
    }),
    [pendingItems, isPendingBlocked, pendingDupTierByQueueId, duplicateClusters]
  );

  const actionableBulkCount = useMemo(
    () =>
      bulkPreview.filter(
        (p) =>
          (p.matchedSlug && (Object.keys(p.fields).length > 0 || p.endpoints.length > 0)) ||
          (!p.matchedSlug && p.rawModelObj !== null)
      ).length,
    [bulkPreview]
  );

  return (
    <div className="space-y-6">
      <AdminChunkTransfer
        models={models}
        pendingItems={pendingItems as unknown as Record<string, unknown>[]}
        onMergeModels={(merged) => {
          setModels(merged);
          setHasUnpublishedChanges(true);
        }}
        onMergePending={(merged) => {
          setPendingItems(merged as unknown as PendingQueueItem[]);
          setHasUnpublishedChanges(true);
        }}
        onNotify={(type, text) => setPublishBanner({ type, text })}
        onActivity={(text) => setStatusLog((prev) => [text, ...prev])}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-600">
            Last GitHub Sync:{' '}
            {/* Deterministic UTC rendering (#418 fix): identical on server and
                during hydration regardless of viewer timezone/locale. */}
            <span suppressHydrationWarning>
              {initialPending.updatedAt
                ? (() => {
                    const d = new Date(initialPending.updatedAt);
                    const pad = (n: number) => String(n).padStart(2, '0');
                    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
                  })()
                : 'Not run yet'}
            </span>{' '}
            · Live Models: {models.length}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
            <span>{pendingItems.length} item(s) waiting for your approval</span>
            {counts.duplicates > 0 ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                {counts.duplicates} duplicate(s) flagged
              </span>
            ) : null}
            {dismissedCount > 0 ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                {dismissedCount} dismissed in session
              </span>
            ) : null}
            {hasUnpublishedChanges ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                Unsaved changes ready to publish
              </span>
            ) : null}
            {mounted && draftLooksStale ? (
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900 hover:bg-rose-200"
                title="A saved browser draft predates the latest server sync. Discard it and reload fresh server data?"
              >
                Stale draft — server updated since your last save. Discard &amp; reload
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={publishToGitHub}
            disabled={publishing}
            className="min-h-[42px] rounded-lg bg-emerald-800 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {publishing ? 'Publishing to GitHub...' : 'Publish Approved Changes to Website'}
          </button>
          <button
            type="button"
            onClick={() => {
              void handleLock();
            }}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Lock
          </button>
        </div>
      </div>

      {publishBanner ? (
        <div
          className={`rounded-xl border p-4 text-xs sm:text-sm ${
            publishBanner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : publishBanner.type === 'warn'
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-rose-300 bg-rose-50 text-rose-950'
          }`}
        >
          {publishBanner.text}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: 'all', label: `All Pending (${counts.all})` },
            { id: 'new_model', label: `New Models (${counts.new_model})` },
            { id: 'price_update', label: `Price Updates (${counts.price_update})` },
            { id: 'benchmark_update', label: `Benchmarks (${counts.benchmark_update})` },
            { id: 'catalog', label: `Edit Live Catalog (${models.length})` },
            { id: 'duplicates', label: `Duplicates & Aliases (${counts.clusterCount} clusters · ${counts.duplicates + counts.possibleVariants} pending)` },
            { id: 'bulk_import', label: 'Bulk Import (CSV / Table / JSON)' },
            { id: 'manual_add', label: '+ Add Model Manually' },
            { id: 'site_updates', label: `Site Updates (${siteUpdates.filter((u) => u.active).length} active)` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[38px] rounded-lg px-3.5 py-2 font-semibold ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab !== 'catalog' &&
        activeTab !== 'duplicates' &&
        activeTab !== 'bulk_import' &&
        activeTab !== 'manual_add' &&
        activeTab !== 'site_updates' &&
        filteredPending.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {visibleDuplicateCount > 0 ? (
              <button
                type="button"
                onClick={dismissVisibleDuplicates}
                className="min-h-[38px] rounded-lg border border-amber-400 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                Dismiss Duplicates ({visibleDuplicateCount})
              </button>
            ) : null}
            <button
              type="button"
              onClick={approveAllVisible}
              className="min-h-[38px] rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              Approve Unique Visible ({filteredPending.length - visibleDuplicateCount})
            </button>
            <button
              type="button"
              onClick={dismissAllVisible}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Dismiss Visible ({filteredPending.length})
            </button>
          </div>
        ) : null}
      </div>

      {activeTab !== 'manual_add' &&
      activeTab !== 'bulk_import' &&
      activeTab !== 'site_updates' &&
      activeTab !== 'duplicates' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 text-xs">
          <input
            type="search"
            placeholder="Search by model name, slug, or provider..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-h-[38px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-slate-900"
          />
          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800"
          >
            <option value="ALL">All Providers ({allProviders.length})</option>
            {allProviders.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
          {activeTab === 'catalog' ? (
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 px-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Show Archived</span>
            </label>
          ) : null}
          {searchQuery || providerFilter !== 'ALL' ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setProviderFilter('ALL');
              }}
              className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'site_updates' ? (
        <AdminSiteUpdatesEditor
          updates={siteUpdates}
          onChange={(next) => {
            setSiteUpdates(next);
            setHasUnpublishedChanges(true);
          }}
          onNotify={(type, text) => setPublishBanner({ type, text })}
        />
      ) : activeTab === 'bulk_import' ? (

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Bulk Import Benchmarks, Capability Scores, Endpoints &amp; Metadata
              </h3>
              <p className="text-slate-600 mt-0.5 leading-relaxed">
                Upload a <strong>.csv</strong> / <strong>.tsv</strong> / <strong>.json</strong> file (including exported <code className="font-mono">models.json</code> or <code className="font-mono">pending-registry.json</code> arrays) or paste a Markdown/spreadsheet table. Existing models are updated and new JSON models are added directly to the catalog.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleCsvTemplate}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Download Sample CSV Template
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-100">
              <span>Upload CSV / TSV / JSON File</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt,.md,.json"
                onChange={handleBulkFileUpload}
                className="hidden"
              />
            </label>
            <input
              type="url"
              placeholder="Optional verification source URL (e.g. https://...)"
              value={bulkSourceUrl}
              onChange={(e) => setBulkSourceUrl(e.target.value)}
              className="min-h-[38px] flex-1 min-w-[240px] rounded-lg border border-slate-300 px-3 py-1.5"
            />
            <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkMarkVerified}
                onChange={(e) => setBulkMarkVerified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Mark Imported Data Verified</span>
            </label>
          </div>

          <textarea
            rows={7}
            placeholder={`Paste Markdown table, CSV, TSV, or models.json array here, e.g.:
| Model (slug) | AG (Agentic) | CO (Coding) | RE (Reasoning) | MM (Multimodal) | KN (Knowledge) | ML (Multilingual) |
| GPT-6.2 Astra (gpt-6-2-astra) | 96 | 95 | 96 | 93 | 94 | 93 |`}
            value={bulkRawInput}
            onChange={(e) => {
              setBulkRawInput(e.target.value);
              parseBulkText(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900"
          />

          {bulkParseError ? (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-rose-900">
              {bulkParseError}
            </div>
          ) : null}

          {bulkPreview.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-900">
                  Preview: {actionableBulkCount} of {bulkPreview.length} row(s) ready to import (updates + new JSON models)
                </div>
                <button
                  type="button"
                  disabled={actionableBulkCount === 0}
                  onClick={applyBulkPatches}
                  className="min-h-[40px] rounded-lg bg-emerald-800 px-4 py-2 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  Apply {actionableBulkCount} Model Import(s)
                </button>
              </div>

              <div className="overflow-x-auto table-scroll-x rounded-lg border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 font-semibold text-slate-800">
                      <th className="py-2 px-3">Row Input</th>
                      <th className="py-2 px-3">Action / Target</th>
                      <th className="py-2 px-3">Fields &amp; Endpoints</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bulkPreview.map((p, idx) => {
                      const summaryParts = [
                        ...Object.entries(p.fields).map(([k, v]) => `${k}: ${v}`),
                        ...(p.endpoints.length > 0
                          ? [`endpoints (${p.endpoints.length}): ${p.endpoints.map((e) => e.host).join(', ')}`]
                          : []),
                      ];
                      const isNewJson = !p.matchedSlug && p.rawModelObj !== null;
                      return (
                        <tr
                          key={idx}
                          className={p.matchedSlug || isNewJson ? 'bg-white' : 'bg-amber-50/70'}
                        >
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {p.keyRaw} <span className="font-mono text-slate-500">({p.slugGuess})</span>
                          </td>
                          <td className="py-2 px-3">
                            {p.matchedSlug ? (
                              <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                                ✓ Update {p.matchedName} ({p.matchedSlug})
                              </span>
                            ) : isNewJson ? (
                              <span className="rounded bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-900">
                                + Add New Model ({p.slugGuess})
                              </span>
                            ) : (
                              <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                                Not found in live catalog (use JSON or Add Manually)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">
                            {summaryParts.join(' · ') || 'No recognized columns'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : activeTab === 'duplicates' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
            <p className="font-bold text-slate-900 text-sm">Duplicates &amp; Aliases audit</p>
            <p className="mt-1 leading-relaxed">
              Suspected duplicate clusters inside the live catalog (Stage-1 deterministic scan).
              Archiving stages the losers with <code className="font-mono">archived=true</code> and{' '}
              <code className="font-mono">successorSlug</code> pointing at the recommended keeper —
              nothing goes live until you publish. Pending-queue duplicates are flagged on their
              cards in the pending tabs.
            </p>
          </div>
          {duplicateClusters.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No duplicate clusters found in the live catalog.
            </div>
          ) : (
            duplicateClusters.map((cluster) => (
              <div key={cluster.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        cluster.tier === 'exact_duplicate'
                          ? 'bg-rose-100 text-rose-900'
                          : cluster.tier === 'probable_duplicate'
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {cluster.tier.replace('_', ' ')}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {cluster.records.length} record(s)
                    </span>
                    {cluster.recommendedKeeperSlug ? (
                      <span className="text-xs text-slate-600">
                        Keeper: <span className="font-mono font-semibold">{cluster.recommendedKeeperSlug}</span>
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!cluster.recommendedKeeperSlug}
                      onClick={() =>
                        archiveClusterDuplicates(
                          cluster.records.map((r) => r.slug),
                          cluster.recommendedKeeperSlug,
                        )
                      }
                      className="min-h-[34px] rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                    >
                      Archive duplicates → keeper
                    </button>
                    {cluster.recommendedKeeperSlug ? (
                      <button
                        type="button"
                        onClick={() => openCatalogForItem(cluster.recommendedKeeperSlug as string)}
                        className="min-h-[34px] rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Open keeper
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-slate-600">{cluster.rationale}</p>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 font-semibold text-slate-700">
                        <th className="px-3 py-2">Slug</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Provider</th>
                        <th className="px-3 py-2">In / 1M</th>
                        <th className="px-3 py-2">Out / 1M</th>
                        <th className="px-3 py-2">Context</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {cluster.records.map((record) => {
                        const isKeeper = record.slug === cluster.recommendedKeeperSlug;
                        const live = models.find((m) => m.slug === record.slug);
                        const isArchivedNow = Boolean(live && live.archived);
                        return (
                          <tr key={record.slug} className={isKeeper ? 'bg-emerald-50/60' : ''}>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-900">{record.slug}</td>
                            <td className="px-3 py-2 text-slate-800">{record.name}</td>
                            <td className="px-3 py-2 text-slate-600">{record.provider}</td>
                            <td className="px-3 py-2 font-mono">{record.fingerprint.inputPer1M ?? '—'}</td>
                            <td className="px-3 py-2 font-mono">{record.fingerprint.outputPer1M ?? '—'}</td>
                            <td className="px-3 py-2 font-mono">{record.fingerprint.contextWindow ?? '—'}</td>
                            <td className="px-3 py-2">
                              {isKeeper ? (
                                <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">Keeper</span>
                              ) : isArchivedNow ? (
                                <span className="rounded bg-slate-200 px-2 py-0.5 font-semibold text-slate-700">Archived (staged)</span>
                              ) : (
                                <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">Duplicate?</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {cluster.edges.length > 0 ? (
                  <p className="text-[11px] text-slate-500">
                    {cluster.edges
                      .slice(0, 4)
                      .map((e) => `${e.a} ↔ ${e.b}: ${e.reasons.join('; ')}`)
                      .join('  ·  ')}
                  </p>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'manual_add' ? (
        <form
          onSubmit={handleAddManualModel}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">Add Model Manually to Catalog</h3>
            <p className="text-slate-600 mt-0.5">
              Use this for flagship models before they appear on OpenRouter. After adding, click{' '}
              <strong>Publish Approved Changes to Website</strong> at the top.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Model Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Claude Sonnet 4.6"
                value={manualForm.name}
                onChange={(e) =>
                  setManualForm({
                    ...manualForm,
                    name: e.target.value,
                    slug: slugify(e.target.value),
                  })
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">URL Slug *</span>
              <input
                type="text"
                required
                placeholder="claude-sonnet-4-6"
                value={manualForm.slug}
                onChange={(e) => setManualForm({ ...manualForm, slug: slugify(e.target.value) })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Provider *</span>
              <input
                type="text"
                required
                placeholder="Anthropic"
                value={manualForm.provider}
                onChange={(e) => setManualForm({ ...manualForm, provider: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Official In / 1M ($)</span>
              <input
                type="number"
                step="any"
                placeholder="3.00"
                value={manualForm.inputPer1M}
                onChange={(e) => setManualForm({ ...manualForm, inputPer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Official Out / 1M ($)</span>
              <input
                type="number"
                step="any"
                placeholder="15.00"
                value={manualForm.outputPer1M}
                onChange={(e) => setManualForm({ ...manualForm, outputPer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Cached Read / 1M ($)</span>
              <input
                type="number"
                step="any"
                placeholder="0.30"
                value={manualForm.cachedInputPer1M}
                onChange={(e) => setManualForm({ ...manualForm, cachedInputPer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Cache Write / 1M ($)</span>
              <input
                type="number"
                step="any"
                placeholder="3.75"
                value={manualForm.cacheWritePer1M}
                onChange={(e) => setManualForm({ ...manualForm, cacheWritePer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Batch Discount (%)</span>
              <input
                type="number"
                step="1"
                placeholder="50"
                value={manualForm.batchDiscount}
                onChange={(e) => setManualForm({ ...manualForm, batchDiscount: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Benchmark Score</span>
              <input
                type="number"
                step="0.1"
                placeholder="89.5"
                value={manualForm.score}
                onChange={(e) => setManualForm({ ...manualForm, score: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Speed (tok/s)</span>
              <input
                type="number"
                step="1"
                placeholder="120"
                value={manualForm.tokPerSec}
                onChange={(e) => setManualForm({ ...manualForm, tokPerSec: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Context Window</span>
              <input
                type="text"
                placeholder="200K"
                value={manualForm.contextWindow}
                onChange={(e) => setManualForm({ ...manualForm, contextWindow: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">License</span>
              <input
                type="text"
                placeholder="Proprietary or Open-Weight"
                value={manualForm.license}
                onChange={(e) => setManualForm({ ...manualForm, license: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">RPM Limit</span>
              <input
                type="text"
                placeholder="4,000 RPM"
                value={manualForm.rpmLimit}
                onChange={(e) => setManualForm({ ...manualForm, rpmLimit: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Best For / Workload Tags</span>
              <input
                type="text"
                placeholder="Coding, agentic workflows, long-context synthesis"
                value={manualForm.bestFor}
                onChange={(e) => setManualForm({ ...manualForm, bestFor: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Notes</span>
              <input
                type="text"
                placeholder="Official pricing verified from provider docs"
                value={manualForm.notes}
                onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Modality</span><select value={manualForm.modality} onChange={(e) => setManualForm({ ...manualForm, modality: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"><option value="text">text</option><option value="image">image</option><option value="video">video</option><option value="audio">audio</option><option value="embedding">embedding</option></select></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Native Unit</span><select value={manualForm.pricingUnit} onChange={(e) => setManualForm({ ...manualForm, pricingUnit: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"><option value="per_1m_tokens">per_1m_tokens</option><option value="per_image">per_image</option><option value="per_second">per_second</option><option value="per_minute">per_minute</option><option value="per_1m_chars">per_1m_chars</option></select></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Release Date</span><input type="date" value={manualForm.releaseDate} onChange={(e) => setManualForm({ ...manualForm, releaseDate: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">TPM Limit</span><input type="text" placeholder="1,000,000 TPM" value={manualForm.tpmLimit} onChange={(e) => setManualForm({ ...manualForm, tpmLimit: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Batch Input $/1M</span><input type="number" step="any" placeholder="blank = derive" value={manualForm.batchInputPricePer1M} onChange={(e) => setManualForm({ ...manualForm, batchInputPricePer1M: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Batch Output $/1M</span><input type="number" step="any" placeholder="blank = derive" value={manualForm.batchOutputPricePer1M} onChange={(e) => setManualForm({ ...manualForm, batchOutputPricePer1M: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Cache Write $/1M</span><input type="number" step="any" value={manualForm.cacheWritePer1M} onChange={(e) => setManualForm({ ...manualForm, cacheWritePer1M: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">Capability Toggles</span><span className="flex flex-wrap gap-2 pt-1.5 text-[11px]">
              <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={manualForm.capReasoning} onChange={(e) => setManualForm({ ...manualForm, capReasoning: e.target.checked })} /> Reasoning</label>
              <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={manualForm.capToolCall} onChange={(e) => setManualForm({ ...manualForm, capToolCall: e.target.checked })} /> Tool Calling</label>
              <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={manualForm.capStructuredOutput} onChange={(e) => setManualForm({ ...manualForm, capStructuredOutput: e.target.checked })} /> Structured</label>
              <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={manualForm.capVision} onChange={(e) => setManualForm({ ...manualForm, capVision: e.target.checked })} /> Vision</label>
              <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={manualForm.capOpenWeight} onChange={(e) => setManualForm({ ...manualForm, capOpenWeight: e.target.checked })} /> Open-Weight</label>
            </span></label>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">AG</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.ag} onChange={(e) => setManualForm({ ...manualForm, ag: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">CO</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.co} onChange={(e) => setManualForm({ ...manualForm, co: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">RE</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.re} onChange={(e) => setManualForm({ ...manualForm, re: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">MM</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.mm} onChange={(e) => setManualForm({ ...manualForm, mm: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">KN</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.kn} onChange={(e) => setManualForm({ ...manualForm, kn: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">ML</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.ml} onChange={(e) => setManualForm({ ...manualForm, ml: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">IF</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.ifScore} onChange={(e) => setManualForm({ ...manualForm, ifScore: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
            <label className="space-y-1"><span className="font-semibold text-slate-700 block">MA</span><input type="number" step="0.1" placeholder="0-100" value={manualForm.ma} onChange={(e) => setManualForm({ ...manualForm, ma: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono" /></label>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900">Optional Blog Post / Editorial Deep-Dive</div>
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer"><input type="checkbox" checked={manualForm.blogPublished} onChange={(e) => setManualForm({ ...manualForm, blogPublished: e.target.checked })} /> Published</label>
            </div>
            <p className="text-[11px] text-slate-500">Shown on the model page only when Published is on and Markdown Content is non-empty.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1"><span className="font-semibold text-slate-700 block">Blog Title</span><input type="text" value={manualForm.blogTitle} onChange={(e) => setManualForm({ ...manualForm, blogTitle: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5" /></label>
              <label className="space-y-1"><span className="font-semibold text-slate-700 block">Blog Summary</span><input type="text" value={manualForm.blogSummary} onChange={(e) => setManualForm({ ...manualForm, blogSummary: e.target.value })} className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5" /></label>
            </div>
            <label className="space-y-1 block"><span className="font-semibold text-slate-700 block">Markdown Content</span><textarea rows={8} value={manualForm.blogContent} onChange={(e) => setManualForm({ ...manualForm, blogContent: e.target.value })} placeholder="Write the deep-dive here in Markdown…" className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          </div>

          <EndpointEditorList
            rows={manualForm.hostingEndpoints}
            onAdd={(presetType, presetHost) =>
              setManualForm((prev) => ({
                ...prev,
                hostingEndpoints: [
                  ...prev.hostingEndpoints,
                  emptyEndpointRow(presetType, presetHost, prev.verified),
                ],
              }))
            }
            onUpdate={(idx, patch) =>
              setManualForm((prev) => ({
                ...prev,
                hostingEndpoints: prev.hostingEndpoints.map((r, i) =>
                  i === idx ? { ...r, ...patch } : r
                ),
              }))
            }
            onRemove={(idx) =>
              setManualForm((prev) => ({
                ...prev,
                hostingEndpoints: prev.hostingEndpoints.filter((_, i) => i !== idx),
              }))
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={manualForm.verified}
                onChange={(e) => setManualForm({ ...manualForm, verified: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Mark as Verified</span>
            </label>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900"
            >
              Add to Working Catalog
            </button>
          </div>
        </form>
      ) : activeTab !== 'catalog' ? (
        filteredPending.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No pending items match the current tab/filters. GitHub Actions checks daily at 04:00 UTC (or you can run the workflow manually in GitHub Actions).
          </div>
        ) : (
          <div className="space-y-4">
            {filteredPending.map((item) => {
              const edits = getItemEdits(item);
              const cur = item.currentValues || {};
              const prop = item.proposedValues || {};
              const dupReason = duplicateReasonByQueueId.get(item.queueId) || null;
              const dupTier = pendingDupTierByQueueId.get(item.queueId) || null;
              const dupMatches = duplicateMatchesByQueueId.get(item.queueId) || [];
              const dupTop = dupMatches[0] || null;
              const isBlocked = isPendingBlocked(item);
              const aiVerdict = pendingAiVerdicts[item.queueId] as
                | {
                    configured?: boolean;
                    available?: boolean;
                    verdict?: string;
                    matchedSlug?: string | null;
                    confidence?: number;
                    reason?: string;
                    error?: string;
                    rateLimited?: boolean;
                    failureKind?: string;
                    providerModel?: string;
                    finishReason?: string | null;
                    providerErrorCode?: string | number | null;
                    attempts?: number;
                  }
                | undefined;
              return (
                <div
                  key={item.queueId}
                  className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
                    isBlocked
                      ? 'border-rose-300 bg-rose-50/30'
                      : dupReason
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            item.type === 'new_model'
                              ? 'bg-indigo-100 text-indigo-900'
                              : item.type === 'price_update'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {item.type.replace('_', ' ')}
                        </span>
                        {dupTier ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              dupTier === 'exact_duplicate'
                                ? 'bg-rose-200 text-rose-950'
                                : dupTier === 'probable_duplicate'
                                ? 'bg-amber-200 text-amber-950'
                                : dupTier === 'possible_variant'
                                ? 'bg-yellow-100 text-yellow-900'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                            title={dupTop ? dupTop.reasons.join('; ') : ''}
                          >
                            {dupTier === 'exact_duplicate'
                              ? 'Exact duplicate'
                              : dupTier === 'probable_duplicate'
                              ? 'Probable duplicate'
                              : dupTier === 'possible_variant'
                              ? 'Possible variant'
                              : 'Similar model'}
                            {dupTop ? `: ${dupTop.name} (${dupTop.slug})` : ''}
                          </span>
                        ) : null}
                        {dedupeOverrides[item.queueId] && dupTier ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                            Override on
                          </span>
                        ) : null}
                        <h3 className="text-base font-bold text-slate-900">
                          {edits.displayName.trim() || item.modelName}
                        </h3>
                        <span className="text-xs text-slate-500">({item.provider})</span>
                        {item.sourceUrl ? (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-emerald-800 underline"
                          >
                            Source ↗
                          </a>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {dupTop ? (
                          <button
                            type="button"
                            onClick={() => openCatalogForItem(dupTop.slug)}
                            className="text-xs font-semibold text-emerald-800 underline"
                          >
                            Compare with {dupTop.slug}
                          </button>
                        ) : null}
                        {dupTier && dupTop ? (
                          <button
                            type="button"
                            disabled={Boolean(aiCheckLoading[item.queueId])}
                            onClick={() => void runAiDuplicateCheck(item)}
                            className="min-h-[30px] rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-60"
                          >
                            {aiCheckLoading[item.queueId] ? 'AI checking…' : 'AI duplicate check'}
                          </button>
                        ) : null}
                        {dupTier ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDedupeOverrides((prev) => ({
                                ...prev,
                                [item.queueId]: !prev[item.queueId],
                              }))
                            }
                            className="min-h-[30px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {dedupeOverrides[item.queueId] ? 'Override: ON' : 'Override duplicate block'}
                          </button>
                        ) : null}
                      </div>
                      {dupTop ? (
                        <p className="text-[11px] text-slate-500">
                          Closest match: <span className="font-semibold">{dupTop.name}</span> ({dupTop.slug}) —{' '}
                          {dupTop.reasons.join('; ')}
                        </p>
                      ) : null}
                      {aiVerdict ? (
                        <p
                          className={`rounded-lg border px-3 py-2 text-[11px] ${
                            aiVerdict.available && aiVerdict.verdict
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-950'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {aiVerdict.configured === false
                            ? 'AI disambiguation is not configured (OPENROUTER_API_KEY missing on server).'
                            : aiVerdict.rateLimited
                            ? 'AI check rate-limited — relying on the deterministic Stage-1 result above.'
                            : aiVerdict.available && aiVerdict.verdict
                            ? `AI verdict: ${aiVerdict.verdict.replace(/_/g, ' ')}` +
                              (aiVerdict.matchedSlug ? ` → ${aiVerdict.matchedSlug}` : '') +
                              (typeof aiVerdict.confidence === 'number'
                                ? ` (${Math.round(aiVerdict.confidence * 100)}%)`
                                : '') +
                              (aiVerdict.reason ? ` — ${aiVerdict.reason}` : '') +
                              (typeof aiVerdict.providerModel === 'string' && aiVerdict.providerModel
                                ? ` [${aiVerdict.providerModel}]`
                                : '')
                            : `AI check unavailable${aiVerdict.error ? `: ${aiVerdict.error}` : ''}` +
                              (typeof aiVerdict.failureKind === 'string' && aiVerdict.failureKind
                                ? ` (failureKind: ${aiVerdict.failureKind})`
                                : '') +
                              (typeof aiVerdict.providerModel === 'string' && aiVerdict.providerModel
                                ? ` [providerModel: ${aiVerdict.providerModel}]`
                                : '') +
                              (aiVerdict.providerErrorCode !== undefined &&
                              aiVerdict.providerErrorCode !== null &&
                              aiVerdict.providerErrorCode !== ''
                                ? ` [providerErrorCode: ${String(aiVerdict.providerErrorCode)}]`
                                : '') +
                              (typeof aiVerdict.finishReason === 'string' && aiVerdict.finishReason
                                ? ` [finishReason: ${aiVerdict.finishReason}]`
                                : '') +
                              (typeof aiVerdict.attempts === 'number'
                                ? ` [attempts: ${aiVerdict.attempts}]`
                                : '')}
                        </p>
                      ) : null}
                      <p className="text-xs text-slate-700">{item.summary}</p>
                      {Object.keys(cur).length > 0 || Object.keys(prop).length > 0 ? (
                        <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono text-slate-600">
                          {item.type === 'price_update' ? (
                            <>
                              <span>
                                Current Router: ${String(cur.routerInputPer1M ?? 'N/A')} / $
                                {String(cur.routerOutputPer1M ?? 'N/A')}
                              </span>
                              <span className="text-amber-900 font-semibold">
                                Proposed Router: ${String(prop.routerInputPer1M ?? 'N/A')} / $
                                {String(prop.routerOutputPer1M ?? 'N/A')}
                              </span>
                            </>
                          ) : null}
                          {item.type === 'benchmark_update' ? (
                            <>
                              <span>
                                Current: Score {String(cur.score ?? 'N/A')}, Speed{' '}
                                {String(cur.tokPerSec ?? 'N/A')} tok/s
                              </span>
                              <span className="text-emerald-900 font-semibold">
                                Proposed: Score {String(prop.score ?? 'N/A')}, Speed{' '}
                                {String(prop.tokPerSec ?? 'N/A')} tok/s
                              </span>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => approveItem(item)}
                        className="min-h-[38px] rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-900"
                      >
                        {isBlocked ? 'Approve anyway?' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectItem(item)}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => openCatalogForItem(item.modelSlug)}
                        className="min-h-[38px] rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Edit Catalog Record
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs">
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-slate-600 font-medium block">Display Name</span>
                      <input
                        type="text"
                        aria-label="Display name"
                        placeholder="Official model display name"
                        value={edits.displayName}
                        onChange={(e) =>
                          updateItemEdit(item.queueId, { displayName: e.target.value }, item)
                        }
                        className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1"
                      />
                    </label>
                    <div className="flex flex-wrap items-end gap-1.5 pb-0.5">
                      <button
                        type="button"
                        disabled={Boolean(nameCleanLoading[item.queueId])}
                        onClick={() => void runAiNameCleanup(item)}
                        className="min-h-[30px] rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-60"
                      >
                        {nameCleanLoading[item.queueId] ? 'Cleaning…' : 'Clean Name with AI'}
                      </button>
                      {(() => {
                        const deterministicSuggestion = cleanOfficialModelName(
                          String(item.rawName || item.draftModel?.rawName || item.modelName || ''),
                        );
                        const currentName = edits.displayName.trim();
                        return deterministicSuggestion &&
                          deterministicSuggestion !== currentName ? (
                          <button
                            type="button"
                            onClick={() =>
                              updateItemEdit(
                                item.queueId,
                                { displayName: deterministicSuggestion },
                                item,
                              )
                            }
                            className="min-h-[30px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            title={`Deterministic cleanup of the raw upstream title`}
                          >
                            Use: {deterministicSuggestion}
                          </button>
                        ) : null;
                      })()}
                    </div>
                    {item.type === 'new_model' ? (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Official In / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.officialInput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { officialInput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Official Out / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.officialOutput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { officialOutput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                      </>
                    ) : null}

                    {item.type !== 'benchmark_update' ? (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Router In / 1M</span>
                          <input
                            type="number"
                            step="any"
                            value={edits.routerInput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { routerInput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Router Out / 1M</span>
                          <input
                            type="number"
                            step="any"
                            value={edits.routerOutput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { routerOutput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Cached Read / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.cachedInput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { cachedInput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Cache Write / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.cacheWrite}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { cacheWrite: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Batch Discount (%)</span>
                          <input
                            type="number"
                            step="1"
                            placeholder="e.g. 50"
                            value={edits.batchDiscount}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { batchDiscount: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                      </>
                    ) : null}

                    {item.type === 'new_model' ? (
                      <label className="space-y-1">
                        <span className="text-slate-600 font-medium block">Context Window</span>
                        <input
                          type="text"
                          placeholder="e.g. 128K"
                          value={edits.contextWindow}
                          onChange={(e) =>
                            updateItemEdit(item.queueId, { contextWindow: e.target.value }, item)
                          }
                          className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                        />
                      </label>
                    ) : null}

                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium block">Benchmark Score</span>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="e.g. 88.5"
                        value={edits.score}
                        onChange={(e) => updateItemEdit(item.queueId, { score: e.target.value }, item)}
                        className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium block">Speed (tok/s)</span>
                      <input
                        type="number"
                        step="1"
                        placeholder="e.g. 140"
                        value={edits.tokPerSec}
                        onChange={(e) =>
                          updateItemEdit(item.queueId, { tokPerSec: e.target.value }, item)
                        }
                        className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                      />
                    </label>

                    <label className="flex items-center gap-2 pt-5 font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={edits.markVerified}
                        onChange={(e) =>
                          updateItemEdit(item.queueId, { markVerified: e.target.checked }, item)
                        }
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <span>Mark Verified</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : activeTab === 'catalog' ? (
        <div className="space-y-4">
          <div className="overflow-x-auto table-scroll-x rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 font-semibold text-slate-800">
                  <th className="py-2.5 px-3">Model</th>
                  <th className="py-2.5 px-3">Lifecycle</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Speed</th>
                  <th className="py-2.5 px-3">Official In / Out</th>
                  <th className="py-2.5 px-3">Cached / Batch</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCatalog.map((m) => {
                  const isEditing = editingLiveSlug === m.slug;
                  const epCount = Array.isArray(m.hostingEndpoints) ? m.hostingEndpoints.length : 0;
                  return (
                    <React.Fragment key={m.slug}>
                      <tr className={m.archived ? 'bg-slate-50 text-slate-500' : 'bg-white'}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {m.name} <span className="font-normal text-slate-500">({m.provider})</span>
                          {epCount > 0 ? (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {epCount} ep
                            </span>
                          ) : null}
                          {m.archived ? (
                            <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              ARCHIVED
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              m.lifecycleStatus === 'Deprecated' || m.lifecycleStatus === 'Legacy'
                                ? 'bg-amber-100 text-amber-900'
                                : m.lifecycleStatus === 'Preview'
                                ? 'bg-indigo-100 text-indigo-900'
                                : 'bg-emerald-50 text-emerald-900'
                            }`}
                          >
                            {m.lifecycleStatus || 'Active'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono">{m.score ?? 'N/A'}</td>
                        <td className="py-2.5 px-3 font-mono">
                          {m.tokPerSec !== null && m.tokPerSec !== undefined
                            ? `${m.tokPerSec} tok/s`
                            : 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          ${m.inputPer1M ?? 'N/A'} / ${m.outputPer1M ?? 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          ${m.cachedInputPer1M ?? 'N/A'} ·{' '}
                          {m.batchDiscount !== null && m.batchDiscount !== undefined
                            ? `${Math.round(Number(m.batchDiscount) * 100)}%`
                            : 'N/A'}
                        </td>
                        <td className="py-2.5 px-3">{m.evidence || 'Estimated'}</td>
                        <td className="py-2.5 px-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveLiveModelEdit(m.slug)}
                                className="rounded bg-emerald-800 px-2.5 py-1 font-semibold text-white"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLiveSlug(null)}
                                className="rounded border border-slate-300 px-2.5 py-1"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditingLiveModel(m)}
                              className="rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              Full Edit
                            </button>
                          )}
                        </td>
                      </tr>

                      {isEditing ? (
                        <tr className="bg-slate-50/90">
                          <td colSpan={8} className="p-4">
                            <div className="space-y-3 text-xs">
                              <div className="font-bold text-slate-900">
                                Editing {m.name} ({m.slug})
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                <label className="space-y-1 sm:col-span-2">
                                  <span className="text-slate-600 font-medium block">
                                    Display Name *
                                  </span>
                                  <input
                                    type="text"
                                    aria-label="Display name"
                                    required
                                    placeholder="Official model display name"
                                    value={liveEditForm.name}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, name: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Official In / 1M
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.inputPer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, inputPer1M: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Official Out / 1M
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.outputPer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        outputPer1M: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Cached Read / 1M
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.cachedInputPer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        cachedInputPer1M: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Cache Write / 1M
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.cacheWritePer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        cacheWritePer1M: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Batch Discount (%)
                                  </span>
                                  <input
                                    type="number"
                                    step="1"
                                    value={liveEditForm.batchDiscount}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        batchDiscount: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Benchmark Score
                                  </span>
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={liveEditForm.score}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, score: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Speed (tok/s)
                                  </span>
                                  <input
                                    type="number"
                                    step="1"
                                    value={liveEditForm.tokPerSec}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, tokPerSec: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Context Window
                                  </span>
                                  <input
                                    type="text"
                                    value={liveEditForm.contextWindow}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        contextWindow: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">RPM Limit</span>
                                  <input
                                    type="text"
                                    value={liveEditForm.rpmLimit}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, rpmLimit: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">License</span>
                                  <input
                                    type="text"
                                    value={liveEditForm.license}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, license: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Lifecycle Status
                                  </span>
                                  <select
                                    value={liveEditForm.lifecycleStatus}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        lifecycleStatus: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  >
                                    <option value="Active">Active</option>
                                    <option value="Preview">Preview</option>
                                    <option value="Deprecated">Deprecated</option>
                                    <option value="Legacy">Legacy</option>
                                  </select>
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Successor Model Slug
                                  </span>
                                  <input
                                    type="text"
                                    placeholder="e.g. gpt-5-4"
                                    value={liveEditForm.successorSlug}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        successorSlug: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1 sm:col-span-2">
                                  <span className="text-slate-600 font-medium block">
                                    Best For / Workload Tags
                                  </span>
                                  <input
                                    type="text"
                                    value={liveEditForm.bestFor}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, bestFor: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                                {[
                                  ['AG', 'ag'],
                                  ['CO', 'co'],
                                  ['RE', 're'],
                                  ['MM', 'mm'],
                                  ['KN', 'kn'],
                                  ['ML', 'ml'],
                                  ['IF', 'ifScore'],
                                  ['MA', 'ma'],
                                ].map(([label, key]) => (
                                  <label key={key} className="space-y-1">
                                    <span className="text-[11px] text-slate-600 font-semibold block">
                                      {label}
                                    </span>
                                    <input
                                      type="number"
                                      step="0.1"
                                      value={liveEditForm[key as keyof LiveEditState] as string}
                                      onChange={(e) =>
                                        setLiveEditForm({
                                          ...liveEditForm,
                                          [key]: e.target.value,
                                        })
                                      }
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                                    />
                                  </label>
                                ))}
                              </div>

                              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
                                <div className="font-bold text-slate-900 text-xs">Identity, Status &amp; Dates</div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Display Name *</span><input type="text" aria-label="Display name" value={liveEditForm.name} onChange={(e) => setLiveEditForm({ ...liveEditForm, name: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Slug</span><input type="text" value={liveEditForm.slug} onChange={(e) => setLiveEditForm({ ...liveEditForm, slug: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Provider</span><input type="text" value={liveEditForm.provider} onChange={(e) => setLiveEditForm({ ...liveEditForm, provider: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Lifecycle Status</span><select value={liveEditForm.lifecycleStatus} onChange={(e) => setLiveEditForm({ ...liveEditForm, lifecycleStatus: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"><option>Active</option><option>Preview</option><option>Legacy</option><option>Deprecated</option><option>Superseded</option><option>Retired</option></select></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Modality</span><select value={liveEditForm.modality} onChange={(e) => setLiveEditForm({ ...liveEditForm, modality: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"><option value="text">text</option><option value="image">image</option><option value="video">video</option><option value="audio">audio</option><option value="embedding">embedding</option></select></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Native Unit</span><select value={liveEditForm.pricingUnit} onChange={(e) => setLiveEditForm({ ...liveEditForm, pricingUnit: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"><option value="per_1m_tokens">per_1m_tokens</option><option value="per_image">per_image</option><option value="per_second">per_second</option><option value="per_minute">per_minute</option><option value="per_1m_chars">per_1m_chars</option></select></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Release Date</span><input type="date" value={liveEditForm.releaseDate} onChange={(e) => setLiveEditForm({ ...liveEditForm, releaseDate: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Last Verified Date</span><input type="text" placeholder="2026-12-01 or ISO datetime" value={liveEditForm.lastVerified} onChange={(e) => setLiveEditForm({ ...liveEditForm, lastVerified: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></label>
                                </div>
                              </div>

                              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
                                <div className="font-bold text-slate-900 text-xs">Batch Prices, Max Output &amp; Capability Toggles</div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Batch Input $/1M</span><input type="number" step="any" placeholder="blank = derive" value={liveEditForm.batchInputPricePer1M} onChange={(e) => setLiveEditForm({ ...liveEditForm, batchInputPricePer1M: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Batch Output $/1M</span><input type="number" step="any" placeholder="blank = derive" value={liveEditForm.batchOutputPricePer1M} onChange={(e) => setLiveEditForm({ ...liveEditForm, batchOutputPricePer1M: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Max Output Tokens</span><input type="number" step="1" value={liveEditForm.maxOutputTokens} onChange={(e) => setLiveEditForm({ ...liveEditForm, maxOutputTokens: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">License</span><input type="text" value={liveEditForm.license} onChange={(e) => setLiveEditForm({ ...liveEditForm, license: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" /></label>
                                </div>
                                <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={liveEditForm.capReasoning} onChange={(e) => setLiveEditForm({ ...liveEditForm, capReasoning: e.target.checked })} /> Reasoning</label>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={liveEditForm.capToolCall} onChange={(e) => setLiveEditForm({ ...liveEditForm, capToolCall: e.target.checked })} /> Tool Calling</label>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={liveEditForm.capStructuredOutput} onChange={(e) => setLiveEditForm({ ...liveEditForm, capStructuredOutput: e.target.checked })} /> Structured Output</label>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={liveEditForm.capVision} onChange={(e) => setLiveEditForm({ ...liveEditForm, capVision: e.target.checked })} /> Vision</label>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={liveEditForm.capOpenWeight} onChange={(e) => setLiveEditForm({ ...liveEditForm, capOpenWeight: e.target.checked })} /> Open-Weight</label>
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="font-bold text-slate-900 text-xs">Optional Blog Post / Editorial Deep-Dive</div>
                                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer"><input type="checkbox" checked={liveEditForm.blogPublished} onChange={(e) => setLiveEditForm({ ...liveEditForm, blogPublished: e.target.checked })} /> Published</label>
                                </div>
                                <p className="text-[11px] text-slate-500">Rendered on the model page only when Published is on and Markdown Content is non-empty. Leave all three fields empty for no blog section.</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Blog Title</span><input type="text" value={liveEditForm.blogTitle} onChange={(e) => setLiveEditForm({ ...liveEditForm, blogTitle: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" /></label>
                                  <label className="space-y-1"><span className="text-[11px] font-semibold text-slate-700 block">Blog Summary</span><input type="text" value={liveEditForm.blogSummary} onChange={(e) => setLiveEditForm({ ...liveEditForm, blogSummary: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" /></label>
                                </div>
                                <label className="space-y-1 block"><span className="text-[11px] font-semibold text-slate-700 block">Markdown Content</span><textarea rows={8} value={liveEditForm.blogContent} onChange={(e) => setLiveEditForm({ ...liveEditForm, blogContent: e.target.value })} placeholder="Write the deep-dive here in Markdown…" className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs" /></label>
                              </div>
                              <EndpointEditorList
                                rows={liveEditForm.hostingEndpoints}
                                onAdd={addLiveEndpointRow}
                                onUpdate={updateLiveEndpointRow}
                                onRemove={removeLiveEndpointRow}
                              />

                              <div className="flex flex-wrap items-center gap-5 pt-1">
                                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={liveEditForm.verified}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, verified: e.target.checked })
                                    }
                                  />
                                  <span>Verified Status</span>
                                </label>
                                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={liveEditForm.archived}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, archived: e.target.checked })
                                    }
                                  />
                                  <span>Archive / Hide from Default Catalog</span>
                                </label>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {statusLog.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs text-slate-700">
          <div className="font-bold text-slate-900">Session Activity</div>
          <ul className="list-disc pl-5 space-y-1">
            {statusLog.slice(0, 12).map((entry, idx) => (
              <li key={idx}>{entry}</li>
            ))}
          </ul>
        </div>
      ) : null}

    </div>
  );
}
