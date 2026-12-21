import { record } from './savedWorkloads.ts';
import { filterTimeline, isCalendarDate, type TimelineEvent } from './updateTimeline.ts';

export const workspaceAlertsKey = 'promptbill-alerts-v1';

export type AlertSettings = {
  status: 'off' | 'active' | 'paused';
  dismissed: string[];
};

export function readAlertSettings(storage: Pick<Storage, 'getItem'>): AlertSettings {
  const stored = storage.getItem(workspaceAlertsKey);
  if (stored === null) return { status: 'off', dismissed: [] };
  const value: unknown = JSON.parse(stored);
  if (!record(value) || (value.status !== 'off' && value.status !== 'active' && value.status !== 'paused')
    || !Array.isArray(value.dismissed) || !value.dismissed.every(id => typeof id === 'string' && id.length > 0)) {
    throw new Error('Invalid alert settings');
  }
  return { status: value.status, dismissed: value.dismissed };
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
    /^https:\/\/github\.com\/ZmLone\/promptbill-online\/commit\/[a-f0-9]{40}$/.test(event.sourceUrl ?? ''));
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
