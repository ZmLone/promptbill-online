import { referenceRequest, workloadValue } from './ranking';
import {
  getModelCanonicalArchitecture,
  getModelEvidenceProfile,
  type CatalogModel,
} from './catalog';
import { isActivelyTrackedModel } from './catalogClient';
import { getEffectiveModelRates } from './endpointPricing';
import { normalizeCanonicalLifecycle, type CanonicalLicenseCategory } from './modelLicense';
import type { CanonicalEntityKind } from './canonicalIdentity';
import type { EvidenceConfidence } from './evidenceProvenance';
import type { ModelModalities, ModelModality, ModelPricingUnit } from './modelTypes';
import { isVerifiedFreeTokenOffer } from './discoveryFoundation';
import { parseContextTokens } from './pricingEngine';

export type LeaderboardEvidence = 'Verified' | 'Estimated' | 'Unavailable';
export type LeaderboardLicense = 'Closed' | 'Open Weight' | 'Unknown';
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
  isVerifiedFreeOffer: boolean;
}

export interface LeaderboardModel {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  family: string | null;
  entityKind: CanonicalEntityKind;
  score: number | null;
  co: number | null;
  re: number | null;
  modality: ModelModality;
  modalities: ModelModalities;
  pricingUnit: ModelPricingUnit;
  elo: number | null;
  contextWindow: string | null;
  contextTokens: number;
  cleanSummary: string;
  evidenceNorm: LeaderboardEvidence;
  evidenceConfidence: EvidenceConfidence;
  pricingSourceTier: 'primary' | 'secondary' | 'unknown';
  benchmarkVerified: boolean;
  benchmarkSourceUrl: string | null;
  licenseNorm: LeaderboardLicense;
  licenseCategory: CanonicalLicenseCategory;
  lifecycleNorm: LeaderboardLifecycle;
  rates: {
    cheapest: LeaderboardRates;
    official: LeaderboardRates;
  };
}

function mapCanonicalLicenseToLeaderboard(model: CatalogModel): LeaderboardLicense {
  if (model.licenseInfo.isOpenWeightFilterEligible) return 'Open Weight';
  if (model.licenseInfo.category === 'closed') return 'Closed';
  return 'Unknown';
}

function mapCanonicalEvidenceToLeaderboard(model: CatalogModel): LeaderboardEvidence {
  if (model.score == null || model.inputPer1M == null || model.outputPer1M == null) {
    return 'Unavailable';
  }
  const ev = getModelEvidenceProfile(model);
  if (
    ev.fields.pricing.verificationStatus === 'verified' &&
    Boolean(ev.fields.pricing.sourceUrl) &&
    ev.fields.benchmarks.verificationStatus === 'verified' &&
    Boolean(ev.fields.benchmarks.sourceUrl)
  ) {
    return 'Verified';
  }
  return 'Estimated';
}

function mapCanonicalLifecycleToLeaderboard(model: CatalogModel): LeaderboardLifecycle {
  const lifecycle = normalizeCanonicalLifecycle(model);
  if (lifecycle.key === 'preview') return 'Preview';
  if (lifecycle.key === 'legacy') return 'Legacy';
  if (
    lifecycle.key === 'deprecated' ||
    lifecycle.key === 'retired' ||
    lifecycle.key === 'superseded' ||
    lifecycle.key === 'archived'
  ) {
    return 'Deprecated';
  }
  return 'Active';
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

function getRates(
  model: CatalogModel,
  mode: 'cheapest' | 'first-party',
  hasFreeOffer: boolean,
): LeaderboardRates {
  const rates = getEffectiveModelRates(model, mode, referenceRequest);
  const inputPer1M = rates.inputPer1M ?? model.inputPer1M;
  const outputPer1M = rates.outputPer1M ?? model.outputPer1M;
  const isFree =
    model.pricingUnit === 'per_1m_tokens' &&
    inputPer1M === 0 &&
    outputPer1M === 0 &&
    (hasFreeOffer || model.pricingProvenance.status !== 'Unavailable');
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
    scorePerDollar:
      model.modality === 'text' && model.pricingUnit === 'per_1m_tokens'
        ? workloadValue(model.score, inputPer1M, outputPer1M)
        : null,
    isVerifiedFreeOffer: isFree,
  };
}

export function buildLeaderboardData(models: CatalogModel[]): LeaderboardModel[] {
  // The leaderboard ranks currently-active models only; other lifecycle
  // statuses keep their own pages and directory listings.
  return models.filter(isActivelyTrackedModel).map((model) => {
    const arch = getModelCanonicalArchitecture(model);
    const ev = getModelEvidenceProfile(model);
    const hasFreeOffer = isVerifiedFreeTokenOffer({
      pricingUnit: model.pricingUnit,
      inputPer1M: model.inputPer1M,
      outputPer1M: model.outputPer1M,
      isFreeOfferTier: arch.pricingTier.isFreeOffer,
      freeOfferEndpointCount: arch.relationships.freeOfferEndpointCount,
      pricingStatus: ev.fields.pricing.verificationStatus,
    });
    return {
      id: model.id,
      slug: model.slug,
      name: model.name,
      provider: arch.developer.name,
      providerSlug: arch.developer.slug,
      family: arch.family.name,
      entityKind: arch.entityKind,
      score: model.score,
      co: model.co,
      re: model.re,
      modality: model.modality,
      modalities: model.modalities,
      pricingUnit: model.pricingUnit,
      elo: model.elo,
      contextWindow: model.contextWindow,
      contextTokens: parseContextTokens(model.contextWindow) ?? 0,
      cleanSummary: sanitizeBlurb(model.bestFor || model.notes),
      evidenceNorm: mapCanonicalEvidenceToLeaderboard(model),
      evidenceConfidence: ev.overallConfidence,
      pricingSourceTier: ev.fields.pricing.sourceTier,
      benchmarkSourceUrl: ev.fields.benchmarks.sourceUrl,
      benchmarkVerified:
        ev.fields.benchmarks.verificationStatus === 'verified' &&
        Boolean(ev.fields.benchmarks.sourceUrl),
      licenseNorm: mapCanonicalLicenseToLeaderboard(model),
      licenseCategory: model.licenseInfo.category,
      lifecycleNorm: mapCanonicalLifecycleToLeaderboard(model),
      rates: {
        cheapest: getRates(model, 'cheapest', hasFreeOffer),
        official: getRates(model, 'first-party', hasFreeOffer),
      },
    };
  });
}
