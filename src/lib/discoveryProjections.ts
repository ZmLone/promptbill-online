// Server-side slim canonical projections for P03 discovery surfaces.
// Uses lazy WeakMap-memoized P02 accessors from catalog.ts and emits ONLY
// compact client-safe structs so full nested P02 profiles and unused catalog
// blobs are never serialized into static HTML/RSC payloads.

import {
  getModelCanonicalArchitecture,
  getModelCapabilityProfile,
  getModelEvidenceProfile,
  getModelStructuredPricing,
  getModelUseCaseProfile,
  type CatalogHostingEndpoint,
  type CatalogModel,
} from './catalog';
import { normalizeCanonicalLifecycle } from './modelLicense';
import { parseContextTokens } from './pricingEngine';
import { workloadValue } from './ranking';
import { slugifyProvider } from './hubs';
import {
  computeTokenBlended3to1,
  getSupportedInputModalities,
  getSupportedOutputModalities,
  isVerifiedFreeTokenOffer,
  type CompactCanonicalIdentity,
  type CompactCapabilitySummary,
  type CompactEndpointRate,
  type CompactEvidenceSummary,
  type CompactLicenseSummary,
  type DiscoveryServingHost,
} from './discoveryFoundation';
import type { DirectoryModel } from './modelDirectory';
import { normalizeModelModalities } from './modelTypes';
import type { StructuredPricingCategory } from './structuredPricing';

export function buildCompactLicenseSummary(model: CatalogModel): CompactLicenseSummary {
  const info = model.licenseInfo;
  return {
    rawLicense: info.rawLicense,
    category: info.category,
    weightAccess: info.weightAccess,
    commercialUse: info.commercialUse,
    selfHostable: info.selfHostable,
    nonCommercialOrResearch: info.nonCommercialOrResearch,
    isOpenWeightFilterEligible: info.isOpenWeightFilterEligible,
    label: info.label,
  };
}

export function buildCompactEvidenceSummary(model: CatalogModel): CompactEvidenceSummary {
  const ev = getModelEvidenceProfile(model);
  return {
    overallStatus: ev.overallStatus,
    overallConfidence: ev.overallConfidence,
    pricingStatus: ev.fields.pricing.verificationStatus,
    pricingSourceTier: ev.fields.pricing.sourceTier,
    pricingSourceUrl: ev.fields.pricing.sourceUrl,
    pricingVerifiedDate: ev.fields.pricing.verificationDate ?? model.lastVerified ?? null,
    benchmarkStatus: ev.fields.benchmarks.verificationStatus,
    benchmarkSourceUrl: ev.fields.benchmarks.sourceUrl,
    speedStatus: ev.fields.speed.verificationStatus,
    ambiguousDailyLimitRaw: ev.ambiguousDailyLimitRaw,
  };
}

export function buildCompactCanonicalIdentity(model: CatalogModel): CompactCanonicalIdentity {
  const arch = getModelCanonicalArchitecture(model);
  const ev = getModelEvidenceProfile(model);
  const seenHosts = new Set<string>();
  const servingHosts: DiscoveryServingHost[] = [];
  for (const ep of arch.endpoints) {
    if (seenHosts.has(ep.servingProviderSlug)) continue;
    seenHosts.add(ep.servingProviderSlug);
    servingHosts.push({
      name: ep.servingProviderName,
      slug: ep.servingProviderSlug,
      providerType: ep.providerType,
      isOfficialFirstParty: ep.isOfficialFirstParty,
      isRouter: ep.isRouter,
      isFreeOffer: ep.isFreeOffer,
    });
  }
  const hasVerifiedFreeOffer = isVerifiedFreeTokenOffer({
    pricingUnit: model.pricingUnit,
    inputPer1M: model.inputPer1M,
    outputPer1M: model.outputPer1M,
    isFreeOfferTier: arch.pricingTier.isFreeOffer,
    freeOfferEndpointCount: arch.relationships.freeOfferEndpointCount,
    pricingStatus: ev.fields.pricing.verificationStatus,
  });

  return {
    canonicalModelKey: arch.canonicalModelKey,
    canonicalVersionKey: arch.canonicalVersionKey,
    entityKind: arch.entityKind,
    developerName: arch.developer.name,
    developerSlug: arch.developer.slug,
    familyName: arch.family.name,
    familySlug: arch.family.slug,
    versionDiscriminator: arch.version.discriminator,
    snapshotDate: arch.version.snapshotDate,
    qualifiers: arch.version.qualifiers,
    isSnapshot: arch.version.isSnapshot,
    isPreview: arch.version.isPreview,
    isGatewayListing: arch.relationships.isGatewayPrefixedSlug,
    gatewayHost: arch.relationships.gatewayHost,
    hasVerifiedFreeOffer,
    servingHosts,
  };
}

export function buildCompactCapabilitySummary(model: CatalogModel): CompactCapabilitySummary {
  const cap = getModelCapabilityProfile(model);
  const useCases = getModelUseCaseProfile(model);
  return {
    modalities: cap.modalities,
    capabilities: cap.capabilities,
    useCases: useCases.verifiedUseCases,
    unsupportedUseCases: useCases.unsupportedUseCases,
  };
}

export function buildCompactEndpoints(model: CatalogModel): CompactEndpointRate[] {
  const endpoints: CatalogHostingEndpoint[] = Array.isArray(model.hostingEndpoints)
    ? model.hostingEndpoints
    : [];

  return endpoints.map((ep) => {
    const isFreeOffer =
      model.pricingUnit === 'per_1m_tokens' &&
      ep.inputPer1M === 0 &&
      ep.outputPer1M === 0 &&
      ep.evidenceStatus !== 'Unavailable';
    return {
      host: ep.host,
      hostSlug: slugifyProvider(ep.host),
      modelId: ep.modelId ?? null,
      providerType: ep.providerType,
      inputPer1M: ep.inputPer1M ?? null,
      cachedInputPer1M: ep.cachedInputPer1M ?? null,
      cacheWritePer1M: ep.cacheWritePer1M ?? null,
      outputPer1M: ep.outputPer1M ?? null,
      batchDiscount: ep.batchDiscount ?? null,
      tokPerSec: typeof ep.tokPerSec === 'number' && Number.isFinite(ep.tokPerSec) && ep.tokPerSec > 0 ? ep.tokPerSec : null,
      latencyMs: typeof ep.latencyMs === 'number' && Number.isFinite(ep.latencyMs) && ep.latencyMs > 0 ? ep.latencyMs : null,
      evidenceStatus: ep.evidenceStatus ?? model.pricingProvenance.status,
      sourceUrl: ep.sourceUrl ?? null,
      lastVerified: ep.lastVerified ?? null,
      contextWindow: ep.contextWindow ?? null,
      maxOutputTokens: ep.maxOutputTokens ?? null,
      reasoning: typeof ep.reasoning === 'boolean' ? ep.reasoning : null,
      toolCall: typeof ep.toolCall === 'boolean' ? ep.toolCall : null,
      structuredOutput: typeof ep.structuredOutput === 'boolean' ? ep.structuredOutput : null,
      isFreeOffer,
    };
  });
}

export function getReadyPricingCategories(model: CatalogModel): StructuredPricingCategory[] {
  const schedule = getModelStructuredPricing(model);
  const categories: StructuredPricingCategory[] = [];
  for (const [cat, entry] of Object.entries(schedule.readiness)) {
    if (entry.status === 'ready') {
      categories.push(cat as StructuredPricingCategory);
    }
  }
  return categories;
}

export function buildDirectoryModel(model: CatalogModel): DirectoryModel {
  const identity = buildCompactCanonicalIdentity(model);
  const cap = getModelCapabilityProfile(model);
  const useCaseProfile = getModelUseCaseProfile(model);
  const evidence = buildCompactEvidenceSummary(model);
  const lifecycle = normalizeCanonicalLifecycle(model);
  const license = buildCompactLicenseSummary(model);
  const blended3to1 = computeTokenBlended3to1(
    model.pricingUnit,
    model.inputPer1M,
    model.outputPer1M,
  );
  const refValue =
    model.pricingUnit === 'per_1m_tokens'
      ? workloadValue(model.score, model.inputPer1M, model.outputPer1M)
      : null;

  return {
    id: model.id,
    slug: model.slug,
    name: model.name,
    provider: identity.developerName,
    providerSlug: identity.developerSlug,
    family: identity.familyName,
    familySlug: identity.familySlug,
    entityKind: identity.entityKind,
    canonicalModelKey: identity.canonicalModelKey,
    snapshotDate: identity.snapshotDate,
    servingHosts: identity.servingHosts,
    modalities: normalizeModelModalities(model.modalities, model.modality),
    primaryModality: model.modality,
    inputModalities: getSupportedInputModalities(cap.modalities),
    outputModalities: getSupportedOutputModalities(cap.modalities, model.isNonGenerative),
    useCases: useCaseProfile.verifiedUseCases,
    contextWindow: model.contextWindow,
    contextTokens: parseContextTokens(model.contextWindow),
    maxOutputTokens: model.maxOutputTokens,
    pricingUnit: model.pricingUnit,
    inputPer1M: model.inputPer1M,
    outputPer1M: model.outputPer1M,
    blended3to1,
    hasVerifiedFreeOffer: identity.hasVerifiedFreeOffer,
    hostingProviderCount: model.hostingEndpoints.length,
    score: model.score,
    co: model.co,
    re: model.re,
    tokPerSec: !model.isNonGenerative && typeof model.tokPerSec === 'number' && model.tokPerSec > 0 ? model.tokPerSec : null,
    scorePerDollar: refValue,
    access: model.license ?? 'Unknown',
    licenseCategory: license.category,
    licenseLabel: license.rawLicense,
    selfHostable: license.selfHostable,
    isOpenWeight: license.isOpenWeightFilterEligible,
    reasoningState: cap.capabilities.reasoning,
    toolCallState: cap.capabilities.tools,
    structuredOutputState: cap.capabilities.structuredOutput,
    batchState: cap.capabilities.batch,
    cachingState: cap.capabilities.caching,
    lifecycleStatus: model.lifecycleStatus,
    lifecycleKey: lifecycle.key,
    isActiveLifecycle: lifecycle.isActive,
    successorSlug: model.successorSlug ?? null,
    evidenceStatus: evidence.overallStatus,
    evidenceConfidence: evidence.overallConfidence,
    pricingSourceTier: evidence.pricingSourceTier,
    aliases: model.aliases ?? [],
  };
}
