// Shared Advanced Model Comparison & Workload-Aware Endpoint Re-evaluation Engine
// (P03-02, P03-04, Task 4).
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import { calculateModelCost, monthlyWorkloadShape, parseContextTokens } from './pricingEngine.ts';
import { workloadValue } from './ranking.ts';
import type { EndpointSelectionMode } from './endpointPricing.ts';
import type { CanonicalEntityKind } from './canonicalIdentity.ts';
import type {
  CanonicalCapabilityMatrix,
  CanonicalModalityMatrix,
} from './modelCapabilities.ts';
import type {
  EvidenceConfidence,
  EvidenceSourceTier,
  EvidenceVerificationStatus,
} from './evidenceProvenance.ts';
import type { CanonicalLicenseCategory, SelfHostabilityStatus } from './modelLicense.ts';
import type { ModelModality, ModelPricingUnit } from './modelTypes.ts';
import { pricingUnitLabel } from './modelTypes.ts';
import { CANONICAL_USE_CASE_METADATA, type CanonicalUseCaseId } from './modelUseCases.ts';
import type { StructuredPricingCategory } from './structuredPricing.ts';
import {
  classifyModelTask,
  isInputOnlyTokenModel,
  taskCategoryLabel,
} from './comparisonModality.ts';
import {
  arePricingUnitsComparable,
  computeTokenBlended3to1,
  formatEntityKindLabel,
  formatLicenseCategoryLabel,
  formatLifecycleLabel,
  formatSelfHostabilityLabel,
  formatTriStateLabel,
  getSupportedInputModalities,
  getSupportedOutputModalities,
  type CanonicalLifecycleKeyOrUnknown,
  type CompactEndpointRate,
} from './discoveryFoundation.ts';

export type ComparisonPriority =
  | 'all'
  | 'cost'
  | 'benchmarks'
  | 'capabilities'
  | 'hosting'
  | 'governance';

export type ComparisonSectionId = Exclude<ComparisonPriority, 'all'>;

export interface CompactPriceHistorySummary {
  entryCount: number;
  earliestDate: string | null;
  latestDate: string | null;
  distinctHosts: string[];
}

export interface CompareModelProjection {
  id: string;
  slug: string;
  name: string;
  /** Developer / creator lab name */
  provider: string;
  providerSlug: string;
  family: string | null;
  entityKind: CanonicalEntityKind;
  versionDiscriminator: string;
  snapshotDate: string | null;
  hasVerifiedFreeOffer: boolean;
  modality: ModelModality;
  pricingUnit: ModelPricingUnit;
  isNonGenerative: boolean;
  lifecycleStatus: string | null;
  lifecycleKey: CanonicalLifecycleKeyOrUnknown;
  isActiveLifecycle: boolean;
  archived?: boolean;
  deprecated?: boolean;
  active?: boolean;
  successorSlug: string | null;
  score: number | null;
  qualityScore: number | null;
  co: number | null;
  re: number | null;
  ag: number | null;
  ma: number | null;
  mm: number | null;
  kn: number | null;
  ml: number | null;
  if: number | null;
  elo: number | null;
  bestFor: string | null;
  contextWindow: string | null;
  maxOutputTokens: string | null;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  longContextThresholdTokens: number | null;
  longContextMultiplierInput: number | null;
  longContextMultiplierOutput: number | null;
  tokPerSec: number | null;
  rpmLimit: string | null;
  tpmLimit: string | null;
  rpdLimit: string | null;
  tpdLimit: string | null;
  canonicalModalities: CanonicalModalityMatrix;
  canonicalCapabilities: CanonicalCapabilityMatrix;
  useCases: CanonicalUseCaseId[];
  licenseCategory: CanonicalLicenseCategory;
  licenseLabel: string | null;
  selfHostable: SelfHostabilityStatus;
  nonCommercialOrResearch: boolean;
  evidenceStatus: EvidenceVerificationStatus;
  evidenceConfidence: EvidenceConfidence;
  pricingSourceTier: EvidenceSourceTier;
  pricingSourceUrl: string | null;
  pricingVerifiedDate: string | null;
  benchmarkStatus: EvidenceVerificationStatus;
  speedStatus: EvidenceVerificationStatus;
  ambiguousDailyLimitRaw: string | null;
  priceHistorySummary: CompactPriceHistorySummary;
  readyCategories: StructuredPricingCategory[];
  endpoints: CompactEndpointRate[];
  /** Verified modality-specific pricing summary populated only for non-text or non-token models */
  modalityPricingSummary?: string | null;
}

export interface CompareWorkloadInput {
  /** Total monthly input tokens (e.g., 750_000 for 1M 3:1 volume) */
  monthlyInputTokens: number;
  /** Total monthly output tokens (e.g., 250_000 for 1M 3:1 volume) */
  monthlyOutputTokens: number;
  /** Optional per-request input tokens for context-window & long-context tier checks */
  inputTokensPerCall?: number;
  /** Optional per-request output tokens */
  outputTokensPerCall?: number;
  cacheHitPercent: number;
  batchPercent: number;
}

export interface EvaluatedDeploymentQuote {
  host: string;
  hostSlug: string;
  modelId: string | null;
  providerType: 'Official API' | 'Router' | 'Inference Cloud';
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
  latencyMs: number | null;
  evidenceStatus: 'Verified' | 'Estimated' | 'Unavailable';
  sourceUrl: string | null;
  lastVerified: string | null;
  isFreeOffer: boolean;
  hasPricingData: boolean;
  monthlyCost: number | null;
  longContextApplied: boolean;
  fitsContext: boolean | null;
}

export interface EvaluatedCompareModel {
  model: CompareModelProjection;
  activeEndpoint: EvaluatedDeploymentQuote;
  deployments: EvaluatedDeploymentQuote[];
  blended3to1: number | null;
  workloadValueScore: number | null;
  contextTokens: number | null;
}

export interface ComparisonRowCell {
  slug: string;
  display: string;
  isWinner?: boolean;
  isWarning?: boolean;
}

export interface ComparisonMatrixRow {
  id: string;
  section: ComparisonSectionId;
  label: string;
  note?: string;
  cells: ComparisonRowCell[];
  hasDifference: boolean;
}

export interface ComparisonLeaders {
  costLeaderSlug: string | null;
  speedLeaderSlug: string | null;
  benchmarkLeaderSlug: string | null;
  valueLeaderSlug: string | null;
  costComparable: boolean;
  benchmarkComparable: boolean;
  incompatibilityNotes: string[];
}

export interface ComparisonMatrixResult {
  rows: ComparisonMatrixRow[];
  hiddenIdenticalCount: number;
  leaders: ComparisonLeaders;
}

function fmtUsdRate(val: number | null, isFree = false): string {
  if (val === 0 && isFree) return '$0.00 (Free)';
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'Unknown';
  if (val > 0 && val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

function fmtMonthlyUsd(val: number | null, isFree = false): string {
  if (val === 0 && isFree) return '$0.00 (Free)';
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'Unavailable';
  if (val > 0 && val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtNum(val: number | null, digits = 1): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : 'N/A';
}

/**
 * Re-evaluates ALL deployments (endpoints) of a model dynamically for the
 * user's ACTUAL workload (P03-04), returning both the selected active endpoint
 * and every individual deployment quote for side-by-side endpoint comparison.
 */
export function evaluateModelForCompareWorkload(
  model: CompareModelProjection,
  workload: CompareWorkloadInput,
  endpointMode: EndpointSelectionMode,
): EvaluatedCompareModel {
  const task = classifyModelTask(model);
  const isInputOnly = isInputOnlyTokenModel(model);
  const monthlyIn = Math.max(0, workload.monthlyInputTokens);
  const monthlyOut = isInputOnly ? 0 : Math.max(0, workload.monthlyOutputTokens);
  const totalMonthlyTokens = monthlyIn + monthlyOut;
  const shape = monthlyWorkloadShape(monthlyIn, monthlyOut);
  const inputTokensPerCall = workload.inputTokensPerCall ?? shape.inputTokensPerCall;
  const outputTokensPerCall = isInputOnly ? 0 : (workload.outputTokensPerCall ?? shape.outputTokensPerCall);
  const effectiveMonthlyCalls =
    inputTokensPerCall + outputTokensPerCall > 0
      ? totalMonthlyTokens / (inputTokensPerCall + outputTokensPerCall)
      : 0;
  const callsPerDay = effectiveMonthlyCalls / 30;
  const contextTokens = parseContextTokens(model.contextWindow);

  const evaluateEndpoint = (ep?: CompactEndpointRate): EvaluatedDeploymentQuote => {
    const inputPer1M = ep ? ep.inputPer1M : model.inputPer1M;
    const outputPer1M = ep ? ep.outputPer1M : model.outputPer1M;
    const epInputOnly = isInputOnlyTokenModel({ ...model, outputPer1M });
    const cachedInputPer1M = ep
      ? (ep.cachedInputPer1M !== undefined ? ep.cachedInputPer1M : model.cachedInputPer1M)
      : model.cachedInputPer1M;
    const cacheWritePer1M = ep
      ? (ep.cacheWritePer1M !== undefined ? ep.cacheWritePer1M : model.cacheWritePer1M)
      : model.cacheWritePer1M;
    const batchDiscount = ep
      ? (ep.batchDiscount !== undefined ? ep.batchDiscount : model.batchDiscount)
      : model.batchDiscount;
    const tokPerSec = !model.isNonGenerative ? (ep?.tokPerSec ?? model.tokPerSec ?? null) : null;
    const latencyMs = ep?.latencyMs ?? null;
    const epCtxTokens = parseContextTokens(ep?.contextWindow ?? model.contextWindow);
    const fitsContext =
      epCtxTokens !== null ? epCtxTokens >= inputTokensPerCall + outputTokensPerCall : null;
    const isFreeOffer = Boolean(
      ep?.isFreeOffer || (inputPer1M === 0 && (outputPer1M === 0 || (epInputOnly && outputPer1M === null)) && model.hasVerifiedFreeOffer),
    );

    const missingRequiredRate =
      model.pricingUnit !== 'per_1m_tokens' ||
      inputPer1M === null ||
      (!epInputOnly && outputPer1M === null);

    if (missingRequiredRate) {
      return {
        host: ep?.host ?? `${model.provider} API`,
        hostSlug: ep?.hostSlug ?? model.providerSlug,
        modelId: ep?.modelId ?? model.id,
        providerType: ep?.providerType ?? 'Official API',
        inputPer1M: model.pricingUnit === 'per_1m_tokens' ? inputPer1M : null,
        outputPer1M: model.pricingUnit === 'per_1m_tokens' ? outputPer1M : null,
        cachedInputPer1M: model.pricingUnit === 'per_1m_tokens' ? cachedInputPer1M : null,
        batchDiscount,
        tokPerSec,
        latencyMs,
        evidenceStatus: ep?.evidenceStatus ?? (model.evidenceStatus === 'verified' ? 'Verified' : model.evidenceStatus === 'estimated' ? 'Estimated' : 'Unavailable'),
        sourceUrl: ep?.sourceUrl ?? model.pricingSourceUrl,
        lastVerified: ep?.lastVerified ?? model.pricingVerifiedDate,
        isFreeOffer,
        hasPricingData: false,
        monthlyCost: null,
        longContextApplied: false,
        fitsContext,
      };
    }

    const longContextApplied =
      typeof model.longContextThresholdTokens === 'number' &&
      model.longContextThresholdTokens > 0 &&
      inputTokensPerCall > model.longContextThresholdTokens;

    const perReqBreakdown = calculateModelCost(
      {
        id: model.id,
        name: model.name,
        provider: model.provider,
        inputPer1M,
        outputPer1M: epInputOnly ? (outputPer1M ?? 0) : outputPer1M!,
        cachedInputPer1M,
        cacheWritePer1M,
        batchDiscount,
        longContextThresholdTokens: model.longContextThresholdTokens,
        longContextMultiplierInput: model.longContextMultiplierInput,
        longContextMultiplierOutput: model.longContextMultiplierOutput,
        contextWindow: ep?.contextWindow ?? model.contextWindow,
        score: model.score,
        qualityScore: model.qualityScore,
      },
      {
        inputTokensPerCall: Math.max(0, inputTokensPerCall),
        outputTokensPerCall: epInputOnly ? 0 : Math.max(0, outputTokensPerCall),
        reasoningTokensPerCall: 0,
        callsPerDay: Math.max(0, callsPerDay),
        cacheHitPercent: workload.cacheHitPercent,
        cacheWriteSharePercent: 0,
        batchPercent: workload.batchPercent,
        retriesPercent: 0,
      },
    );
    const monthlyCost =
      perReqBreakdown.hasPricingData && typeof perReqBreakdown.monthlyTotalCost === 'number'
        ? perReqBreakdown.monthlyTotalCost
        : null;

    return {
      host: ep?.host ?? `${model.provider} API`,
      hostSlug: ep?.hostSlug ?? model.providerSlug,
      modelId: ep?.modelId ?? model.id,
      providerType: ep?.providerType ?? 'Official API',
      inputPer1M,
      outputPer1M,
      cachedInputPer1M,
      batchDiscount,
      tokPerSec,
      latencyMs,
      evidenceStatus: ep?.evidenceStatus ?? (model.evidenceStatus === 'verified' ? 'Verified' : model.evidenceStatus === 'estimated' ? 'Estimated' : 'Unavailable'),
      sourceUrl: ep?.sourceUrl ?? model.pricingSourceUrl,
      lastVerified: ep?.lastVerified ?? model.pricingVerifiedDate,
      isFreeOffer,
      hasPricingData: monthlyCost !== null,
      monthlyCost,
      longContextApplied,
      fitsContext,
    };
  };

  const deployments: EvaluatedDeploymentQuote[] =
    model.endpoints.length > 0
      ? model.endpoints.map(evaluateEndpoint)
      : [evaluateEndpoint(undefined)];

  const officialEndpoint =
    deployments.find((d) => d.providerType === 'Official API') ?? deployments[0];

  const pricedDeployments = deployments.filter(
    (d) => d.fitsContext !== false && d.hasPricingData && typeof d.monthlyCost === 'number' && Number.isFinite(d.monthlyCost),
  );
  const cheapestEndpoint =
    pricedDeployments.length > 0
      ? pricedDeployments.reduce((best, curr) =>
          (curr.monthlyCost ?? Infinity) < (best.monthlyCost ?? Infinity) ? curr : best,
        )
      : officialEndpoint;

  const activeEndpoint =
    endpointMode === 'first-party' || endpointMode === 'official'
      ? officialEndpoint
      : cheapestEndpoint;

  const isTextTokenModel = task === 'text' && model.pricingUnit === 'per_1m_tokens';
  const blended3to1 = isTextTokenModel
    ? computeTokenBlended3to1(
        model.pricingUnit,
        activeEndpoint.inputPer1M,
        activeEndpoint.outputPer1M,
      )
    : null;
  const workloadValueScore = isTextTokenModel
    ? workloadValue(model.score, activeEndpoint.inputPer1M, activeEndpoint.outputPer1M)
    : null;

  return {
    model,
    activeEndpoint,
    deployments,
    blended3to1,
    workloadValueScore,
    contextTokens,
  };
}

function findUniqueLeader(
  entries: { slug: string; value: number | null }[],
  direction: 'asc' | 'desc',
  requireAllPresent: boolean,
): string | null {
  if (entries.length < 2) return null;
  const valid = entries.filter(
    (e): e is { slug: string; value: number } =>
      typeof e.value === 'number' && Number.isFinite(e.value),
  );
  if (requireAllPresent && valid.length !== entries.length) return null;
  if (valid.length < 2) return null;
  const sorted = [...valid].sort((a, b) =>
    direction === 'desc' ? b.value - a.value : a.value - b.value,
  );
  if (Math.abs(sorted[0].value - sorted[1].value) < 1e-9) return null; // suppress ties
  return sorted[0].slug;
}

const DEFAULT_SECTION_ORDER: ComparisonSectionId[] = [
  'cost',
  'benchmarks',
  'capabilities',
  'hosting',
  'governance',
];

export function buildComparisonMatrix(
  evaluated: readonly EvaluatedCompareModel[],
  options: {
    priority: ComparisonPriority;
    diffOnly: boolean;
  },
): ComparisonMatrixResult {
  const incompatibilityNotes: string[] = [];

  const tasks = evaluated.map((e) => classifyModelTask(e.model));
  const allSameTask =
    evaluated.length <= 1 || tasks.every((t) => t === tasks[0]);
  const primaryTask = tasks[0] ?? 'text';
  const isTextTaskSet = allSameTask && primaryTask === 'text';
  const isEmbeddingTaskSet = allSameTask && primaryTask === 'embedding';

  const allSamePricingUnit =
    evaluated.length <= 1 ||
    evaluated.every((e) =>
      arePricingUnitsComparable(evaluated[0].model.pricingUnit, e.model.pricingUnit),
    );
  const allTokenPriced =
    allSamePricingUnit && evaluated.every((e) => e.model.pricingUnit === 'per_1m_tokens');

  const costComparable = allTokenPriced && (isTextTaskSet || isEmbeddingTaskSet);
  const benchmarkComparable = isTextTaskSet;
  const speedComparable = isTextTaskSet;
  const valueComparable = isTextTaskSet && allTokenPriced;

  if (!allSameTask) {
    const taskLabels = Array.from(new Set(tasks.map((t) => taskCategoryLabel(t)))).join(', ');
    incompatibilityNotes.push(
      `Cross-category comparison (${taskLabels}): workload costs, benchmark scores, and throughput are not directly comparable across different model categories.`,
    );
  }
  if (!allSamePricingUnit) {
    const units = Array.from(
      new Set(evaluated.map((e) => pricingUnitLabel(e.model.pricingUnit))),
    ).join(' vs ');
    incompatibilityNotes.push(
      `Incompatible billing units (${units}): unit prices and workload cost totals cannot be compared directly.`,
    );
  } else if (!allTokenPriced && evaluated.length > 0) {
    incompatibilityNotes.push(
      `Non-token billing unit (${pricingUnitLabel(evaluated[0].model.pricingUnit)}): use the compatible multimodal calculator for exact workload cost estimates.`,
    );
  } else if (allSameTask && !isTextTaskSet && !isEmbeddingTaskSet && evaluated.length > 0) {
    incompatibilityNotes.push(
      `Modality-specific pricing (${taskCategoryLabel(primaryTask)}): unit rates are not ranked using text-token workload totals or text benchmarks.`,
    );
  }

  const costLeaderSlug = costComparable
    ? findUniqueLeader(
        evaluated.map((e) => ({ slug: e.model.slug, value: e.activeEndpoint.monthlyCost })),
        'asc',
        true,
      )
    : null;
  const benchmarkLeaderSlug = benchmarkComparable
    ? findUniqueLeader(
        evaluated.map((e) => ({ slug: e.model.slug, value: e.model.score })),
        'desc',
        true,
      )
    : null;
  const speedLeaderSlug = speedComparable
    ? findUniqueLeader(
        evaluated.map((e) => ({ slug: e.model.slug, value: e.activeEndpoint.tokPerSec })),
        'desc',
        false,
      )
    : null;
  const valueLeaderSlug = valueComparable
    ? findUniqueLeader(
        evaluated.map((e) => ({ slug: e.model.slug, value: e.workloadValueScore })),
        'desc',
        true,
      )
    : null;

  const makeRow = (
    id: string,
    section: ComparisonSectionId,
    label: string,
    cellFn: (e: EvaluatedCompareModel) => Omit<ComparisonRowCell, 'slug'>,
    note?: string,
  ): ComparisonMatrixRow => {
    const cells = evaluated.map((e) => {
      const raw = cellFn(e);
      return {
        slug: e.model.slug,
        ...raw,
        display: String(raw.display ?? 'Unknown'),
      };
    });
    const uniqueValues = new Set(cells.map((c) => c.display.trim().toLowerCase()));
    return {
      id,
      section,
      label,
      note,
      cells,
      hasDifference: uniqueValues.size > 1,
    };
  };

  const allRows: ComparisonMatrixRow[] = [
    // COST
    makeRow('pricing_unit', 'cost', 'Billing Unit', (e) => ({
      display: pricingUnitLabel(e.model.pricingUnit),
    })),
    makeRow(
      'workload_cost',
      'cost',
      'Estimated Workload Cost',
      (e) => ({
        display: costComparable
          ? fmtMonthlyUsd(e.activeEndpoint.monthlyCost, e.activeEndpoint.isFreeOffer)
          : 'Not comparable',
        isWinner: costLeaderSlug === e.model.slug,
      }),
      'Re-evaluated for the selected workload volume, cache hit %, batch %, and active endpoint.',
    ),
    makeRow('input_rate', 'cost', 'Standard Input Rate (/1M)', (e) => ({
      display:
        e.model.pricingUnit === 'per_1m_tokens'
          ? fmtUsdRate(e.activeEndpoint.inputPer1M, e.activeEndpoint.isFreeOffer)
          : 'Not token-billed',
    })),
    makeRow('output_rate', 'cost', 'Standard Output Rate (/1M)', (e) => ({
      display:
        e.model.pricingUnit !== 'per_1m_tokens'
          ? 'Not token-billed'
          : isInputOnlyTokenModel({ ...e.model, outputPer1M: e.activeEndpoint.outputPer1M })
            ? 'N/A (input-only)'
            : fmtUsdRate(e.activeEndpoint.outputPer1M, e.activeEndpoint.isFreeOffer),
    })),
    makeRow('cached_input', 'cost', 'Cached Input Rate (/1M)', (e) => ({
      display:
        e.model.pricingUnit === 'per_1m_tokens'
          ? e.activeEndpoint.cachedInputPer1M !== null
            ? fmtUsdRate(e.activeEndpoint.cachedInputPer1M, false)
            : e.model.canonicalCapabilities.caching === 'unsupported'
              ? 'Unsupported'
              : 'Unknown / Not listed'
          : 'N/A',
    })),
    makeRow('batch_pricing', 'cost', 'Batch API Discount', (e) => ({
      display:
        typeof e.activeEndpoint.batchDiscount === 'number' && e.activeEndpoint.batchDiscount > 0
          ? `−${Math.round(e.activeEndpoint.batchDiscount * 100)}%`
          : e.model.canonicalCapabilities.batch === 'unsupported'
            ? 'Unsupported'
            : 'Unknown / Standard',
    })),
    makeRow('blended_3to1', 'cost', '3:1 Blended Rate (/1M)', (e) => ({
      display:
        isInputOnlyTokenModel({ ...e.model, outputPer1M: e.activeEndpoint.outputPer1M })
          ? 'N/A (input-only)'
          : classifyModelTask(e.model) !== 'text'
            ? 'Not applicable'
            : e.blended3to1 !== null
              ? fmtUsdRate(e.blended3to1, e.activeEndpoint.isFreeOffer)
              : 'Unavailable',
    })),
    makeRow('value_score', 'cost', 'Reference Score/$ Value', (e) => ({
      display: valueComparable ? fmtNum(e.workloadValueScore) : 'Not comparable',
      isWinner: valueLeaderSlug === e.model.slug,
    })),

    // BENCHMARKS & SPEED
    makeRow(
      'composite_score',
      'benchmarks',
      'Composite Benchmark Score',
      (e) => ({
        display: benchmarkComparable ? fmtNum(e.model.score) : `${fmtNum(e.model.score)} (not comparable)`,
        isWinner: benchmarkLeaderSlug === e.model.slug,
      }),
      benchmarkComparable ? undefined : 'Disabled outside same-category text LLM comparisons.',
    ),
    makeRow('coding_score', 'benchmarks', 'Coding (CO)', (e) => ({
      display: benchmarkComparable ? fmtNum(e.model.co, 0) : 'Not comparable',
    })),
    makeRow('reasoning_score', 'benchmarks', 'Reasoning (RE)', (e) => ({
      display: benchmarkComparable ? fmtNum(e.model.re, 0) : 'Not comparable',
    })),
    makeRow('agentic_score', 'benchmarks', 'Agentic (AG)', (e) => ({
      display: benchmarkComparable ? fmtNum(e.model.ag, 0) : 'Not comparable',
    })),
    makeRow('speed_tps', 'benchmarks', 'Output Throughput (tok/s)', (e) => ({
      display: e.model.isNonGenerative
        ? 'Single-pass'
        : e.activeEndpoint.tokPerSec !== null
          ? `${e.activeEndpoint.tokPerSec.toFixed(1)} tok/s`
          : 'Unmeasured',
      isWinner: speedLeaderSlug === e.model.slug,
    })),
    makeRow('latency_ms', 'benchmarks', 'Time to First Token / Latency', (e) => ({
      display:
        e.activeEndpoint.latencyMs !== null
          ? `${e.activeEndpoint.latencyMs.toFixed(0)} ms`
          : 'Unmeasured',
    })),

    // CAPABILITIES & LIMITS
    makeRow('context_window', 'capabilities', 'Context Window', (e) => ({
      display: e.model.contextWindow ?? 'Unknown',
    })),
    makeRow('max_output', 'capabilities', 'Max Output Tokens', (e) => ({
      display: e.model.maxOutputTokens ?? 'Unknown',
    })),
    makeRow('input_modalities', 'capabilities', 'Input Modalities', (e) => {
      const inputs = getSupportedInputModalities(e.model.canonicalModalities);
      return { display: inputs.length > 0 ? inputs.join(', ') : 'Unknown' };
    }),
    makeRow('output_modalities', 'capabilities', 'Output Modalities', (e) => {
      const outputs = getSupportedOutputModalities(
        e.model.canonicalModalities,
        e.model.isNonGenerative,
      );
      return { display: outputs.length > 0 ? outputs.join(', ') : 'Unknown' };
    }),
    makeRow('cap_tools', 'capabilities', 'Tool Calling', (e) => ({
      display: formatTriStateLabel(e.model.canonicalCapabilities.tools),
    })),
    makeRow('cap_structured', 'capabilities', 'Structured Output', (e) => ({
      display: formatTriStateLabel(e.model.canonicalCapabilities.structuredOutput),
    })),
    makeRow('cap_reasoning', 'capabilities', 'Reasoning Mode', (e) => ({
      display: formatTriStateLabel(e.model.canonicalCapabilities.reasoning),
    })),
    makeRow('cap_caching', 'capabilities', 'Prompt Caching', (e) => ({
      display: formatTriStateLabel(e.model.canonicalCapabilities.caching),
    })),
    makeRow('cap_batch', 'capabilities', 'Batch API', (e) => ({
      display: formatTriStateLabel(e.model.canonicalCapabilities.batch),
    })),
    makeRow('use_cases', 'capabilities', 'Canonical Use Cases', (e) => ({
      display:
        e.model.useCases.length > 0
          ? e.model.useCases
              .slice(0, 4)
              .map((id) => CANONICAL_USE_CASE_METADATA[id]?.label ?? id)
              .join(', ')
          : 'Unknown / Unclassified',
    })),

    // HOSTING & RATE LIMITS
    makeRow('developer', 'hosting', 'Developer (Creator Lab)', (e) => ({
      display: e.model.provider,
    })),
    makeRow('active_host', 'hosting', 'Active Serving Provider', (e) => ({
      display: `${e.activeEndpoint.host} (${e.activeEndpoint.providerType})`,
    })),
    makeRow('deployment_count', 'hosting', 'Listed Deployments / Hosts', (e) => ({
      display: `${e.deployments.length} endpoint${e.deployments.length === 1 ? '' : 's'}`,
    })),
    makeRow('family_version', 'hosting', 'Family & Listing Type', (e) => ({
      display: [
        e.model.family ?? 'No family',
        formatEntityKindLabel(e.model.entityKind),
        e.model.snapshotDate ? `(${e.model.snapshotDate})` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    })),
    makeRow('rate_limits_min', 'hosting', 'Per-Minute Limits (RPM / TPM)', (e) => ({
      display:
        e.model.rpmLimit || e.model.tpmLimit
          ? `${e.model.rpmLimit ?? '—'} RPM / ${e.model.tpmLimit ?? '—'} TPM`
          : 'Unlisted',
    })),
    makeRow(
      'rate_limits_day',
      'hosting',
      'Daily Quotas (RPD / TPD)',
      (e) => {
        if (e.model.ambiguousDailyLimitRaw) {
          return {
            display: `Unverified unit (${e.model.ambiguousDailyLimitRaw})`,
            isWarning: true,
          };
        }
        return {
          display:
            e.model.rpdLimit || e.model.tpdLimit
              ? `${e.model.rpdLimit ?? '—'} RPD / ${e.model.tpdLimit ?? '—'} TPD`
              : 'Unlisted',
        };
      },
      'Unitless daily limits are marked unverified and never compared as equivalent units.',
    ),

    // GOVERNANCE, LICENSE, LIFECYCLE & EVIDENCE
    makeRow('license', 'governance', 'License & Weight Access', (e) => ({
      display: e.model.licenseLabel
        ? `${formatLicenseCategoryLabel(e.model.licenseCategory)} (${e.model.licenseLabel})`
        : formatLicenseCategoryLabel(e.model.licenseCategory),
    })),
    makeRow('self_hosting', 'governance', 'Self-Hosting Eligibility', (e) => ({
      display: formatSelfHostabilityLabel(e.model.selfHostable),
    })),
    makeRow('lifecycle', 'governance', 'Lifecycle & Successor', (e) => ({
      display: e.model.successorSlug
        ? `${formatLifecycleLabel(e.model.lifecycleKey)} → ${e.model.successorSlug}`
        : formatLifecycleLabel(e.model.lifecycleKey),
      isWarning: !e.model.isActiveLifecycle,
    })),
    makeRow('price_history', 'governance', 'Price History Coverage', (e) => ({
      display:
        e.model.priceHistorySummary.entryCount > 0
          ? `${e.model.priceHistorySummary.entryCount} record${e.model.priceHistorySummary.entryCount === 1 ? '' : 's'} (${e.model.priceHistorySummary.earliestDate ?? '?'} – ${e.model.priceHistorySummary.latestDate ?? '?'})`
          : 'No history recorded',
    })),
    makeRow('evidence', 'governance', 'Evidence & Verification', (e) => ({
      display: `${e.model.evidenceStatus} (${e.model.evidenceConfidence} confidence)${
        e.model.pricingVerifiedDate ? ` · ${e.model.pricingVerifiedDate.slice(0, 10)}` : ''
      }`,
    })),
  ];

  // Reorder sections according to selected metric priority
  const sectionOrder: ComparisonSectionId[] =
    options.priority === 'all'
      ? DEFAULT_SECTION_ORDER
      : [options.priority, ...DEFAULT_SECTION_ORDER.filter((s) => s !== options.priority)];

  const ordered = [...allRows].sort(
    (a, b) => sectionOrder.indexOf(a.section) - sectionOrder.indexOf(b.section),
  );

  const visibleRows = options.diffOnly ? ordered.filter((r) => r.hasDifference) : ordered;
  const hiddenIdenticalCount = ordered.length - visibleRows.length;

  return {
    rows: visibleRows,
    hiddenIdenticalCount,
    leaders: {
      costLeaderSlug,
      speedLeaderSlug,
      benchmarkLeaderSlug,
      valueLeaderSlug,
      costComparable,
      benchmarkComparable,
      incompatibilityNotes,
    },
  };
}

function escapeCsvCell(raw: string): string {
  // Guard against spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Generates CSV output matching the EXACT displayed comparison rows and values.
 */
export function buildComparisonCsv(
  rows: readonly ComparisonMatrixRow[],
  evaluated: readonly EvaluatedCompareModel[],
  meta?: {
    endpointMode?: string;
    workloadDescription?: string;
    diffOnly?: boolean;
    priority?: string;
  },
): string {
  const lines: string[] = [];
  if (meta?.workloadDescription) {
    lines.push(
      [
        'PromptBill Comparison Export',
        meta.workloadDescription,
        meta.endpointMode ? `Endpoint policy: ${meta.endpointMode}` : '',
        meta.diffOnly ? 'Filter: Differences only' : 'Filter: All rows',
      ]
        .filter(Boolean)
        .map(escapeCsvCell)
        .join(','),
    );
  }

  const header = ['Section', 'Metric', ...evaluated.map((e) => `${e.model.name} (${e.model.provider})`)];
  lines.push(header.map(escapeCsvCell).join(','));

  for (const row of rows) {
    const values = [row.section, row.label, ...row.cells.map((c) => c.display)];
    lines.push(values.map(escapeCsvCell).join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}
