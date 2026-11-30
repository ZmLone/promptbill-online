import type { CatalogHostingEndpoint, CatalogModel } from './catalog';
import { calculateModelCost, type LLMModel } from './pricingEngine';

export type EndpointSelectionMode = 'cheapest' | 'first-party' | 'official';

export interface EndpointCalculationInput {
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  reasoningTokensPerCall?: number;
  callsPerDay: number;
  cacheHitPercent: number;
  cacheWriteSharePercent?: number;
  batchPercent: number;
  retriesPercent?: number;
}

export interface EndpointModelView {
  id: string;
  slug: string;
  name: string;
  provider: string;
  family?: string | null;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M?: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  longContextThresholdTokens?: number | null;
  contextWindow?: string | null;
  qualityScore?: number | null;
  score?: number | null;
  speedTokensPerSec?: number | null;
  tokPerSec?: number | null;
  latencyMs?: number | null;
  notes?: string | null;
  hostingEndpoints?: CatalogHostingEndpoint[];
}

export type EndpointCostBreakdown = ReturnType<typeof calculateModelCost>;

export interface EndpointQuote {
  index: number;
  endpoint: CatalogHostingEndpoint;
  modelView: EndpointModelView;
  breakdown: EndpointCostBreakdown;
  latencyMs: number | null;
  tokPerSec: number | null;
  latencyTier: 'Ultra-Low (<120ms)' | 'Fast (<175ms)' | 'Standard' | null;
  estimatedGenerationSec: number | null;
}

function normalizeContextWindow(ctx: CatalogModel['contextWindow']): string | null {
  if (typeof ctx === 'string') return ctx;
  if (typeof ctx === 'number' && Number.isFinite(ctx) && ctx > 0) {
    return ctx >= 1_000_000 ? `${ctx / 1_000_000}M` : `${Math.round(ctx / 1_000)}K`;
  }
  return null;
}

function normalizeBatchDiscount(model: CatalogModel): number | null {
  if (typeof model.batchDiscount === 'number' && Number.isFinite(model.batchDiscount)) {
    return model.batchDiscount > 1 ? model.batchDiscount / 100 : model.batchDiscount;
  }
  if (typeof model.batchDiscountPct === 'number' && Number.isFinite(model.batchDiscountPct)) {
    return model.batchDiscountPct > 1 ? model.batchDiscountPct / 100 : model.batchDiscountPct;
  }
  return null;
}

export function getLatencyTier(
  latencyMs: number | null | undefined
): 'Ultra-Low (<120ms)' | 'Fast (<175ms)' | 'Standard' | null {
  if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs) || latencyMs <= 0) {
    return null;
  }
  if (latencyMs < 120) return 'Ultra-Low (<120ms)';
  if (latencyMs <= 175) return 'Fast (<175ms)';
  return 'Standard';
}

export function getEndpointKey(ep: CatalogHostingEndpoint, index: number): string {
  return `${index}::${ep.host}`;
}

export function buildModelForEndpoint(
  model: CatalogModel,
  ep?: CatalogHostingEndpoint
): EndpointModelView {
  const baseId = model.id ?? model.slug;
  const baseCached = model.cachedInputPer1M ?? model.cachedReadPer1M ?? null;
  const baseBatch = normalizeBatchDiscount(model);
  const baseContext = normalizeContextWindow(model.contextWindow);
  const baseSpeed = model.tokPerSec ?? model.speedTokensPerSec ?? null;
  const baseNotes = typeof model.notes === 'string' ? model.notes : null;

  if (!ep) {
    return {
      id: baseId,
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      family: model.family ?? null,
      inputPer1M: model.inputPer1M ?? null,
      cachedInputPer1M: baseCached,
      cacheWritePer1M: model.cacheWritePer1M ?? null,
      outputPer1M: model.outputPer1M ?? null,
      batchDiscount: baseBatch,
      longContextMultiplierInput: model.longContextMultiplierInput ?? null,
      longContextMultiplierOutput: model.longContextMultiplierOutput ?? null,
      longContextThresholdTokens: model.longContextThresholdTokens ?? null,
      contextWindow: baseContext,
      qualityScore: model.qualityScore ?? null,
      score: model.score ?? null,
      speedTokensPerSec: baseSpeed,
      tokPerSec: baseSpeed,
      latencyMs: null,
      notes: baseNotes,
      hostingEndpoints: model.hostingEndpoints,
    };
  }

  const epSpeed =
    ep.tokPerSec !== null && ep.tokPerSec !== undefined
      ? ep.tokPerSec
      : baseSpeed;

  const epLatency =
    ep.latencyMs !== null && ep.latencyMs !== undefined
      ? ep.latencyMs
      : null;

  return {
    id: baseId,
    slug: model.slug,
    name: model.name,
    provider: model.provider,
    family: model.family ?? null,
    inputPer1M:
      ep.inputPer1M !== null && ep.inputPer1M !== undefined
        ? ep.inputPer1M
        : model.inputPer1M ?? null,
    cachedInputPer1M:
      ep.cachedInputPer1M !== undefined ? ep.cachedInputPer1M : baseCached,
    cacheWritePer1M:
      ep.cacheWritePer1M !== undefined ? ep.cacheWritePer1M : model.cacheWritePer1M ?? null,
    outputPer1M:
      ep.outputPer1M !== null && ep.outputPer1M !== undefined
        ? ep.outputPer1M
        : model.outputPer1M ?? null,
    batchDiscount:
      ep.batchDiscount !== undefined ? ep.batchDiscount : baseBatch,
    longContextMultiplierInput: model.longContextMultiplierInput ?? null,
    longContextMultiplierOutput: model.longContextMultiplierOutput ?? null,
    longContextThresholdTokens: model.longContextThresholdTokens ?? null,
    contextWindow: baseContext,
    qualityScore: model.qualityScore ?? null,
    score: model.score ?? null,
    speedTokensPerSec: epSpeed,
    tokPerSec: epSpeed,
    latencyMs: epLatency,
    notes: ep.notes ?? baseNotes,
    hostingEndpoints: model.hostingEndpoints,
  };
}

function runModelCost(
  modelView: EndpointModelView,
  calcInput: EndpointCalculationInput
): EndpointCostBreakdown {
  return calculateModelCost(modelView as unknown as LLMModel, {
    inputTokensPerCall: calcInput.inputTokensPerCall,
    outputTokensPerCall: calcInput.outputTokensPerCall,
    reasoningTokensPerCall: calcInput.reasoningTokensPerCall ?? 0,
    callsPerDay: calcInput.callsPerDay,
    cacheHitPercent: calcInput.cacheHitPercent,
    cacheWriteSharePercent: calcInput.cacheWriteSharePercent ?? 0,
    batchPercent: calcInput.batchPercent,
    retriesPercent: calcInput.retriesPercent ?? 0,
  });
}

function computeEstimatedGenSec(
  outputTokens: number,
  tokPerSec: number | null,
  latencyMs: number | null
): number | null {
  if (typeof tokPerSec !== 'number' || !Number.isFinite(tokPerSec) || tokPerSec <= 0) {
    return null;
  }
  const ttftSec = typeof latencyMs === 'number' && Number.isFinite(latencyMs) ? latencyMs / 1000 : 0;
  return Number((ttftSec + Math.max(0, outputTokens) / tokPerSec).toFixed(2));
}

export function evaluateModelEndpoints(
  model: CatalogModel,
  calcInput: EndpointCalculationInput
): {
  quotes: EndpointQuote[];
  firstPartyIndex: number;
  firstPartyQuote: EndpointQuote;
  cheapestQuote: EndpointQuote;
  fastestQuote: EndpointQuote;
} {
  const endpoints = Array.isArray(model.hostingEndpoints) ? model.hostingEndpoints : [];
  const firstPartyIdx = (() => {
    const idx = endpoints.findIndex((ep) => ep.providerType === 'Official API');
    return idx >= 0 ? idx : 0;
  })();

  const quotes: EndpointQuote[] =
    endpoints.length === 0
      ? [
          (() => {
            const fallbackModel = buildModelForEndpoint(model);
            const tps = fallbackModel.tokPerSec ?? null;
            return {
              index: 0,
              endpoint: {
                host: `${model.provider} (Default)`,
                providerType: 'Official API' as const,
                inputPer1M: fallbackModel.inputPer1M,
                cachedInputPer1M: fallbackModel.cachedInputPer1M,
                cacheWritePer1M: fallbackModel.cacheWritePer1M,
                outputPer1M: fallbackModel.outputPer1M,
                batchDiscount: fallbackModel.batchDiscount,
                tokPerSec: tps,
                latencyMs: null,
                evidenceStatus: model.pricingProvenance?.status ?? model.evidence ?? null,
              },
              modelView: fallbackModel,
              breakdown: runModelCost(fallbackModel, calcInput),
              latencyMs: null,
              tokPerSec: tps,
              latencyTier: null,
              estimatedGenerationSec: computeEstimatedGenSec(calcInput.outputTokensPerCall, tps, null),
            };
          })(),
        ]
      : endpoints.map((ep, index) => {
          const modelView = buildModelForEndpoint(model, ep);
          const tps = modelView.tokPerSec ?? null;
          const lat = modelView.latencyMs ?? null;
          return {
            index,
            endpoint: ep,
            modelView,
            breakdown: runModelCost(modelView, calcInput),
            latencyMs: lat,
            tokPerSec: tps,
            latencyTier: getLatencyTier(lat),
            estimatedGenerationSec: computeEstimatedGenSec(calcInput.outputTokensPerCall, tps, lat),
          };
        });

  const firstPartyQuote = quotes.find((q) => q.index === firstPartyIdx) ?? quotes[0];

  const priced = quotes.filter(
    (q) =>
      q.breakdown.hasPricingData &&
      typeof q.breakdown.monthlyTotalCost === 'number' &&
      Number.isFinite(q.breakdown.monthlyTotalCost)
  );

  const cheapestQuote =
    priced.length === 0
      ? firstPartyQuote
      : priced.reduce((best, curr) => {
          const currCost = curr.breakdown.monthlyTotalCost ?? Number.POSITIVE_INFINITY;
          const bestCost = best.breakdown.monthlyTotalCost ?? Number.POSITIVE_INFINITY;
          return currCost < bestCost ? curr : best;
        });

  const withSpeed = quotes.filter(
    (q) => typeof q.tokPerSec === 'number' && Number.isFinite(q.tokPerSec) && q.tokPerSec > 0
  );
  const fastestQuote =
    withSpeed.length === 0
      ? firstPartyQuote
      : withSpeed.reduce((best, curr) => {
          const currTps = curr.tokPerSec ?? 0;
          const bestTps = best.tokPerSec ?? 0;
          return currTps > bestTps ? curr : best;
        });

  return {
    quotes,
    firstPartyIndex: firstPartyIdx,
    firstPartyQuote,
    cheapestQuote,
    fastestQuote,
  };
}

export function getEffectiveModelRates(
  model: CatalogModel,
  mode: EndpointSelectionMode = 'cheapest',
  calcOverrides?: Partial<EndpointCalculationInput>
): {
  host: string;
  providerType: string;
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
  latencyMs: number | null;
  latencyTier: 'Ultra-Low (<120ms)' | 'Fast (<175ms)' | 'Standard' | null;
  monthlyTotalCost: number | null;
  firstPartyMonthlyCost: number | null;
  savingsPercent: number;
  hasThirdPartyEndpoints: boolean;
  isCheapestThirdParty: boolean;
  endpointCount: number;
} {
  const { quotes, firstPartyQuote, cheapestQuote } = evaluateModelEndpoints(model, {
    inputTokensPerCall: calcOverrides?.inputTokensPerCall ?? 6500,
    outputTokensPerCall: calcOverrides?.outputTokensPerCall ?? 650,
    reasoningTokensPerCall: calcOverrides?.reasoningTokensPerCall ?? 0,
    callsPerDay: calcOverrides?.callsPerDay ?? 2500,
    cacheHitPercent: calcOverrides?.cacheHitPercent ?? 0,
    cacheWriteSharePercent: calcOverrides?.cacheWriteSharePercent ?? 0,
    batchPercent: calcOverrides?.batchPercent ?? 0,
    retriesPercent: calcOverrides?.retriesPercent ?? 0,
  });

  const chosen =
    mode === 'first-party' || mode === 'official' ? firstPartyQuote : cheapestQuote;

  const chosenCost =
    typeof chosen.breakdown.monthlyTotalCost === 'number'
      ? chosen.breakdown.monthlyTotalCost
      : null;
  const officialCost =
    typeof firstPartyQuote.breakdown.monthlyTotalCost === 'number'
      ? firstPartyQuote.breakdown.monthlyTotalCost
      : null;

  const savingsPercent =
    chosenCost !== null &&
    officialCost !== null &&
    officialCost > 0 &&
    chosenCost < officialCost - 0.0001
      ? Math.max(1, Math.round(((officialCost - chosenCost) / officialCost) * 100))
      : 0;

  return {
    host: chosen.endpoint.host,
    providerType: chosen.endpoint.providerType,
    inputPer1M: chosen.modelView.inputPer1M ?? null,
    outputPer1M: chosen.modelView.outputPer1M ?? null,
    cachedInputPer1M: chosen.modelView.cachedInputPer1M ?? null,
    cacheWritePer1M: chosen.modelView.cacheWritePer1M ?? null,
    batchDiscount: chosen.modelView.batchDiscount ?? null,
    tokPerSec: chosen.tokPerSec ?? null,
    latencyMs: chosen.latencyMs ?? null,
    latencyTier: chosen.latencyTier,
    monthlyTotalCost: chosenCost,
    firstPartyMonthlyCost: officialCost,
    savingsPercent,
    hasThirdPartyEndpoints: quotes.some((q) => q.endpoint.providerType !== 'Official API'),
    isCheapestThirdParty: chosen.index !== firstPartyQuote.index,
    endpointCount: quotes.length,
  };
}
