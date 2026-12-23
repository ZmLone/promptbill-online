// Model Alternatives & Trade-Off Evaluation Engine (P03-03 & P03-04).
//
// Evaluates active compatible alternatives for any target model with explicit
// cost, benchmark quality, speed, context, access/license, and tri-state
// required-capability trade-offs. Never implies equivalent task success
// without evaluation, never compares incompatible billing units, and never
// treats missing prices as $0.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import type { EndpointSelectionMode } from './endpointPricing.ts';
import {
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
  type CompareWorkloadInput,
  type EvaluatedCompareModel,
} from './compareEngine.ts';
import {
  areModalitiesComparable,
  arePricingUnitsComparable,
  compareNullableMetric,
  formatLicenseCategoryLabel,
} from './discoveryFoundation.ts';
import type { CapabilitySupportState } from './modelCapabilities.ts';

export type AlternativeFilterPreset =
  | 'all'
  | 'cheaper'
  | 'open_weight'
  | 'faster'
  | 'longer_context'
  | 'same_or_higher_score';

export interface CapabilityTradeoffGap {
  capability: 'tools' | 'structuredOutput' | 'reasoning' | 'caching' | 'batch';
  label: string;
  targetState: CapabilitySupportState;
  candidateState: CapabilitySupportState;
  severity: 'downgrade' | 'unknown';
}

export interface EvaluatedAlternative {
  candidate: EvaluatedCompareModel;
  isDirectSuccessor: boolean;
  sameDeveloper: boolean;
  samePricingUnit: boolean;
  sameModality: boolean;
  /** Exact monthly cost difference (candidate - target), null if either unpriced or incompatible units */
  monthlyCostDeltaUsd: number | null;
  /** Exact % cost change ((candidate - target) / target * 100), negative means cheaper */
  costDeltaPercent: number | null;
  /** Exact composite score difference (candidate - target), null if unmeasured or cross-modality */
  scoreDelta: number | null;
  /** Exact throughput difference (candidate - target), null if either unmeasured */
  speedDeltaTokPerSec: number | null;
  /** Context window difference in tokens, null if either unknown */
  contextDeltaTokens: number | null;
  /** Capabilities supported on the target that are unsupported or unknown on the candidate */
  capabilityGaps: CapabilityTradeoffGap[];
  /** Human-readable advantages & caveats */
  advantages: string[];
  tradeoffs: string[];
  /** Explicit check: cheaper claims require same workload, compatible units, and sufficient compatibility evidence */
  qualifiesAsCheaperAlternative: boolean;
}

const CHECKED_CAPS: {
  key: CapabilityTradeoffGap['capability'];
  label: string;
}[] = [
  { key: 'tools', label: 'Tool Calling' },
  { key: 'structuredOutput', label: 'Structured Output' },
  { key: 'reasoning', label: 'Reasoning' },
  { key: 'caching', label: 'Prompt Caching' },
  { key: 'batch', label: 'Batch API' },
];

export const DEFAULT_ALTERNATIVES_WORKLOAD: CompareWorkloadInput = {
  monthlyInputTokens: 35_000_000, // 10,000 calls/mo * 3,500 in
  monthlyOutputTokens: 5_000_000, // 10,000 calls/mo * 500 out
  inputTokensPerCall: 3_500,
  outputTokensPerCall: 500,
  cacheHitPercent: 0,
  batchPercent: 0,
};

/**
 * Selects a compact candidate pool (server-side) of actively tracked models
 * eligible as alternatives for a target model so static /alternatives/[slug]
 * pages remain lightweight while preserving rich interactive filtering.
 */
export function selectAlternativeCandidatePool(
  target: CompareModelProjection,
  allModels: readonly CompareModelProjection[],
  limit = 16,
): CompareModelProjection[] {
  const activePool = allModels.filter(
    (m) => m.slug !== target.slug && m.isActiveLifecycle,
  );

  // Direct successor is always included first if present
  const directSuccessor = target.successorSlug
    ? activePool.find((m) => m.slug === target.successorSlug) ?? null
    : null;

  // Prefer same modality & compatible billing unit
  const compatible = activePool.filter(
    (m) =>
      m.slug !== directSuccessor?.slug &&
      areModalitiesComparable(target.modality, m.modality) &&
      arePricingUnitsComparable(target.pricingUnit, m.pricingUnit),
  );

  const targetEval = evaluateModelForCompareWorkload(
    target,
    DEFAULT_ALTERNATIVES_WORKLOAD,
    'cheapest',
  );
  const scored = compatible.map((m) => {
    const ev = evaluateModelForCompareWorkload(m, DEFAULT_ALTERNATIVES_WORKLOAD, 'cheapest');
    let relevance = 0;
    // Overlap in canonical use cases
    const sharedUseCases = m.useCases.filter((u) => target.useCases.includes(u)).length;
    relevance += sharedUseCases * 15;
    // Close benchmark score or higher
    if (typeof target.score === 'number' && typeof m.score === 'number') {
      const diff = m.score - target.score;
      relevance += diff >= -5 ? 25 - Math.min(20, Math.abs(diff)) : 5;
    } else if (typeof m.score === 'number') {
      relevance += 10;
    }
    // Cheaper on reference workload
    if (
      targetEval.activeEndpoint.monthlyCost !== null &&
      ev.activeEndpoint.monthlyCost !== null &&
      ev.activeEndpoint.monthlyCost < targetEval.activeEndpoint.monthlyCost
    ) {
      relevance += 18;
    }
    // Open-weight alternative diversity bonus
    if (m.licenseCategory === 'open_permissive' || m.licenseCategory === 'open_restricted') {
      relevance += 8;
    }
    // Different developer diversity bonus
    if (m.providerSlug !== target.providerSlug) {
      relevance += 6;
    }
    return { model: m, relevance, score: m.score, cost: ev.activeEndpoint.monthlyCost };
  });

  scored.sort((a, b) => {
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    const cmpScore = compareNullableMetric(a.score, b.score, 'desc');
    if (cmpScore !== 0) return cmpScore;
    const cmpCost = compareNullableMetric(a.cost, b.cost, 'asc');
    if (cmpCost !== 0) return cmpCost;
    return a.model.slug.localeCompare(b.model.slug);
  });

  const selected: CompareModelProjection[] = [];
  if (directSuccessor) selected.push(directSuccessor);
  for (const entry of scored) {
    if (selected.length >= limit) break;
    selected.push(entry.model);
  }
  return selected;
}

/**
 * Evaluates all alternative candidates against the target model on the exact
 * same workload and endpoint policy, returning explicit trade-offs and
 * capability compatibility gaps.
 */
export function evaluateAlternatives(
  target: CompareModelProjection,
  candidates: readonly CompareModelProjection[],
  options: {
    workload: CompareWorkloadInput;
    endpointMode: EndpointSelectionMode;
    preset?: AlternativeFilterPreset;
    requireAllTargetCapabilities?: boolean;
  },
): {
  evaluatedTarget: EvaluatedCompareModel;
  alternatives: EvaluatedAlternative[];
} {
  const evaluatedTarget = evaluateModelForCompareWorkload(
    target,
    options.workload,
    options.endpointMode,
  );
  const preset = options.preset ?? 'all';

  const evaluated: EvaluatedAlternative[] = candidates
    .filter((c) => c.slug !== target.slug && c.isActiveLifecycle)
    .map((candidateModel) => {
      const candidate = evaluateModelForCompareWorkload(
        candidateModel,
        options.workload,
        options.endpointMode,
      );
      const isDirectSuccessor = Boolean(
        target.successorSlug && candidateModel.slug === target.successorSlug,
      );
      const sameDeveloper = candidateModel.providerSlug === target.providerSlug;
      const samePricingUnit = arePricingUnitsComparable(
        target.pricingUnit,
        candidateModel.pricingUnit,
      );
      const sameModality = areModalitiesComparable(target.modality, candidateModel.modality);

      // Exact cost delta ONLY when same compatible billing unit & both priced
      const targetCost = evaluatedTarget.activeEndpoint.monthlyCost;
      const candCost = candidate.activeEndpoint.monthlyCost;
      const monthlyCostDeltaUsd =
        samePricingUnit && targetCost !== null && candCost !== null
          ? candCost - targetCost
          : null;
      const costDeltaPercent =
        monthlyCostDeltaUsd !== null && targetCost !== null && targetCost > 0
          ? (monthlyCostDeltaUsd / targetCost) * 100
          : null;

      const scoreDelta =
        sameModality && typeof target.score === 'number' && typeof candidateModel.score === 'number'
          ? candidateModel.score - target.score
          : null;

      const speedDeltaTokPerSec =
        sameModality &&
        evaluatedTarget.activeEndpoint.tokPerSec !== null &&
        candidate.activeEndpoint.tokPerSec !== null
          ? candidate.activeEndpoint.tokPerSec - evaluatedTarget.activeEndpoint.tokPerSec
          : null;

      const contextDeltaTokens =
        evaluatedTarget.contextTokens !== null && candidate.contextTokens !== null
          ? candidate.contextTokens - evaluatedTarget.contextTokens
          : null;

      // Capability compatibility check: every capability confirmed on target must be verified on candidate
      const capabilityGaps: CapabilityTradeoffGap[] = [];
      for (const cap of CHECKED_CAPS) {
        const targetState = target.canonicalCapabilities[cap.key];
        const candState = candidateModel.canonicalCapabilities[cap.key];
        if (targetState === 'supported' && candState !== 'supported') {
          capabilityGaps.push({
            capability: cap.key,
            label: cap.label,
            targetState,
            candidateState: candState,
            severity: candState === 'unsupported' ? 'downgrade' : 'unknown',
          });
        }
      }

      const hasHardDowngrade = capabilityGaps.some((g) => g.severity === 'downgrade');
      const qualifiesAsCheaperAlternative =
        sameModality &&
        samePricingUnit &&
        monthlyCostDeltaUsd !== null &&
        monthlyCostDeltaUsd < -0.0001 &&
        !hasHardDowngrade &&
        (contextDeltaTokens === null || contextDeltaTokens >= 0);

      const advantages: string[] = [];
      const tradeoffs: string[] = [];

      if (isDirectSuccessor) {
        advantages.push('Reviewed direct canonical successor');
      }
      if (monthlyCostDeltaUsd !== null && monthlyCostDeltaUsd < -0.0001) {
        advantages.push(
          costDeltaPercent !== null
            ? `${Math.abs(Math.round(costDeltaPercent))}% lower cost on this workload`
            : 'Lower estimated cost on this workload',
        );
      } else if (monthlyCostDeltaUsd !== null && monthlyCostDeltaUsd > 0.0001) {
        tradeoffs.push(
          costDeltaPercent !== null
            ? `${Math.round(costDeltaPercent)}% higher cost on this workload`
            : 'Higher estimated cost on this workload',
        );
      } else if (!samePricingUnit) {
        tradeoffs.push('Different billing unit — direct cost comparison unavailable.');
      } else if (candCost === null) {
        tradeoffs.push('Pricing unavailable on active endpoint (never assumed free).');
      }

      if (scoreDelta !== null) {
        if (scoreDelta > 0.05) {
          advantages.push(`+${scoreDelta.toFixed(1)} composite benchmark points`);
        } else if (scoreDelta < -0.05) {
          tradeoffs.push(`${scoreDelta.toFixed(1)} composite benchmark points vs ${target.name}`);
        }
      } else {
        tradeoffs.push('Comparable benchmark score unavailable for one or both models.');
      }

      if (speedDeltaTokPerSec !== null) {
        if (speedDeltaTokPerSec >= 10) {
          advantages.push(`+${Math.round(speedDeltaTokPerSec)} tok/s faster measured output`);
        } else if (speedDeltaTokPerSec <= -10) {
          tradeoffs.push(`${Math.round(speedDeltaTokPerSec)} tok/s slower measured output`);
        }
      }

      if (contextDeltaTokens !== null) {
        if (contextDeltaTokens > 0) {
          advantages.push(`Larger context window (${candidateModel.contextWindow})`);
        } else if (contextDeltaTokens < 0) {
          tradeoffs.push(
            `Smaller context window (${candidateModel.contextWindow ?? 'Unknown'} vs ${target.contextWindow ?? 'Unknown'})`,
          );
        }
      } else if (candidate.contextTokens === null) {
        tradeoffs.push('Context window size is unknown.');
      }

      if (
        candidateModel.licenseCategory === 'open_permissive' &&
        target.licenseCategory === 'closed'
      ) {
        advantages.push(`Open-source weights (${candidateModel.licenseLabel ?? 'permissive'})`);
      } else if (
        candidateModel.licenseCategory === 'open_restricted' &&
        target.licenseCategory === 'closed'
      ) {
        advantages.push('Open weights available (check restricted license terms)');
      } else if (
        candidateModel.licenseCategory === 'closed' &&
        target.licenseCategory !== 'closed'
      ) {
        tradeoffs.push(`Proprietary hosted API (${formatLicenseCategoryLabel(candidateModel.licenseCategory)})`);
      }

      for (const gap of capabilityGaps) {
        tradeoffs.push(
          gap.severity === 'downgrade'
            ? `${gap.label} confirmed unsupported (target supports it)`
            : `${gap.label} support is unknown (verify before migrating)`,
        );
      }

      if (candidate.activeEndpoint.isFreeOffer) {
        tradeoffs.push('Verified $0 free offer — check rate limits and data retention policies.');
      }

      return {
        candidate,
        isDirectSuccessor,
        sameDeveloper,
        samePricingUnit,
        sameModality,
        monthlyCostDeltaUsd,
        costDeltaPercent,
        scoreDelta,
        speedDeltaTokPerSec,
        contextDeltaTokens,
        capabilityGaps,
        advantages,
        tradeoffs,
        qualifiesAsCheaperAlternative,
      };
    });

  const filtered = evaluated.filter((alt) => {
    if (options.requireAllTargetCapabilities && alt.capabilityGaps.length > 0) {
      return false;
    }
    if (preset === 'cheaper') {
      return alt.monthlyCostDeltaUsd !== null && alt.monthlyCostDeltaUsd < -0.0001;
    }
    if (preset === 'open_weight') {
      return (
        alt.candidate.model.licenseCategory === 'open_permissive' ||
        alt.candidate.model.licenseCategory === 'open_restricted'
      );
    }
    if (preset === 'faster') {
      return alt.speedDeltaTokPerSec !== null && alt.speedDeltaTokPerSec > 0;
    }
    if (preset === 'longer_context') {
      return alt.contextDeltaTokens !== null && alt.contextDeltaTokens >= 0;
    }
    if (preset === 'same_or_higher_score') {
      return alt.scoreDelta !== null && alt.scoreDelta >= 0;
    }
    return true;
  });

  // Deterministic ordering: direct successor first, then preset-appropriate sort, then slug
  filtered.sort((a, b) => {
    if (a.isDirectSuccessor !== b.isDirectSuccessor) return a.isDirectSuccessor ? -1 : 1;
    if (preset === 'cheaper') {
      const cmp = compareNullableMetric(
        a.candidate.activeEndpoint.monthlyCost,
        b.candidate.activeEndpoint.monthlyCost,
        'asc',
      );
      if (cmp !== 0) return cmp;
    } else if (preset === 'faster') {
      const cmp = compareNullableMetric(
        a.candidate.activeEndpoint.tokPerSec,
        b.candidate.activeEndpoint.tokPerSec,
        'desc',
      );
      if (cmp !== 0) return cmp;
    } else if (preset === 'longer_context') {
      const cmp = compareNullableMetric(
        a.candidate.contextTokens,
        b.candidate.contextTokens,
        'desc',
      );
      if (cmp !== 0) return cmp;
    } else {
      // Default balanced: fewer hard downgrades first, then composite score, then lower cost
      const aDown = a.capabilityGaps.filter((g) => g.severity === 'downgrade').length;
      const bDown = b.capabilityGaps.filter((g) => g.severity === 'downgrade').length;
      if (aDown !== bDown) return aDown - bDown;
      const cmpScore = compareNullableMetric(
        a.candidate.model.score,
        b.candidate.model.score,
        'desc',
      );
      if (cmpScore !== 0) return cmpScore;
      const cmpCost = compareNullableMetric(
        a.candidate.activeEndpoint.monthlyCost,
        b.candidate.activeEndpoint.monthlyCost,
        'asc',
      );
      if (cmpCost !== 0) return cmpCost;
    }
    return a.candidate.model.slug.localeCompare(b.candidate.model.slug);
  });

  return {
    evaluatedTarget,
    alternatives: filtered,
  };
}
