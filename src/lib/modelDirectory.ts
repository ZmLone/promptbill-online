import type { CanonicalEntityKind } from './canonicalIdentity.ts';
import type {
  CanonicalLifecycleKeyOrUnknown,
  DiscoveryServingHost,
  InputModalityFilterKey,
  OutputModalityFilterKey,
} from './discoveryFoundation.ts';
import type {
  EvidenceConfidence,
  EvidenceSourceTier,
  EvidenceVerificationStatus,
} from './evidenceProvenance.ts';
import type { CapabilitySupportState } from './modelCapabilities.ts';
import type { CanonicalLicenseCategory, SelfHostabilityStatus } from './modelLicense.ts';
import type { ModelModality, ModelPricingUnit } from './modelTypes.ts';
import type { CanonicalUseCaseId } from './modelUseCases.ts';
import type { ModelAlias } from './catalogClient.ts';

export interface DirectoryModel {
  id: string;
  slug: string;
  name: string;
  /** Developer / creator lab display name. */
  provider: string;
  /** Developer / creator lab slug. */
  providerSlug: string;
  family: string | null;
  familySlug: string | null;
  entityKind: CanonicalEntityKind;
  canonicalModelKey: string;
  snapshotDate: string | null;
  /** Distinct serving providers / API hosts / routers hosting this model. */
  servingHosts: DiscoveryServingHost[];
  modalities: ModelModality[];
  primaryModality: ModelModality;
  inputModalities: InputModalityFilterKey[];
  outputModalities: OutputModalityFilterKey[];
  useCases: CanonicalUseCaseId[];
  contextWindow: string | null;
  contextTokens: number | null;
  maxOutputTokens: string | null;
  pricingUnit: ModelPricingUnit;
  inputPer1M: number | null;
  outputPer1M: number | null;
  blended3to1: number | null;
  /** True ONLY for verified $0/$0 or explicit free-offer endpoints, never missing prices. */
  hasVerifiedFreeOffer: boolean;
  hostingProviderCount: number;
  score: number | null;
  co: number | null;
  re: number | null;
  tokPerSec: number | null;
  scorePerDollar: number | null;
  /** Legacy weight access preserved for URL/filter compatibility. */
  access: 'Open' | 'Closed' | 'Unknown';
  licenseCategory: CanonicalLicenseCategory;
  licenseLabel: string | null;
  selfHostable: SelfHostabilityStatus;
  isOpenWeight: boolean;
  /** Tri-state capabilities preserving supported vs unsupported vs unknown. */
  reasoningState: CapabilitySupportState;
  toolCallState: CapabilitySupportState;
  structuredOutputState: CapabilitySupportState;
  batchState: CapabilitySupportState;
  cachingState: CapabilitySupportState;
  lifecycleStatus: string | null;
  lifecycleKey: CanonicalLifecycleKeyOrUnknown;
  isActiveLifecycle: boolean;
  successorSlug: string | null;
  evidenceStatus: EvidenceVerificationStatus;
  evidenceConfidence: EvidenceConfidence;
  pricingSourceTier: EvidenceSourceTier;
  /** Canonical aliases (archived/variant records resolving to this keeper). */
  aliases?: ModelAlias[];
}
