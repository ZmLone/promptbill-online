// Server-side slim comparison projections for /compare and /compare/[slug]
// (P03-02, P03-04, Task 6 static payload optimization).
//
// Uses lazy P02 accessors so full CatalogModel blobs, full priceHistory arrays,
// and unrelated catalog lists are NEVER serialized across static comparison pages.

import {
  getModelCanonicalArchitecture,
  getModelCapabilityProfile,
  getModelStructuredRates,
  getModelUseCaseProfile,
  type CatalogModel,
} from './catalog';
import {
  buildCompactCanonicalIdentity,
  buildCompactEndpoints,
  buildCompactEvidenceSummary,
  buildCompactLicenseSummary,
  getReadyPricingCategories,
} from './discoveryProjections';
import { normalizeCanonicalLifecycle } from './modelLicense';
import { classifyModelTask, formatVerifiedModelPricing } from './comparisonModality';
import { formatTokenPrice } from './formatPrice';
import type { CompareModelProjection } from './compareEngine';

export interface CompareRelatedMatchup {
  slug: string;
  href: string;
  label: string;
  meta: string;
}

export function buildCompareModelProjection(model: CatalogModel): CompareModelProjection {
  const arch = getModelCanonicalArchitecture(model);
  const identity = buildCompactCanonicalIdentity(model);
  const cap = getModelCapabilityProfile(model);
  const useCases = getModelUseCaseProfile(model);
  const license = buildCompactLicenseSummary(model);
  const lifecycle = normalizeCanonicalLifecycle(model);
  const evidence = buildCompactEvidenceSummary(model);
  const isSpecialPricing =
    classifyModelTask(model) !== 'text' || model.pricingUnit !== 'per_1m_tokens';

  return {
    id: model.id,
    slug: model.slug,
    name: model.name,
    provider: identity.developerName,
    providerSlug: identity.developerSlug,
    family: identity.familyName,
    entityKind: identity.entityKind,
    versionDiscriminator: identity.versionDiscriminator,
    snapshotDate: identity.snapshotDate,
    hasVerifiedFreeOffer: identity.hasVerifiedFreeOffer,
    modality: model.modality,
    pricingUnit: model.pricingUnit,
    isNonGenerative: model.isNonGenerative,
    lifecycleStatus: model.lifecycleStatus,
    lifecycleKey: lifecycle.key,
    isActiveLifecycle: lifecycle.isActive,
    archived: model.archived ?? undefined,
    deprecated: model.deprecated ?? undefined,
    active: model.active ?? undefined,
    successorSlug: model.successorSlug ?? null,
    score: model.score,
    qualityScore: model.qualityScore,
    co: model.co,
    re: model.re,
    ag: model.ag,
    ma: model.ma,
    mm: model.mm,
    kn: model.kn,
    ml: model.ml,
    if: model.if,
    elo: model.elo,
    bestFor: model.bestFor ?? null,
    contextWindow: model.contextWindow,
    maxOutputTokens: model.maxOutputTokens,
    inputPer1M: model.inputPer1M,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    outputPer1M: model.outputPer1M,
    batchDiscount: model.batchDiscount,
    longContextThresholdTokens: model.longContextThresholdTokens,
    longContextMultiplierInput: model.longContextMultiplierInput,
    longContextMultiplierOutput: model.longContextMultiplierOutput,
    tokPerSec:
      !model.isNonGenerative && typeof model.tokPerSec === 'number' && model.tokPerSec > 0
        ? model.tokPerSec
        : null,
    rpmLimit: model.rpmLimit,
    tpmLimit: model.tpmLimit,
    rpdLimit: model.rpdLimit,
    tpdLimit: model.tpdLimit,
    canonicalModalities: cap.modalities,
    canonicalCapabilities: cap.capabilities,
    useCases: useCases.verifiedUseCases,
    licenseCategory: license.category,
    licenseLabel: license.rawLicense,
    selfHostable: license.selfHostable,
    nonCommercialOrResearch: license.nonCommercialOrResearch,
    evidenceStatus: evidence.overallStatus,
    evidenceConfidence: evidence.overallConfidence,
    pricingSourceTier: evidence.pricingSourceTier,
    pricingSourceUrl: evidence.pricingSourceUrl,
    pricingVerifiedDate: evidence.pricingVerifiedDate,
    benchmarkStatus: evidence.benchmarkStatus,
    speedStatus: evidence.speedStatus,
    ambiguousDailyLimitRaw: evidence.ambiguousDailyLimitRaw,
    priceHistorySummary: {
      entryCount: arch.history.entryCount,
      earliestDate: arch.history.earliestDate,
      latestDate: arch.history.latestDate,
      distinctHosts: arch.history.distinctHosts.slice(0, 6),
    },
    readyCategories: getReadyPricingCategories(model),
    endpoints: buildCompactEndpoints(model),
    ...(isSpecialPricing
      ? {
          modalityPricingSummary: formatVerifiedModelPricing(
            { ...model, structuredRates: getModelStructuredRates(model.slug) },
            (n) => formatTokenPrice(n),
          ),
        }
      : {}),
  };
}
