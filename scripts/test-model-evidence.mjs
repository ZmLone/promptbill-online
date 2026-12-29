import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateModelCost, parseContextTokens } from '../src/lib/pricingEngine.ts';

const models = JSON.parse(readFileSync('src/data/models.json', 'utf8'));
const bySlug = new Map(models.map(m => [m.slug, m]));
assert.equal(models.length, bySlug.size);
const quote = (model, input, cached = 0) => calculateModelCost(model, {
  inputTokensPerCall: input, outputTokensPerCall: 1000,
  callsPerDay: 100, batchPercent: 0, cacheHitPercent: cached,
});

for (const m of models) {
  const detail = JSON.parse(readFileSync('public/data/models/' + m.slug + '.json','utf8'));
  for (const field of ['inputPer1M','outputPer1M','maxOutputTokens','lifecycleStatus','longContextThresholdTokens']) {
    assert.equal(detail[field], m[field], m.slug + ' ' + field);
  }
  if (m.pricingProvenance.status === 'Verified') assert.match(m.pricingProvenance.sourceUrl, /^https:\/\//);
  if (m.modality === 'embedding') assert.equal(m.maxOutputTokens, null);
}
const haiku = bySlug.get('claude-haiku-5-5');
assert.equal(quote(haiku,100000).monthlyTotalCost, 31.5);
assert.equal(quote(haiku,100001).monthlyTotalCost, 157.5015);
assert.equal(quote(haiku,100001,50).cacheReadRatePer1M, 0.05);
assert.equal(quote(haiku,100000,50).cacheReadRatePer1M, 0.01);
for (const slug of ['gpt-6-3-astra','gpt-6-2-astra','gpt-6-2-sol','gpt-6-1-terra','gpt-6-luna']) {
  const m = bySlug.get(slug);
  assert.equal(m.maxOutputTokens,128000);
  assert.equal(quote(m, 272000).triggersLongContextMultiplier,false);
  assert.equal(quote(m, 272001).effectiveInputRatePer1M, m.inputPer1M * 2);
  assert.equal(quote(m, 272001).effectiveOutputRatePer1M, m.outputPer1M * 1.5);
}
for (const slug of ['gemini-4-carbon','gemini-4-neon','gemini-4-hydrogen']) {
  const m = bySlug.get(slug);
  assert.equal(parseContextTokens(m.contextWindow), 1048576);
  assert.equal(quote(m,200001).triggersLongContextMultiplier,false);
}
const mini = bySlug.get('gpt-4-1-mini');
assert.equal(parseContextTokens(mini.contextWindow),1047576);
assert.equal(mini.maxOutputTokens,32768);
assert.equal(mini.capabilities.structuredOutput,true);
assert.match(mini.lifecycleProvenance.notes,/Jan 14, 2027/);
console.log('Checked', models.length, 'model exports plus billing boundaries and lifecycle examples');
