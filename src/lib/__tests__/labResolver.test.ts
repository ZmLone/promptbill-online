import assert from 'node:assert/strict';
import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from '../labResolver.ts';

assert.deepEqual(resolveCreatorLab({ id: 'openrouter/alibaba/qwen4-35b-a3b' }), {
  provider: 'Alibaba',
  providersSlug: 'alibaba',
});

assert.deepEqual(resolveCreatorLab({
  provider: 'NanoGPT',
  slug: 'nano-gpt-amazon-ergo-1-0',
}), {
  provider: 'Amazon',
  providersSlug: 'amazon',
});

assert.deepEqual(resolveCreatorLab({ provider: 'StepFun Step Plan (China)' }), {
  provider: 'StepFun',
  providersSlug: 'stepfun',
});
assert.deepEqual(resolveCreatorLab({
  provider: 'OpenCode Go',
  modelId: 'subq-savant-1.4-free',
  canonical_model_id: 'subquadratic/subq-savant-1.4',
}), {
  provider: 'Subquadratic',
  providersSlug: 'subquadratic',
});
assert.deepEqual(resolveCreatorLab({
  provider: 'OpenCode Go',
  family: 'Tencent Hy4',
  modelId: 'hy4-flash',
}), {
  provider: 'Tencent',
  providersSlug: 'tencent',
});

assert.equal(
  normalizeModelIdentity({ provider: 'Google', name: 'Google: Gemini Neon Latest' }),
  'gemini-neon-latest'
);
assert.equal(normalizeModelIdentity('flint-1.1'), normalizeModelIdentity('flint-v1.1'));
assert.equal(normalizeModelIdentity('flint-v1.1 (free)'), 'flint-1-1');

assert.deepEqual(extractGatewayEndpoint({
  provider: 'Kilo Gateway',
  id: 'kilo-recursive-flint-v1-1-free',
  inputPer1M: '$0.25',
  cachedInputPer1M: 0.1,
  cacheWritePer1M: 0.3,
  outputPer1M: 1.25,
  batchDiscount: '50%',
  tokensPerSecond: 42,
}), {
  host: 'Kilo Gateway',
  providerType: 'Router',
  modelId: 'kilo-recursive-flint-v1-1-free',
  inputPer1M: 0.25,
  cachedInputPer1M: 0.1,
  cacheWritePer1M: 0.3,
  outputPer1M: 1.25,
  batchDiscount: 0.5,
  tokPerSec: 42,
});

assert.equal(extractGatewayEndpoint({ provider: 'Alibaba' }), null);
