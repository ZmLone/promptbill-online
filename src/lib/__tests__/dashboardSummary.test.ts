import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectRelevantAlternatives,
  selectRelevantReleases,
  summarizeDashboardWorkloads,
} from '../dashboardSummary.ts';
import {
  clearPlaygroundSessions,
  clearRecentComparisons,
  parsePlaygroundSessions,
  parseRecentComparisons,
  readPlaygroundSessions,
  readRecentComparisons,
  recordPlaygroundSession,
  recordRecentComparison,
} from '../workspaceActivity.ts';
import type { SavedWorkload } from '../savedWorkloads.ts';
import type { ToolModelData } from '../toolModelData.ts';
import type { TimelineEvent } from '../updateTimeline.ts';
import type { ObservedAlternativeChange } from '../workspaceAlerts.ts';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    getItem(key) { return data.get(key) ?? null; },
    key(index) { return Array.from(data.keys())[index] ?? null; },
    removeItem(key) { data.delete(key); },
    setItem(key, value) { data.set(key, value); },
  };
}

const sampleModels: ToolModelData[] = [
  {
    id: 'm1',
    slug: 'alpha-pro',
    name: 'Alpha Pro',
    provider: 'AlphaAI',
    inputPer1M: 10,
    outputPer1M: 20,
    contextWindow: '128K',
    modality: 'text',
  } as unknown as ToolModelData,
  {
    id: 'm2',
    slug: 'beta-fast',
    name: 'Beta Fast',
    provider: 'BetaLabs',
    inputPer1M: 1,
    outputPer1M: 2,
    contextWindow: '128K',
    modality: 'text',
  } as unknown as ToolModelData,
];

function makeWorkload(overrides: Partial<SavedWorkload>): SavedWorkload {
  const baseUsage = {
    slug: 'alpha-pro',
    input: 1000,
    output: 1000,
    calls: 1000,
    cacheHitPercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  };
  return {
    id: 'w1',
    name: 'Support Bot',
    ...baseUsage,
    currency: 'USD',
    unitsPerUsd: 1,
    monthlyBudget: null,
    baseline: 900,
    baselineUsage: baseUsage,
    saved: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

test('summarizeDashboardWorkloads computes estimated spend and budget warnings', () => {
  // alpha-pro: 1000 in + 1000 out * 1000 calls/day * 30 days = 30M in ($300) + 30M out ($600) = $900/mo
  const overBudget = makeWorkload({ id: 'w-over', name: 'Over Budget App', monthlyBudget: 500 });
  // beta-fast: 30M in ($30) + 30M out ($60) = $90/mo; in EUR (0.9 EUR/USD) = 81 EUR vs 90 EUR budget -> 90% (near)
  const nearBudget = makeWorkload({
    id: 'w-near',
    name: 'Near Budget App',
    slug: 'beta-fast',
    currency: 'EUR',
    unitsPerUsd: 0.9,
    monthlyBudget: 90,
  });
  const missingModel = makeWorkload({ id: 'w-missing', name: 'Missing Model', slug: 'unknown-slug' });

  const summary = summarizeDashboardWorkloads([nearBudget, overBudget, missingModel], sampleModels);

  assert.equal(summary.pricedCount, 2);
  assert.equal(summary.unpricedCount, 1);
  assert.equal(summary.budgetedCount, 2);
  assert.ok(Math.abs(summary.estimatedMonthlyUsd - 990) < 1e-6);
  assert.equal(summary.budgetWarnings.length, 2);
  assert.equal(summary.budgetWarnings[0].id, 'w-over');
  assert.equal(summary.budgetWarnings[0].status, 'over');
  assert.equal(summary.budgetWarnings[1].id, 'w-near');
  assert.equal(summary.budgetWarnings[1].status, 'near');
});

test('selectRelevantReleases prioritizes tracked providers and falls back to recent launches', () => {
  const events: TimelineEvent[] = [
    { id: 'e1', date: '2026-12-20', category: 'launch', title: 'Beta Fast 2', detail: 'New release', modelSlug: 'beta-fast', dateLabel: 'Dec 20, 2026' },
    { id: 'e2', date: '2026-12-19', category: 'launch', title: 'Alpha Pro 2', detail: 'New release', modelSlug: 'alpha-pro', dateLabel: 'Dec 19, 2026' },
    { id: 'e3', date: '2026-12-18', category: 'price', title: 'Price drop', detail: 'Not a launch', modelSlug: 'alpha-pro', dateLabel: 'Dec 18, 2026' },
  ];

  const personalized = selectRelevantReleases(
    events,
    [{ slug: 'alpha-pro', input: 10, output: 20, seen: '2026-12-01T00:00:00.000Z' }],
    [],
    sampleModels,
  );
  assert.equal(personalized.personalized, true);
  assert.deepEqual(personalized.items.map(e => e.id), ['e2']);

  const fallback = selectRelevantReleases(events, [], [], sampleModels);
  assert.equal(fallback.personalized, false);
  assert.deepEqual(fallback.items.map(e => e.id), ['e1', 'e2']);
});

test('selectRelevantAlternatives filters reviewed successor changes to tracked models', () => {
  const changes: ObservedAlternativeChange[] = [
    {
      id: 'alt-1',
      slug: 'alpha-pro',
      modelName: 'Alpha Pro',
      successorSlug: 'alpha-pro-2',
      successorName: 'Alpha Pro 2',
      date: '2026-12-20',
      sourceUrl: 'https://example.com/commit',
      host: 'OpenRouter',
      context: 128000,
      maxOutput: 16000,
    },
  ];
  assert.equal(selectRelevantAlternatives(changes, [], []).length, 0);
  assert.equal(
    selectRelevantAlternatives(changes, [{ slug: 'alpha-pro', input: 10, output: 20, seen: '2026-12-01T00:00:00.000Z' }], []).length,
    1,
  );
});

test('workspaceActivity records, validates, deduplicates and clears comparisons and playground sessions', () => {
  const storage = memoryStorage();

  recordRecentComparison(storage, {
    slugs: ['alpha-pro', 'beta-fast'],
    labels: ['Alpha Pro', 'Beta Fast'],
    href: '/compare?models=alpha-pro,beta-fast',
    visited: '2026-12-20T10:00:00.000Z',
  });
  recordRecentComparison(storage, {
    slugs: ['alpha-pro', 'beta-fast'],
    labels: ['Alpha Pro', 'Beta Fast'],
    href: '/compare?models=alpha-pro,beta-fast',
    visited: '2026-12-20T12:00:00.000Z',
  });
  assert.equal(readRecentComparisons(storage).length, 1);
  assert.equal(readRecentComparisons(storage)[0].visited, '2026-12-20T12:00:00.000Z');

  // Unsafe hrefs are rejected
  assert.equal(parseRecentComparisons([{ id: 'bad', slugs: ['a'], labels: ['A'], href: 'https://evil.example', visited: '2026-12-20T00:00:00.000Z' }]).length, 0);

  clearRecentComparisons(storage);
  assert.equal(readRecentComparisons(storage).length, 0);

  recordPlaygroundSession(storage, {
    id: 'run-1',
    models: ['Alpha Pro', 'Beta Fast'],
    totalTokens: 1234,
    estimatedUsd: 0.015,
    ranAt: '2026-12-20T12:00:00.000Z',
  });
  assert.equal(readPlaygroundSessions(storage).length, 1);
  assert.equal(parsePlaygroundSessions([{ id: 'bad', models: ['A'], totalTokens: -5, estimatedUsd: null, ranAt: '2026-12-20T00:00:00.000Z' }]).length, 0);

  clearPlaygroundSessions(storage);
  assert.equal(readPlaygroundSessions(storage).length, 0);
});
