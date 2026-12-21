import { formatCurrency, type CostInputs } from './pricingEngine.ts';

export type WorkloadUsage = {
  slug: string;
  input: number;
  output: number;
  calls: number;
  cacheHitPercent: number;
  batchPercent: number;
  retriesPercent: number;
};

export const workloadCurrencies = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'INR'] as const;
type WorkloadCurrency = typeof workloadCurrencies[number];

export type WorkloadMoney = {
  currency: WorkloadCurrency;
  unitsPerUsd: number;
  monthlyBudget: number | null;
};

export type SavedWorkload = WorkloadUsage & WorkloadMoney & {
  id: string;
  name: string;
  baseline: number | null;
  baselineUsage: WorkloadUsage;
  saved: string;
};

export const savedWorkloadsKey = 'promptbill-workloads-v1';
export const defaultWorkloadMoney: WorkloadMoney = { currency: 'USD', unitsPerUsd: 1, monthlyBudget: null };

export function formatWorkloadAmount(amount: number | null, money: WorkloadMoney) {
  if (amount === null || !Number.isFinite(amount * money.unitsPerUsd)) return 'N/A';
  if (money.currency === 'USD') return formatCurrency(amount);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: money.currency, maximumFractionDigits: 4 })
    .format(amount * money.unitsPerUsd);
}

export function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export type BudgetAlertInputs = Pick<WorkloadUsage, 'input' | 'output' | 'calls' | 'retriesPercent'> &
  Pick<WorkloadMoney, 'unitsPerUsd'> & { monthlyBudget: number };

export function parseBudgetAlertInputs(value: unknown): BudgetAlertInputs | null {
  if (!record(value) || Object.keys(value).length !== 6) return null;
  const { input, output, calls, retriesPercent, monthlyBudget, unitsPerUsd } = value;
  if (!nonnegative(input) || !nonnegative(output) || !nonnegative(calls) ||
      !nonnegative(retriesPercent) || retriesPercent > 100 || !nonnegative(monthlyBudget) ||
      !nonnegative(unitsPerUsd) || unitsPerUsd === 0) return null;
  return { input, output, calls, retriesPercent, monthlyBudget, unitsPerUsd };
}

export function usesStandardWorkloadRates({ cacheHitPercent, input, batchPercent }: WorkloadUsage) {
  return (cacheHitPercent === 0 || input === 0) && batchPercent === 0;
}

export function budgetAlertInputs(workload: SavedWorkload): BudgetAlertInputs | null {
  if (!usesStandardWorkloadRates(workload)) return null;
  const { input, output, calls, retriesPercent, monthlyBudget, unitsPerUsd } = workload;
  return parseBudgetAlertInputs({ input, output, calls, retriesPercent, monthlyBudget, unitsPerUsd });
}

export function dated(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function usage(value: unknown): WorkloadUsage {
  if (!record(value)) throw new Error('Invalid workload usage');
  const { slug, input, output, calls, cacheHitPercent = 0, batchPercent = 0, retriesPercent = 0 } = value;
  if (typeof slug !== 'string' || !nonnegative(input) || !nonnegative(output) || !nonnegative(calls)
    || !nonnegative(cacheHitPercent) || cacheHitPercent > 100
    || !nonnegative(batchPercent) || batchPercent > 100 || !nonnegative(retriesPercent) || retriesPercent > 100) {
    throw new Error('Invalid workload usage');
  }
  return { slug, input, output, calls, cacheHitPercent, batchPercent, retriesPercent };
}

export function parseSavedWorkloads(value: unknown): SavedWorkload[] {
  if (!Array.isArray(value)) throw new Error('Invalid saved workloads');
  const items = value.map((item: unknown): SavedWorkload => {
    if (!record(item)) throw new Error('Invalid saved workload');
    const { id, name, baseline, saved, currency = 'USD', unitsPerUsd = 1, monthlyBudget = null } = item;
    const supportedCurrency = workloadCurrencies.find(code => code === currency);
    if (typeof id !== 'string' || !id || typeof name !== 'string'
      || (baseline !== null && !nonnegative(baseline)) || !dated(saved) || !supportedCurrency
      || !nonnegative(unitsPerUsd) || unitsPerUsd <= 0 || (currency === 'USD' && unitsPerUsd !== 1)
      || (monthlyBudget !== null && !nonnegative(monthlyBudget))) {
      throw new Error('Invalid saved workload');
    }
    const current = usage(item);
    return { id, name, ...current, currency: supportedCurrency, unitsPerUsd, monthlyBudget, baseline, saved,
      baselineUsage: item.baselineUsage === undefined ? current : usage(item.baselineUsage) };
  });
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Duplicate workload');
  return items;
}

export function workloadCostInputs(usage: Omit<WorkloadUsage, 'slug'>): CostInputs {
  return {
    inputTokensPerCall: usage.input,
    outputTokensPerCall: usage.output,
    callsPerDay: usage.calls,
    cacheHitPercent: usage.cacheHitPercent,
    batchPercent: usage.batchPercent,
    retriesPercent: usage.retriesPercent,
  };
}

export function matchesBaseline(workload: SavedWorkload): boolean {
  const { slug, ...traffic } = workload.baselineUsage;
  return workload.slug === slug
    && Object.entries(traffic).every(([key, value]) => workload[key as keyof typeof traffic] === value);
}
