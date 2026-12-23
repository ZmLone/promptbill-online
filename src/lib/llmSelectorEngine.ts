// Intelligent Model Finder & Workload Recommendation Engine (P03-01 / Task 3).
//
// Strictly separates hard eligibility constraints from soft ranking preferences,
// explains every exclusion and qualification, reuses pricingEngine.ts +
// workloadValue math, never treats unknown capabilities as confirmed support,
// never treats missing prices as free, and never silently recommends inactive
// (deprecated/retired/superseded) models for new workloads.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import { calculateModelCost } from './pricingEngine.ts';
import type { EndpointSelectionMode } from './endpointPricing.ts';
import {
  compareNullableMetric,
  formatEntityKindLabel,
  formatLicenseCategoryLabel,
  formatLifecycleLabel,
  getInputModalityState,
  getOutputModalityState,
  type CompactEndpointRate,
  type InputModalityFilterKey,
  type OutputModalityFilterKey,
} from './discoveryFoundation.ts';
import type { LlmSelectorModel } from './llmSelectorData.ts';
import { CANONICAL_USE_CASE_METADATA, type CanonicalUseCaseId } from './modelUseCases.ts';
import type { CapabilitySupportState } from './modelCapabilities.ts';

export type SelectorPrimaryUseCase = 'all' | 'fast' | CanonicalUseCaseId;
export type SelectorSortMode = 'best' | 'value' | 'price' | 'speed';
export type SelectorLicenseConstraint =
  | 'any'
  | 'open_any'
  | 'open_permissive'
  | 'self_host_permissive'
  | 'self_host_any';
export type SelectorLifecyclePolicy = 'active_only' | 'include_legacy' | 'include_all_with_warnings';
export type SelectorRequiredCapability =
  | 'tools'
  | 'structuredOutput'
  | 'reasoning'
  | 'caching'
  | 'batch';

export interface SelectorRequirements {
  /** Soft preference (or primary use-case focus) — does not exclude unknown use cases unless strictly unsupported */
  useCase: SelectorPrimaryUseCase;
  /** Hard constraints: every required input modality must be confirmed 'supported' */
  requiredInputs: InputModalityFilterKey[];
  /** Hard constraints: every required output modality must be confirmed 'supported' */
  requiredOutputs: OutputModalityFilterKey[];
  /** Hard constraints: every required capability must be confirmed 'supported' */
  requiredCapabilities: SelectorRequiredCapability[];
  /** Workload volume & shape */
  monthlyCalls: number;
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  cacheHitPercent: number;
  batchPercent: number;
  /** Hard constraints: budget & price caps (null = no cap) */
  maxMonthlyBudgetUsd: number | null;
  maxOutputPricePer1M: number | null;
  /** Hard constraint: minimum context window tokens (0 = only request fit) */
  minContextTokens: number;
  /** Hard constraint: minimum composite or task benchmark score (0 = allow unscored) */
  minScore: number;
  /** Hard constraint: minimum measured throughput tok/s (0 = allow unmeasured) */
  minSpeedTokPerSec: number;
  /** Hard constraint: license & self-hosting eligibility */
  licenseRequirement: SelectorLicenseConstraint;
  /** Hard constraint: lifecycle eligibility (default excludes deprecated/retired/superseded/archived) */
  lifecyclePolicy: SelectorLifecyclePolicy;
  /** Endpoint routing preference */
  endpointMode: EndpointSelectionMode;
  /** Optional hard developer filter ('all' = any developer) */
  developerFilter: string;
  /** Optional hard serving provider filter ('all' = any host) */
  servingHostFilter: string;
  /** Optional soft preference for developer or serving host (boosts tie/balanced rank without excluding) */
  preferredProviderSlug: string;
  /** Deterministic ranking mode */
  sortMode: SelectorSortMode;
}

export const DEFAULT_SELECTOR_REQUIREMENTS: SelectorRequirements = {
  useCase: 'all',
  requiredInputs: ['text'],
  requiredOutputs: ['text'],
  requiredCapabilities: [],
  monthlyCalls: 50_000,
  inputTokensPerCall: 3_500,
  outputTokensPerCall: 500,
  cacheHitPercent: 0,
  batchPercent: 0,
  maxMonthlyBudgetUsd: null,
  maxOutputPricePer1M: 40,
  minContextTokens: 0,
  minScore: 0,
  minSpeedTokPerSec: 0,
  licenseRequirement: 'any',
  lifecyclePolicy: 'active_only',
  endpointMode: 'cheapest',
  developerFilter: 'all',
  servingHostFilter: 'all',
  preferredProviderSlug: 'all',
  sortMode: 'best',
};

export type ExclusionReasonCode =
  | 'lifecycle_inactive'
  | 'incompatible_input_modality'
  | 'incompatible_output_modality'
  | 'missing_capability_support'
  | 'context_too_small_or_unknown'
  | 'missing_or_incompatible_pricing'
  | 'over_output_price_cap'
  | 'over_monthly_budget'
  | 'license_ineligible'
  | 'provider_mismatch'
  | 'below_min_score'
  | 'below_min_speed'
  | 'use_case_unsupported';

export interface ExclusionRecord {
  slug: string;
  name: string;
  reasons: ExclusionReasonCode[];
  primaryReason: ExclusionReasonCode;
}

export interface ExclusionSummaryEntry {
  code: ExclusionReasonCode;
  label: string;
  count: number;
}

export interface EvaluatedEndpointChoice {
  host: string;
  providerType: 'Official API' | 'Router' | 'Inference Cloud';
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
  latencyMs: number | null;
  monthlyTotalCost: number | null;
  costPer1000Calls: number | null;
  hasPricingData: boolean;
  longContextApplied: boolean;
  isFreeOffer: boolean;
}

export interface SelectorRecommendation {
  model: LlmSelectorModel;
  endpoint: EvaluatedEndpointChoice;
  relevantBenchmark: {
    label: string;
    score: number | null;
  };
  /** Workload value = relevantScore / costPer1000Calls (reusing shared workloadValue math) */
  workloadValueScore: number | null;
  /** True when the model's canonical use-case profile explicitly supports the requested primary use case */
  canonicalUseCaseMatch: boolean;
  /** True when the model matches the user's soft preferred developer/serving host */
  matchesPreferredProvider: boolean;
  qualificationReasons: string[];
  tradeoffs: string[];
  warnings: string[];
}

export interface SelectorEvaluationResult {
  recommendations: SelectorRecommendation[];
  excluded: ExclusionRecord[];
  exclusionSummary: ExclusionSummaryEntry[];
  totalEvaluated: number;
}

export const EXCLUSION_REASON_LABELS: Record<ExclusionReasonCode, string> = {
  lifecycle_inactive: 'Deprecated, retired, superseded, or legacy lifecycle status',
  incompatible_input_modality: 'Missing confirmed required input modality',
  incompatible_output_modality: 'Incompatible or unconfirmed required output modality',
  missing_capability_support: 'Required capability unsupported or unknown',
  context_too_small_or_unknown: 'Context window smaller than required or unknown',
  missing_or_incompatible_pricing: 'Missing token pricing or non-token billing unit',
  over_output_price_cap: 'Output price exceeds max cap',
  over_monthly_budget: 'Estimated monthly workload cost exceeds budget',
  license_ineligible: 'Does not meet license or self-hosting requirement',
  provider_mismatch: 'Does not match selected developer or serving provider',
  below_min_score: 'Below minimum benchmark score or score unmeasured',
  below_min_speed: 'Below minimum throughput or speed unmeasured',
  use_case_unsupported: 'Explicitly marked unsupported for the selected use case',
};

function evaluateBestEndpointForSelector(
  model: LlmSelectorModel,
  req: SelectorRequirements,
): EvaluatedEndpointChoice {
  const callsPerDay = Math.max(1, req.monthlyCalls || 1000) / 30;
  const calcInput = {
    inputTokensPerCall: req.inputTokensPerCall,
    outputTokensPerCall: model.isNonGenerative ? 0 : req.outputTokensPerCall,
    reasoningTokensPerCall: 0,
    callsPerDay,
    cacheHitPercent: req.cacheHitPercent,
    cacheWriteSharePercent: 0,
    batchPercent: req.batchPercent,
    retriesPercent: 0,
  };

  const evaluateOne = (ep?: CompactEndpointRate): EvaluatedEndpointChoice => {
    const inputPer1M = ep ? (ep.inputPer1M ?? model.inputPer1M) : model.inputPer1M;
    const outputPer1M = ep ? (ep.outputPer1M ?? model.outputPer1M) : model.outputPer1M;
    const cachedInputPer1M = ep
      ? (ep.cachedInputPer1M !== undefined ? ep.cachedInputPer1M : model.cachedInputPer1M)
      : model.cachedInputPer1M;
    const cacheWritePer1M = ep
      ? (ep.cacheWritePer1M !== undefined ? ep.cacheWritePer1M : model.cacheWritePer1M)
      : model.cacheWritePer1M;
    const batchDiscount = ep
      ? (ep.batchDiscount !== undefined ? ep.batchDiscount : model.batchDiscount)
      : model.batchDiscount;
    const tokPerSec = !model.isNonGenerative
      ? (ep?.tokPerSec ?? model.tokPerSec ?? null)
      : null;

    if (model.pricingUnit !== 'per_1m_tokens' || inputPer1M === null || outputPer1M === null) {
      return {
        host: ep?.host ?? `${model.provider} API`,
        providerType: ep?.providerType ?? 'Official API',
        inputPer1M: model.pricingUnit === 'per_1m_tokens' ? inputPer1M : null,
        outputPer1M: model.pricingUnit === 'per_1m_tokens' ? outputPer1M : null,
        cachedInputPer1M: model.pricingUnit === 'per_1m_tokens' ? cachedInputPer1M : null,
        batchDiscount,
        tokPerSec,
        latencyMs: ep?.latencyMs ?? null,
        monthlyTotalCost: null,
        costPer1000Calls: null,
        hasPricingData: false,
        longContextApplied: false,
        isFreeOffer: Boolean(ep?.isFreeOffer || model.hasVerifiedFreeOffer),
      };
    }

    const breakdown = calculateModelCost(
      {
        id: model.id,
        name: model.name,
        provider: model.provider,
        inputPer1M,
        outputPer1M,
        cachedInputPer1M,
        cacheWritePer1M,
        batchDiscount,
        longContextThresholdTokens: model.longContextThresholdTokens,
        longContextMultiplierInput: model.longContextMultiplierInput,
        longContextMultiplierOutput: model.longContextMultiplierOutput,
        contextWindow: model.contextWindow,
        score: model.score,
        qualityScore: model.qualityScore,
      },
      calcInput,
    );

    const monthlyTotalCost =
      breakdown.hasPricingData && typeof breakdown.monthlyTotalCost === 'number'
        ? breakdown.monthlyTotalCost
        : null;
    const costPer1000Calls =
      monthlyTotalCost !== null && req.monthlyCalls > 0
        ? (monthlyTotalCost / req.monthlyCalls) * 1000
        : breakdown.hasPricingData && typeof breakdown.costPer1KCalls === 'number'
          ? breakdown.costPer1KCalls
          : null;
    const longContextApplied =
      typeof model.longContextThresholdTokens === 'number' &&
      model.longContextThresholdTokens > 0 &&
      req.inputTokensPerCall > model.longContextThresholdTokens;

    return {
      host: ep?.host ?? `${model.provider} API`,
      providerType: ep?.providerType ?? 'Official API',
      inputPer1M,
      outputPer1M,
      cachedInputPer1M,
      batchDiscount,
      tokPerSec,
      latencyMs: ep?.latencyMs ?? null,
      monthlyTotalCost,
      costPer1000Calls,
      hasPricingData: breakdown.hasPricingData && monthlyTotalCost !== null,
      longContextApplied,
      isFreeOffer: Boolean(ep?.isFreeOffer || (inputPer1M === 0 && outputPer1M === 0 && model.hasVerifiedFreeOffer)),
    };
  };

  const candidates =
    req.servingHostFilter !== 'all'
      ? model.endpoints.filter((ep) => ep.hostSlug === req.servingHostFilter)
      : model.endpoints;

  if (candidates.length === 0) {
    return evaluateOne(undefined);
  }

  const evaluated = candidates.map(evaluateOne);

  if (req.endpointMode === 'first-party' || req.endpointMode === 'official') {
    const official = evaluated.find((e) => e.providerType === 'Official API');
    return official ?? evaluated[0];
  }

  // Cheapest eligible endpoint for the ACTUAL workload
  const priced = evaluated.filter((e) => e.hasPricingData && e.monthlyTotalCost !== null);
  if (priced.length === 0) return evaluated[0];
  return priced.reduce((best, curr) => {
    const bestCost = best.monthlyTotalCost ?? Number.POSITIVE_INFINITY;
    const currCost = curr.monthlyTotalCost ?? Number.POSITIVE_INFINITY;
    return currCost < bestCost ? curr : best;
  });
}

function getRelevantBenchmarkForUseCase(
  model: LlmSelectorModel,
  useCase: SelectorPrimaryUseCase,
): { label: string; score: number | null } {
  switch (useCase) {
    case 'coding':
      return { label: 'Coding (CO)', score: model.co };
    case 'reasoning':
      return { label: 'Reasoning (RE)', score: model.re };
    case 'agents':
    case 'computer_use':
      return { label: 'Agentic (AG)', score: model.ag ?? model.score };
    case 'multimodal_understanding':
      return { label: 'Multimodal (MM)', score: model.mm ?? model.score };
    case 'translation':
      return { label: 'Multilingual (ML)', score: model.ml ?? model.score };
    case 'extraction':
    case 'classification':
      return { label: 'Instruction Following (IF)', score: model.if ?? model.score };
    case 'research':
      return { label: 'Knowledge (KN)', score: model.kn ?? model.score };
    default:
      return { label: 'Composite Score', score: model.score };
  }
}

function meetsLifecyclePolicy(
  model: LlmSelectorModel,
  policy: SelectorLifecyclePolicy,
): boolean {
  if (policy === 'include_all_with_warnings') return true;
  if (policy === 'include_legacy') {
    return model.lifecycleKey === 'active' || model.lifecycleKey === 'preview' || model.lifecycleKey === 'legacy' || model.lifecycleKey === 'unknown';
  }
  // active_only: only active or preview models
  return model.lifecycleKey === 'active' || model.lifecycleKey === 'preview';
}

function meetsLicenseRequirement(
  model: LlmSelectorModel,
  req: SelectorLicenseConstraint,
): boolean {
  switch (req) {
    case 'any':
      return true;
    case 'open_any':
      return model.isOpenWeight;
    case 'open_permissive':
      return model.licenseCategory === 'open_permissive';
    case 'self_host_permissive':
      return model.selfHostable === 'yes_permissive';
    case 'self_host_any':
      return model.selfHostable === 'yes_permissive' || model.selfHostable === 'yes_restricted';
  }
}

function getCapabilityState(
  model: LlmSelectorModel,
  cap: SelectorRequiredCapability,
): CapabilitySupportState {
  return model.canonicalCapabilities[cap];
}

export function evaluateLlmSelector(
  models: readonly LlmSelectorModel[],
  req: SelectorRequirements,
): SelectorEvaluationResult {
  const recommendations: SelectorRecommendation[] = [];
  const excluded: ExclusionRecord[] = [];
  const reasonCounts = new Map<ExclusionReasonCode, number>();

  const requestTokens = Math.max(0, req.inputTokensPerCall) + Math.max(0, req.outputTokensPerCall);
  const effectiveMinContext = Math.max(req.minContextTokens, requestTokens);
  const requiresTokenPricing =
    req.requiredOutputs.includes('text') ||
    req.maxMonthlyBudgetUsd !== null ||
    req.maxOutputPricePer1M !== null;

  for (const model of models) {
    const reasons: ExclusionReasonCode[] = [];

    // 1. Lifecycle hard gate
    if (!meetsLifecyclePolicy(model, req.lifecyclePolicy)) {
      reasons.push('lifecycle_inactive');
    }

    // 2. Developer & serving host hard filters
    if (req.developerFilter !== 'all' && model.providerSlug !== req.developerFilter) {
      reasons.push('provider_mismatch');
    }
    if (
      req.servingHostFilter !== 'all' &&
      !model.servingHosts.some((h) => h.slug === req.servingHostFilter)
    ) {
      reasons.push('provider_mismatch');
    }

    // 3. Hard input modality checks (unknown !== supported)
    for (const inputKey of req.requiredInputs) {
      if (getInputModalityState(model.canonicalModalities, inputKey) !== 'supported') {
        reasons.push('incompatible_input_modality');
        break;
      }
    }

    // 4. Hard output modality checks (unknown !== supported; incompatible modality excluded)
    for (const outputKey of req.requiredOutputs) {
      if (
        getOutputModalityState(model.canonicalModalities, model.isNonGenerative, outputKey) !==
        'supported'
      ) {
        reasons.push('incompatible_output_modality');
        break;
      }
    }

    // 5. Hard capability checks (unknown NEVER treated as confirmed support)
    for (const capKey of req.requiredCapabilities) {
      if (getCapabilityState(model, capKey) !== 'supported') {
        reasons.push('missing_capability_support');
        break;
      }
    }

    // 6. Explicit unsupported use case check
    if (
      req.useCase !== 'all' &&
      req.useCase !== 'fast' &&
      model.unsupportedUseCases.includes(req.useCase)
    ) {
      reasons.push('use_case_unsupported');
    }

    // 7. License / self-hosting hard constraint
    if (!meetsLicenseRequirement(model, req.licenseRequirement)) {
      reasons.push('license_ineligible');
    }

    // 8. Context window hard constraint
    if (req.minContextTokens > 0) {
      if (model.contextTokens === null || model.contextTokens < effectiveMinContext) {
        reasons.push('context_too_small_or_unknown');
      }
    } else if (model.contextTokens !== null && requestTokens > 0 && model.contextTokens < requestTokens) {
      reasons.push('context_too_small_or_unknown');
    }

    // 9. Endpoint & workload pricing evaluation
    const endpoint = evaluateBestEndpointForSelector(model, req);

    if (requiresTokenPricing && !endpoint.hasPricingData) {
      reasons.push('missing_or_incompatible_pricing');
    }
    if (
      req.maxOutputPricePer1M !== null &&
      endpoint.hasPricingData &&
      endpoint.outputPer1M !== null &&
      endpoint.outputPer1M > req.maxOutputPricePer1M
    ) {
      reasons.push('over_output_price_cap');
    }
    if (
      req.maxMonthlyBudgetUsd !== null &&
      endpoint.hasPricingData &&
      endpoint.monthlyTotalCost !== null &&
      endpoint.monthlyTotalCost > req.maxMonthlyBudgetUsd
    ) {
      reasons.push('over_monthly_budget');
    }

    // 10. Benchmark & speed hard minimums
    const relevantBenchmark = getRelevantBenchmarkForUseCase(model, req.useCase);
    if (req.minScore > 0) {
      const scoreToCheck = relevantBenchmark.score ?? model.score;
      if (scoreToCheck === null || scoreToCheck < req.minScore) {
        reasons.push('below_min_score');
      }
    }
    const effectiveMinSpeed =
      req.useCase === 'fast' ? Math.max(req.minSpeedTokPerSec, 150) : req.minSpeedTokPerSec;
    if (effectiveMinSpeed > 0) {
      if (endpoint.tokPerSec === null || endpoint.tokPerSec < effectiveMinSpeed) {
        reasons.push('below_min_speed');
      }
    }

    if (reasons.length > 0) {
      const uniqueReasons = Array.from(new Set(reasons));
      const primaryReason = uniqueReasons[0];
      excluded.push({
        slug: model.slug,
        name: model.name,
        reasons: uniqueReasons,
        primaryReason,
      });
      reasonCounts.set(primaryReason, (reasonCounts.get(primaryReason) ?? 0) + 1);
      continue;
    }

    // Compute workload value using the exact shared score / costPer1000Calls relationship
    const scoreForValue = relevantBenchmark.score ?? model.score;
    const workloadValueScore =
      scoreForValue !== null &&
      endpoint.costPer1000Calls !== null &&
      endpoint.costPer1000Calls > 0 &&
      Number.isFinite(endpoint.costPer1000Calls)
        ? scoreForValue / endpoint.costPer1000Calls
        : null;

    const canonicalUseCaseMatch =
      req.useCase !== 'all' &&
      req.useCase !== 'fast' &&
      model.useCases.includes(req.useCase);

    const matchesPreferredProvider =
      req.preferredProviderSlug !== 'all' &&
      (model.providerSlug === req.preferredProviderSlug ||
        model.servingHosts.some((h) => h.slug === req.preferredProviderSlug));

    // Build transparent qualification explanations & trade-offs
    const qualificationReasons: string[] = [];
    const tradeoffs: string[] = [];
    const warnings: string[] = [];

    if (canonicalUseCaseMatch && req.useCase !== 'all' && req.useCase !== 'fast') {
      qualificationReasons.push(
        `Canonical use-case profile includes ${CANONICAL_USE_CASE_METADATA[req.useCase].label}`,
      );
    }
    if (req.requiredCapabilities.length > 0) {
      qualificationReasons.push(
        `Confirmed support for ${req.requiredCapabilities.join(', ')}`,
      );
    }
    if (model.contextWindow) {
      qualificationReasons.push(`Fits request in ${model.contextWindow} context window`);
    }
    if (endpoint.isFreeOffer) {
      qualificationReasons.push(`Verified $0 free offer on ${endpoint.host}`);
      tradeoffs.push('Free-tier endpoint: check provider rate limits, quota caps, and data terms before production use.');
    } else if (endpoint.hasPricingData && endpoint.monthlyTotalCost !== null) {
      qualificationReasons.push(
        `Priced via ${endpoint.host} (${endpoint.providerType}) at ~$${endpoint.monthlyTotalCost.toFixed(2)}/mo`,
      );
    }
    if (req.licenseRequirement !== 'any') {
      qualificationReasons.push(formatLicenseCategoryLabel(model.licenseCategory));
    }

    // Trade-offs & missing information disclosures
    if (relevantBenchmark.score === null) {
      tradeoffs.push(`${relevantBenchmark.label} is not recorded in catalog (missing, not zero).`);
    } else if (model.benchmarkProvenance.status !== 'Verified') {
      tradeoffs.push(`Benchmark evidence is ${model.benchmarkProvenance.status.toLowerCase()}.`);
    }
    if (endpoint.tokPerSec === null && !model.isNonGenerative) {
      tradeoffs.push('Output throughput (tok/s) is unmeasured for this endpoint.');
    }
    if (model.contextTokens === null) {
      tradeoffs.push('Context window size is unknown in catalog.');
    }
    if (endpoint.longContextApplied) {
      tradeoffs.push('Long-context pricing multiplier applies at this prompt length.');
    }
    if (req.cacheHitPercent > 0 && model.canonicalCapabilities.caching !== 'supported') {
      tradeoffs.push('Prompt caching support is not confirmed; standard input rate applied.');
    }
    if (req.batchPercent > 0 && model.canonicalCapabilities.batch !== 'supported') {
      tradeoffs.push('Batch API discount is not confirmed; standard rate applied.');
    }
    if (model.licenseCategory === 'open_restricted' || model.nonCommercialOrResearch) {
      tradeoffs.push(
        `Restricted open-weight license (${model.licenseLabel ?? 'review upstream terms'}).`,
      );
    }
    if (model.entityKind !== 'canonical_model') {
      tradeoffs.push(`Listing type: ${formatEntityKindLabel(model.entityKind)}.`);
    }

    // Lifecycle warnings when non-active models are explicitly opted into
    if (!model.isActiveLifecycle) {
      warnings.push(
        `${formatLifecycleLabel(model.lifecycleKey)} model — not recommended for new production workloads.${
          model.successorSlug ? ` Check successor: ${model.successorSlug}.` : ''
        }`,
      );
    } else if (model.lifecycleKey === 'preview') {
      tradeoffs.push('Preview release: API stability, rate limits, and pricing may change.');
    }

    recommendations.push({
      model,
      endpoint,
      relevantBenchmark,
      workloadValueScore,
      canonicalUseCaseMatch,
      matchesPreferredProvider,
      qualificationReasons,
      tradeoffs,
      warnings,
    });
  }

  // Deterministic, explainable ordering (never claims universal "best")
  recommendations.sort((a, b) => {
    // Always sort active models ahead of explicitly opted-in inactive models
    if (a.model.isActiveLifecycle !== b.model.isActiveLifecycle) {
      return a.model.isActiveLifecycle ? -1 : 1;
    }

    if (req.sortMode === 'price') {
      const cmp = compareNullableMetric(a.endpoint.monthlyTotalCost, b.endpoint.monthlyTotalCost, 'asc');
      if (cmp !== 0) return cmp;
    } else if (req.sortMode === 'value') {
      const cmp = compareNullableMetric(a.workloadValueScore, b.workloadValueScore, 'desc');
      if (cmp !== 0) return cmp;
    } else if (req.sortMode === 'speed') {
      const cmp = compareNullableMetric(a.endpoint.tokPerSec, b.endpoint.tokPerSec, 'desc');
      if (cmp !== 0) return cmp;
    } else {
      // 'best' (workload-aware balanced ranking):
      // 1. Canonical use-case match when a specific use case is selected
      if (req.useCase !== 'all' && req.useCase !== 'fast') {
        if (a.canonicalUseCaseMatch !== b.canonicalUseCaseMatch) {
          return a.canonicalUseCaseMatch ? -1 : 1;
        }
      }
      // 2. Soft provider preference boost when specified
      if (req.preferredProviderSlug !== 'all' && a.matchesPreferredProvider !== b.matchesPreferredProvider) {
        return a.matchesPreferredProvider ? -1 : 1;
      }
      // 3. Task-specific metric
      if (req.useCase === 'fast') {
        const cmpSpd = compareNullableMetric(a.endpoint.tokPerSec, b.endpoint.tokPerSec, 'desc');
        if (cmpSpd !== 0) return cmpSpd;
      } else if (req.useCase === 'classification') {
        const cmpVal = compareNullableMetric(a.workloadValueScore, b.workloadValueScore, 'desc');
        if (cmpVal !== 0) return cmpVal;
      } else {
        const cmpBench = compareNullableMetric(a.relevantBenchmark.score, b.relevantBenchmark.score, 'desc');
        if (cmpBench !== 0) return cmpBench;
      }
    }

    // Deterministic tie-breakers: composite score, then lower monthly cost, then slug
    const cmpScore = compareNullableMetric(a.model.score, b.model.score, 'desc');
    if (cmpScore !== 0) return cmpScore;
    const cmpCost = compareNullableMetric(a.endpoint.monthlyTotalCost, b.endpoint.monthlyTotalCost, 'asc');
    if (cmpCost !== 0) return cmpCost;
    return a.model.slug.localeCompare(b.model.slug);
  });

  const exclusionSummary: ExclusionSummaryEntry[] = Array.from(reasonCounts.entries())
    .map(([code, count]) => ({
      code,
      label: EXCLUSION_REASON_LABELS[code],
      count,
    }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  return {
    recommendations,
    excluded,
    exclusionSummary,
    totalEvaluated: models.length,
  };
}
