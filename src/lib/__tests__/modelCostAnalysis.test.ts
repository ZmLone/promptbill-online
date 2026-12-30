import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeModelCost,
  buildAlternativeCostComparisons,
  type ModelCostInput,
} from '../modelCostAnalysis.ts';

const modelsRaw = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/data/models.json'), 'utf8')
) as ModelCostInput[];

function mustFind(slug: string): ModelCostInput {
  const m = modelsRaw.find((x) => x.slug === slug);
  assert.ok(m, `Expected model "${slug}" in src/data/models.json`);
  return m;
}

describe('modelCostAnalysis', () => {
  it('computes generative scenarios, caching, batch, and long-context deltas accurately', () => {
    const model = mustFind('claude-fable-5-2');
    const a = analyzeModelCost(model);
    assert.equal(a.pricingMode, 'token_generative');
    assert.equal(a.generativeScenarios.length, 4);
    assert.ok(a.blended3to1 !== null && a.blended3to1 > 0);
    assert.ok(a.outputToInputRatio !== null && a.outputToInputRatio > 0);

    // Every scenario has exact monthlyTotalCost computed via calculateModelCost
    for (const s of a.generativeScenarios) {
      assert.ok(s.monthlyTotalCost !== null && Number.isFinite(s.monthlyTotalCost));
      assert.ok(s.costPer1KCalls !== null && Number.isFinite(s.costPer1KCalls));
      assert.equal(s.monthlyCalls, s.callsPerDay * 30);
    }

    if (a.cacheSavings30dExample) {
      assert.ok(a.cacheSavings30dExample.cachedMonthly <= a.cacheSavings30dExample.baselineMonthly);
    }
    if (a.batchSavings30dExample) {
      assert.ok(a.batchSavings30dExample.batchMonthly < a.batchSavings30dExample.baselineMonthly);
    }
    if (a.longContext) {
      assert.ok(
        a.longContext.exampleSingleCallCost !== null &&
          a.longContext.exampleStandardEquivalentCost !== null &&
          a.longContext.exampleSingleCallCost > a.longContext.exampleStandardEquivalentCost
      );
    }
  });

  it('handles structured multimodal models without null/NaN token copy', () => {
    const candidate =
      modelsRaw.find(
        (m) =>
          m.inputPer1M === null &&
          m.outputPer1M === null &&
          Array.isArray(m.structuredRates) &&
          m.structuredRates.some((r) => typeof r?.amountUsd === 'number')
      ) ?? mustFind('flux-2-pro');

    const a = analyzeModelCost(candidate);
    assert.equal(a.pricingMode, 'structured_multimodal');
    assert.ok(a.structuredExamples.length > 0);
    assert.equal(a.generativeScenarios.length, 0);
    const first = a.structuredExamples[0];
    assert.equal(first.cost100Units, first.amountUsd * 100);
    assert.equal(first.cost1KUnits, first.amountUsd * 1000);
    assert.equal(first.cost10KUnits, first.amountUsd * 10_000);
  });

  it('handles single-pass embedding models', () => {
    const emb =
      modelsRaw.find((m) => m.slug === 'text-embedding-3-small') ??
      modelsRaw.find((m) => m.isNonGenerative && typeof m.inputPer1M === 'number');
    assert.ok(emb, 'Expected a single-pass model');
    const a = analyzeModelCost(emb);
    assert.equal(a.pricingMode, 'token_single_pass');
    assert.equal(a.singlePassScenarios.length, 3);
    assert.equal(a.blended3to1, emb.inputPer1M);
    assert.equal(a.scorePerDollar, null);
    assert.equal(a.singlePassScenarios[0].standardCost, (emb.inputPer1M ?? 0) * 10);
  });

  it('handles free ($0/$0) models with quota limitations note', () => {
    const freeModel = modelsRaw.find(
      (m) => m.pricingUnit === 'per_1m_tokens' && m.inputPer1M === 0 && m.outputPer1M === 0
    );
    assert.ok(freeModel, 'Expected a $0/$0 model');
    const a = analyzeModelCost(freeModel);
    assert.equal(a.pricingMode, 'token_free');
    assert.ok(a.limitations.some((l) => /free \(\$0\)/i.test(l)));
    assert.equal(a.generativeScenarios[0].monthlyTotalCost, 0);
  });

  it('flags non-active identical-rate sibling consolidation candidates (reporting only)', () => {
    const cmdR = modelsRaw.find((m) => m.slug === 'command-r-08-2024');
    const cmdRPlus = modelsRaw.find((m) => m.slug === 'command-r-plus-08-2024');
    if (cmdR && cmdRPlus) {
      const a = analyzeModelCost(
        { ...cmdR, lifecycleStatus: 'Deprecated' },
        { identicalRateSiblingCount: 1 }
      );
      assert.equal(a.consolidation.isCandidate, true);
      assert.ok(a.consolidation.reasons.includes('non_active_identical_rates_to_sibling'));
    }
    const base = mustFind('claude-fable-5-2');
    const alt = mustFind('gpt-5');
    const comps = buildAlternativeCostComparisons(base, [base, alt], 4);
    assert.equal(comps.length, 1);
    assert.equal(comps[0].slug, alt.slug);
    assert.ok(comps[0].standardMonthlyCost !== null);
  });

  it('analyzes all catalog models (incl. Stage 9E additions) and preserves thresholdInclusive', () => {
    assert.ok(modelsRaw.length >= 329, `Expected >= 329 models, got ${modelsRaw.length}`);
    const stage9eSlugs = [
      'claude-opus-5-6',
      'claude-sonnet-5-6',
      'gemini-helium',
      'mistral-5-flash',
      'mistral-5-nano',
      'kimi-k3-2-flash',
    ];
    for (const slug of stage9eSlugs) {
      const m = mustFind(slug);
      const a = analyzeModelCost(m);
      assert.ok(
        ['token_generative', 'token_single_pass', 'token_free', 'structured_multimodal', 'unpriced'].includes(a.pricingMode),
        `Unexpected pricingMode for ${slug}: ${a.pricingMode}`
      );
    }

    const validModes = new Set([
      'token_generative',
      'token_single_pass',
      'token_free',
      'structured_multimodal',
      'unpriced',
    ]);
    for (const m of modelsRaw) {
      const a = analyzeModelCost(m);
      assert.ok(validModes.has(a.pricingMode), `Invalid pricingMode for ${m.slug}: ${a.pricingMode}`);
      for (const s of a.generativeScenarios) {
        if (s.monthlyTotalCost !== null) {
          assert.ok(Number.isFinite(s.monthlyTotalCost), `Non-finite monthly cost for ${m.slug}`);
        }
      }
      if (a.blended3to1 !== null) {
        assert.ok(Number.isFinite(a.blended3to1), `Non-finite blended3to1 for ${m.slug}`);
      }
    }

    const grok = mustFind('grok-4-7');
    const grokAnalysis = analyzeModelCost(grok);
    assert.equal(grok.longContextThresholdInclusive, true);
    if (grokAnalysis.longContext) {
      assert.equal(grokAnalysis.longContext.thresholdInclusive, true);
    }
  });
});
