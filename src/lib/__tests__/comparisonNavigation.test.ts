import assert from 'node:assert/strict';
import test from 'node:test';
import { finderComparisonHref } from '../comparisonNavigation.ts';
import { parseSavedComparisons } from '../savedComparisons.ts';

test('Finder handoff preserves selected models, endpoint policy, monthly traffic, cache and batch after URL round trip', () => {
  for (const calls of [0, 250]) {
    const href = finderComparisonHref(['gpt-4o', 'claude-sonnet-4'], {
      endpointMode: 'first-party', monthlyCalls: calls, inputTokensPerCall: 3000,
      outputTokensPerCall: 1000, cacheHitPercent: 60, batchPercent: 35,
    });
    const query = new URL(href, 'https://example.com').searchParams;
    assert.equal(query.get('models'), 'gpt-4o,claude-sonnet-4');
    assert.equal(query.get('mode'), 'first-party');
    assert.equal(Number(query.get('workloadInput')), calls * 3000);
    assert.equal(Number(query.get('workloadOutput')), calls * 1000);
    assert.equal(query.get('cache'), '60');
    assert.equal(query.get('batch'), '35');
  }
});

test('saved comparison destination preserves workload and controls, including legacy URLs', () => {
  for (const href of [
    '/compare?models=gpt-4o,claude-sonnet-4&workloadInput=1200000&workloadOutput=0&mode=first-party&cache=60&batch=35&volume=10&diffOnly=1&priority=cost',
    '/compare?a=gpt-4o&b=claude-sonnet-4&volume=100',
  ]) {
    const records = parseSavedComparisons([{
      id: 'fixture', name: 'Fixture', slugs: ['gpt-4o', 'claude-sonnet-4'], labels: ['GPT', 'Claude'],
      href, savedAt: '2026-12-23T00:00:00Z',
    }]);
    assert.equal(records.length, 1);
    assert.equal(records[0].href, href);
    assert.equal(new URL(records[0].href, 'https://example.com').search, new URL(href, 'https://example.com').search);
  }
});

test('Finder URL survives save parsing and restores an output-only workload with all comparison controls', () => {
  const href = finderComparisonHref(['a', 'b', 'c'], {
    endpointMode: 'cheapest', monthlyCalls: 500, inputTokensPerCall: 0,
    outputTokensPerCall: 2000, cacheHitPercent: 75, batchPercent: 20,
  }) + '&volume=10&diffOnly=1&priority=hosting';
  const [record] = parseSavedComparisons([{
    id: 'complete', name: 'Complete', slugs: ['a', 'b', 'c'], labels: ['A', 'B', 'C'],
    href, savedAt: '2026-12-23T00:00:00Z', workloadInput: 0, workloadOutput: 1000000,
    cacheHitPercent: 75, batchPercent: 20, volumeM: 10, diffOnly: true, priority: 'hosting',
  }]);
  const restored = new URL(record.href, 'https://example.com').searchParams;
  assert.equal(restored.get('workloadInput'), '0');
  assert.equal(restored.get('workloadOutput'), '1000000');
  assert.equal(restored.get('cache'), String(record.cacheHitPercent));
  assert.equal(restored.get('batch'), String(record.batchPercent));
  assert.equal(restored.get('volume'), String(record.volumeM));
  assert.equal(restored.get('priority'), record.priority);
  assert.equal(restored.get('diffOnly'), '1');
  assert.deepEqual(restored.get('models')!.split(','), record.slugs);
});
