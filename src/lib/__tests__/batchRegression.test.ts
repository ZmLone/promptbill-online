import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateSessionCostUsd,
  calculatePlaygroundCost,
  findUniqueFastestSlug,
  findUniqueLowestCostSlug,
  scaledCostUsd,
} from '../playgroundEngine.ts';
import { referenceRequest, workloadValue } from '../ranking.ts';

test('workloadValue reflects both input and output rates rather than output-only division', () => {
  // Model A: cheap output ($1/1M) but expensive input ($10/1M)
  // Model B: higher output ($2/1M) but cheap input ($0.50/1M)
  const valA = workloadValue(80, 10, 1);
  const valB = workloadValue(80, 0.5, 2);
  assert.ok(valA !== null && valB !== null);
  assert.ok(valB > valA, 'Lower total reference-workload cost must yield higher Score/$');

  const expectedCostB =
    (referenceRequest.inputTokensPerCall * 0.5 + referenceRequest.outputTokensPerCall * 2) / 1000;
  assert.ok(Math.abs(valB - 80 / expectedCostB) < 1e-12);
});

test('workloadValue handles zero, null, negative, and non-finite scores and rates safely', () => {
  // Valid zero score on priced model yields 0 (finite, non-negative)
  assert.equal(workloadValue(0, 1, 2), 0);
  // Zero one-direction rate with positive other-direction rate is valid
  assert.ok(workloadValue(80, 0, 2) !== null);
  assert.ok(workloadValue(80, 2, 0) !== null);

  // Missing, zero-total-cost, negative, NaN, and Infinity inputs must return null
  assert.equal(workloadValue(80, null, 1), null);
  assert.equal(workloadValue(80, 1, null), null);
  assert.equal(workloadValue(null, 1, 1), null);
  assert.equal(workloadValue(80, 0, 0), null);
  assert.equal(workloadValue(80, -1, 1), null);
  assert.equal(workloadValue(80, 1, -1), null);
  assert.equal(workloadValue(-5, 1, 1), null);
  assert.equal(workloadValue(Number.NaN, 1, 1), null);
  assert.equal(workloadValue(Number.POSITIVE_INFINITY, 1, 1), null);
  assert.equal(workloadValue(80, Number.NaN, 1), null);
  assert.equal(workloadValue(80, 1, Number.POSITIVE_INFINITY), null);
});

test('calculatePlaygroundCost distinguishes unknown rates, zero-token workloads, genuinely free models, and non-token units', () => {
  // Normal paid model
  assert.equal(
    calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: 8, pricingUnit: 'per_1m_tokens' }, 500_000, 250_000),
    3,
  );

  // Genuinely free ($0/$0) model returns 0 (not null)
  assert.equal(
    calculatePlaygroundCost({ inputPer1M: 0, outputPer1M: 0, pricingUnit: 'per_1m_tokens' }, 1_000, 500),
    0,
  );

  // Zero-token workload on a priced model returns 0
  assert.equal(
    calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: 8, pricingUnit: 'per_1m_tokens' }, 0, 0),
    0,
  );

  // Missing rates return null (never coerced to $0)
  assert.equal(calculatePlaygroundCost({ inputPer1M: null, outputPer1M: null }, 1_000, 500), null);
  assert.equal(calculatePlaygroundCost({ inputPer1M: null, outputPer1M: null }, 0, 0), null);
  assert.equal(calculatePlaygroundCost({ inputPer1M: null, outputPer1M: 8 }, 1_000, 500), null);
  assert.equal(calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: null }, 1_000, 500), null);

  // Single known rate with zero tokens in the unknown direction is exact
  assert.equal(calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: null }, 500_000, 0), 1);

  // Non-token pricingUnit or negative/non-finite inputs return null
  assert.equal(
    calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: 8, pricingUnit: 'per_image' }, 1_000, 500),
    null,
  );
  assert.equal(calculatePlaygroundCost({ inputPer1M: -1, outputPer1M: 8 }, 1_000, 500), null);
  assert.equal(calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: 8 }, -10, 500), null);
  assert.equal(calculatePlaygroundCost({ inputPer1M: 2, outputPer1M: 8 }, Number.NaN, 500), null);
});

test('Playground downstream cost helpers preserve null costs and suppress ties or unpriced comparisons', () => {
  // scaledCostUsd never turns null into $0
  assert.equal(scaledCostUsd(null, 10_000), null);
  assert.equal(scaledCostUsd(0, 10_000), 0);
  assert.equal(scaledCostUsd(0.002, 10_000), 20);

  // aggregateSessionCostUsd returns null if ANY succeeded run has unknown cost
  assert.equal(aggregateSessionCostUsd([]), null);
  assert.equal(aggregateSessionCostUsd([null]), null);
  assert.equal(aggregateSessionCostUsd([0.001, null]), null);
  assert.equal(aggregateSessionCostUsd([0, 0]), 0);
  assert.ok(Math.abs((aggregateSessionCostUsd([0.001, 0.002]) ?? 0) - 0.003) < 1e-12);

  // findUniqueLowestCostSlug refuses to award a winner when any finished model has null cost or on a tie
  assert.equal(findUniqueLowestCostSlug([{ slug: 'a', costUsd: 0.001 }]), null);
  assert.equal(
    findUniqueLowestCostSlug([
      { slug: 'a', costUsd: null },
      { slug: 'b', costUsd: null },
    ]),
    null,
  );
  assert.equal(
    findUniqueLowestCostSlug([
      { slug: 'a', costUsd: 0.001 },
      { slug: 'b', costUsd: null },
    ]),
    null,
  );
  assert.equal(
    findUniqueLowestCostSlug([
      { slug: 'a', costUsd: 0.001 },
      { slug: 'b', costUsd: 0.001 },
    ]),
    null,
  );
  assert.equal(
    findUniqueLowestCostSlug([
      { slug: 'free-model', costUsd: 0 },
      { slug: 'paid-model', costUsd: 0.002 },
    ]),
    'free-model',
  );

  // findUniqueFastestSlug suppresses ties and missing latencies
  assert.equal(
    findUniqueFastestSlug([
      { slug: 'a', latencyMs: 300 },
      { slug: 'b', latencyMs: 300 },
    ]),
    null,
  );
  assert.equal(
    findUniqueFastestSlug([
      { slug: 'a', latencyMs: 250 },
      { slug: 'b', latencyMs: 400 },
    ]),
    'a',
  );
});
