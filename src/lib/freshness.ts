import modelsJson from '../data/models.json';
import { type LiveModelRecord } from './liveRegistryBridge';
import { isActivelyTrackedModel } from './catalogClient';

export const LIVE_REVALIDATE_SECONDS = 60;

export interface FreshnessSummary {
  /** Actively-tracked public catalog size — the count shown site-wide. */
  totalModels: number;
  /** Every source record retained in the registry (includes inactive). */
  registryRecords: number;
  verifiedPricingCount: number;
  estimatedPricingCount: number;
  unavailablePricingCount: number;
  latestVerifiedDate: string | null;
}

export function getLiveModelsData(): LiveModelRecord[] {
  return Array.isArray(modelsJson) ? (modelsJson as unknown as LiveModelRecord[]) : [];
}

export function getRegistryFreshnessSummary(): FreshnessSummary {
  const allRecords = getLiveModelsData();
  // Public counts describe the actively-tracked catalog only; inactive
  // (Deprecated / Retired / Superseded) records are kept solely so their
  // old URLs can redirect to a successor.
  const records = allRecords.filter(isActivelyTrackedModel);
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
    registryRecords: allRecords.length,
    verifiedPricingCount,
    estimatedPricingCount,
    unavailablePricingCount,
    latestVerifiedDate,
  };
}
