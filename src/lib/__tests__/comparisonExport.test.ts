import test from 'node:test';
import assert from 'node:assert/strict';
import { buildComparisonExportCsv, type ComparisonExportSnapshot } from '../comparisonExport.ts';

function snapshot(): ComparisonExportSnapshot {
  return {
    endpointMode: 'cheapest', inputTokens: 750_000, outputTokens: 250_000,
    workloadKind: 'token-volume', exportedAt: '2026-12-22T12:00:00.000Z',
    catalogVerifiedDate: '2026-12-21',
    models: [{
      slug: 'example', name: 'Example', provider: 'Lab', modality: 'text',
      endpoint: 'Host', rateUnit: '1M tokens', inputRate: 2, outputRate: 8,
      cachedRate: 0, blendedRate: 3.5, estimatedCost: 3.5, score: 80,
      tokensPerSecond: 50, latencyMs: 100, context: '128K', batchDiscount: 0.5,
    }],
  };
}

test('exports precise current estimates, zero prices, workload and source assumptions', () => {
  const state = snapshot();
  state.workloadKind = 'saved-monthly';
  state.inputTokens = 123_456;
  state.outputTokens = 0;
  state.models[0].estimatedCost = 0.246912;
  const csv = buildComparisonExportCsv(state);
  assert.ok(csv.includes('Assumption,Workload kind,,saved-monthly\r\n'));
  assert.ok(csv.includes('Assumption,Input tokens,tokens,123456\r\n'));
  assert.ok(csv.includes('Assumption,Output tokens,tokens,0\r\n'));
  assert.ok(csv.includes('Model,Estimated API cost,USD,0.246912\r\n'));
  assert.ok(csv.includes('Model,Cached input price,USD / listed rate unit,0\r\n'));
  assert.ok(csv.includes('Assumption,Latest catalog verification,,2026-12-21\r\n'));
  assert.ok(csv.includes('endpoints are not reselected'));
  assert.ok(csv.includes('Estimates are not invoices'));
  assert.ok(csv.includes('Model,Context,tokens (K/M suffixes preserved),128K'));
  assert.equal(csv, buildComparisonExportCsv(state));
});

test('keeps six model columns in current order and exports changed endpoint policy', () => {
  const state = snapshot();
  state.endpointMode = 'first-party';
  state.models = Array.from({ length: 6 }, (_, i) => ({
    ...state.models[0], name: `Model ${5 - i}`, slug: `model-${5 - i}`, endpoint: `Host ${i}`,
  }));
  const csv = buildComparisonExportCsv(state);
  assert.ok(csv.startsWith('Section,Metric,Unit,Model 5,Model 4,Model 3,Model 2,Model 1,Model 0\r\n'));
  assert.ok(csv.includes('Model,Endpoint,,Host 0,Host 1,Host 2,Host 3,Host 4,Host 5\r\n'));
  assert.ok(csv.includes('Assumption,Endpoint policy,,first-party,first-party'));
});

test('preserves unknowns and non-token units without inventing costs or cross-modality winners', () => {
  const state = snapshot();
  state.catalogVerifiedDate = undefined;
  state.models.push({ ...state.models[0], name: 'Image', modality: 'image', rateUnit: 'image',
    inputRate: null, outputRate: 0.04, blendedRate: null, estimatedCost: null,
    score: NaN, latencyMs: null, tokensPerSecond: null, context: null, batchDiscount: null });
  const csv = buildComparisonExportCsv(state);
  assert.ok(csv.includes('Model,Rate unit,,1M tokens,image\r\n'));
  assert.ok(csv.includes('Model,Output price,USD / listed rate unit,8,0.04\r\n'));
  assert.ok(csv.includes('Model,Estimated API cost,USD,3.5,N/A\r\n'));
  assert.ok(csv.includes('Model,Benchmark score,modality-specific,80,N/A\r\n'));
  assert.ok(csv.includes('Scores across modalities are not comparable'));
  assert.ok(csv.includes('Assumption,Latest catalog verification,,N/A,N/A\r\n'));
  assert.equal(/NaN|Infinity|winner/i.test(csv), false);
});

test('escapes catalog text and spreadsheet formulas and excludes unrelated private fields', () => {
  const state = snapshot();
  state.models[0].name = '=HYPERLINK("https://example.com")';
  state.models[0].endpoint = 'Host, "quoted"\nsecond line';
  state.models[0].provider = ' +SUM(1:1)';
  Object.assign(state, { url: 'https://example.com/?key=secret', prompt: 'private prompt' });
  Object.assign(state.models[0], { apiKey: 'secret key', workloadName: 'private name' });
  const csv = buildComparisonExportCsv(state);
  assert.ok(csv.includes('"\'=HYPERLINK(""https://example.com"")"'));
  assert.ok(csv.includes('"Host, ""quoted""\nsecond line"'));
  assert.ok(csv.includes("' +SUM(1:1)"));
  assert.equal(/secret|private prompt|private name/.test(csv), false);
});
