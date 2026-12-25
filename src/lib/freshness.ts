import { getAllLiveRegistryRecords, type LiveModelRecord } from './liveRegistryBridge';
import { isActivelyTrackedModel } from './catalogClient';
import { buildCanonicalEvidenceProfile } from './evidenceProvenance';

export const LIVE_REVALIDATE_SECONDS = 60;

export interface FreshnessSummary {
  /** Full visible catalog size across all lifecycle statuses. */
  totalModels: number;
  /** Currently-active subset size (rankings and recommendation pools). */
  activeModels: number;
  /** Every source record retained in the registry (includes inactive). */
  registryRecords: number;
  verifiedPricingCount: number;
  primaryVerifiedPricingCount: number;
  secondaryVerifiedPricingCount: number;
  estimatedPricingCount: number;
  unavailablePricingCount: number;
  verifiedBenchmarkCount: number;
  estimatedBenchmarkCount: number;
  verifiedSpeedCount: number;
  estimatedSpeedCount: number;
  latestVerifiedDate: string | null;
}

/** Returns live registry model records (works identically in Node build and Cloudflare Workers). */
export function getLiveModelsData(): LiveModelRecord[] {
  return getAllLiveRegistryRecords();
}

export function getRegistryFreshnessSummary(): FreshnessSummary {
  const allRecords = getLiveModelsData();
  // Counts span the full visible catalog (every lifecycle status);
  // activeModels reports the currently-active subset for rankings.
  const records = allRecords;
  let verifiedPricingCount = 0;
  let primaryVerifiedPricingCount = 0;
  let secondaryVerifiedPricingCount = 0;
  let estimatedPricingCount = 0;
  let unavailablePricingCount = 0;
  let verifiedBenchmarkCount = 0;
  let estimatedBenchmarkCount = 0;
  let verifiedSpeedCount = 0;
  let estimatedSpeedCount = 0;
  let latestVerifiedDate: string | null = null;

  for (const r of records) {
    const profile = buildCanonicalEvidenceProfile(
      r as unknown as Parameters<typeof buildCanonicalEvidenceProfile>[0]
    );
    const pricing = profile.fields.pricing;
    if (pricing.verificationStatus === 'verified') {
      verifiedPricingCount += 1;
      if (pricing.sourceTier === 'primary') primaryVerifiedPricingCount += 1;
      else secondaryVerifiedPricingCount += 1;
      const checked = pricing.verificationDate;
      if (typeof checked === 'string' && checked.trim().length > 0) {
        if (!latestVerifiedDate || checked > latestVerifiedDate) {
          latestVerifiedDate = checked;
        }
      }
    } else if (pricing.verificationStatus === 'estimated') {
      estimatedPricingCount += 1;
    } else {
      unavailablePricingCount += 1;
    }

    const benchmarks = profile.fields.benchmarks;
    if (benchmarks.verificationStatus === 'verified') verifiedBenchmarkCount += 1;
    else if (benchmarks.verificationStatus === 'estimated') estimatedBenchmarkCount += 1;

    const speed = profile.fields.speed;
    if (speed.verificationStatus === 'verified') verifiedSpeedCount += 1;
    else if (speed.verificationStatus === 'estimated') estimatedSpeedCount += 1;
  }

  return {
    totalModels: records.length,
    activeModels: allRecords.filter(isActivelyTrackedModel).length,
    registryRecords: records.length,
    verifiedPricingCount,
    primaryVerifiedPricingCount,
    secondaryVerifiedPricingCount,
    estimatedPricingCount,
    unavailablePricingCount,
    verifiedBenchmarkCount,
    estimatedBenchmarkCount,
    verifiedSpeedCount,
    estimatedSpeedCount,
    latestVerifiedDate,
  };
}
