import { calculateModelCost, parseContextTokens } from './pricingEngine.ts';
import { nonnegative, record, usesStandardWorkloadRates, workloadCostInputs, type BudgetAlertInputs, type SavedWorkload } from './savedWorkloads.ts';
import { isCalendarDate, localDateKey, type TimelineEvent } from './updateTimeline.ts';

export const workspaceAlertsKey = 'promptbill-alerts-v1';
export const defaultPriceThresholdPercent = 10;
export const priceThresholdTolerance = 1e-10;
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
  const dismissed = new Set(settings.dismissed);
  return recentDeprecations(events, deprecatedSlugs, recentAlertWindow(now))
    .filter(event => watchedSlugs.has(event.modelSlug) && !dismissed.has(event.id));
}

export function recentDeprecations(events: TimelineEvent[], deprecatedSlugs: ReadonlySet<string>,
  { start, today }: { start: string; today: string }) {
  const eligible = events.filter((event): event is TimelineEvent & { modelSlug: string; sourceUrl: string } =>
    event.category === 'deprecation' && !!event.modelSlug && deprecatedSlugs.has(event.modelSlug) &&
    event.date >= start && event.date <= today && isCalendarDate(event.date) &&
    event.dateLabel === 'Catalog revision' && catalogRevisionUrl.test(event.sourceUrl ?? ''));
  const seen = new Set<string>();
  return eligible.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .filter(event => {
      if (seen.has(event.modelSlug)) return false;
      seen.add(event.modelSlug);
      return true;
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

export function recentAlternativeChanges(changes: ObservedAlternativeChange[], { start, today }: { start: string; today: string }) {
  const seen = new Set<string>();
  return [...changes].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .filter(change => {
      if (!isCalendarDate(change.date) || change.date < start || change.date > today ||
          !catalogRevisionUrl.test(change.sourceUrl) || seen.has(change.slug)) return false;
      seen.add(change.slug);
      return true;
    });
}

export function alternativeAlerts(
  changes: ObservedAlternativeChange[],
  watchedSlugs: ReadonlySet<string>,
  workloads: SavedWorkload[],
  settings: AlertSettings,
  now: Date,
) {
  if (settings.status !== 'active') return [];
  const dismissed = new Set(settings.dismissed);
  return recentAlternativeChanges(changes, recentAlertWindow(now)).filter(change =>
    !dismissed.has(change.id) && (watchedSlugs.has(change.slug) || workloads.some(workload =>
      workload.slug === change.slug && change.maxOutput !== null && workload.output <= change.maxOutput &&
      workload.input + workload.output <= change.context &&
      workload.cacheHitPercent === 0 && workload.batchPercent === 0)));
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

export type AlertEvidence = {
  events: TimelineEvent[];
  deprecatedSlugs: ReadonlySet<string>;
  priceChanges: ObservedPriceChange[];
  successorChanges: ObservedAlternativeChange[];
};

export function hasReviewedPriceSources(change: ObservedPriceChange) {
  return change.before.sourceUrl !== change.after.sourceUrl &&
    catalogRevisionUrl.test(change.before.sourceUrl) && catalogRevisionUrl.test(change.after.sourceUrl);
}

export function recentPriceChanges(changes: ObservedPriceChange[], { start, today }: { start: string; today: string }) {
  const seen = new Set<string>();
  return [...changes].sort((a, b) => b.after.date.localeCompare(a.after.date) || a.id.localeCompare(b.id))
    .filter(change => {
      const { before, after } = change;
      if (!isCalendarDate(before.date) || !isCalendarDate(after.date) || before.date >= after.date ||
          after.date < start || after.date > today ||
          ![before.inputPer1M, before.outputPer1M, after.inputPer1M, after.outputPer1M].every(nonnegative)) return false;
      const listing = JSON.stringify([change.slug, change.host]);
      if (seen.has(listing)) return false;
      seen.add(listing);
      return true;
    });
}

type StandardRates = Pick<DatedRates, 'inputPer1M' | 'outputPer1M'>;

export function largestRateChangePercent({ before, after }: { before: StandardRates; after: StandardRates }) {
  const percent = (oldRate: number, newRate: number) => {
    if (oldRate === newRate) return null;
    if (oldRate === 0) return Infinity;
    return Math.abs(newRate - oldRate) / oldRate * 100;
  };
  const input = percent(before.inputPer1M, after.inputPer1M);
  const output = percent(before.outputPer1M, after.outputPer1M);
  if (input === null) return output;
  if (output === null) return input;
  return Math.max(input, output);
}

export function standardWorkloadImpact(change: ObservedPriceChange,
  workload: Omit<BudgetAlertInputs, 'monthlyBudget'> & { monthlyBudget: number | null }) {
  const contextLimit = parseContextTokens(change.contextWindow);
  if ((contextLimit !== null && workload.input + workload.output > contextLimit) ||
    (change.longContextThresholdTokens && workload.input > change.longContextThresholdTokens)) {
    return null;
  }

  const estimate = ({ inputPer1M, outputPer1M }: DatedRates) => calculateModelCost({
    id: change.slug, name: change.modelName, provider: change.host, inputPer1M, outputPer1M,
    cachedInputPer1M: null, cacheWritePer1M: null, batchDiscount: null,
  }, workloadCostInputs({ ...workload, cacheHitPercent: 0, batchPercent: 0 })).monthlyTotalCost;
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
  const dismissed = new Set(settings.dismissed);
  return recentPriceChanges(changes, recentAlertWindow(now)).flatMap(change => {
    if (dismissed.has(change.id)) return [];

    const related = workloads.filter(workload => workload.slug === change.slug);
    if (!watchedSlugs.has(change.slug) && !related.length) return [];

    const percent = largestRateChangePercent(change);
    const meetsThreshold = percent !== null && (percent >= settings.priceThresholdPercent ||
      settings.priceThresholdPercent - percent < priceThresholdTolerance);
    const impacts = related.map(workload => ({
      workload, estimate: usesStandardWorkloadRates(workload) ? standardWorkloadImpact(change, workload) : null,
    }));
    if (!meetsThreshold && !impacts.some(({ estimate }) => estimate?.crossing)) return [];
    return [{ change, impacts }];
  });
}
