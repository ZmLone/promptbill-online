import { calculateModelCost } from './pricingEngine.ts';
import { workloadCostInputs, type SavedWorkload, type WorkloadMoney } from './savedWorkloads.ts';
import type { ToolModelData } from './toolModelData.ts';
import type { TimelineEvent } from './updateTimeline.ts';
import type { ObservedAlternativeChange } from './workspaceAlerts.ts';
import type { Watch } from './workspaceStorage.ts';

export type DashboardBudgetWarning = {
  id: string;
  name: string;
  modelName: string;
  estimatedUsd: number;
  budgetUsd: number;
  status: 'over' | 'near';
  ratio: number;
  money: WorkloadMoney;
};

export type DashboardSpendSummary = {
  estimatedMonthlyUsd: number;
  pricedCount: number;
  unpricedCount: number;
  budgetedCount: number;
  budgetWarnings: DashboardBudgetWarning[];
};

const NEAR_BUDGET_RATIO = 0.85;

export function summarizeDashboardWorkloads(
  workloads: SavedWorkload[],
  models: ToolModelData[],
): DashboardSpendSummary {
  const modelBySlug = new Map(models.filter(model => model.slug).map(model => [model.slug as string, model]));
  let estimatedMonthlyUsd = 0;
  let pricedCount = 0;
  let unpricedCount = 0;
  let budgetedCount = 0;
  const budgetWarnings: DashboardBudgetWarning[] = [];

  for (const workload of workloads) {
    if (workload.monthlyBudget !== null) budgetedCount += 1;
    const model = modelBySlug.get(workload.slug);
    const quote = model ? calculateModelCost(model, workloadCostInputs(workload)) : null;
    const monthlyUsd = quote?.monthlyTotalCost ?? null;
    if (monthlyUsd === null || !Number.isFinite(monthlyUsd)) {
      unpricedCount += 1;
      continue;
    }

    pricedCount += 1;
    estimatedMonthlyUsd += monthlyUsd;

    if (workload.monthlyBudget !== null && workload.monthlyBudget > 0) {
      const estimatedInCurrency = monthlyUsd * workload.unitsPerUsd;
      const ratio = estimatedInCurrency / workload.monthlyBudget;
      if (ratio >= NEAR_BUDGET_RATIO) {
        budgetWarnings.push({
          id: workload.id,
          name: workload.name,
          modelName: model?.name ?? workload.slug,
          estimatedUsd: monthlyUsd,
          budgetUsd: workload.monthlyBudget / workload.unitsPerUsd,
          status: estimatedInCurrency > workload.monthlyBudget ? 'over' : 'near',
          ratio,
          money: {
            currency: workload.currency,
            unitsPerUsd: workload.unitsPerUsd,
            monthlyBudget: workload.monthlyBudget,
          },
        });
      }
    }
  }

  budgetWarnings.sort((left, right) => {
    if (left.status !== right.status) return left.status === 'over' ? -1 : 1;
    return right.ratio - left.ratio;
  });

  return {
    estimatedMonthlyUsd,
    pricedCount,
    unpricedCount,
    budgetedCount,
    budgetWarnings,
  };
}

export function selectRelevantReleases(
  events: TimelineEvent[],
  watches: Watch[],
  workloads: SavedWorkload[],
  models: ToolModelData[],
  limit = 4,
): { items: TimelineEvent[]; personalized: boolean } {
  const launches = events.filter(event => event.category === 'launch');
  if (launches.length === 0) return { items: [], personalized: false };

  const trackedSlugs = new Set([
    ...watches.map(watch => watch.slug),
    ...workloads.map(workload => workload.slug),
  ]);
  const modelBySlug = new Map(models.filter(model => model.slug).map(model => [model.slug as string, model]));
  const trackedProviders = new Set<string>();
  for (const slug of trackedSlugs) {
    const provider = modelBySlug.get(slug)?.provider;
    if (provider) trackedProviders.add(provider.toLowerCase());
  }

  if (trackedProviders.size > 0) {
    const relevant = launches.filter(event => {
      if (!event.modelSlug) return false;
      if (trackedSlugs.has(event.modelSlug)) return true;
      const provider = modelBySlug.get(event.modelSlug)?.provider?.toLowerCase();
      return Boolean(provider && trackedProviders.has(provider));
    });
    if (relevant.length > 0) {
      return { items: relevant.slice(0, limit), personalized: true };
    }
  }

  return { items: launches.slice(0, limit), personalized: false };
}

export function selectRelevantAlternatives(
  alternativeChanges: ObservedAlternativeChange[],
  watches: Watch[],
  workloads: SavedWorkload[],
): ObservedAlternativeChange[] {
  const trackedSlugs = new Set([
    ...watches.map(watch => watch.slug),
    ...workloads.map(workload => workload.slug),
  ]);
  if (trackedSlugs.size === 0) return [];
  return alternativeChanges.filter(change => trackedSlugs.has(change.slug));
}
