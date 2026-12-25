import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildPricingTableModels } from '../pricingTableData.ts';
import { evaluateModelEndpoints } from '../endpointPricing.ts';
import { modelSupportsModality } from '../modelTypes.ts';
import type { CatalogModel, ModelEntry } from '../catalog.ts';

test('buildPricingTableModels matches evaluateModelEndpoints quotes identically and strips heavy fields', () => {
  const raw = JSON.parse(readFileSync('public/data/models-full.json', 'utf8')) as CatalogModel[];
  const textModels = raw.filter(
    (m) => modelSupportsModality(m, 'text') && m.pricingUnit === 'per_1m_tokens',
  );
  assert.ok(textModels.length > 200, `Expected >200 text models, got ${textModels.length}`);

  const slim = buildPricingTableModels(textModels);
  assert.equal(slim.length, textModels.length);

  const calcInput = {
    inputTokensPerCall: 8000,
    outputTokensPerCall: 2000,
    callsPerDay: 2000,
    cacheHitPercent: 50,
    batchPercent: 0,
  };

  for (let i = 0; i < textModels.length; i++) {
    const full = textModels[i];
    const proj = slim[i];

    // Heavy non-table fields must be absent from serialized projection.
    assert.equal('blogPost' in proj, false, `${full.slug} leaked blogPost`);
    assert.equal('notes' in proj, false, `${full.slug} leaked notes`);
    assert.equal('priceHistory' in proj, false, `${full.slug} leaked priceHistory`);
    assert.equal('logoUrl' in proj, false, `${full.slug} leaked logoUrl`);

    const fullEval = evaluateModelEndpoints(full, calcInput);
    const slimEval = evaluateModelEndpoints(proj as unknown as ModelEntry, calcInput);

    assert.equal(
      slimEval.cheapestQuote.endpoint.host,
      fullEval.cheapestQuote.endpoint.host,
      `${full.slug} cheapest host mismatch`,
    );
    assert.equal(
      slimEval.cheapestQuote.modelView.inputPer1M,
      fullEval.cheapestQuote.modelView.inputPer1M,
      `${full.slug} cheapest inputPer1M mismatch`,
    );
    assert.equal(
      slimEval.cheapestQuote.modelView.cachedInputPer1M,
      fullEval.cheapestQuote.modelView.cachedInputPer1M,
      `${full.slug} cheapest cachedInputPer1M mismatch`,
    );
    assert.equal(
      slimEval.cheapestQuote.modelView.outputPer1M,
      fullEval.cheapestQuote.modelView.outputPer1M,
      `${full.slug} cheapest outputPer1M mismatch`,
    );
    assert.equal(
      slimEval.firstPartyQuote.modelView.inputPer1M,
      fullEval.firstPartyQuote.modelView.inputPer1M,
      `${full.slug} first-party inputPer1M mismatch`,
    );
    assert.equal(
      slimEval.firstPartyQuote.modelView.outputPer1M,
      fullEval.firstPartyQuote.modelView.outputPer1M,
      `${full.slug} first-party outputPer1M mismatch`,
    );
    assert.equal(
      slimEval.cheapestQuote.endpoint.evidenceStatus,
      fullEval.cheapestQuote.endpoint.evidenceStatus,
      `${full.slug} evidenceStatus mismatch`,
    );
  }
});
