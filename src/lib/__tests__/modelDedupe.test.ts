import assert from 'node:assert/strict';
import {
  baseKeyOf,
  canonicalProviderKey,
  compactKeyOf,
  dedupeTokens,
  findDuplicateClusters,
  findDuplicatesForCandidate,
  fingerprintMatches,
  hasBlockingDuplicate,
  isStrongBaseKey,
  levenshteinRatio,
  normalizeDedupeRecord,
  slugHasDateStamp,
  slugKeyOf,
  strongestTier,
  tokenJaccard,
  type ModelDuplicateMatch,
} from '../modelDedupe.ts';

function topTier(matches: ModelDuplicateMatch[]): string {
  return matches.length ? matches[0].tier : 'none';
}

// --- slug / token normalization -------------------------------------------
assert.equal(slugKeyOf('GPT_4o'), 'gpt-4o');
assert.equal(slugKeyOf('  Claude 3.5 Sonnet '), 'claude-3-5-sonnet');
assert.deepEqual(dedupeTokens('Command R+ (08-2024)'), ['command', 'r', 'plus']);
assert.equal(baseKeyOf('GPT-4o (2024-11-20)'), 'gpt-4o');
assert.equal(baseKeyOf('gpt-4o-2024-11-20'), 'gpt-4o');
assert.equal(baseKeyOf('Qwen3.5 Plus 2026-04-20'), 'qwen3-5-plus');
assert.equal(baseKeyOf('claude-3-5-sonnet-20241022'), 'claude-3-5-sonnet');
assert.equal(compactKeyOf('Qwen 3.7 Flash'), compactKeyOf('Qwen3.7 Flash'));
assert.equal(compactKeyOf('Qwen 3.7 Flash'), 'qwen37flash');
// Discriminating "+" must not collapse into the base tier.
assert.notEqual(baseKeyOf('Command R+'), baseKeyOf('Command R'));
assert.equal(isStrongBaseKey('gpt'), false);
assert.equal(isStrongBaseKey('gpt-4o'), true);
assert.equal(isStrongBaseKey('nanobanana'), true);

// --- date stamps -----------------------------------------------------------
assert.equal(slugHasDateStamp('gpt-4o-2024-11-20'), true);
assert.equal(slugHasDateStamp('command-r7b-12-2024'), true);
assert.equal(slugHasDateStamp('qwen3-5-plus-20260420'), true);
assert.equal(slugHasDateStamp('gpt-4o'), false);
assert.equal(slugHasDateStamp('ministral-3-8b-2512'), false);

// --- provider canonicalization ---------------------------------------------
assert.equal(canonicalProviderKey({ providerSlug: 'moonshot-openrouter' }), 'moonshot-ai');
assert.equal(canonicalProviderKey({ provider: 'Moonshot AI' }), 'moonshot-ai');
assert.equal(canonicalProviderKey({ provider: 'Qwen' }), 'alibaba');
assert.equal(canonicalProviderKey({ providerSlug: 'alibaba' }), 'alibaba');
assert.equal(canonicalProviderKey({ provider: 'Google Gemini' }), 'google');
assert.equal(canonicalProviderKey({ providerSlug: 'openai' }), 'openai');

// --- similarity helpers ------------------------------------------------------
assert.equal(tokenJaccard(['a', 'b'], ['b', 'c']), 1 / 3);
assert.equal(levenshteinRatio('abc', 'abc'), 1);
assert.ok(levenshteinRatio('hemingway1', 'hemmingway15') > 0.8);
assert.equal(
  fingerprintMatches(
    { inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' },
    { inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128000' },
  ),
  true,
);
assert.equal(
  fingerprintMatches(
    { inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' },
    { inputPer1M: 5, outputPer1M: 15, contextWindow: '128K' },
  ),
  false,
);
assert.equal(
  fingerprintMatches(
    { inputPer1M: null, outputPer1M: 10, contextWindow: '128K' },
    { inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' },
  ),
  false,
);

// --- fixture catalog (real clusters found in models.json, 2026-12) ----------
const gpt4o = { slug: 'gpt-4o', id: 'gpt-4o', name: 'GPT-4o', provider: 'OpenAI', providerSlug: 'openai', inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' };
const gpt4oDated = { slug: 'gpt-4o-2024-11-20', id: 'gpt-4o-2024-11-20', name: 'GPT-4o (2024-11-20)', provider: 'OpenAI', providerSlug: 'openai', inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' };
const gpt4oOld = { slug: 'gpt-4o-2024-05-13', id: 'gpt-4o-2024-05-13', name: 'GPT-4o (2024-05-13)', provider: 'OpenAI', providerSlug: 'openai', inputPer1M: 5, outputPer1M: 15, contextWindow: '128K' };
const gpt52 = { slug: 'gpt-5-2', id: 'gpt-5-2', name: 'GPT-5.2', provider: 'OpenAI', providerSlug: 'openai', inputPer1M: 1.75, outputPer1M: 14, contextWindow: '400K' };
const gpt52Chat = { slug: 'gpt-5-2-chat', id: 'gpt-5-2-chat', name: 'GPT-5.2 Chat', provider: 'OpenAI', providerSlug: 'openai', inputPer1M: 1.75, outputPer1M: 14, contextWindow: '128K' };
const cmdR = { slug: 'command-r-08-2024', id: 'command-r-08-2024', name: 'Command R (08-2024)', provider: 'Cohere', providerSlug: 'cohere', inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' };
const cmdRPlus = { slug: 'command-r-plus-08-2024', id: 'command-r-plus-08-2024', name: 'Command R+ (08-2024)', provider: 'Cohere', providerSlug: 'cohere', inputPer1M: 2.5, outputPer1M: 10, contextWindow: '128K' };
const cmdR7b = { slug: 'cohere-command-r7b', id: 'cohere-command-r7b', name: 'Command R7B', provider: 'Cohere', providerSlug: 'cohere', inputPer1M: 0.0375, outputPer1M: 0.15, contextWindow: '128K' };
const cmdR7bDated = { slug: 'command-r7b-12-2024', id: 'command-r7b-12-2024', name: 'Command R7B (12-2024)', provider: 'Cohere', providerSlug: 'cohere', inputPer1M: 0.0375, outputPer1M: 0.15, contextWindow: '128K' };
const qwen37a = { slug: 'qwen-3-7-flash', id: 'qwen-3-7-flash', name: 'Qwen 3.7 Flash', provider: 'Alibaba', providerSlug: 'alibaba', inputPer1M: 0.03, outputPer1M: 0.13, contextWindow: '1M' };
const qwen37b = { slug: 'qwen3-7-flash', id: 'qwen3-7-flash', name: 'Qwen3.7 Flash', provider: 'Alibaba', providerSlug: 'alibaba', inputPer1M: 0.03, outputPer1M: 0.13, contextWindow: '1M' };
const nanoA = { slug: 'gemini-3-1-flash-image', id: 'gemini-3-1-flash-image', name: 'Nano Banana 2 (Gemini 3.1 Flash Image)', provider: 'Google', providerSlug: 'google', inputPer1M: 0.5, outputPer1M: 3, contextWindow: null };
const nanoB = { slug: 'gemini-3-1-flash-image-preview', id: 'gemini-3-1-flash-image-preview', name: 'Nano Banana 2 (Gemini 3.1 Flash Image Preview)', provider: 'Google', providerSlug: 'google', inputPer1M: 0.5, outputPer1M: 3, contextWindow: null };
const mini3b = { slug: 'ministral-3b-2512', id: 'ministral-3b-2512', name: 'Ministral 3 3B 2512', provider: 'Mistral', providerSlug: 'mistral', inputPer1M: 0.1, outputPer1M: 0.1, contextWindow: '256K' };
const mini8b = { slug: 'ministral-8b-2512', id: 'ministral-8b-2512', name: 'Ministral 3 8B 2512', provider: 'Mistral', providerSlug: 'mistral', inputPer1M: 0.15, outputPer1M: 0.15, contextWindow: '256K' };

const catalog = [gpt4o, gpt4oDated, gpt4oOld, gpt52, gpt52Chat, cmdR, cmdRPlus, cmdR7b, cmdR7bDated, qwen37a, qwen37b, nanoA, nanoB, mini3b, mini8b];

// Exact slug collision (pending-style candidate already live).
{
  const candidate = { queueId: 'new:gpt-4o', type: 'new_model', modelId: 'gpt-4o', modelSlug: 'gpt-4o', modelName: 'GPT-4o', provider: 'OpenAI', draftModel: { ...gpt4o } };
  const matches = findDuplicatesForCandidate(candidate, catalog);
  assert.equal(topTier(matches), 'exact_duplicate');
  assert.equal(matches[0].slug, 'gpt-4o');
  assert.equal(hasBlockingDuplicate(matches), true);
}

// Dated snapshot with identical fingerprint -> probable.
{
  const matches = findDuplicatesForCandidate(gpt4oDated, [gpt4o]);
  assert.equal(topTier(matches), 'probable_duplicate');
}

// Legacy dated snapshot with different price -> possible variant, not blocking.
{
  const matches = findDuplicatesForCandidate(gpt4oOld, [gpt4o]);
  assert.equal(topTier(matches), 'possible_variant');
  assert.equal(hasBlockingDuplicate(matches), false);
}

// Chat variant: same base, different context -> possible variant.
{
  const matches = findDuplicatesForCandidate(gpt52Chat, [gpt52]);
  assert.equal(topTier(matches), 'possible_variant');
}


// Command R vs R+ must never match (false-positive guard).
{
  const matches = findDuplicatesForCandidate(cmdRPlus, [cmdR]);
  assert.ok(!matches.some((m) => m.tier === 'exact_duplicate' || m.tier === 'probable_duplicate' || m.tier === 'possible_variant'));
  const clusters = findDuplicateClusters([cmdR, cmdRPlus]);
  assert.equal(clusters.length, 0);
}

// Spacing variant Qwen3.7 == Qwen 3.7 with identical fingerprint -> probable.
{
  const matches = findDuplicatesForCandidate(qwen37b, [qwen37a]);
  assert.equal(topTier(matches), 'probable_duplicate');
}

// Preview suffix with identical fingerprint -> probable.
{
  const matches = findDuplicatesForCandidate(nanoB, [nanoA]);
  assert.equal(topTier(matches), 'probable_duplicate');
}

// Different sizes must not block, even when names are highly similar.
{
  const matches = findDuplicatesForCandidate(mini8b, [mini3b]);
  assert.equal(hasBlockingDuplicate(matches), false);
}

// Cross-provider same base identity (different slug) downgrades to
// possible variant; an identical slug stays an exact collision.
{
  const foreign = { ...gpt4o, slug: 'some-router-gpt-4o', id: 'some-router-gpt-4o', provider: 'Some Router', providerSlug: 'some-router' };
  const matches = findDuplicatesForCandidate(foreign, [gpt4o]);
  assert.equal(topTier(matches), 'possible_variant');
  const sameSlug = { ...gpt4o, provider: 'Some Router', providerSlug: 'some-router' };
  assert.equal(topTier(findDuplicatesForCandidate(sameSlug, [gpt4o])), 'exact_duplicate');
}

// Self-check with excludeSlug suppresses the record itself only.
{
  const matches = findDuplicatesForCandidate(gpt4o, catalog, { excludeSlug: 'gpt-4o' });
  assert.ok(!matches.some((m) => m.slug === 'gpt-4o'));
  assert.ok(matches.some((m) => m.slug === 'gpt-4o-2024-11-20'));
}

// normalizeDedupeRecord accepts pending queue items.
{
  const record = normalizeDedupeRecord({
    queueId: 'new:claude-opus-4-5',
    type: 'new_model',
    modelId: 'claude-opus-4-5',
    modelSlug: 'claude-opus-4-5',
    modelName: 'Claude Opus 4.5',
    provider: 'Anthropic',
    draftModel: { slug: 'claude-opus-4-5', name: 'Claude Opus 4.5', provider: 'Anthropic', inputPer1M: 5, outputPer1M: 25, contextWindow: '200K' },
  });
  assert.equal(record.slug, 'claude-opus-4-5');
  assert.equal(record.providerKey, 'anthropic');
  assert.equal(record.fingerprint.inputPer1M, 5);
  assert.equal(record.nameBase, 'claude-opus-4-5');
}

// Catalog clustering: gpt-4o family clusters with canonical keeper.
{
  const clusters = findDuplicateClusters(catalog);
  const gptCluster = clusters.find((c) => c.records.some((r) => r.slug === 'gpt-4o'));
  assert.ok(gptCluster, 'expected a gpt-4o cluster');
  assert.equal(gptCluster?.recommendedKeeperSlug, 'gpt-4o');
  assert.ok(gptCluster && gptCluster.records.length >= 3);
  const qwenCluster = clusters.find((c) => c.records.some((r) => r.slug === 'qwen3-7-flash'));
  assert.ok(qwenCluster, 'expected a qwen 3.7 cluster');
  assert.equal(qwenCluster?.tier, 'probable_duplicate');
  // Ministral sizes must not cluster at probable/exact level.
  const miniCluster = clusters.find((c) =>
    c.records.some((r) => r.slug === 'ministral-8b-2512') &&
    c.records.some((r) => r.slug === 'ministral-3b-2512'),
  );
  assert.equal(miniCluster, undefined);
  assert.equal(strongestTier([]), null);
}

console.log('modelDedupe tests passed');

