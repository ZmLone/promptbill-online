// Slim server-side catalog projections for P05-02 multimodal & fine-tuning calculators.
//
// Strictly uses canonical lazy P02 accessors (getModelStructuredPricing,
// getModelCapabilityProfile, getModelEvidenceProfile) and emits ONLY the
// minimal category-scoped fields needed by each calculator's client bundle so
// full catalog records and unrelated P02 metadata are never serialized into RSC payloads.

import {
  ALL_MODELS,
  getModelCapabilityProfile,
  getModelEvidenceProfile,
  getModelStructuredPricing,
  isActivelyTrackedModel,
  type CatalogModel,
} from './catalog';
import type { StructuredPricingCategory } from './structuredPricing';
import type { MultimodalToolModelData } from './multimodalPricingEngine';

export interface BuildMultimodalDataOptions {
  /**
   * Include non-active lifecycle statuses (e.g. Deprecated OpenAI SFT models
   * that retain verified fine-tuning schedules with explicit deprecation banners).
   * Defaults to false for standard calculators and true for fine_tuning.
   */
  includeNonActive?: boolean;
}

export function buildMultimodalToolModelData(
  models: readonly CatalogModel[],
  category: StructuredPricingCategory,
  options?: BuildMultimodalDataOptions
): MultimodalToolModelData[] {
  const includeNonActive = options?.includeNonActive ?? category === 'fine_tuning';
  const results: MultimodalToolModelData[] = [];

  for (const model of models) {
    if (!includeNonActive && !isActivelyTrackedModel(model)) {
      continue;
    }

    const schedule = getModelStructuredPricing(model);
    const readiness = schedule.readiness[category];
    if (!readiness || readiness.status !== 'ready') {
      continue;
    }

    const capabilityProfile = getModelCapabilityProfile(model);

    // Extra category-specific eligibility guards from canonical capabilities
    if (category === 'fine_tuning' && capabilityProfile.capabilities.fineTuning !== 'supported') {
      continue;
    }
    if (category === 'embeddings' && capabilityProfile.modalities.embeddings !== 'supported') {
      continue;
    }

    const categoryRates = schedule.rates.filter((r) => r.category === category);
    if (categoryRates.length === 0) {
      continue;
    }

    const evidence = getModelEvidenceProfile(model);

    results.push({
      id: model.id,
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      providerSlug: model.providerSlug,
      modality: model.modality,
      status: model.status ?? null,
      lifecycleStatus: model.lifecycleStatus ?? null,
      successorSlug: model.successorSlug ?? null,
      contextWindow: model.contextWindow ?? null,
      batchDiscount: model.batchDiscount ?? null,
      bestFor: model.bestFor ?? null,
      notes: model.notes ?? null,
      lastVerified: model.lastVerified ?? null,
      pricingVerifiedDate: evidence.fields.pricing.verificationDate ?? model.lastVerified ?? null,
      pricingSourceUrl: evidence.fields.pricing.sourceUrl ?? null,
      pricingSourceTier: evidence.fields.pricing.sourceTier,
      category,
      readiness,
      rates: categoryRates,
      scheduleConditions: schedule.conditions,
      modalities: capabilityProfile.modalities,
      capabilities: capabilityProfile.capabilities,
    });
  }

  return results;
}

/**
 * Returns the verified multimodal calculator categories ready for a given model,
 * used on model detail and cost pages to link only compatible calculators.
 */
export function getReadyMultimodalCategoriesForModel(
  model: CatalogModel
): StructuredPricingCategory[] {
  const schedule = getModelStructuredPricing(model);
  const cap = getModelCapabilityProfile(model);
  const active = isActivelyTrackedModel(model);
  const categories: StructuredPricingCategory[] = [];

  if (active && schedule.readiness.embeddings.status === 'ready' && cap.modalities.embeddings === 'supported') {
    categories.push('embeddings');
  }
  if (active && schedule.readiness.image.status === 'ready') {
    categories.push('image');
  }
  if (active && schedule.readiness.video.status === 'ready') {
    categories.push('video');
  }
  if (active && schedule.readiness.audio_voice.status === 'ready') {
    categories.push('audio_voice');
  }
  if (schedule.readiness.fine_tuning.status === 'ready' && cap.capabilities.fineTuning === 'supported') {
    categories.push('fine_tuning');
  }

  return categories;
}

export function getMultimodalCatalogModels(
  category: StructuredPricingCategory,
  options?: BuildMultimodalDataOptions
): MultimodalToolModelData[] {
  return buildMultimodalToolModelData(ALL_MODELS, category, options);
}
