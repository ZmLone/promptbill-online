import { getAllLiveRegistryRecords, type LiveModelRecord } from './liveRegistryBridge';
import { isActivelyTrackedModel } from './catalogClient';

export const LIVE_REVALIDATE_SECONDS = 60;

export interface FreshnessSummary {
  /** Full visible catalog size across all lifecycle statuses. */
  totalModels: number;
  /** Currently-active subset size (rankings and recommendation pools). */
  activeModels: number;
  /** Every source record retained in the registry (includes inactive). */
  registryRecords: number;
  verifiedPricingCount: number;
  estimatedPricingCount: number;
  unavailablePricingCount: number;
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
  let estimatedPricingCount = 0;
  let unavailablePricingCount = 0;
  let latestVerifiedDate: string | null = null;

  for (const r of records) {
    const status = r.pricingProvenance?.status;
    if (status === 'Verified') {
      verifiedPricingCount += 1;
      const checked = r.pricingProvenance?.lastVerified;
      if (typeof checked === 'string' && checked.trim().length > 0) {
        if (!latestVerifiedDate || checked > latestVerifiedDate) {
          latestVerifiedDate = checked;
        }
      }
    } else if (status === 'Estimated') {
      estimatedPricingCount += 1;
    } else {
      unavailablePricingCount += 1;
    }
  }

  return {
    totalModels: records.length,
    activeModels: allRecords.filter(isActivelyTrackedModel).length,
    registryRecords: allRecords.length,
    verifiedPricingCount,
    estimatedPricingCount,
    unavailablePricingCount,
    latestVerifiedDate,
  };
}
