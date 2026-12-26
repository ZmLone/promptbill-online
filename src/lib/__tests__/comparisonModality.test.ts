import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyModelTask,
  evaluateComparisonCompatibility,
  isInputOnlyTokenModel,
  taskCalculatorLink,
} from '../comparisonModality';
import { getAutoComparisonPairs, getModelBySlug, getPublishedComparisonPairs } from '../catalog';
import { evaluateModelForCompareWorkload, type CompareModelProjection } from '../compareEngine';
import { buildCompareModelProjection } from '../compareModelData';
import type { ComparisonRegistryFile } from '../comparisonRegistry';

interface RawModel {
  slug: string;
  name: string;
  provider?: string;
  providerSlug?: string;
  modality?: string;
  modalities?: string[];
  pricingUnit?: string;
  isNonGenerative?: boolean;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  batchDiscount?: number | null;
  contextWindow?: string | null;
}

const rootDir = process.cwd();
const models = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/models.json'), 'utf8'),
) as RawModel[];
const registry = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/published-comparisons.json'), 'utf8'),
) as ComparisonRegistryFile;
const modelBySlug = new Map(models.map((m) => [m.slug, m]));

const EXPECTED_INCOMPATIBLE_SLUGS = [
  'gpt-3-5-turbo-0613-vs-gpt-image-2-6-sunburst',
  'gpt-3-5-turbo-16k-vs-gpt-image-2-6-sunburst',
  'gpt-4o-2024-08-06-vs-gpt-4o-mini-transcribe',
  'gpt-4o-2024-11-20-vs-gpt-4o-mini-transcribe',
  'gpt-4o-2024-11-20-vs-gpt-4o-mini-tts',
  'gpt-4o-mini-2024-07-18-vs-gpt-4o-mini-tts',
  'gpt-4o-mini-2024-07-18-vs-gpt-5-image',
  'gpt-4o-mini-transcribe-vs-gpt-4o-mini-tts',
  'gpt-4o-mini-vs-gpt-4o-mini-transcribe',
  'gpt-4o-mini-vs-gpt-4o-mini-tts',
  'gpt-5-3-codex-vs-gpt-5-4-image-2',
  'gpt-5-4-image-2-vs-gpt-5-4-nano',
  'gpt-5-4-image-2-vs-gpt-5-5',
  'gpt-5-4-vs-gpt-5-4-image-2',
  'gpt-5-image-mini-vs-gpt-5-mini',
  'gpt-5-image-mini-vs-gpt-5-nano',
  'gpt-5-image-vs-gpt-5-mini',
  'gpt-5-vs-gpt-5-image',
  'gpt-5-vs-gpt-5-image-mini',
  'gpt-audio-1-5-vs-gpt-chat-latest',
  'gpt-audio-mini-vs-gpt-chat-latest',
  'gpt-audio-mini-vs-gpt-image-2-6-sunburst',
  'gpt-chat-latest-vs-gpt-image-2-6-sunburst',
  'gpt-oss-120b-vs-gpt-audio',
  'gpt-oss-20b-vs-gpt-audio',
  'gpt-oss-20b-vs-gpt-audio-1-5',
];

const EXPECTED_NON_TEXT_SAME_TASK_SLUGS = [
  'text-embedding-3-large-vs-text-embedding-3-small',
  'gemini-2-5-flash-image-vs-gemini-3-1-flash-lite-image',
  'gemini-3-1-flash-image-vs-gemini-3-1-flash-image-preview',
  'gemini-3-pro-image-vs-gemini-3-pro-image-preview',
  'gpt-5-image-mini-vs-gpt-image-2-6-sunburst',
  'gpt-5-image-vs-gpt-5-image-mini',
  'gpt-5-image-vs-gpt-image-2-6-sunburst',
  'gpt-audio-1-5-vs-gpt-audio-mini',
  'gpt-audio-vs-gpt-audio-1-5',
  'gpt-audio-vs-gpt-audio-mini',
];

function makeEmbeddingProjection(slug: string): CompareModelProjection {
  const m = getModelBySlug(slug);
  assert.ok(m, `Missing model ${slug} in catalog`);
  return buildCompareModelProjection(m);
}

describe('comparison modality & task compatibility', () => {
  it('classifies embedding, image, audio STT/TTS/general, and text models accurately', () => {
    assert.equal(classifyModelTask(modelBySlug.get('text-embedding-3-large')!), 'embedding');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-image-2-6-sunburst')!), 'image');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-4o-mini-transcribe')!), 'audio_stt');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-4o-mini-tts')!), 'audio_tts');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-audio-1-5')!), 'audio_general');
    assert.equal(classifyModelTask(modelBySlug.get('claude-haiku-5-5')!), 'text');

    assert.equal(isInputOnlyTokenModel(modelBySlug.get('text-embedding-3-large')!), true);
    assert.equal(isInputOnlyTokenModel(modelBySlug.get('claude-haiku-5-5')!), false);
    assert.equal(taskCalculatorLink('embedding')?.href, '/tools/embeddings-calculator');
    assert.equal(taskCalculatorLink('image')?.href, '/tools/image-cost-calculator');
    assert.equal(taskCalculatorLink('audio_stt')?.href, '/tools/audio-voice-calculator');
    assert.equal(taskCalculatorLink('audio_tts')?.href, '/tools/audio-voice-calculator');
    assert.equal(taskCalculatorLink('text'), null);
  });

  it('flags all 26 known cross-modality/opposite-task published pairs as incompatible', () => {
    const foundIncompatible: string[] = [];
    const foundNonTextSame: string[] = [];
    const foundText: string[] = [];

    for (const pair of registry.pairs) {
      const a = modelBySlug.get(pair.modelA);
      const b = modelBySlug.get(pair.modelB);
      assert.ok(a && b, `Missing model for ${pair.slug}`);
      const compat = evaluateComparisonCompatibility(a, b);
      if (!compat.compatible) {
        assert.ok(compat.compatibilityNotice, `Expected notice for ${pair.slug}`);
        foundIncompatible.push(pair.slug);
      } else if (compat.isNonTextSameTask) {
        assert.equal(compat.compatibilityNotice, null);
        foundNonTextSame.push(pair.slug);
      } else {
        assert.equal(compat.isTextPair, true);
        foundText.push(pair.slug);
      }
    }

    assert.deepEqual(foundIncompatible.sort(), [...EXPECTED_INCOMPATIBLE_SLUGS].sort());
    assert.deepEqual(foundNonTextSame.sort(), [...EXPECTED_NON_TEXT_SAME_TASK_SLUGS].sort());
    assert.equal(foundText.length, 266);
    assert.equal(foundIncompatible.length + foundNonTextSame.length + foundText.length, 302);
  });

  it('prevents cross-modality mismatches in future getAutoComparisonPairs(300) candidates while retaining all 302 published pairs', () => {
    const autoPairs = getAutoComparisonPairs(300);
    assert.ok(autoPairs.length > 0, 'Expected auto comparison candidates');
    const mismatches = autoPairs.filter(
      (p) => !evaluateComparisonCompatibility(p.modelA, p.modelB).compatible,
    );
    assert.deepEqual(
      mismatches.map((p) => p.slug),
      [],
      `Future auto candidates must have 0 cross-modality mismatches`,
    );

    // Published registry still preserves all 302 locked URLs (zero retirements without owner approval)
    const published = getPublishedComparisonPairs();
    assert.equal(published.length, 302);
  });

  it('prices input-only embedding models strictly on input tokens without fabricating output rates or 3:1 blends', () => {
    const large = makeEmbeddingProjection('text-embedding-3-large');
    const small = makeEmbeddingProjection('text-embedding-3-small');
    assert.equal(large.inputPer1M, 0.13);
    assert.equal(small.inputPer1M, 0.02);

    // Deliberately pass non-zero monthlyOutputTokens & outputTokensPerCall to verify they are ignored
    const evalLarge = evaluateModelForCompareWorkload(
      large,
      {
        monthlyInputTokens: 10_000_000,
        monthlyOutputTokens: 5_000_000,
        inputTokensPerCall: 1_000,
        outputTokensPerCall: 500,
        cacheHitPercent: 0,
        batchPercent: 0,
      },
      'official',
    );
    const evalSmall = evaluateModelForCompareWorkload(
      small,
      {
        monthlyInputTokens: 10_000_000,
        monthlyOutputTokens: 5_000_000,
        inputTokensPerCall: 1_000,
        outputTokensPerCall: 500,
        cacheHitPercent: 0,
        batchPercent: 0,
      },
      'official',
    );

    assert.equal(evalLarge.activeEndpoint.hasPricingData, true);
    assert.equal(evalSmall.activeEndpoint.hasPricingData, true);
    assert.equal(evalLarge.activeEndpoint.outputPer1M, null);
    assert.equal(evalSmall.activeEndpoint.outputPer1M, null);
    assert.equal(evalLarge.blended3to1, null);
    assert.equal(evalSmall.blended3to1, null);
    assert.equal(evalLarge.workloadValueScore, null);
    assert.equal(evalSmall.workloadValueScore, null);
    assert.ok(
      Math.abs((evalLarge.activeEndpoint.monthlyCost ?? 0) - 1.3) < 1e-9,
      `Expected $1.30, got ${evalLarge.activeEndpoint.monthlyCost}`,
    );
    assert.ok(
      Math.abs((evalSmall.activeEndpoint.monthlyCost ?? 0) - 0.2) < 1e-9,
      `Expected $0.20, got ${evalSmall.activeEndpoint.monthlyCost}`,
    );
  });
});
