export const updateCategories = {
  launch: 'Launch',
  price: 'Price move',
  benchmark: 'Benchmark change',
  specification: 'Specification change',
  endpoint: 'Endpoint added',
  deprecation: 'Deprecation',
} as const;

export type UpdateCategory = keyof typeof updateCategories;

export interface TimelineEvent {
  id: string;
  date: string;
  category: UpdateCategory;
  title: string;
  detail: string;
  modelSlug?: string;
  modelHref?: string;
  dateLabel: string;
  sourceUrl?: string;
}

export const updatePeriods = {
  all: 'All dates',
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'Last 7 days',
  month: 'Last 30 days',
  since: 'Since last visit',
} as const;

export type UpdatePeriod = keyof typeof updatePeriods;

export function localDateKey(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function filterTimeline(
  events: TimelineEvent[],
  { now, previousDate, period, category, watchedSlugs }: {
    now: Date;
    previousDate: string | null;
    period: UpdatePeriod;
    category: UpdateCategory | 'all';
    watchedSlugs: ReadonlySet<string> | null;
  },
) {
  const today = localDateKey(now);
  const daysBack = { all: 0, today: 0, yesterday: 1, week: 6, month: 29, since: 0 }[period];
  const start = new Date(now);
  start.setDate(start.getDate() - daysBack);
  if (period === 'since' && (!previousDate || previousDate > today)) return [];

  const earliest = period === 'all' ? '' : period === 'since' ? previousDate ?? '' : localDateKey(start);
  const latest = period === 'yesterday' ? localDateKey(start) : today;
  return events.filter(event =>
    event.date >= earliest && event.date <= latest &&
    (category === 'all' || category === event.category) &&
    (watchedSlugs === null || (event.modelSlug !== undefined && watchedSlugs.has(event.modelSlug))),
  );
}

export const updatesVisitKey = 'promptbill-updates-visit-v1';

export function beginUpdatesVisit(storage: Pick<Storage, 'getItem' | 'setItem'>, now: Date) {
  let previousDate: string | null = null;
  try {
    const saved = storage.getItem(updatesVisitKey);
    const today = localDateKey(now);
    if (saved && isCalendarDate(saved) && saved <= today) previousDate = saved;
    if (today !== saved) storage.setItem(updatesVisitKey, today);
    return { previousDate, saved: true };
  } catch {
    return { previousDate, saved: false };
  }
}
