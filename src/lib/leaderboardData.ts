import type { CatalogModel } from './catalog';
import { isActivelyTrackedModel } from './catalogClient';
import { getEffectiveModelRates } from './endpointPricing';
import type { ModelModalities, ModelModality, ModelPricingUnit } from './modelTypes';

export type LeaderboardEvidence = 'Verified' | 'Estimated' | 'Unavailable';
export type LeaderboardLicense = 'Closed' | 'Open Weight';
export type LeaderboardLifecycle = 'Active' | 'Preview' | 'Deprecated' | 'Legacy';

export interface LeaderboardRates {
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  batchDiscount: number | null;
  outputPer1M: number | null;
  tokPerSec: number | null;
  host: string;
  providerType: string;
  isCheapestThirdParty: boolean;
  savingsPercent: number;
  scorePerDollar: number | null;
}

export interface LeaderboardModel {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  family: string | null;
  score: number | null;
  modality: ModelModality;
  modalities: ModelModalities;
  pricingUnit: ModelPricingUnit;
  elo: number | null;
  contextWindow: string | null;
  contextTokens: number;
  cleanSummary: string;
  evidenceNorm: LeaderboardEvidence;
  licenseNorm: LeaderboardLicense;
  lifecycleNorm: LeaderboardLifecycle;
  rates: {
    cheapest: LeaderboardRates;
    official: LeaderboardRates;
  };
}

function normalizeLicense(raw: string | null): LeaderboardLicense {
  if (!raw) return 'Closed';
  const value = raw.trim();
  if (!value || /^n\/?a$/i.test(value) || /^unspecified$/i.test(value)) return 'Closed';
  return /open|apache|mit|llama|gemma|qwen|deepseek|mistral/i.test(value)
    ? 'Open Weight'
    : 'Closed';
}

function normalizeEvidence(model: CatalogModel): LeaderboardEvidence {
  if (
    model.evidence === 'Verified' ||
    (model.pricingProvenance.status === 'Verified' &&
      model.benchmarkProvenance.status === 'Verified')
  ) {
    return 'Verified';
  }
  return model.evidence === 'Unavailable' ? 'Unavailable' : 'Estimated';
}

function normalizeLifecycle(model: CatalogModel): LeaderboardLifecycle {
  const value = model as CatalogModel & {
    lifecycleStatus?: string | null;
    lifecycle?: string | null;
    status?: string | null;
    modelStatus?: string | null;
    availability?: string | null;
    deprecated?: boolean;
  };
  const candidates = [
    value.lifecycleStatus,
    value.lifecycle,
    value.status,
    value.modelStatus,
    value.availability,
  ];

  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    const status = candidate.trim().toLowerCase();
    if (['deprecated', 'deprecating', 'retired'].includes(status)) return 'Deprecated';
    if (['legacy', 'superseded'].includes(status)) return 'Legacy';
    if (['preview', 'beta', 'experimental'].includes(status)) return 'Preview';
    if (['active', 'ga', 'generally available', 'live'].includes(status)) return 'Active';
  }
  return value.deprecated ? 'Deprecated' : 'Active';
}

function sanitizeBlurb(raw: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/#1\s+benchmark\s+score\s*;?\s*/gi, 'Top-tier benchmark performance; ')
    .replace(/#1\s+Score\/\$\s+ratio\s*/gi, 'Leading Score/$ efficiency ')
    .replace(/#1\s+overall\s*/gi, 'Leading ')
    .replace(/;\s*$/g, '')
    .trim();
}

function parseContextTokens(contextWindow: string | null): number {
  if (!contextWindow) return 0;
  const normalized = contextWindow.trim().toUpperCase();
  const number = Number.parseFloat(normalized.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(number)) return 0;
  if (normalized.includes('M')) return number * 1_000_000;
  if (normalized.includes('K')) return number * 1_000;
  return number;
}

function scorePerDollar(
  model: CatalogModel,
  outputPer1M: number | null
): number | null {
  if (
    model.modality !== 'text' ||
    model.pricingUnit !== 'per_1m_tokens' ||
    model.score === null ||
    outputPer1M === null ||
    outputPer1M <= 0
  ) {
    return null;
  }
  return Number((model.score / outputPer1M).toFixed(1));
}

function getRates(model: CatalogModel, mode: 'cheapest' | 'first-party'): LeaderboardRates {
  const rates = getEffectiveModelRates(model, mode);
  const inputPer1M = rates.inputPer1M ?? model.inputPer1M;
  const outputPer1M = rates.outputPer1M ?? model.outputPer1M;
  return {
    inputPer1M,
    cachedInputPer1M: rates.cachedInputPer1M ?? model.cachedInputPer1M,
    cacheWritePer1M: rates.cacheWritePer1M ?? model.cacheWritePer1M,
    batchDiscount: rates.batchDiscount ?? model.batchDiscount,
    outputPer1M,
    tokPerSec: rates.tokPerSec ?? model.tokPerSec,
    host: rates.host,
    providerType: rates.providerType,
    isCheapestThirdParty: rates.isCheapestThirdParty,
    savingsPercent: rates.savingsPercent,
    scorePerDollar: scorePerDollar(model, outputPer1M),
  };
}

export function buildLeaderboardData(models: CatalogModel[]): LeaderboardModel[] {
  // Same actively-tracked catalog as the homepage, /models, and the slim
  // index — Deprecated / Retired / Superseded models never rank publicly.
  return models.filter(isActivelyTrackedModel).map((model) => ({
    id: model.id,
    slug: model.slug,
    name: model.name,
    provider: model.provider,
    providerSlug: model.providerSlug,
    family: model.family,
    score: model.score,
    modality: model.modality,
    modalities: model.modalities,
    pricingUnit: model.pricingUnit,
    elo: model.elo,
    contextWindow: model.contextWindow,
    contextTokens: parseContextTokens(model.contextWindow),
    cleanSummary: sanitizeBlurb(model.bestFor || model.notes),
    evidenceNorm: normalizeEvidence(model),
    licenseNorm: normalizeLicense(model.license),
    lifecycleNorm: normalizeLifecycle(model),
    rates: {
      cheapest: getRates(model, 'cheapest'),
      official: getRates(model, 'first-party'),
    },
  }));
}
