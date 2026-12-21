import assert from 'node:assert/strict';
import test from 'node:test';
import type { PriceHistoryEntry } from '../catalog';
import { buildCatalogTimeline } from '../catalogUpdates';
import { buildCatalogPriceChanges } from '../catalogPriceAlerts';
import { applyLiveRegistryPricing, type PriceableModelShape } from '../liveRegistryBridge';
import { beginUpdatesVisit, filterTimeline, updatesVisitKey, type TimelineEvent } from '../updateTimeline';

test('rate observations only compare dated points from the same model, host and source', () => {
  const point = (date: string, inputPer1M: number, host = 'API', source = 'catalog'): PriceHistoryEntry => ({
    date, inputPer1M, outputPer1M: 2, note: '', observation: { host, source },
  });
  const events = buildCatalogTimeline([{
    slug: 'example', name: 'Example', provider: 'Example Lab', pricingUnit: 'per_1m_tokens',
    releaseDate: '2026-03-07',
    priceHistory: [
      point('2026-03-10', 0.5), point('2026-03-08', 1), point('2026-03-07', 1),
      point('2026-03-09', 0.2, 'Router'), point('2026-03-09', 0.3, 'API', 'router'),
      point('2026-03-11', -1), point('2026-02-30', 99), point('2026-03-10', 0.5),
    ],
  }]).filter(event => event.modelSlug === 'example');
  assert.deepEqual(events.map(event => [event.category, event.date, event.modelHref]), [
    ['price', '2026-03-10', '/models/example'], ['launch', '2026-03-07', '/models/example'],
  ]);
  assert.match(events[0].detail, /Input \$1\.00 → \$0\.50/);
});

test('price alerts require reviewed pairs and a matching verified quote', () => {
  const observation = { host: 'OpenRouter', source: 'openrouter-live' };
  const first = { date: '2026-12-05', inputPer1M: 0.259, outputPer1M: 0.8, note: '', observation };
  const second = { date: '2026-12-06', inputPer1M: 0.28, outputPer1M: 0.42, note: '', observation };
  const endpoint = {
    host: 'OpenRouter', providerType: 'Router', inputPer1M: 0.28, outputPer1M: 0.42,
    cachedInputPer1M: null, cacheWritePer1M: null, batchDiscount: null, currency: 'USD',
    pricingUnit: 'per 1M tokens', sourceUrl: 'https://openrouter.ai/api/v1/models',
    lastVerified: '2026-12-06T05:45:54.787Z', evidenceStatus: 'Verified',
  } as const;
  const model = {
    slug: 'deepseek-v3-2', name: 'DeepSeek V3.2', modality: 'text', pricingUnit: 'per_1m_tokens',
    contextWindow: '160K', longContextThresholdTokens: null, priceHistory: [first, second], hostingEndpoints: [endpoint],
  } as const;
  const catalogModel = { ...model, priceHistory: [...model.priceHistory], hostingEndpoints: [endpoint] };
  const [change] = buildCatalogPriceChanges([catalogModel]);
  assert.equal(change.before.outputPer1M, 0.8);
  assert.equal(change.after.outputPer1M, 0.42);
  assert.notEqual(change.before.sourceUrl, change.after.sourceUrl);
  const liveMerged = applyLiveRegistryPricing<PriceableModelShape>({
    slug: catalogModel.slug, inputPer1M: null, outputPer1M: null, priceHistory: [],
  });
  assert.ok(liveMerged.priceHistory?.some(point => point.observation?.source === 'openrouter-live'));
  assert.equal(buildCatalogPriceChanges([{ ...catalogModel, priceHistory: liveMerged.priceHistory ?? [] }]).length, 1);
  for (const variant of [
    { ...catalogModel, lifecycleStatus: 'deprecated' },
    { ...catalogModel, priceHistory: [first, { ...second, observation: { ...observation, source: 'catalog' } }] },
    { ...catalogModel, priceHistory: [first, second, { ...second, inputPer1M: 0.3 }] },
    { ...catalogModel, priceHistory: [first, second, { ...second, date: '2026-12-07', inputPer1M: 0.3 }] },
    { ...catalogModel, hostingEndpoints: [{ ...endpoint, evidenceStatus: 'Estimated' as const }] },
    { ...catalogModel, hostingEndpoints: [{ ...endpoint, currency: 'EUR' }] },
    { ...catalogModel, hostingEndpoints: [{ ...endpoint, outputPer1M: 0.41 }] },
  ]) assert.deepEqual(buildCatalogPriceChanges([variant]), []);
});

test('date and watch filters compose, including the last visit day and excluding future events', () => {
  const dates = ['2026-03-10', '2026-03-09', '2026-03-08', '2026-03-07', '2026-03-03', '2026-03-02', '2026-02-08', '2026-02-07'];
  const events: TimelineEvent[] = dates.map((date, index) => ({
    id: date, date, category: index === 1 ? 'launch' : 'price', title: '', detail: '',
    modelSlug: index === 3 ? 'other' : 'watched', dateLabel: '',
  }));
  const now = new Date(2026, 2, 9, 12);
  const filters = { now, previousDate: '2026-03-08', category: 'all', watchedSlugs: null } as const;
  assert.deepEqual(filterTimeline(events, { ...filters, period: 'today' }).map(event => event.id), dates.slice(1, 2));
  assert.deepEqual(filterTimeline(events, { ...filters, period: 'yesterday' }).map(event => event.id), dates.slice(2, 3));
  assert.deepEqual(filterTimeline(events, { ...filters, period: 'week' }).map(event => event.id), dates.slice(1, 5));
  assert.deepEqual(filterTimeline(events, { ...filters, period: 'month' }).map(event => event.id), dates.slice(1, 7));
  assert.deepEqual(filterTimeline(events, { ...filters, period: 'since' }).map(event => event.id), dates.slice(1, 3));
  assert.deepEqual(filterTimeline(events, { ...filters, period: 'since', previousDate: null }), []);
  assert.deepEqual(filterTimeline(events, {
    ...filters, period: 'all', category: 'price', watchedSlugs: new Set(['watched']),
  }).map(event => event.id), [dates[2], ...dates.slice(4)]);
});

test('visit dates handle first visits, corrupt and future records, and a failed write', () => {
  const now = new Date(2026, 2, 9, 12);
  const records = new Map<string, string>();
  const storage = { getItem: (key: string) => records.get(key) ?? null, setItem: records.set.bind(records) };
  assert.deepEqual(beginUpdatesVisit(storage, now), { previousDate: null, saved: true });
  assert.equal(records.get(updatesVisitKey), '2026-03-09');
  assert.deepEqual(beginUpdatesVisit(storage, now), { previousDate: '2026-03-09', saved: true });
  for (const invalid of ['2026-02-30', '2026-03-10', 'garbage']) {
    records.set(updatesVisitKey, invalid);
    assert.deepEqual(beginUpdatesVisit(storage, now), { previousDate: null, saved: true });
  }
  assert.deepEqual(beginUpdatesVisit({
    getItem: () => '2026-03-07',
    setItem() { throw new Error('Full'); },
  }, now), { previousDate: '2026-03-07', saved: false });
});
