import { calculateModelCost, parseContextTokens } from './pricingEngine.ts';
import { nonnegative, record, workloadCostInputs, type SavedWorkload } from './savedWorkloads.ts';
import { filterTimeline, isCalendarDate, localDateKey, type TimelineEvent } from './updateTimeline.ts';

export const workspaceAlertsKey = 'promptbill-alerts-v1';
export const defaultPriceThresholdPercent = 10;
const catalogRevisionUrl = /^https:\/\/github\.com\/ZmLone\/promptbill-online\/commit\/[a-f0-9]{40}$/;

export type AlertSettings = {
  status: 'off' | 'active' | 'paused';
  dismissed: string[];
  priceThresholdPercent: number;
};

export function readAlertSettings(storage: Pick<Storage, 'getItem'>): AlertSettings {
  const stored = storage.getItem(workspaceAlertsKey);
  if (stored === null) return { status: 'off', dismissed: [], priceThresholdPercent: defaultPriceThresholdPercent };
  const value: unknown = JSON.parse(stored);
  if (!record(value) || (value.status !== 'off' && value.status !== 'active' && value.status !== 'paused')
    || !Array.isArray(value.dismissed) || !value.dismissed.every(id => typeof id === 'string' && id.length > 0)) {
    throw new Error('Invalid alert settings');
  }
  const priceThresholdPercent = Object.hasOwn(value, 'priceThresholdPercent')
    ? value.priceThresholdPercent
    : defaultPriceThresholdPercent;
  if (!nonnegative(priceThresholdPercent)) throw new Error('Invalid price threshold');
  return { status: value.status, dismissed: value.dismissed, priceThresholdPercent };
}

export function deprecationAlerts(
  events: TimelineEvent[],
  watchedSlugs: ReadonlySet<string>,
  deprecatedSlugs: ReadonlySet<string>,
  settings: AlertSettings,
  now: Date,
): TimelineEvent[] {
  if (settings.status !== 'active') return [];
  const eligible = events.filter(event => event.modelSlug && deprecatedSlugs.has(event.modelSlug) &&
    isCalendarDate(event.date) && event.dateLabel === 'Catalog revision' &&
    catalogRevisionUrl.test(event.sourceUrl ?? ''));
  const recent = filterTimeline(eligible, { now, previousDate: null, period: 'month', category: 'deprecation', watchedSlugs })
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const dismissed = new Set(settings.dismissed);
  const seen = new Set<string>();
  return recent.filter(event => {
    if (!event.modelSlug || seen.has(event.modelSlug)) return false;
    seen.add(event.modelSlug);
    return !dismissed.has(event.id);
  });
}

export type ObservedAlternativeChange = {
  id: string;
  slug: string;
  modelName: string;
  successorSlug: string;
  successorName: string;
  date: string;
  sourceUrl: string;
  host: string;
  context: number;
  maxOutput: number | null;
};

function recentAlertWindow(now: Date) {
  const earliest = new Date(now);
  earliest.setDate(earliest.getDate() - 29);
  return { start: localDateKey(earliest), today: localDateKey(now) };
}

export function alternativeAlerts(
  changes: ObservedAlternativeChange[],
  watchedSlugs: ReadonlySet<string>,
  workloads: SavedWorkload[],
  settings: AlertSettings,
  now: Date,
) {
  if (settings.status !== 'active') return [];
  const { start, today } = recentAlertWindow(now);
  const dismissed = new Set(settings.dismissed);
  const seen = new Set<string>();

  return [...changes].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .filter(change => {
      if (!isCalendarDate(change.date) || change.date < start || change.date > today ||
          !catalogRevisionUrl.test(change.sourceUrl) || seen.has(change.slug)) return false;
      seen.add(change.slug);
      if (dismissed.has(change.id)) return false;
      return watchedSlugs.has(change.slug) || workloads.some(workload =>
        workload.slug === change.slug && change.maxOutput !== null && workload.output <= change.maxOutput &&
        workload.input + workload.output <= change.context &&
        workload.cacheHitPercent === 0 && workload.batchPercent === 0);
    });
}

type DatedRates = {
  date: string;
  inputPer1M: number;
  outputPer1M: number;
  sourceUrl: string;
};

export type ObservedPriceChange = {
  id: string;
  slug: string;
  modelName: string;
  host: string;
  before: DatedRates;
  after: DatedRates;
  contextWindow?: string | null;
  longContextThresholdTokens?: number | null;
};

function workloadImpact(change: ObservedPriceChange, workload: SavedWorkload) {
  const contextLimit = parseContextTokens(change.contextWindow);
  if ((workload.cacheHitPercent > 0 && workload.input > 0) || workload.batchPercent > 0 ||
    (contextLimit !== null && workload.input + workload.output > contextLimit) ||
    (change.longContextThresholdTokens && workload.input > change.longContextThresholdTokens)) {
    return null;
  }

  const estimate = ({ inputPer1M, outputPer1M }: DatedRates) => calculateModelCost({
    id: change.slug, name: change.modelName, provider: change.host, inputPer1M, outputPer1M,
    cachedInputPer1M: null, cacheWritePer1M: null, batchDiscount: null,
  }, workloadCostInputs(workload)).monthlyTotalCost;
  const before = estimate(change.before);
  const after = estimate(change.after);
  if (!nonnegative(before) || !nonnegative(after) ||
      !Number.isFinite(Math.max(before, after) * workload.unitsPerUsd)) return null;

  let crossing: 'above' | 'within' | null = null;
  const budget = workload.monthlyBudget;
  if (budget !== null) {
    const overBudget = (usd: number) => {
      const amount = usd * workload.unitsPerUsd;
      // Ignore floating point noise at the budget boundary.
      return amount - budget > Number.EPSILON * Math.max(amount, budget) * 2;
    };
    const beforeOver = overBudget(before);
    const afterOver = overBudget(after);
    if (beforeOver !== afterOver) crossing = afterOver ? 'above' : 'within';
  }
  return { before, after, crossing };
}

export function priceAlerts(
  changes: ObservedPriceChange[],
  watchedSlugs: ReadonlySet<string>,
  workloads: SavedWorkload[],
  settings: AlertSettings,
  now: Date,
) {
  if (settings.status !== 'active') return [];
  const { start, today } = recentAlertWindow(now);
  const dismissed = new Set(settings.dismissed);
  const seen = new Set<string>();

  return [...changes].sort((a, b) => b.after.date.localeCompare(a.after.date) || a.id.localeCompare(b.id))
    .flatMap(change => {
      const { before, after } = change;
      if (!isCalendarDate(before.date) || !isCalendarDate(after.date) || before.date >= after.date ||
          after.date < start || after.date > today ||
          ![before.inputPer1M, before.outputPer1M, after.inputPer1M, after.outputPer1M].every(nonnegative)) return [];
      const listing = JSON.stringify([change.slug, change.host]);
      if (seen.has(listing)) return [];
      seen.add(listing);
      if (dismissed.has(change.id)) return [];

      const related = workloads.filter(workload => workload.slug === change.slug);
      if (!watchedSlugs.has(change.slug) && !related.length) return [];

      const meetsThreshold = (oldRate: number, newRate: number) => {
        if (oldRate === newRate) return false;
        if (oldRate === 0) return true;
        const percent = Math.abs(newRate - oldRate) / oldRate * 100;
        return percent >= settings.priceThresholdPercent ||
          settings.priceThresholdPercent - percent < 1e-10;
      };
      const impacts = related.map(workload => ({ workload, estimate: workloadImpact(change, workload) }));
      const budgetCrossed = impacts.some(({ estimate }) => estimate?.crossing);
      if (!budgetCrossed &&
          !meetsThreshold(before.inputPer1M, after.inputPer1M) &&
          !meetsThreshold(before.outputPer1M, after.outputPer1M)) return [];
      return [{ change, impacts }];
    });
}
