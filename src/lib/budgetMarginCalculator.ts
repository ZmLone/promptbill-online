import {
  calculateModelCost,
  parseContextTokens,
  type CostBreakdown,
} from './pricingEngine.ts';
import type { ToolModelData } from './toolModelData.ts';

export const DAYS_PER_MONTH = 30;

export interface BudgetMarginInputs {
  /** Monthly AI API budget cap in USD */
  monthlyBudgetUsd: number;
  /** Fixed subscription / seat plan cost in USD/month for API vs. subscription break-even */
  subscriptionMonthlyUsd: number;
  /** SaaS subscription price charged per active user/seat in USD/month */
  seatPriceMonthlyUsd: number;
  /** Number of active users / seats */
  activeUsers: number;
  /** Average API calls per user per day */
  callsPerUserPerDay: number;
  /** Non-AI COGS per user/month (hosting, DB, payment fees) in USD */
  otherCogsPerUserUsd: number;
  /** Target gross margin percentage (0–100) */
  targetGrossMarginPercent: number;
  /** Token & optimization assumptions shared with pricingEngine */
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  cacheHitPercent: number;
  cacheWriteSharePercent: number;
  batchPercent: number;
  retriesPercent: number;
}

export const MAX_USD_INPUT = 1_000_000_000;
export const MAX_ACTIVE_USERS = 100_000_000;
export const MAX_CALLS_PER_USER_PER_DAY = 1_000_000;
export const MAX_TOKENS_PER_CALL = 10_000_000;
const COST_PROBE_CALLS_PER_DAY = 10_000; // 300,000 monthly calls -> ~1.6e-10 USD/call precision

export interface BudgetMarginPreset {
  id: string;
  label: string;
  description: string;
  inputs: BudgetMarginInputs;
}

export const DEFAULT_BUDGET_MARGIN_INPUTS: BudgetMarginInputs = {
  monthlyBudgetUsd: 500,
  subscriptionMonthlyUsd: 20,
  seatPriceMonthlyUsd: 29,
  activeUsers: 100,
  callsPerUserPerDay: 20,
  otherCogsPerUserUsd: 2,
  targetGrossMarginPercent: 75,
  inputTokensPerCall: 2500,
  outputTokensPerCall: 600,
  cacheHitPercent: 30,
  cacheWriteSharePercent: 10,
  batchPercent: 0,
  retriesPercent: 3,
};

export const BUDGET_MARGIN_PRESETS: BudgetMarginPreset[] = [
  {
    id: 'b2b-saas-copilot',
    label: 'B2B SaaS Copilot ($29/seat)',
    description: '100 users, 20 calls/user/day, 2.5K in / 600 out, 30% cache, 75% target margin',
    inputs: { ...DEFAULT_BUDGET_MARGIN_INPUTS },
  },
  {
    id: 'indie-pro-app',
    label: 'Indie Pro App ($15/mo)',
    description: '250 users, 12 calls/user/day, 1.5K in / 450 out, $200 AI budget',
    inputs: {
      monthlyBudgetUsd: 200,
      subscriptionMonthlyUsd: 20,
      seatPriceMonthlyUsd: 15,
      activeUsers: 250,
      callsPerUserPerDay: 12,
      otherCogsPerUserUsd: 1,
      targetGrossMarginPercent: 80,
      inputTokensPerCall: 1500,
      outputTokensPerCall: 450,
      cacheHitPercent: 20,
      cacheWriteSharePercent: 5,
      batchPercent: 0,
      retriesPercent: 2,
    },
  },
  {
    id: 'solo-dev-vs-sub',
    label: 'Solo Dev: API vs. $20/mo Sub',
    description: '1 seat, 40 calls/day, 4K in / 1K out — compare metered API to a $20/mo plan',
    inputs: {
      monthlyBudgetUsd: 50,
      subscriptionMonthlyUsd: 20,
      seatPriceMonthlyUsd: 20,
      activeUsers: 1,
      callsPerUserPerDay: 40,
      otherCogsPerUserUsd: 0,
      targetGrossMarginPercent: 70,
      inputTokensPerCall: 4000,
      outputTokensPerCall: 1000,
      cacheHitPercent: 50,
      cacheWriteSharePercent: 10,
      batchPercent: 0,
      retriesPercent: 3,
    },
  },
  {
    id: 'high-volume-support',
    label: 'Support Automation ($99/seat)',
    description: '50 seats, 80 calls/seat/day, 3K in / 500 out, 60% cache, $1,500 budget',
    inputs: {
      monthlyBudgetUsd: 1500,
      subscriptionMonthlyUsd: 60,
      seatPriceMonthlyUsd: 99,
      activeUsers: 50,
      callsPerUserPerDay: 80,
      otherCogsPerUserUsd: 5,
      targetGrossMarginPercent: 75,
      inputTokensPerCall: 3000,
      outputTokensPerCall: 500,
      cacheHitPercent: 60,
      cacheWriteSharePercent: 10,
      batchPercent: 20,
      retriesPercent: 4,
    },
  },
];

export interface BudgetCapacityMetrics {
  hasPricingData: boolean;
  costPerCallUsd: number | null;
  monthlyAiSpendUsd: number | null;
  maxCallsPerMonth: number | null;
  maxCallsPerDay: number | null;
  maxUsersWithinBudget: number | null;
  budgetUtilizationPercent: number | null;
  fitsBudget: boolean | null;
}

export interface SubscriptionBreakEvenMetrics {
  subscriptionMonthlyUsd: number;
  aiSpendPerSeatUsd: number | null;
  breakEvenCallsPerMonth: number | null;
  breakEvenCallsPerDay: number | null;
  apiCheaperPerSeat: boolean | null;
  seatSavingsVsSubscriptionUsd: number | null;
}

export interface SaasMarginMetrics {
  aiCogsPerUserUsd: number | null;
  otherCogsPerUserUsd: number;
  totalCogsPerUserUsd: number | null;
  grossProfitPerUserUsd: number | null;
  grossMarginPercent: number | null;
  meetsTargetMargin: boolean | null;
  totalMonthlyRevenueUsd: number;
  totalMonthlyCogsUsd: number | null;
  totalMonthlyGrossProfitUsd: number | null;
  recommendedSeatPriceUsd: number | null;
  maxCallsPerUserPerDayForTargetMargin: number | null;
}

export interface BudgetMarginEvaluation {
  model: ToolModelData;
  breakdown: CostBreakdown;
  budget: BudgetCapacityMetrics;
  breakEven: SubscriptionBreakEvenMetrics;
  saas: SaasMarginMetrics;
  contextFit: {
    maxContextTokens: number | null;
    requestTokens: number;
    exceedsContextWindow: boolean | null;
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function nonNegative(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

export function sanitizeBudgetMarginInputs(inputs: BudgetMarginInputs): BudgetMarginInputs {
  const cacheHitPercent = clamp(inputs.cacheHitPercent, 0, 100);
  // Matches pricingEngine.ts: cacheWriteSharePercent is the % of uncached input (0–100).
  const cacheWriteSharePercent = clamp(inputs.cacheWriteSharePercent, 0, 100);
  return {
    monthlyBudgetUsd: clamp(nonNegative(inputs.monthlyBudgetUsd), 0, MAX_USD_INPUT),
    subscriptionMonthlyUsd: clamp(nonNegative(inputs.subscriptionMonthlyUsd), 0, MAX_USD_INPUT),
    seatPriceMonthlyUsd: clamp(nonNegative(inputs.seatPriceMonthlyUsd), 0, MAX_USD_INPUT),
    activeUsers: clamp(Math.round(nonNegative(inputs.activeUsers)), 0, MAX_ACTIVE_USERS),
    callsPerUserPerDay: clamp(nonNegative(inputs.callsPerUserPerDay), 0, MAX_CALLS_PER_USER_PER_DAY),
    otherCogsPerUserUsd: clamp(nonNegative(inputs.otherCogsPerUserUsd), 0, MAX_USD_INPUT),
    targetGrossMarginPercent: clamp(inputs.targetGrossMarginPercent, 0, 100),
    inputTokensPerCall: clamp(Math.round(nonNegative(inputs.inputTokensPerCall)), 0, MAX_TOKENS_PER_CALL),
    outputTokensPerCall: clamp(Math.round(nonNegative(inputs.outputTokensPerCall)), 0, MAX_TOKENS_PER_CALL),
    cacheHitPercent,
    cacheWriteSharePercent,
    batchPercent: clamp(inputs.batchPercent, 0, 100),
    // Matches pricingEngine.ts maximum retries cap (0–100%).
    retriesPercent: clamp(inputs.retriesPercent, 0, 100),
  };
}

export function evaluateBudgetMargin(
  model: ToolModelData,
  rawInputs: BudgetMarginInputs
): BudgetMarginEvaluation {
  const inputs = sanitizeBudgetMarginInputs(rawInputs);
  const totalCallsPerDay = inputs.activeUsers * inputs.callsPerUserPerDay;

  // Scaled probe preserves full pricingEngine.ts parity while avoiding 4-decimal rounding collapse
  // on low-cost models (where a single call can be < $0.00005 and round to $0.0000).
  const costProbeBreakdown = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerCall,
    outputTokensPerCall: inputs.outputTokensPerCall,
    callsPerDay: COST_PROBE_CALLS_PER_DAY,
    cacheHitPercent: inputs.cacheHitPercent,
    cacheWriteSharePercent: inputs.cacheWriteSharePercent,
    batchPercent: inputs.batchPercent,
    retriesPercent: inputs.retriesPercent,
  });

  const breakdown = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerCall,
    outputTokensPerCall: inputs.outputTokensPerCall,
    callsPerDay: totalCallsPerDay,
    cacheHitPercent: inputs.cacheHitPercent,
    cacheWriteSharePercent: inputs.cacheWriteSharePercent,
    batchPercent: inputs.batchPercent,
    retriesPercent: inputs.retriesPercent,
  });

  const hasPricingData =
    breakdown.hasPricingData &&
    costProbeBreakdown.hasPricingData &&
    costProbeBreakdown.monthlyTotalCost !== null &&
    breakdown.monthlyTotalCost !== null;

  const probeMonthlyCalls = COST_PROBE_CALLS_PER_DAY * DAYS_PER_MONTH;
  const costPerCallUsd =
    hasPricingData && costProbeBreakdown.monthlyTotalCost !== null
      ? costProbeBreakdown.monthlyTotalCost / probeMonthlyCalls
      : null;
  const monthlyAiSpendUsd = hasPricingData ? breakdown.monthlyTotalCost : null;
  const aiCogsPerUserUsd =
    hasPricingData && costPerCallUsd !== null && monthlyAiSpendUsd !== null
      ? inputs.activeUsers > 0
        ? monthlyAiSpendUsd / inputs.activeUsers
        : costPerCallUsd * inputs.callsPerUserPerDay * DAYS_PER_MONTH
      : null;

  // Budget capacity (tiny 1e-12 epsilon avoids IEEE-754 under-flooring e.g. 0.3 / 0.1 = 2.9999999999999996)
  const maxCallsPerMonth =
    costPerCallUsd !== null && costPerCallUsd > 0
      ? Math.floor(inputs.monthlyBudgetUsd / costPerCallUsd + 1e-12)
      : null;
  const maxCallsPerDay =
    maxCallsPerMonth !== null ? maxCallsPerMonth / DAYS_PER_MONTH : null;
  const maxUsersWithinBudget =
    aiCogsPerUserUsd !== null && aiCogsPerUserUsd > 0
      ? Math.floor(inputs.monthlyBudgetUsd / aiCogsPerUserUsd + 1e-12)
      : null;
  const budgetUtilizationPercent =
    monthlyAiSpendUsd !== null && inputs.monthlyBudgetUsd > 0
      ? (monthlyAiSpendUsd / inputs.monthlyBudgetUsd) * 100
      : null;
  const fitsBudget =
    monthlyAiSpendUsd !== null ? monthlyAiSpendUsd <= inputs.monthlyBudgetUsd : null;

  // API vs. fixed subscription break-even
  const breakEvenCallsPerMonth =
    costPerCallUsd !== null && costPerCallUsd > 0 && inputs.subscriptionMonthlyUsd > 0
      ? inputs.subscriptionMonthlyUsd / costPerCallUsd
      : null;
  const breakEvenCallsPerDay =
    breakEvenCallsPerMonth !== null ? breakEvenCallsPerMonth / DAYS_PER_MONTH : null;
  const seatSavingsVsSubscriptionUsd =
    aiCogsPerUserUsd !== null ? inputs.subscriptionMonthlyUsd - aiCogsPerUserUsd : null;
  const apiCheaperPerSeat =
    aiCogsPerUserUsd !== null ? aiCogsPerUserUsd < inputs.subscriptionMonthlyUsd : null;

  // SaaS unit economics & gross margin
  const totalCogsPerUserUsd =
    aiCogsPerUserUsd !== null ? aiCogsPerUserUsd + inputs.otherCogsPerUserUsd : null;
  const grossProfitPerUserUsd =
    totalCogsPerUserUsd !== null ? inputs.seatPriceMonthlyUsd - totalCogsPerUserUsd : null;
  const grossMarginPercent =
    grossProfitPerUserUsd !== null && inputs.seatPriceMonthlyUsd > 0
      ? (grossProfitPerUserUsd / inputs.seatPriceMonthlyUsd) * 100
      : null;
  const meetsTargetMargin =
    grossMarginPercent !== null ? grossMarginPercent >= inputs.targetGrossMarginPercent : null;

  const totalMonthlyRevenueUsd = inputs.seatPriceMonthlyUsd * inputs.activeUsers;
  const totalMonthlyCogsUsd =
    totalCogsPerUserUsd !== null ? totalCogsPerUserUsd * inputs.activeUsers : null;
  const totalMonthlyGrossProfitUsd =
    totalMonthlyCogsUsd !== null ? totalMonthlyRevenueUsd - totalMonthlyCogsUsd : null;

  const targetCostRatio = 1 - inputs.targetGrossMarginPercent / 100;
  const recommendedSeatPriceUsd =
    totalCogsPerUserUsd !== null
      ? targetCostRatio > 0
        ? totalCogsPerUserUsd / targetCostRatio
        : totalCogsPerUserUsd === 0
          ? 0
          : null
      : null;

  const allowedAiCogsPerUser =
    inputs.seatPriceMonthlyUsd * targetCostRatio - inputs.otherCogsPerUserUsd;
  let maxCallsPerUserPerDayForTargetMargin: number | null = null;
  if (hasPricingData && inputs.seatPriceMonthlyUsd > 0) {
    if (allowedAiCogsPerUser < 0 || (allowedAiCogsPerUser === 0 && (costPerCallUsd ?? 0) > 0)) {
      maxCallsPerUserPerDayForTargetMargin = 0;
    } else if (costPerCallUsd !== null && costPerCallUsd > 0) {
      maxCallsPerUserPerDayForTargetMargin =
        allowedAiCogsPerUser / (costPerCallUsd * DAYS_PER_MONTH);
    }
  }

  // Context fit
  const requestTokens = inputs.inputTokensPerCall + inputs.outputTokensPerCall;
  const maxContextTokens = parseContextTokens(model.contextWindow);
  const exceedsContextWindow =
    maxContextTokens !== null ? requestTokens > maxContextTokens : null;

  return {
    model,
    breakdown,
    budget: {
      hasPricingData,
      costPerCallUsd,
      monthlyAiSpendUsd,
      maxCallsPerMonth,
      maxCallsPerDay,
      maxUsersWithinBudget,
      budgetUtilizationPercent,
      fitsBudget,
    },
    breakEven: {
      subscriptionMonthlyUsd: inputs.subscriptionMonthlyUsd,
      aiSpendPerSeatUsd: aiCogsPerUserUsd,
      breakEvenCallsPerMonth,
      breakEvenCallsPerDay,
      apiCheaperPerSeat,
      seatSavingsVsSubscriptionUsd,
    },
    saas: {
      aiCogsPerUserUsd,
      otherCogsPerUserUsd: inputs.otherCogsPerUserUsd,
      totalCogsPerUserUsd,
      grossProfitPerUserUsd,
      grossMarginPercent,
      meetsTargetMargin,
      totalMonthlyRevenueUsd,
      totalMonthlyCogsUsd,
      totalMonthlyGrossProfitUsd,
      recommendedSeatPriceUsd,
      maxCallsPerUserPerDayForTargetMargin,
    },
    contextFit: {
      maxContextTokens,
      requestTokens,
      exceedsContextWindow,
    },
  };
}

export type BudgetMarginSortKey = 'margin' | 'spend' | 'capacity';

export function rankModelsForBudgetMargin(
  models: ToolModelData[],
  inputs: BudgetMarginInputs,
  options?: {
    onlyFitBudget?: boolean;
    onlyMeetTargetMargin?: boolean;
    onlyFitContext?: boolean;
    sortBy?: BudgetMarginSortKey;
  }
): BudgetMarginEvaluation[] {
  const sortBy = options?.sortBy ?? 'margin';
  let evaluations = models
    .map((model) => evaluateBudgetMargin(model, inputs))
    .filter((item) => item.budget.hasPricingData);

  if (options?.onlyFitBudget) {
    evaluations = evaluations.filter((item) => item.budget.fitsBudget === true);
  }
  if (options?.onlyMeetTargetMargin) {
    evaluations = evaluations.filter((item) => item.saas.meetsTargetMargin === true);
  }
  if (options?.onlyFitContext) {
    // Only admit models whose context window is documented and verified to fit.
    evaluations = evaluations.filter((item) => item.contextFit.exceedsContextWindow === false);
  }

  return evaluations.sort((a, b) => {
    const aSpend = a.budget.monthlyAiSpendUsd ?? Number.POSITIVE_INFINITY;
    const bSpend = b.budget.monthlyAiSpendUsd ?? Number.POSITIVE_INFINITY;
    if (sortBy === 'spend') {
      if (aSpend !== bSpend) return aSpend - bSpend;
      return a.model.name.localeCompare(b.model.name);
    }
    if (sortBy === 'capacity') {
      const aCap = a.budget.maxCallsPerMonth ?? Number.POSITIVE_INFINITY;
      const bCap = b.budget.maxCallsPerMonth ?? Number.POSITIVE_INFINITY;
      if (bCap !== aCap) return bCap - aCap;
      return a.model.name.localeCompare(b.model.name);
    }
    // default: highest gross margin first
    const aMargin = a.saas.grossMarginPercent ?? Number.NEGATIVE_INFINITY;
    const bMargin = b.saas.grossMarginPercent ?? Number.NEGATIVE_INFINITY;
    if (bMargin !== aMargin) return bMargin - aMargin;
    if (aSpend !== bSpend) return aSpend - bSpend;
    return a.model.name.localeCompare(b.model.name);
  });
}
