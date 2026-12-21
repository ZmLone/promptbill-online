import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesBaseline, savedWorkloadsKey, workloadCostInputs } from '../savedWorkloads.ts';
import { calculateModelCost } from '../pricingEngine.ts';
import {
  exportWorkspace, parseWorkspaceBackup, readWorkspace, restoreWorkspace, updateWorkspace, watchlistKey, workspaceKey,
} from '../workspaceStorage.ts';

const saved = '2026-01-10T12:00:00.000Z';
const legacyWorkload = { id: 'w1', name: 'Private app', slug: 'test-model', input: 1000, output: 400, calls: 100, baseline: 3, saved };
const watch = { slug: 'test-model', input: 0, output: null, seen: saved };

function makeStorage() {
  const values = new Map<string, string>([
    [savedWorkloadsKey, JSON.stringify([legacyWorkload])],
    [watchlistKey, JSON.stringify([watch])],
  ]);
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    removeItem: (key: string) => { values.delete(key); },
    setItem: (key: string, value: string) => { values.set(key, value); },
  } satisfies Storage;
}

test('legacy records load without writes and keep zero/unknown watch rates and dated baselines', () => {
  const storage = makeStorage();
  const [workload] = readWorkspace(storage, 'workloads');
  assert.equal(workload.baseline, 3);
  assert.equal(workload.saved, saved);
  assert.equal(workload.retriesPercent, 0);
  assert.equal(workload.currency, 'USD');
  assert.equal(matchesBaseline(workload), true);
  assert.deepEqual(readWorkspace(storage, 'watches'), [watch]);
  assert.equal(storage.getItem(workspaceKey), null);
});

test('writes read latest state and isolate a corrupt sibling collection', () => {
  const storage = makeStorage();
  storage.setItem(savedWorkloadsKey, '{');
  assert.throws(() => readWorkspace(storage, 'workloads'));
  updateWorkspace(storage, 'watches', current => [...current, { ...watch, slug: 'second-model' }]);
  updateWorkspace(storage, 'watches', current => current.filter(item => item.slug !== watch.slug));
  assert.deepEqual(readWorkspace(storage, 'watches').map(item => item.slug), ['second-model']);
  assert.throws(() => updateWorkspace(storage, 'workloads', () => []));
  assert.equal(storage.getItem(savedWorkloadsKey), '{');
});

test('backups restore both collections after corruption and project only allowed fields', () => {
  const storage = makeStorage();
  const exported = JSON.parse(exportWorkspace(storage));
  exported.workloads[0].prompt = 'private prompt';
  exported.watches[0].apiKey = 'private key';
  const backup = parseWorkspaceBackup(JSON.stringify(exported));
  storage.setItem(workspaceKey, '{');
  restoreWorkspace(storage, backup);
  const recovered = exportWorkspace(storage);
  assert.ok(!recovered.includes('private prompt'));
  assert.ok(!recovered.includes('private key'));
  assert.deepEqual(parseWorkspaceBackup(recovered), backup);
});

test('invalid and failed restores preserve the existing workspace', () => {
  const storage = makeStorage();
  const exported = exportWorkspace(storage);
  const backup = parseWorkspaceBackup(exported);
  assert.throws(() => parseWorkspaceBackup(JSON.stringify({ version: 2, ...backup })));
  assert.throws(() => parseWorkspaceBackup(JSON.stringify({ version: 1, ...backup, watches: [watch, watch] })));
  assert.throws(() => restoreWorkspace(storage, { ...backup, watches: [{ ...watch, input: -1 }] }));
  assert.throws(() => restoreWorkspace({ ...storage, setItem: () => { throw new Error('Storage full'); } }, backup));
  assert.equal(exportWorkspace(storage), exported);
});

test('updated usage can use the shared pricing engine while retaining the original baseline', () => {
  const storage = makeStorage();
  const [legacy] = readWorkspace(storage, 'workloads');
  const [updated] = updateWorkspace(storage, 'workloads', () => [{
    ...legacy, cacheHitPercent: 50, batchPercent: 50, retriesPercent: 20,
    currency: 'EUR', monthlyBudget: 4, unitsPerUsd: 0.9,
  }]);
  const quote = calculateModelCost({
    id: 'test', name: 'Test model', provider: 'Test', inputPer1M: 1, cachedInputPer1M: 0.2, outputPer1M: 2, batchDiscount: 0.5,
  }, workloadCostInputs(updated));
  assert.equal(quote.effectiveCallsWithRetries, 3600);
  assert.equal(quote.monthlyTotalCost, 3.78);
  assert.equal(updated.baseline, 3);
  assert.equal(updated.saved, saved);
  assert.deepEqual(updated.baselineUsage, legacy.baselineUsage);
  assert.equal(matchesBaseline(updated), false);
});
