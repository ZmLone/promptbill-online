import type { CatalogHostingEndpoint, CatalogModel } from './catalog';

export interface PricingTableEndpoint {
  host: string;
  providerType?: CatalogHostingEndpoint['providerType'];
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M?: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec?: number | null;
  latencyMs?: number | null;
  evidenceStatus?: CatalogHostingEndpoint['evidenceStatus'];
}

/**
 * Slim projection serialized into /pricing and /pricing/cheapest-models.
 * Keeps every field consumed by evaluateModelEndpoints, LlmPricingTableClient,
 * and ModelStatusBadge while stripping notes, blog posts, price history, and
 * inline base64 logos to minimize static HTML/RSC payload size.
 */
export interface PricingTableModel {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  family: string | null;
  license: 'Open' | 'Closed' | null;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  longContextMultiplierInput: number | null;
  longContextMultiplierOutput: number | null;
  longContextThresholdTokens: number | null;
  contextWindow: string | null;
  qualityScore: number | null;
  score: number | null;
  tokPerSec: number | null;
  isNonGenerative: boolean;
  pricingProvenance: {
    status: CatalogModel['pricingProvenance']['status'];
    lastVerified?: string | null;
    sourceUrl?: string | null;
  };
  archived?: boolean | null;
  lifecycleStatus?: string | null;
  status?: string | null;
  tier?: string | null;
  successorSlug?: string | null;
  hostingEndpoints: PricingTableEndpoint[];
}

export function buildPricingTableModels(models: CatalogModel[]): PricingTableModel[] {
  return models.map((m) => ({
    id: m.id,
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    providerSlug: m.providerSlug,
    family: m.family,
    license: m.license,
    inputPer1M: m.inputPer1M,
    cachedInputPer1M: m.cachedInputPer1M,
    cacheWritePer1M: m.cacheWritePer1M,
    outputPer1M: m.outputPer1M,
    batchDiscount: m.batchDiscount,
    longContextMultiplierInput: m.longContextMultiplierInput,
    longContextMultiplierOutput: m.longContextMultiplierOutput,
    longContextThresholdTokens: m.longContextThresholdTokens,
    contextWindow: m.contextWindow,
    qualityScore: m.qualityScore,
    score: m.score,
    tokPerSec: m.tokPerSec,
    isNonGenerative: Boolean(m.isNonGenerative),
    pricingProvenance: {
      status: m.pricingProvenance.status,
      ...(m.pricingProvenance.lastVerified ? { lastVerified: m.pricingProvenance.lastVerified } : {}),
      ...(m.pricingProvenance.sourceUrl ? { sourceUrl: m.pricingProvenance.sourceUrl } : {}),
    },
    ...(m.archived !== undefined ? { archived: m.archived } : {}),
    ...(m.lifecycleStatus !== undefined ? { lifecycleStatus: m.lifecycleStatus } : {}),
    ...(m.status !== undefined ? { status: m.status } : {}),
    ...(m.tier !== undefined ? { tier: m.tier } : {}),
    ...(m.successorSlug !== undefined ? { successorSlug: m.successorSlug } : {}),
    hostingEndpoints: (Array.isArray(m.hostingEndpoints) ? m.hostingEndpoints : []).map((ep) => ({
      host: ep.host,
      providerType: ep.providerType,
      inputPer1M: ep.inputPer1M,
      cachedInputPer1M: ep.cachedInputPer1M,
      ...(ep.cacheWritePer1M !== undefined ? { cacheWritePer1M: ep.cacheWritePer1M } : {}),
      outputPer1M: ep.outputPer1M,
      batchDiscount: ep.batchDiscount,
      ...(ep.tokPerSec !== undefined ? { tokPerSec: ep.tokPerSec } : {}),
      ...(ep.latencyMs !== undefined ? { latencyMs: ep.latencyMs } : {}),
      ...(ep.evidenceStatus !== undefined ? { evidenceStatus: ep.evidenceStatus } : {}),
    })),
  }));
}
