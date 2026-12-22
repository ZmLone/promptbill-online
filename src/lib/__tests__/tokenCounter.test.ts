import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SAMPLE_PROMPT,
  TOKEN_SAMPLE_PRESETS,
  getTokenCountLabel,
  measureTextStats,
} from '../tokenCounter.ts';
import { estimatePromptTokensFromText } from '../pricingEngine.ts';

test('TOKEN_SAMPLE_PRESETS covers prose, code, JSON, emoji, and non-English validation', () => {
  const ids = TOKEN_SAMPLE_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['prose', 'code', 'json', 'emoji', 'non-english']);
  assert.equal(TOKEN_SAMPLE_PRESETS[0].text, DEFAULT_SAMPLE_PROMPT);
  for (const preset of TOKEN_SAMPLE_PRESETS) {
    assert.ok(preset.text.trim().length > 0, `Preset ${preset.id} must be non-empty`);
  }
});

test('measureTextStats handles empty, ASCII, emoji surrogate pairs, and multi-byte non-English text', () => {
  assert.deepEqual(measureTextStats(''), {
    utf16Length: 0,
    codePoints: 0,
    utf8Bytes: 0,
    words: 0,
  });

  const emojiPreset = TOKEN_SAMPLE_PRESETS.find((p) => p.id === 'emoji')!;
  const emojiStats = measureTextStats(emojiPreset.text);
  assert.ok(emojiStats.utf16Length > emojiStats.codePoints, 'Surrogate-pair emoji have more UTF-16 units than code points');
  assert.ok(emojiStats.utf8Bytes > emojiStats.utf16Length, 'Emoji UTF-8 byte length exceeds UTF-16 length');
  assert.ok(emojiStats.words > 0);

  const nonEnglishPreset = TOKEN_SAMPLE_PRESETS.find((p) => p.id === 'non-english')!;
  const nonEnglishStats = measureTextStats(nonEnglishPreset.text);
  assert.ok(nonEnglishStats.utf8Bytes > nonEnglishStats.utf16Length, 'Non-English scripts expand in UTF-8 bytes');
});

test('o200k_base and cl100k_base load on demand and tokenize prose, code, JSON, emoji, non-English, and special tokens locally', async () => {
  const o200k = await import('gpt-tokenizer/encoding/o200k_base');
  const cl100k = await import('gpt-tokenizer/encoding/cl100k_base');

  assert.equal(o200k.encode('', { disallowedSpecial: new Set() }).length, 0);
  assert.equal(cl100k.encode('', { disallowedSpecial: new Set() }).length, 0);

  const countsByPreset = new Map<string, { o200k: number; cl100k: number; est: number }>();
  for (const preset of TOKEN_SAMPLE_PRESETS) {
    const oCount = o200k.encode(preset.text, { disallowedSpecial: new Set() }).length;
    const cCount = cl100k.encode(preset.text, { disallowedSpecial: new Set() }).length;
    const est = estimatePromptTokensFromText(preset.text, 'Standard');

    assert.ok(Number.isInteger(oCount) && oCount > 0, `o200k_base count for ${preset.id}`);
    assert.ok(Number.isInteger(cCount) && cCount > 0, `cl100k_base count for ${preset.id}`);
    assert.ok(Number.isInteger(est) && est > 0, `heuristic estimate for ${preset.id}`);
    countsByPreset.set(preset.id, { o200k: oCount, cl100k: cCount, est });
  }

  // Non-English multilingual text should tokenize more efficiently in o200k_base than cl100k_base
  const nonEnglish = countsByPreset.get('non-english')!;
  assert.ok(
    nonEnglish.o200k < nonEnglish.cl100k,
    `Expected o200k_base (${nonEnglish.o200k}) < cl100k_base (${nonEnglish.cl100k}) on multilingual text`
  );

  // Special-token-like literals must not throw when disallowedSpecial is empty
  const specialSample = 'Literal <|endoftext|> and <|fim_prefix|> markers in code';
  assert.ok(o200k.encode(specialSample, { disallowedSpecial: new Set() }).length > 0);
  assert.ok(cl100k.encode(specialSample, { disallowedSpecial: new Set() }).length > 0);
});

test('getTokenCountLabel reflects active encoding mode', () => {
  assert.equal(getTokenCountLabel('estimate'), 'Estimated token count');
  assert.equal(getTokenCountLabel('o200k_base'), 'o200k_base token count');
  assert.equal(getTokenCountLabel('cl100k_base'), 'cl100k_base token count');
});
