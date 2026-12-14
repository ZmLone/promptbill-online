import assert from 'node:assert/strict';
import {
  acceptAiCleanedName,
  cleanOfficialModelName,
  extractCompletionText,
  parseAiCleanedName,
} from '../modelNameCleanup.ts';
import { isResponseFormatRejection } from '../dedupeVerdict.ts';

// --- deterministic cleanup: gateway prefixes ---------------------------------
assert.equal(cleanOfficialModelName('OpenRouter: GPT-4o'), 'GPT-4o');
assert.equal(cleanOfficialModelName('Kilo: Qwen 3.7 Flash'), 'Qwen 3.7 Flash');
assert.equal(cleanOfficialModelName('Kilo Gateway: Claude Sonnet 4.6'), 'Claude Sonnet 4.6');
assert.equal(cleanOfficialModelName('Vercel: Flint v1.1'), 'Flint v1.1');
assert.equal(cleanOfficialModelName('Vercel AI Gateway — GPT-5-mini'), 'GPT-5-mini');
assert.equal(cleanOfficialModelName('Together: Llama 3.3 70B'), 'Llama 3.3 70B');
assert.equal(cleanOfficialModelName('openrouter/openai/gpt-4o'), 'gpt-4o');
assert.equal(cleanOfficialModelName('anthropic/claude-sonnet-4-5'), 'claude-sonnet-4-5');
assert.equal(cleanOfficialModelName('~OpenRouter: DeepSeek V3'), 'DeepSeek V3');

// --- deterministic cleanup: routing suffixes ---------------------------------
assert.equal(cleanOfficialModelName('GPT-4o:free'), 'GPT-4o');
assert.equal(cleanOfficialModelName('GPT-4o (free)'), 'GPT-4o');
assert.equal(cleanOfficialModelName('Qwen 3.7 Flash:extended'), 'Qwen 3.7 Flash');
assert.equal(cleanOfficialModelName('Claude Sonnet 4.6:thinking'), 'Claude Sonnet 4.6');
assert.equal(cleanOfficialModelName('GPT-4o Free'), 'GPT-4o');
assert.equal(cleanOfficialModelName('Model via OpenRouter'), 'Model');
assert.equal(cleanOfficialModelName('GPT-4o via Together AI'), 'GPT-4o');
assert.equal(cleanOfficialModelName('GPT-4o - OpenRouter'), 'GPT-4o');

// --- deterministic cleanup: trailing date/build noise -------------------------
assert.equal(cleanOfficialModelName('GPT-4o (2024-11-20)'), 'GPT-4o');
assert.equal(cleanOfficialModelName('GPT-4o 2024-11-20'), 'GPT-4o');
assert.equal(cleanOfficialModelName('Qwen 3.7 Flash — 2026-04-20'), 'Qwen 3.7 Flash');
assert.equal(cleanOfficialModelName('Command R (08-2024)'), 'Command R');
assert.equal(cleanOfficialModelName('claude-sonnet-4-5-20241022'), 'claude-sonnet-4-5');
assert.equal(cleanOfficialModelName('GPT-4o snapshot'), 'GPT-4o');
assert.equal(cleanOfficialModelName('GPT-4o build 20241120'), 'GPT-4o');
assert.equal(cleanOfficialModelName('GPT-4o (build v2024)'), 'GPT-4o');

// --- preservation: legitimate official names survive unchanged ----------------
assert.equal(cleanOfficialModelName('GPT-4o'), 'GPT-4o');
assert.equal(cleanOfficialModelName('Qwen 3.7 Flash'), 'Qwen 3.7 Flash');
assert.equal(cleanOfficialModelName('Claude Sonnet 4.6'), 'Claude Sonnet 4.6');
assert.equal(cleanOfficialModelName('Flint v1.1'), 'Flint v1.1');
assert.equal(cleanOfficialModelName('GPT-5.2 Chat'), 'GPT-5.2 Chat');
assert.equal(cleanOfficialModelName('Command R+'), 'Command R+');
assert.equal(cleanOfficialModelName('Ministral 3 8B 2512'), 'Ministral 3 8B 2512');
assert.equal(cleanOfficialModelName('Gemini 3.1 Flash Image'), 'Gemini 3.1 Flash Image');
assert.equal(cleanOfficialModelName('Nano Banana 2 (Gemini 3.1 Flash Image)'), 'Nano Banana 2 (Gemini 3.1 Flash Image)');
assert.equal(cleanOfficialModelName(''), '');
assert.equal(cleanOfficialModelName('   '), '');

// --- AI candidate acceptance guardrails ---------------------------------------
assert.equal(acceptAiCleanedName('OpenRouter: GPT-4o (free)', 'GPT-4o'), 'GPT-4o');
assert.equal(acceptAiCleanedName('OpenRouter: GPT-4o', '  GPT-4o  '), 'GPT-4o');
assert.equal(acceptAiCleanedName('GPT-4o', 'GPT-4o'), null);
assert.equal(acceptAiCleanedName('GPT-4o', ''), null);
assert.equal(acceptAiCleanedName('GPT-4o', null), null);
assert.equal(acceptAiCleanedName('Qwen 3.7 Flash', 'Qwen Flash'), null);
assert.equal(acceptAiCleanedName('GPT-4o', 'GPT-5o'), null);
assert.equal(acceptAiCleanedName('GPT-4o', 'GPT-4o Turbo'), 'GPT-4o Turbo');

// --- AI completion parsing ------------------------------------------------------
assert.equal(parseAiCleanedName('{"cleanedName":"GPT-4o"}'), 'GPT-4o');
assert.equal(parseAiCleanedName('```json\n{"cleanedName":"Qwen 3.7 Flash"}\n```'), 'Qwen 3.7 Flash');
assert.equal(parseAiCleanedName('Here you go: {"name":"Claude Sonnet 4.6"} done'), 'Claude Sonnet 4.6');
assert.equal(parseAiCleanedName('"Flint v1.1"'), 'Flint v1.1');
assert.equal(parseAiCleanedName('GPT-4o'), 'GPT-4o');
assert.equal(parseAiCleanedName(''), null);
assert.equal(parseAiCleanedName(null), null);
assert.equal(parseAiCleanedName(42), null);
assert.equal(
  parseAiCleanedName([{ type: 'text', text: '{"cleanedName":"GPT-4o"}' }]),
  'GPT-4o',
);
assert.equal(extractCompletionText('abc'), 'abc');
assert.equal(extractCompletionText([{ text: 'a' }, { content: 'b' }]), 'ab');
assert.equal(extractCompletionText(42), null);

// --- response_format rejection detection (Stage-2 fallback trigger) -----------
assert.equal(isResponseFormatRejection(400, 'response_format is not supported'), true);
assert.equal(isResponseFormatRejection(422, '{"error":{"message":"json_schema unsupported"}}'), true);
assert.equal(isResponseFormatRejection(400, 'structured outputs are not supported for this model'), true);
assert.equal(isResponseFormatRejection(400, 'json_object mode is not supported by this provider'), true);
assert.equal(isResponseFormatRejection(400, { error: { message: 'Provider returned an error' } }), false);
assert.equal(isResponseFormatRejection(500, 'response_format is not supported'), false);
assert.equal(isResponseFormatRejection(404, 'response_format is not supported'), false);
assert.equal(isResponseFormatRejection(429, 'rate limited'), false);
assert.equal(isResponseFormatRejection(400, null), false);

console.log('modelNameCleanup tests passed');
