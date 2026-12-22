import assert from 'node:assert/strict';
import test from 'node:test';
import { referenceRequest, workloadValue } from '../ranking.ts';

test('workloadValue reflects both input and output rates rather than output-only division', () => {
  // Model A: cheap output ($1/1M) but expensive input ($10/1M)
  // Model B: higher output ($2/1M) but cheap input ($0.50/1M)
  // Output-only (score / output) would wrongly rank Model A twice as high as Model B.
  const valA = workloadValue(80, 10, 1);
  const valB = workloadValue(80, 0.5, 2);
  assert.ok(valA !== null && valB !== null);
  assert.ok(valB > valA, 'Lower total reference-workload cost must yield higher Score/$');

  const expectedCostB =
    (referenceRequest.inputTokensPerCall * 0.5 + referenceRequest.outputTokensPerCall * 2) / 1000;
  assert.ok(Math.abs(valB - 80 / expectedCostB) < 1e-12);
});

test('workloadValue returns null for missing, zero-cost, or negative rates', () => {
  assert.equal(workloadValue(80, null, 1), null);
  assert.equal(workloadValue(80, 1, null), null);
  assert.equal(workloadValue(null, 1, 1), null);
  assert.equal(workloadValue(80, 0, 0), null);
  assert.equal(workloadValue(80, -1, 1), null);
  assert.equal(workloadValue(80, 1, -1), null);
});
