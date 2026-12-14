import assert from 'node:assert/strict';
import {
  extractTextFromContent,
  parseDedupeVerdictContent,
  parseVerdictJson,
} from '../dedupeVerdict.ts';

function expectVerdict(content: unknown, finishReason?: string) {
  const result = parseDedupeVerdictContent(content, finishReason);
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) throw new Error('unreachable');
  return result.value;
}

function expectFailure(content: unknown, failure: string, finishReason?: string) {
  const result = parseDedupeVerdictContent(content, finishReason);
  assert.equal(result.ok, false, JSON.stringify(result));
  if (result.ok) throw new Error('unreachable');
  assert.equal(result.failure, failure);
}

// Exact structured JSON.
{
  const verdict = expectVerdict(
    '{"verdict":"exact_duplicate","matchedSlug":"gpt-4o","confidence":0.94,"reason":"Same dated release."}',
  );
  assert.equal(verdict.verdict, 'exact_duplicate');
  assert.equal(verdict.matchedSlug, 'gpt-4o');
  assert.equal(verdict.confidence, 0.94);
}

// Fenced JSON with prose before and after it.
{
  const verdict = expectVerdict(
    'Here is the result:\n```json\n{"verdict":"version_or_tier_variant","matchedSlug":"gpt-5-2","confidence":82,"reason":"Different context tier."}\n```\nDone.',
  );
  assert.equal(verdict.verdict, 'version_or_tier_variant');
  assert.equal(verdict.confidence, 0.82);
}

// Provider content-part arrays.
{
  const verdict = expectVerdict([
    { type: 'text', text: '{"verdict":"distinct_model",' },
    { type: 'text', content: '"matchedSlug":null,"confidence":0.71,"reason":"Different size."}' },
  ]);
  assert.equal(verdict.verdict, 'distinct_model');
  assert.equal(verdict.matchedSlug, null);
}
assert.equal(extractTextFromContent([{ text: 'a' }, { content: 'b' }]), 'ab');

// Common verdict aliases and alternative field names remain usable as a
// defensive fallback even though the route now requests a strict schema.
{
  const verdict = expectVerdict(
    '{"decision":"Exact duplicate","matched_slug":"claude-sonnet-4-5","score":"91%"}',
  );
  assert.equal(verdict.verdict, 'exact_duplicate');
  assert.equal(verdict.matchedSlug, 'claude-sonnet-4-5');
  assert.equal(verdict.confidence, 0.91);
}

// Precise failure categories.
expectFailure('', 'empty_content');
expectFailure('   ', 'empty_content');
expectFailure('', 'finish_reason_length', 'length');
expectFailure('{"verdict":"exact_duplicate"', 'finish_reason_length', 'length');
expectFailure('The candidate appears to be the same model.', 'invalid_json');
expectFailure('{"decision":"probably the same"}', 'invalid_verdict');
expectFailure(42, 'unsupported_content_shape');
expectFailure({ unexpected: true }, 'unsupported_content_shape');

// Compatibility helper.
assert.equal(
  parseVerdictJson('{"verdict":"distinct_model","matchedSlug":null,"confidence":1,"reason":""}')?.verdict,
  'distinct_model',
);
assert.equal(parseVerdictJson('not json'), null);

console.log('dedupeVerdict tests passed');
