import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCatalogAlternativeChanges, getSuccessorAlertSlugs } from '../catalogAlternativeAlerts.ts';
import { alternativeAlerts, deprecationAlerts, priceAlerts, readAlertSettings, workspaceAlertsKey, type AlertSettings, type ObservedPriceChange } from '../workspaceAlerts.ts';
import type { SavedWorkload } from '../savedWorkloads.ts';
import type { TimelineEvent } from '../updateTimeline.ts';

const active: AlertSettings = { status: 'active', dismissed: [], priceThresholdPercent: 10 };
const slug = 'watched-model';
const watched = new Set([slug, 'reactivated-model']);
const deprecated = new Set([slug, 'other-model']);
const now = new Date(2026, 11, 21, 12);

function revision(id: string, date: string, overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    id, date, category: 'deprecation', title: 'Catalog status change', detail: '',
    modelSlug: slug, dateLabel: 'Catalog revision',
    sourceUrl: 'https://github.com/ZmLone/promptbill-online/commit/3d4c381f86614995dfc520f4ed59ffaa7a183f1c',
    ...overrides,
  };
}

test('alerts require current deprecation, watched relevance and a recent documented revision', () => {
  const match = revision('match', '2026-11-22');
  const events = [
    revision('stale', '2026-11-21'),
    revision('future', '2026-12-22'),
    revision('invalid', '2026-11-31'),
    revision('unsourced', '2026-12-20', { sourceUrl: undefined }),
    revision('unverified', '2026-12-20', { dateLabel: 'Rate observed' }),
    revision('unrelated', '2026-12-20', { category: 'endpoint' }),
    revision('other', '2026-12-20', { modelSlug: 'other-model' }),
    revision('reactivated', '2026-12-20', { modelSlug: 'reactivated-model' }),
    match,
  ];
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, active, now), [match]);
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, { ...active, status: 'off' }, now), []);
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, { ...active, status: 'paused' }, now), []);
});

test('shows the latest revision per model and keeps older copies hidden after dismissal', () => {
  const latest = revision('latest', '2026-12-20');
  const events = [revision('older', '2026-12-14'), latest, latest];
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, active, now), [latest]);
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, { ...active, dismissed: ['latest'] }, now), []);
  assert.deepEqual(deprecationAlerts([...events, revision('new', '2026-12-21')], watched, deprecated, {
    ...active, dismissed: ['latest'],
  }, now).map(event => event.id), ['new']);
});

test('alert consent defaults off and requires valid stored data', () => {
  assert.deepEqual(readAlertSettings({ getItem: () => null }), { ...active, status: 'off' });
  assert.deepEqual(readAlertSettings({ getItem: key => {
    assert.equal(key, workspaceAlertsKey);
    return JSON.stringify({ status: 'paused', dismissed: ['dismissed'] });
  } }), { ...active, status: 'paused', dismissed: ['dismissed'] });
  assert.deepEqual(readAlertSettings({ getItem: () => JSON.stringify({ ...active, priceThresholdPercent: 0 }) }), {
    ...active, priceThresholdPercent: 0,
  });
  for (const value of ['broken JSON', 'null', '{"status":"on","dismissed":[]}', '{"status":"active","dismissed":[3]}',
    ...[null, -1, '10'].map(priceThresholdPercent => JSON.stringify({ ...active, priceThresholdPercent }))]) {
    assert.throws(() => readAlertSettings({ getItem: () => value }));
  }
  assert.throws(() => readAlertSettings({ getItem() { throw new Error('Blocked'); } }));
});

const priceChange: ObservedPriceChange = {
  id: 'price-change', slug, modelName: 'Watched model', host: 'Test router',
  before: { date: '2026-12-14', inputPer1M: 1, outputPer1M: 2, sourceUrl: 'https://example.com/before' },
  after: { date: '2026-12-20', inputPer1M: 1.1, outputPer1M: 2, sourceUrl: 'https://example.com/after' },
};
const usage = { slug, input: 1000, output: 500, calls: 1000, cacheHitPercent: 0, batchPercent: 0, retriesPercent: 50 };
const workload: SavedWorkload = {
  ...usage, id: 'test-workload', name: 'Test workload', baseline: 1000, baselineUsage: usage,
  saved: '2026-12-01', currency: 'EUR', unitsPerUsd: 0.9, monthlyBudget: 82,
};

test('price alerts use either rate, consent, relevance, dates and stable dismissal', () => {
  const alerts = (changes: ObservedPriceChange[], settings = active, watches = watched) =>
    priceAlerts(changes, watches, [], settings, now);
  assert.equal(alerts([priceChange]).length, 1);
  assert.equal(alerts([priceChange], { ...active, priceThresholdPercent: 10.01 }).length, 0);
  assert.equal(alerts([priceChange], { ...active, status: 'paused' }).length, 0);
  assert.equal(alerts([priceChange], active, new Set()).length, 0);
  const older = { ...priceChange, id: 'older', after: { ...priceChange.after, date: '2026-12-19' } };
  assert.equal(alerts([older, priceChange, priceChange]).length, 1);
  assert.equal(alerts([older, priceChange], { ...active, dismissed: [priceChange.id] }).length, 0);
  for (const date of ['2026-11-21', '2026-11-31', '2026-12-22']) {
    assert.equal(alerts([{ ...priceChange, before: { ...priceChange.before, date: '2026-11-01' },
      after: { ...priceChange.after, date } }]).length, 0);
  }
  assert.equal(alerts([{ ...priceChange, after: { ...priceChange.after, date: '2026-12-13' } }]).length, 0);
  assert.equal(alerts([{ ...priceChange, after: priceChange.before }]).length, 0);
  assert.equal(alerts([{ ...priceChange, before: { ...priceChange.before, inputPer1M: 0 } }],
    { ...active, priceThresholdPercent: 1000 }).length, 1);
  assert.equal(alerts([{ ...priceChange, after: { ...priceChange.after, inputPer1M: 1, outputPer1M: 1.8 } }]).length, 1);
});

test('fixed usage, retries and display currency determine crossings independently of the rate threshold', () => {
  const settings = { ...active, priceThresholdPercent: 100 };
  const alerts = (change: ObservedPriceChange, saved: SavedWorkload) =>
    priceAlerts([change], new Set(), [saved], settings, now);
  assert.deepEqual(alerts(priceChange, workload)[0].impacts[0].estimate, { before: 90, after: 94.5, crossing: 'above' });
  assert.deepEqual(alerts({ ...priceChange,
    before: { ...priceChange.before, inputPer1M: 1.1 }, after: { ...priceChange.after, inputPer1M: 1 },
  }, workload)[0].impacts[0].estimate, { before: 94.5, after: 90, crossing: 'within' });
  assert.equal(alerts(priceChange, { ...workload, monthlyBudget: 85.05 }).length, 0);
  assert.equal(alerts(priceChange, { ...workload, monthlyBudget: 81 }).length, 1);
  assert.equal(alerts(priceChange, { ...workload, calls: 0 }).length, 0);
  assert.equal(alerts(priceChange, { ...workload, cacheHitPercent: 50 }).length, 0);
  assert.equal(alerts(priceChange, { ...workload, batchPercent: 50 }).length, 0);
  assert.equal(alerts({ ...priceChange, longContextThresholdTokens: 500 }, workload).length, 0);
  assert.equal(alerts({ ...priceChange, contextWindow: '1K' }, workload).length, 0);
});

type AlternativeModel = Parameters<typeof buildCatalogAlternativeChanges>[0][number];
const router: AlternativeModel['hostingEndpoints'][number] = {
  host: 'OpenRouter', providerType: 'Router', sourceUrl: 'https://openrouter.ai/api/v1/models',
  evidenceStatus: 'Verified', inputPer1M: 0.2, outputPer1M: 0.6,
  cachedInputPer1M: null, cacheWritePer1M: null, batchDiscount: null,
};
const original: AlternativeModel = {
  slug: 'qwen3-5-plus-20260420', name: 'Qwen3.5 Plus', providerSlug: 'alibaba',
  lifecycleStatus: 'Superseded', successorSlug: 'qwen3-7-plus',
  modality: 'text', modalities: ['text', 'image'], pricingUnit: 'per_1m_tokens',
  isNonGenerative: false, license: 'Open', contextWindow: '1M', maxOutputTokens: '16,384',
  capabilities: { reasoning: false, toolCall: true, structuredOutput: true, vision: true, openWeight: true },
  hostingEndpoints: [router],
};
const successor: AlternativeModel = {
  ...original, slug: 'qwen3-7-plus', name: 'Qwen3.7 Plus',
  lifecycleStatus: 'Active', successorSlug: null,
};

test('successor subscriptions can start on an active text model or a watched original with an active successor', () => {
  assert.deepEqual(getSuccessorAlertSlugs([original, successor]), [original.slug, successor.slug]);
  assert.deepEqual(getSuccessorAlertSlugs([{ ...original, successorSlug: null }, successor]), [successor.slug]);
  assert.deepEqual(getSuccessorAlertSlugs([original, { ...successor, lifecycleStatus: 'Retired' }]), []);
  assert.deepEqual(getSuccessorAlertSlugs([{ ...original, isNonGenerative: true }, successor]), [successor.slug]);
});

test('reviewed successor changes require the current listing, known capabilities, limits and shared verified route', () => {
  const [change] = buildCatalogAlternativeChanges([original, successor]);
  assert.equal(change.successorSlug, successor.slug);
  assert.equal(change.maxOutput, 16_384);
  assert.equal(change.context, 1_000_000);
  assert.equal(change.host, 'OpenRouter');

  for (const override of [
    { lifecycleStatus: 'Preview' }, { archived: true }, { contextWindow: '512K' },
    { contextWindow: '1M / 32K' }, { maxOutputTokens: null }, { maxOutputTokens: '8K' },
    { modalities: ['text'] as AlternativeModel['modalities'] },
    { capabilities: { ...original.capabilities!, structuredOutput: false } },
    { capabilities: { ...original.capabilities!, openWeight: false } },
    { license: 'Closed' as const },
    { hostingEndpoints: [] },
    { hostingEndpoints: [{ ...router, evidenceStatus: 'Estimated' as const }] },
    { hostingEndpoints: [{ ...router, toolCall: false }] },
    { hostingEndpoints: [{ ...router, contextWindow: '256K' }] },
  ]) {
    assert.deepEqual(buildCatalogAlternativeChanges([original, { ...successor, ...override }]), []);
  }
  assert.deepEqual(buildCatalogAlternativeChanges([{ ...original, successorSlug: 'new-listing' }, successor]), []);
  assert.deepEqual(buildCatalogAlternativeChanges([{ ...original, lifecycleStatus: 'Active' }, successor]), []);
  assert.equal(buildCatalogAlternativeChanges([
    { ...original, maxOutputTokens: null }, { ...successor, maxOutputTokens: null },
  ])[0].maxOutput, null);
});

test('alternative inbox suppresses stale, unevidenced and duplicate events and respects workload limits and consent', () => {
  const [change] = buildCatalogAlternativeChanges([original, successor]);
  const watched = new Set([original.slug]);
  const alternatives = (changes = [change], settings = active, watches = watched, items: SavedWorkload[] = []) =>
    alternativeAlerts(changes, watches, items, settings, now);

  assert.deepEqual(alternatives(), [change]);
  assert.deepEqual(alternatives([change, change]), [change]);
  const older = { ...change, id: 'older', date: '2026-12-19' };
  assert.deepEqual(alternatives([older, change], { ...active, dismissed: [change.id] }), []);
  for (const status of ['off', 'paused'] as const) {
    assert.deepEqual(alternatives([change], { ...active, status }), []);
  }
  for (const override of [
    { date: '2026-11-21' }, { date: '2026-12-22' }, { date: '2026-11-31' },
    { sourceUrl: 'https://example.com/unreviewed' },
  ]) {
    assert.deepEqual(alternatives([{ ...change, ...override }]), []);
  }
  assert.deepEqual(alternatives([change], active, new Set([successor.slug])), []);
  const related = { ...workload, slug: original.slug };
  assert.deepEqual(alternatives([change], active, new Set(), [related]), [change]);
  assert.deepEqual(alternatives([{ ...change, maxOutput: null }], active, new Set(), [related]), []);
  for (const override of [{ output: 20_000 }, { input: 1_000_000 }, { batchPercent: 5 }, { cacheHitPercent: 5 }]) {
    assert.deepEqual(alternatives([change], active, new Set(), [{ ...related, ...override }]), []);
  }
});
