import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyModelTask,
  evaluateComparisonCompatibility,
  formatVerifiedModelPricing,
  isInputOnlyTokenModel,
  taskCalculatorLink,
} from '../comparisonModality';
import { getAutoComparisonPairs, getModelBySlug, getPublishedComparisonPairs } from '../catalog';
import {
  buildComparisonMatrix,
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
} from '../compareEngine';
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
  structuredRates?: readonly {
    category?: string;
    metric?: string;
    unit?: string;
    amountUsd?: number | null;
    status?: string;
    effectiveDate?: string | null;
  }[];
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

function makeProjection(slug: string): CompareModelProjection {
  const m = getModelBySlug(slug);
  assert.ok(m, `Missing model ${slug} in catalog`);
  return buildCompareModelProjection(m);
}

const fmtUsd = (n: number) => `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`;

const DEFAULT_WORKLOAD = {
  monthlyInputTokens: 10_000_000,
  monthlyOutputTokens: 5_000_000,
  inputTokensPerCall: 1_000,
  outputTokensPerCall: 500,
  cacheHitPercent: 0,
  batchPercent: 0,
};

describe('comparison modality & task compatibility', () => {
  it('classifies embedding, image, audio STT/TTS/general, and text models accurately', () => {
    assert.equal(classifyModelTask(modelBySlug.get('text-embedding-3-large')!), 'embedding');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-image-2-6-sunburst')!), 'image');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-4o-mini-transcribe')!), 'audio_stt');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-4o-mini-tts')!), 'audio_tts');
    assert.equal(classifyModelTask(modelBySlug.get('gpt-audio-1-5')!), 'audio_general');
    assert.equal(classifyModelTask(modelBySlug.get('claude-haiku-5-5')!), 'text');

    assert.equal(taskCalculatorLink('embedding')?.href, '/tools/embeddings-calculator');
    assert.equal(taskCalculatorLink('image')?.href, '/tools/image-cost-calculator');
    assert.equal(taskCalculatorLink('audio_stt')?.href, '/tools/audio-voice-calculator');
    assert.equal(taskCalculatorLink('audio_tts')?.href, '/tools/audio-voice-calculator');
    assert.equal(taskCalculatorLink('text'), null);
  });

  it('strictly limits isInputOnlyTokenModel to per_1m_tokens embeddings with no explicit outputPer1M', () => {
    // All 8 real embedding models in models.json are input-only
    const realEmbeddings = models.filter((m) => m.modality === 'embedding');
    assert.equal(realEmbeddings.length, 8);
    for (const emb of realEmbeddings) {
      assert.equal(isInputOnlyTokenModel(emb), true, `Expected ${emb.slug} to be input-only`);
    }

    // Synthetic non-embedding model with isNonGenerative=true must NOT be assumed input-only
    assert.equal(
      isInputOnlyTokenModel({
        slug: 'synthetic-rerank-or-classifier',
        modality: 'text',
        pricingUnit: 'per_1m_tokens',
        isNonGenerative: true,
        inputPer1M: 1,
        outputPer1M: null,
      }),
      false,
    );

    // Synthetic embedding with an explicit numeric outputPer1M must NOT ignore its output rate
    assert.equal(
      isInputOnlyTokenModel({
        slug: 'synthetic-embedding-with-output',
        modality: 'embedding',
        pricingUnit: 'per_1m_tokens',
        isNonGenerative: true,
        inputPer1M: 0.1,
        outputPer1M: 0.5,
      }),
      false,
    );

    // Non-token billing units must never be classified as input-only token models
    for (const unit of ['per_image', 'per_second', 'per_minute', 'per_1m_chars']) {
      assert.equal(
        isInputOnlyTokenModel({
          slug: 'synthetic-embedding-nontoken',
          modality: 'embedding',
          pricingUnit: unit,
          isNonGenerative: true,
          inputPer1M: 0.1,
          outputPer1M: null,
        }),
        false,
      );
    }

    assert.equal(isInputOnlyTokenModel(modelBySlug.get('claude-haiku-5-5')!), false);
    assert.equal(isInputOnlyTokenModel(modelBySlug.get('gpt-image-2-6-sunburst')!), false);
    assert.equal(isInputOnlyTokenModel(modelBySlug.get('gpt-4o-mini-tts')!), false);
  });

  it('formats verified billing units accurately and never labels non-token units as per 1M tokens', () => {
    const genie = formatVerifiedModelPricing(modelBySlug.get('genie-4')!, fmtUsd);
    assert.equal(genie.includes('per 1M tokens'), false, `genie-4 must not say per 1M tokens: ${genie}`);
    assert.ok(genie.includes('per second'), `genie-4 should reference per second: ${genie}`);

    const flux = formatVerifiedModelPricing(modelBySlug.get('flux-2-pro')!, fmtUsd);
    assert.equal(flux.includes('per 1M tokens'), false);
    assert.ok(flux.includes('per image'), `flux-2-pro should reference per image: ${flux}`);

    const voxStt = formatVerifiedModelPricing(modelBySlug.get('voxtral-mini-transcribe-3-1')!, fmtUsd);
    assert.equal(voxStt.includes('per 1M tokens'), false);
    assert.ok(voxStt.includes('per minute'), `voxtral STT should reference per minute: ${voxStt}`);

    const voxTts = formatVerifiedModelPricing(modelBySlug.get('voxtral-mini-tts-3-1')!, fmtUsd);
    assert.equal(voxTts.includes('per 1M tokens'), false);
    assert.ok(voxTts.includes('per 1M characters'), `voxtral TTS should reference per 1M characters: ${voxTts}`);

    const sunburst = formatVerifiedModelPricing(modelBySlug.get('gpt-image-2-6-sunburst')!, fmtUsd);
    assert.ok(sunburst.includes('$30.00/1M image output'), `Expected image output token rate: ${sunburst}`);
    assert.ok(sunburst.includes('$5.00/1M text input'), `Expected text input token rate: ${sunburst}`);

    const tts = formatVerifiedModelPricing(modelBySlug.get('gpt-4o-mini-tts')!, fmtUsd);
    assert.ok(tts.includes('$12.00/1M audio output'), `Expected audio output token rate: ${tts}`);
    assert.ok(tts.includes('$0.60/1M text input'), `Expected text input token rate: ${tts}`);

    const embLarge = formatVerifiedModelPricing(modelBySlug.get('text-embedding-3-large')!, fmtUsd);
    assert.equal(embLarge, '$0.13 per 1M input tokens (input-only)');

    // Also verify buildCompareModelProjection reads rawCanonicalExtrasBySlug.structuredRates
    const projSunburst = makeProjection('gpt-image-2-6-sunburst');
    assert.ok(projSunburst.modalityPricingSummary?.includes('$30.00/1M image output'), `Got: ${projSunburst.modalityPricingSummary}`);
    const projTts = makeProjection('gpt-4o-mini-tts');
    assert.ok(projTts.modalityPricingSummary?.includes('$12.00/1M audio output'), `Got: ${projTts.modalityPricingSummary}`);
    const projGenie = makeProjection('genie-4');
    assert.equal(projGenie.modalityPricingSummary?.includes('per 1M tokens'), false, `Got: ${projGenie.modalityPricingSummary}`);
    assert.ok(projGenie.modalityPricingSummary?.includes('per second'), `Got: ${projGenie.modalityPricingSummary}`);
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

    const published = getPublishedComparisonPairs();
    assert.equal(published.length, 302);
  });

  it('prices input-only embedding models strictly on input tokens without fabricating output rates or 3:1 blends', () => {
    const large = makeProjection('text-embedding-3-large');
    const small = makeProjection('text-embedding-3-small');
    assert.equal(large.inputPer1M, 0.13);
    assert.equal(small.inputPer1M, 0.02);

    const evalLarge = evaluateModelForCompareWorkload(large, DEFAULT_WORKLOAD, 'official');
    const evalSmall = evaluateModelForCompareWorkload(small, DEFAULT_WORKLOAD, 'official');

    assert.equal(evalLarge.activeEndpoint.hasPricingData, true);
    assert.equal(evalSmall.activeEndpoint.hasPricingData, true);
    assert.equal(evalLarge.activeEndpoint.outputPer1M, null);
    assert.equal(evalSmall.activeEndpoint.outputPer1M, null);
    assert.equal(evalLarge.blended3to1, null);
    assert.equal(evalSmall.blended3to1, null);
    assert.equal(evalLarge.workloadValueScore, null);
    assert.equal(evalSmall.workloadValueScore, null);
    assert.ok(Math.abs((evalLarge.activeEndpoint.monthlyCost ?? 0) - 1.3) < 1e-9);
    assert.ok(Math.abs((evalSmall.activeEndpoint.monthlyCost ?? 0) - 0.2) < 1e-9);
  });

  it('blocks misleading cross-task and non-text winners in buildComparisonMatrix', () => {
    const evalModel = (slug: string) =>
      evaluateModelForCompareWorkload(makeProjection(slug), DEFAULT_WORKLOAD, 'official');

    // 1) Text vs Image (both per_1m_tokens) -> no cost, benchmark, speed, or value winner
    const textVsImage = buildComparisonMatrix(
      [evalModel('gpt-4o-mini'), evalModel('gpt-5-image')],
      { priority: 'all', diffOnly: false },
    );
    assert.equal(textVsImage.leaders.costComparable, false);
    assert.equal(textVsImage.leaders.benchmarkComparable, false);
    assert.equal(textVsImage.leaders.costLeaderSlug, null);
    assert.equal(textVsImage.leaders.benchmarkLeaderSlug, null);
    assert.equal(textVsImage.leaders.speedLeaderSlug, null);
    assert.equal(textVsImage.leaders.valueLeaderSlug, null);
    assert.ok(textVsImage.leaders.incompatibilityNotes.length >= 1);

    // 2) Text vs Embedding (both per_1m_tokens) -> no cost winner
    const textVsEmb = buildComparisonMatrix(
      [evalModel('gpt-4o-mini'), evalModel('text-embedding-3-small')],
      { priority: 'all', diffOnly: false },
    );
    assert.equal(textVsEmb.leaders.costComparable, false);
    assert.equal(textVsEmb.leaders.costLeaderSlug, null);
    assert.equal(textVsEmb.leaders.benchmarkLeaderSlug, null);

    // 3) Audio STT vs Audio General (same coarse 'audio' modality, different tasks!)
    const sttVsAudio = buildComparisonMatrix(
      [evalModel('gpt-4o-mini-transcribe'), evalModel('gpt-audio-1-5')],
      { priority: 'all', diffOnly: false },
    );
    assert.equal(sttVsAudio.leaders.costComparable, false);
    assert.equal(sttVsAudio.leaders.benchmarkComparable, false);
    assert.equal(sttVsAudio.leaders.costLeaderSlug, null);
    assert.equal(sttVsAudio.leaders.benchmarkLeaderSlug, null);
    assert.equal(sttVsAudio.leaders.speedLeaderSlug, null);
    assert.ok(sttVsAudio.leaders.incompatibilityNotes.length >= 1);

    // 4) Same-task image pair (both per_1m_tokens) -> no text-token cost winner or 3:1 blend
    const eImgA = evalModel('gpt-5-image');
    const eImgB = evalModel('gpt-5-image-mini');
    assert.equal(eImgA.blended3to1, null);
    assert.equal(eImgB.blended3to1, null);
    const imgVsImg = buildComparisonMatrix([eImgA, eImgB], { priority: 'all', diffOnly: false });
    assert.equal(imgVsImg.leaders.costComparable, false);
    assert.equal(imgVsImg.leaders.costLeaderSlug, null);
    assert.equal(imgVsImg.leaders.benchmarkComparable, false);
    assert.equal(imgVsImg.leaders.benchmarkLeaderSlug, null);

    // 5) Same-task embedding pair -> costComparable true (input-only), benchmarkComparable false
    const embVsEmb = buildComparisonMatrix(
      [evalModel('text-embedding-3-large'), evalModel('text-embedding-3-small')],
      { priority: 'all', diffOnly: false },
    );
    assert.equal(embVsEmb.leaders.costComparable, true);
    assert.equal(embVsEmb.leaders.costLeaderSlug, 'text-embedding-3-small');
    assert.equal(embVsEmb.leaders.benchmarkComparable, false);
    assert.equal(embVsEmb.leaders.benchmarkLeaderSlug, null);

    // 6) Standard text LLM pair -> both costComparable and benchmarkComparable true
    const textVsText = buildComparisonMatrix(
      [evalModel('claude-haiku-5-5'), evalModel('gemini-4-carbon')],
      { priority: 'all', diffOnly: false },
    );
    assert.equal(textVsText.leaders.costComparable, true);
    assert.equal(textVsText.leaders.benchmarkComparable, true);
    assert.equal(textVsText.leaders.costLeaderSlug, 'claude-haiku-5-5');
    assert.equal(textVsText.leaders.benchmarkLeaderSlug, 'gemini-4-carbon');
  });
});
