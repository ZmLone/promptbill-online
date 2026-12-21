import releases from '../data/releases.json';
import priceChangelog from '../data/priceChangelog.json';
import revisions from '../data/catalog-updates.json';
import type { CatalogModel, PriceHistoryEntry } from './catalog';
import { formatCurrency } from './pricingEngine';
import { isCalendarDate, updateCategories, type TimelineEvent, type UpdateCategory } from './updateTimeline';

type TimelineModel = Pick<CatalogModel, 'slug' | 'name' | 'provider' | 'releaseDate' | 'pricingUnit' | 'priceHistory'>;

function editorialDate(label: string) {
  const date = new Date(label + ' UTC');
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
}

function priceObservations(model: TimelineModel): TimelineEvent[] {
  if (model.pricingUnit !== 'per_1m_tokens') return [];

  const series = new Map<string, { host: string; days: Map<string, PriceHistoryEntry> }>();
  for (const point of model.priceHistory) {
    const date = point.date.slice(0, 10);
    const host = point.observation?.host.trim();
    const source = point.observation?.source.trim();
    if (!host || !source || !isCalendarDate(date) ||
      ![point.inputPer1M, point.outputPer1M].every(rate => Number.isFinite(rate) && rate >= 0)) {
      continue;
    }
    const key = JSON.stringify([host.toLowerCase(), source.toLowerCase()]);
    const group = series.get(key) ?? { host, days: new Map<string, PriceHistoryEntry>() };
    group.days.set(date, point);
    series.set(key, group);
  }

  const events: TimelineEvent[] = [];
  for (const [key, { host, days }] of series) {
    let previous: PriceHistoryEntry | undefined;
    for (const [date, point] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
      if (previous && (point.inputPer1M !== previous.inputPer1M || point.outputPer1M !== previous.outputPer1M)) {
        events.push({
          id: JSON.stringify(['price', model.slug, key, date]),
          date,
          category: 'price',
          modelSlug: model.slug,
          title: `${model.name} · ${host} rate changed`,
          detail: `Input ${formatCurrency(previous.inputPer1M)} → ${formatCurrency(point.inputPer1M)}. Output ${formatCurrency(previous.outputPer1M)} → ${formatCurrency(point.outputPer1M)}. USD per 1M tokens.`,
          dateLabel: 'Rate observed',
          sourceUrl: point.sourceUrl?.startsWith('https://') ? point.sourceUrl : undefined,
        });
      }
      previous = point;
    }
  }
  return events;
}

export function buildCatalogTimeline(models: TimelineModel[]): TimelineEvent[] {
  const launchEntries = releases.map((entry): TimelineEvent => ({
    id: `release-${entry.date}-${entry.title}`,
    date: editorialDate(entry.date),
    category: 'launch',
    title: entry.title,
    detail: entry.provider,
    modelSlug: entry.modelSlug,
    dateLabel: 'Release recorded',
  }));
  const events: TimelineEvent[] = [
    ...launchEntries,
    ...models.flatMap((model): TimelineEvent[] => {
      const date = model.releaseDate?.slice(0, 10);
      if (!date || launchEntries.some(entry => entry.modelSlug === model.slug && entry.date === date)) return [];
      return [{
        id: `release-${model.slug}-${date}`,
        date,
        category: 'launch',
        modelSlug: model.slug,
        title: `${model.name} released`,
        detail: model.provider,
        dateLabel: 'Release recorded',
      }];
    }),
    ...priceChangelog.map((entry): TimelineEvent => ({
      id: `changelog-${entry.id}`,
      date: editorialDate(entry.date),
      category: 'price',
      modelSlug: entry.modelSlug,
      title: `${entry.modelName} · price changelog`,
      detail: entry.changeSummary,
      dateLabel: 'Price change recorded',
    })),
    ...revisions.flatMap((entry): TimelineEvent[] => {
      if (!Object.hasOwn(updateCategories, entry.category) || !/^[0-9a-f]{40}$/.test(entry.revision)) return [];
      return [{
        id: entry.id,
        date: entry.date,
        category: entry.category as UpdateCategory,
        modelSlug: entry.modelSlug,
        title: entry.title,
        detail: entry.detail,
        dateLabel: 'Catalog revision',
        sourceUrl: `https://github.com/ZmLone/promptbill-online/commit/${entry.revision}`,
      }];
    }),
    ...models.flatMap(priceObservations),
  ];

  const knownSlugs = new Set(models.map(model => model.slug));
  return [...new Map(events.filter(event => isCalendarDate(event.date)).map(event => [event.id, event])).values()]
    .map(event => event.modelSlug && knownSlugs.has(event.modelSlug)
      ? { ...event, modelHref: '/models/' + event.modelSlug }
      : event)
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
