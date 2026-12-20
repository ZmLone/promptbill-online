import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weightAccess } from '../weightAccess.mjs';
import { votePrefix } from '../communityPlayground.ts';
import { calculateModelCost } from '../pricingEngine.ts';

test('weight access preserves unknowns and explicit overrides', () => {
  for (const label of ['Apache-2.0', 'Apache 2.0', 'MIT', 'Open Weights (MIT)']) {
    assert.equal(weightAccess(label), true);
  }
  assert.equal(weightAccess('Proprietary'), false);
  assert.equal(weightAccess('MIT', false), false);
  assert.equal(weightAccess('Custom agreement'), null);
});

test('category votes do not affect overall votes or other categories', async () => {
  const { toggleVote, getVoteState } = await import('../votesServer.ts');
  // This test must never write to a configured external store.
  if (process.env.KV_REST_API_URL) return;
  assert.equal(votePrefix('invalid'), null);
  assert.equal(votePrefix(null), '');
  const coding = votePrefix('coding') + 'example';
  const reasoning = votePrefix('reasoning') + 'example';
  await toggleVote(coding, 'test-user');
  const result = await getVoteState('test-user', [coding, reasoning, 'example']);
  assert.deepEqual(result.voted, [coding]);
  assert.deepEqual(result.counts, { [coding]: 1 });
  assert.equal((await toggleVote(coding, 'test-user')).count, 0);
});

test('workload value accounts for input and output costs', () => {
  function cost(inputPer1M: number, outputPer1M: number) {
    return calculateModelCost({
      id: 'test', name: 'Test', provider: 'Example', qualityScore: 90,
      inputPer1M, outputPer1M, cachedInputPer1M: null, batchDiscount: null,
      contextWindow: '128K',
    }, { inputTokensPerCall: 3500, outputTokensPerCall: 500, callsPerDay: 1000,
      cacheHitPercent: 0, batchPercent: 0, retriesPercent: 0 });
  }
  assert.equal(cost(10, 1).costPer1KCalls, 35.5);
  assert.equal(cost(1, 2).valueScore, 20);
  assert.equal(cost(0, 0).valueScore, null);
});
