// Slim canonical server-side projection for /tools/llm-selector (P03-01).
// Uses lazy P02 accessors so every catalog model can be evaluated honestly for
// hard eligibility constraints, exclusion accounting, and workload-aware
// endpoint pricing without serializing full nested P02 objects to the browser.

import {
  getModelCapabilityProfile,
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
import type {
  CanonicalLifecycleKeyOrUnknown,
  CompactEndpointRate,
  DiscoveryServingHost,
} from './discoveryFoundation';
import type { CanonicalEntityKind } from './canonicalIdentity';
import type {
  CanonicalCapabilityMatrix,
  CanonicalModalityMatrix,
} from './modelCapabilities';
import type {
  EvidenceConfidence,
  EvidenceSourceTier,
  EvidenceVerificationStatus,
} from './evidenceProvenance';
import type { CanonicalLicenseCategory, SelfHostabilityStatus } from './modelLicense';
import { normalizeCanonicalLifecycle } from './modelLicense';
import type { ModelModalities, ModelModality, ModelPricingUnit } from './modelTypes';
import type { CanonicalUseCaseId } from './modelUseCases';
import { parseContextTokens } from './pricingEngine';
import type { StructuredPricingCategory } from './structuredPricing';

export interface LlmSelectorModel {
  id: string;
  slug: string;
  rank: number | null;
  name: string;
  modality: ModelModality;
  modalities: ModelModalities;
  pricingUnit: ModelPricingUnit;
  /** Developer / creator lab name */
  provider: string;
  providerSlug: string;
  family: string | null;
  entityKind: CanonicalEntityKind;
  hasVerifiedFreeOffer: boolean;
  servingHosts: DiscoveryServingHost[];
  license: 'Open' | 'Closed' | null;
  licenseLabel: string | null;
  licenseCategory: CanonicalLicenseCategory;
  selfHostable: SelfHostabilityStatus;
  isOpenWeight: boolean;
  nonCommercialOrResearch: boolean;
  lifecycleStatus: string | null;
  lifecycleKey: CanonicalLifecycleKeyOrUnknown;
  isActiveLifecycle: boolean;
  successorSlug: string | null;
  score: number | null;
  qualityScore: number | null;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  longContextMultiplierInput: number | null;
  longContextMultiplierOutput: number | null;
  longContextThresholdTokens: number | null;
  contextWindow: string | null;
  contextTokens: number | null;
  maxOutputTokens: string | null;
  tokPerSec: number | null;
  co: number | null;
  re: number | null;
  ag: number | null;
  mm: number | null;
  kn: number | null;
  ml: number | null;
  if: number | null;
  ma: number | null;
  elo: number | null;
  isNonGenerative: boolean;
  bestFor: string | null;
  canonicalModalities: CanonicalModalityMatrix;
  canonicalCapabilities: CanonicalCapabilityMatrix;
  useCases: CanonicalUseCaseId[];
  unsupportedUseCases: CanonicalUseCaseId[];
  evidenceStatus: EvidenceVerificationStatus;
  evidenceConfidence: EvidenceConfidence;
  pricingSourceTier: EvidenceSourceTier;
  pricingVerifiedDate: string | null;
  benchmarkProvenance: { status: 'Verified' | 'Estimated' | 'Unavailable' };
  speedProvenance: { status: 'Verified' | 'Estimated' | 'Unavailable' };
  readyCategories: StructuredPricingCategory[];
  endpoints: CompactEndpointRate[];
}

export function buildLlmSelectorData(models: CatalogModel[]): LlmSelectorModel[] {
  return models.map((model) => {
    const identity = buildCompactCanonicalIdentity(model);
    const cap = getModelCapabilityProfile(model);
    const useCases = getModelUseCaseProfile(model);
    const license = buildCompactLicenseSummary(model);
    const lifecycle = normalizeCanonicalLifecycle(model);
    const evidence = buildCompactEvidenceSummary(model);

    return {
      id: model.id,
      slug: model.slug,
      rank: model.rank,
      name: model.name,
      modality: model.modality,
      modalities: model.modalities,
      pricingUnit: model.pricingUnit,
      provider: identity.developerName,
      providerSlug: identity.developerSlug,
      family: identity.familyName,
      entityKind: identity.entityKind,
      hasVerifiedFreeOffer: identity.hasVerifiedFreeOffer,
      servingHosts: identity.servingHosts,
      license: model.license,
      licenseLabel: license.rawLicense,
      licenseCategory: license.category,
      selfHostable: license.selfHostable,
      isOpenWeight: license.isOpenWeightFilterEligible,
      nonCommercialOrResearch: license.nonCommercialOrResearch,
      lifecycleStatus: model.lifecycleStatus,
      lifecycleKey: lifecycle.key,
      isActiveLifecycle: lifecycle.isActive,
      successorSlug: model.successorSlug ?? null,
      score: model.score,
      qualityScore: model.qualityScore,
      inputPer1M: model.inputPer1M,
      cachedInputPer1M: model.cachedInputPer1M,
      cacheWritePer1M: model.cacheWritePer1M,
      outputPer1M: model.outputPer1M,
      batchDiscount: model.batchDiscount,
      longContextMultiplierInput: model.longContextMultiplierInput,
      longContextMultiplierOutput: model.longContextMultiplierOutput,
      longContextThresholdTokens: model.longContextThresholdTokens,
      contextWindow: model.contextWindow,
      contextTokens: parseContextTokens(model.contextWindow),
      maxOutputTokens: model.maxOutputTokens,
      tokPerSec:
        !model.isNonGenerative && typeof model.tokPerSec === 'number' && model.tokPerSec > 0
          ? model.tokPerSec
          : null,
      co: model.co,
      re: model.re,
      ag: model.ag,
      mm: model.mm,
      kn: model.kn,
      ml: model.ml,
      if: model.if,
      ma: model.ma,
      elo: model.elo,
      isNonGenerative: model.isNonGenerative,
      bestFor: model.bestFor,
      canonicalModalities: cap.modalities,
      canonicalCapabilities: cap.capabilities,
      useCases: useCases.verifiedUseCases,
      unsupportedUseCases: useCases.unsupportedUseCases,
      evidenceStatus: evidence.overallStatus,
      evidenceConfidence: evidence.overallConfidence,
      pricingSourceTier: evidence.pricingSourceTier,
      pricingVerifiedDate: evidence.pricingVerifiedDate,
      benchmarkProvenance: { status: model.benchmarkProvenance.status },
      speedProvenance: { status: model.speedProvenance.status },
      readyCategories: getReadyPricingCategories(model),
      endpoints: buildCompactEndpoints(model),
    };
  });
}
