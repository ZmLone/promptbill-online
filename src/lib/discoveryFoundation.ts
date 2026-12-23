// Shared canonical discovery utilities for P03 (Models Directory, LLM Selector,
// Comparison, Alternatives, Rankings, and Provider Hubs).
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types and browser client bundles.

import type { CanonicalEntityKind } from './canonicalIdentity.ts';
import type {
  CanonicalCapabilityMatrix,
  CanonicalModalityMatrix,
  CapabilitySupportState,
} from './modelCapabilities.ts';
import type {
  EvidenceConfidence,
  EvidenceSourceTier,
  EvidenceVerificationStatus,
} from './evidenceProvenance.ts';
import type {
  CanonicalLicenseCategory,
  CanonicalWeightAccess,
  CommercialUseStatus,
  SelfHostabilityStatus,
} from './modelLicense.ts';
import type { CanonicalUseCaseId } from './modelUseCases.ts';
import type { ModelModality, ModelPricingUnit } from './modelTypes.ts';
import type { StructuredPricingCategory } from './structuredPricing.ts';
import type { ModelLifecycleKey } from './catalogClient.ts';

export type CanonicalLifecycleKeyOrUnknown = ModelLifecycleKey | 'unknown';

export type InputModalityFilterKey = 'text' | 'image' | 'video' | 'audio';
export type OutputModalityFilterKey = 'text' | 'image' | 'video' | 'audio' | 'embedding' | 'reranking';

export interface DiscoveryServingHost {
  name: string;
  slug: string;
  providerType: 'Official API' | 'Router' | 'Inference Cloud';
  isOfficialFirstParty: boolean;
  isRouter: boolean;
  isFreeOffer: boolean;
}

export interface CompactEndpointRate {
  host: string;
  hostSlug: string;
  modelId: string | null;
  providerType: 'Official API' | 'Router' | 'Inference Cloud';
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
  latencyMs: number | null;
  evidenceStatus: 'Verified' | 'Estimated' | 'Unavailable';
  sourceUrl: string | null;
  lastVerified: string | null;
  contextWindow: string | null;
  maxOutputTokens: string | null;
  reasoning: boolean | null;
  toolCall: boolean | null;
  structuredOutput: boolean | null;
  isFreeOffer: boolean;
}

export interface DiscoveryCalculatorLink {
  id: string;
  label: string;
  href: string;
  category: StructuredPricingCategory | 'text_tokens';
}

/**
 * Formats a tri-state capability or modality into a clear human label,
 * strictly separating confirmed unsupported from unknown.
 */
export function formatTriStateLabel(state: CapabilitySupportState): string {
  if (state === 'supported') return 'Supported';
  if (state === 'unsupported') return 'Unsupported';
  return 'Unknown';
}

export function formatEntityKindLabel(kind: CanonicalEntityKind): string {
  switch (kind) {
    case 'canonical_model':
      return 'Canonical Model';
    case 'version_snapshot':
      return 'Version Snapshot';
    case 'router_meta':
      return 'Router / Meta';
    case 'gateway_listing':
      return 'Gateway Listing';
    case 'free_offer':
      return 'Free Offer';
  }
}

export function formatLicenseCategoryLabel(category: CanonicalLicenseCategory): string {
  switch (category) {
    case 'open_permissive':
      return 'Open-Source (Permissive)';
    case 'open_restricted':
      return 'Open-Weight (Restricted)';
    case 'closed':
      return 'Proprietary / Closed';
    case 'unknown':
      return 'License Unknown';
  }
}

export function formatSelfHostabilityLabel(status: SelfHostabilityStatus): string {
  switch (status) {
    case 'yes_permissive':
      return 'Self-hostable (Permissive)';
    case 'yes_restricted':
      return 'Self-hostable (Restricted)';
    case 'no':
      return 'Hosted API Only';
    case 'unknown':
      return 'Self-hosting Unknown';
  }
}

export function formatLifecycleLabel(key: CanonicalLifecycleKeyOrUnknown): string {
  switch (key) {
    case 'active':
      return 'Active';
    case 'preview':
      return 'Preview';
    case 'legacy':
      return 'Legacy';
    case 'deprecated':
      return 'Deprecated';
    case 'retired':
      return 'Retired';
    case 'superseded':
      return 'Superseded';
    case 'archived':
      return 'Archived';
    case 'unknown':
      return 'Status Unknown';
  }
}

export function formatEvidenceStatusLabel(status: EvidenceVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'estimated':
      return 'Estimated';
    case 'unverified':
      return 'Unverified';
    case 'contradicted':
      return 'Contradicted';
    case 'unavailable':
      return 'Unavailable';
  }
}

export function formatConfidenceLabel(confidence: EvidenceConfidence): string {
  switch (confidence) {
    case 'high':
      return 'High confidence';
    case 'medium':
      return 'Medium confidence';
    case 'low':
      return 'Low confidence';
    case 'unknown':
      return 'Confidence unknown';
  }
}

export function formatSourceTierLabel(tier: EvidenceSourceTier): string {
  switch (tier) {
    case 'primary':
      return 'Primary source';
    case 'secondary':
      return 'Secondary feed';
    case 'unknown':
      return 'Source unverified';
  }
}

/**
 * Extracts confirmed ('supported') input modalities from the canonical matrix.
 * Unknown and unsupported states are never returned as confirmed support.
 */
export function getSupportedInputModalities(
  modalities: CanonicalModalityMatrix,
): InputModalityFilterKey[] {
  const result: InputModalityFilterKey[] = [];
  if (modalities.text === 'supported') result.push('text');
  if (modalities.imageInput === 'supported') result.push('image');
  if (modalities.videoInput === 'supported') result.push('video');
  if (modalities.speechRecognition === 'supported') result.push('audio');
  return result;
}

/**
 * Extracts confirmed ('supported') output modalities from the canonical matrix.
 * Non-generative models never claim generative text output.
 */
export function getSupportedOutputModalities(
  modalities: CanonicalModalityMatrix,
  isNonGenerative: boolean,
): OutputModalityFilterKey[] {
  const result: OutputModalityFilterKey[] = [];
  if (modalities.text === 'supported' && !isNonGenerative) result.push('text');
  if (modalities.imageGeneration === 'supported') result.push('image');
  if (modalities.videoGeneration === 'supported') result.push('video');
  if (modalities.speechGeneration === 'supported') result.push('audio');
  if (modalities.embeddings === 'supported') result.push('embedding');
  if (modalities.reranking === 'supported') result.push('reranking');
  return result;
}

/**
 * Returns the tri-state support status for a requested input modality.
 */
export function getInputModalityState(
  modalities: CanonicalModalityMatrix,
  key: InputModalityFilterKey,
): CapabilitySupportState {
  switch (key) {
    case 'text':
      return modalities.text;
    case 'image':
      return modalities.imageInput;
    case 'video':
      return modalities.videoInput;
    case 'audio':
      return modalities.speechRecognition;
  }
}

/**
 * Returns the tri-state support status for a requested output modality.
 */
export function getOutputModalityState(
  modalities: CanonicalModalityMatrix,
  isNonGenerative: boolean,
  key: OutputModalityFilterKey,
): CapabilitySupportState {
  switch (key) {
    case 'text':
      if (isNonGenerative) return 'unsupported';
      return modalities.text;
    case 'image':
      return modalities.imageGeneration;
    case 'video':
      return modalities.videoGeneration;
    case 'audio':
      return modalities.speechGeneration;
    case 'embedding':
      return modalities.embeddings;
    case 'reranking':
      return modalities.reranking;
  }
}

/**
 * True ONLY when a model has an explicit, verified $0/$0 token offer or a
 * verified free-offer endpoint/tier — strictly distinct from missing/null prices.
 */
export function isVerifiedFreeTokenOffer(input: {
  pricingUnit: ModelPricingUnit | string;
  inputPer1M: number | null;
  outputPer1M: number | null;
  isFreeOfferTier?: boolean;
  freeOfferEndpointCount?: number;
  pricingStatus?: EvidenceVerificationStatus | 'Verified' | 'Estimated' | 'Unavailable' | string;
}): boolean {
  if (input.isFreeOfferTier || (input.freeOfferEndpointCount ?? 0) > 0) {
    return true;
  }
  if (input.pricingUnit !== 'per_1m_tokens') return false;
  if (input.inputPer1M !== 0 || input.outputPer1M !== 0) return false;
  const status = String(input.pricingStatus ?? '').toLowerCase();
  return status !== 'unavailable' && status !== 'unverified';
}

/**
 * True when both models use the exact same comparable billing unit.
 * Never treats per-image, per-second, per-minute, or per-1M-token units as equivalent.
 */
export function arePricingUnitsComparable(
  unitA: ModelPricingUnit | string | null | undefined,
  unitB: ModelPricingUnit | string | null | undefined,
): boolean {
  if (!unitA || !unitB) return false;
  if (unitA === 'unknown' || unitB === 'unknown') return false;
  return unitA === unitB;
}

/**
 * True when benchmark scores can be meaningfully compared across models.
 */
export function areModalitiesComparable(
  modalityA: ModelModality | string | null | undefined,
  modalityB: ModelModality | string | null | undefined,
): boolean {
  if (!modalityA || !modalityB) return false;
  return modalityA === modalityB;
}

/**
 * Deterministic nullable numeric comparator: null/non-finite values ALWAYS sort
 * last regardless of ascending/descending direction. Never treats null as 0.
 */
export function compareNullableMetric(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: 'asc' | 'desc',
): number {
  const validA = typeof a === 'number' && Number.isFinite(a);
  const validB = typeof b === 'number' && Number.isFinite(b);
  if (!validA && !validB) return 0;
  if (!validA) return 1;
  if (!validB) return -1;
  return direction === 'desc' ? b - a : a - b;
}

/**
 * Standard 3:1 input:output blended rate per 1M tokens for token-billed models only.
 * Returns null if either rate is missing, negative, non-finite, or non-token unit.
 */
export function computeTokenBlended3to1(
  pricingUnit: ModelPricingUnit | string,
  inputPer1M: number | null | undefined,
  outputPer1M: number | null | undefined,
): number | null {
  if (pricingUnit !== 'per_1m_tokens') return null;
  if (
    typeof inputPer1M !== 'number' ||
    !Number.isFinite(inputPer1M) ||
    inputPer1M < 0 ||
    typeof outputPer1M !== 'number' ||
    !Number.isFinite(outputPer1M) ||
    outputPer1M < 0
  ) {
    return null;
  }
  return (3 * inputPer1M + outputPer1M) / 4;
}

/**
 * Returns compatible P05 calculator deep links for a model based on its
 * modality, pricing unit, and verified structured pricing readiness.
 */
export function getCompatibleCalculatorLinksForDiscovery(input: {
  slug: string;
  modality: ModelModality;
  pricingUnit: ModelPricingUnit;
  hasTokenRates: boolean;
  readyCategories: readonly StructuredPricingCategory[];
  isSelfHostable?: boolean;
}): DiscoveryCalculatorLink[] {
  const encoded = encodeURIComponent(input.slug);
  const links: DiscoveryCalculatorLink[] = [];
  const ready = new Set(input.readyCategories);

  if (input.modality === 'text' && input.pricingUnit === 'per_1m_tokens' && input.hasTokenRates) {
    links.push(
      {
        id: 'cost-page',
        label: 'API Cost Calculator',
        href: `/cost/${encoded}`,
        category: 'text_tokens',
      },
      {
        id: 'cache-batch',
        label: 'Cache & Batch',
        href: `/tools/cache-batch-calculator?model=${encoded}`,
        category: 'text_tokens',
      },
      {
        id: 'agent-rag',
        label: 'Agent & RAG',
        href: `/tools/agent-rag-calculator?model=${encoded}`,
        category: 'text_tokens',
      },
      {
        id: 'budget-margin',
        label: 'Budget & Margin',
        href: `/tools/budget-margin-calculator?model=${encoded}`,
        category: 'text_tokens',
      },
    );
    if (input.isSelfHostable) {
      links.push({
        id: 'self-hosting',
        label: 'Self-Hosting vs API',
        href: `/tools/self-hosting-calculator?model=${encoded}`,
        category: 'text_tokens',
      });
    }
  }

  if (ready.has('embeddings')) {
    links.push({
      id: 'embeddings',
      label: 'Embeddings Calculator',
      href: `/tools/embeddings-calculator?model=${encoded}`,
      category: 'embeddings',
    });
  }
  if (ready.has('image')) {
    links.push({
      id: 'image-cost',
      label: 'Image Cost Calculator',
      href: `/tools/image-cost-calculator?model=${encoded}`,
      category: 'image',
    });
  }
  if (ready.has('video')) {
    links.push({
      id: 'video-cost',
      label: 'Video Cost Calculator',
      href: `/tools/video-cost-calculator?model=${encoded}`,
      category: 'video',
    });
  }
  if (ready.has('audio_voice')) {
    links.push({
      id: 'audio-voice',
      label: 'Audio & Voice Calculator',
      href: `/tools/audio-voice-calculator?model=${encoded}`,
      category: 'audio_voice',
    });
  }
  if (ready.has('fine_tuning')) {
    links.push({
      id: 'fine-tuning',
      label: 'Fine-Tuning Calculator',
      href: `/tools/fine-tuning-calculator?model=${encoded}`,
      category: 'fine_tuning',
    });
  }

  return links;
}

/**
 * Shared compact license projection safe for client components.
 */
export interface CompactLicenseSummary {
  rawLicense: string | null;
  category: CanonicalLicenseCategory;
  weightAccess: CanonicalWeightAccess;
  commercialUse: CommercialUseStatus;
  selfHostable: SelfHostabilityStatus;
  nonCommercialOrResearch: boolean;
  isOpenWeightFilterEligible: boolean;
  label: string;
}

/**
 * Shared compact evidence summary safe for client components.
 */
export interface CompactEvidenceSummary {
  overallStatus: EvidenceVerificationStatus;
  overallConfidence: EvidenceConfidence;
  pricingStatus: EvidenceVerificationStatus;
  pricingSourceTier: EvidenceSourceTier;
  pricingSourceUrl: string | null;
  pricingVerifiedDate: string | null;
  benchmarkStatus: EvidenceVerificationStatus;
  benchmarkSourceUrl: string | null;
  speedStatus: EvidenceVerificationStatus;
  ambiguousDailyLimitRaw: string | null;
}

/**
 * Shared canonical identity summary safe for client components.
 */
export interface CompactCanonicalIdentity {
  canonicalModelKey: string;
  canonicalVersionKey: string;
  entityKind: CanonicalEntityKind;
  developerName: string;
  developerSlug: string;
  familyName: string | null;
  familySlug: string | null;
  versionDiscriminator: string;
  snapshotDate: string | null;
  qualifiers: string[];
  isSnapshot: boolean;
  isPreview: boolean;
  isGatewayListing: boolean;
  gatewayHost: string | null;
  hasVerifiedFreeOffer: boolean;
  servingHosts: DiscoveryServingHost[];
}

export interface CompactCapabilitySummary {
  modalities: CanonicalModalityMatrix;
  capabilities: CanonicalCapabilityMatrix;
  useCases: CanonicalUseCaseId[];
  unsupportedUseCases: CanonicalUseCaseId[];
}
