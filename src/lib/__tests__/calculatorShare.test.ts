import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalculatorExportCsv,
  buildCalculatorExportJson,
  buildCalculatorShareUrl,
  buildCrossToolUrl,
  buildExportFilename,
  parseCalculatorParams,
  sanitizeModelSlug,
  type CalculatorExportPayload,
  type ParamSchema,
} from '../calculatorShare.ts';

interface SampleInputs {
  tokens: number;
  ratio: number;
  optionalLimit: number | null;
  enabled: boolean;
  mode: 'fast' | 'accurate';
}

const SAMPLE_SCHEMA: ParamSchema<SampleInputs> = {
  tokens: { type: 'number', param: 'tok', min: 0, max: 100_000, integer: true },
  ratio: { type: 'number', param: 'ratio', min: 0, max: 100 },
  optionalLimit: { type: 'number', param: 'lim', min: 1, max: 10_000, nullable: true },
  enabled: { type: 'boolean', param: 'en' },
  mode: { type: 'enum', param: 'mode', allowed: ['fast', 'accurate'] },
};

const SAMPLE_DEFAULTS: SampleInputs = {
  tokens: 1000,
  ratio: 25.5,
  optionalLimit: 500,
  enabled: true,
  mode: 'fast',
};

test('sanitizeModelSlug accepts valid slugs and rejects unsafe values', () => {
  assert.equal(sanitizeModelSlug('openai/gpt-4o-mini'), 'openai/gpt-4o-mini');
  assert.equal(sanitizeModelSlug('  claude-3.5_sonnet  '), 'claude-3.5_sonnet');
  assert.equal(sanitizeModelSlug(''), null);
  assert.equal(sanitizeModelSlug(null), null);
  assert.equal(sanitizeModelSlug('bad slug with spaces'), null);
  assert.equal(sanitizeModelSlug('<script>alert(1)</script>'), null);
});

test('buildCrossToolUrl appends model query param only when slug is valid', () => {
  assert.equal(
    buildCrossToolUrl('/tools/rate-limit-calculator', 'gpt-4o-mini'),
    '/tools/rate-limit-calculator?model=gpt-4o-mini'
  );
  assert.equal(
    buildCrossToolUrl('/tools/rate-limit-calculator', null),
    '/tools/rate-limit-calculator'
  );
  assert.equal(
    buildCrossToolUrl('/tools/rate-limit-calculator', 'bad slug'),
    '/tools/rate-limit-calculator'
  );
});

test('buildCalculatorShareUrl and parseCalculatorParams round-trip accurately', () => {
  const inputs: SampleInputs = {
    tokens: 4096,
    ratio: 12.75,
    optionalLimit: null,
    enabled: false,
    mode: 'accurate',
  };

  const url = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/cache-batch-calculator',
    'claude-3-5-sonnet',
    inputs,
    SAMPLE_SCHEMA
  );

  assert.equal(
    url,
    'https://promptbill.online/tools/cache-batch-calculator?model=claude-3-5-sonnet&tok=4096&ratio=12.75&lim=none&en=0&mode=accurate'
  );

  const parsed = parseCalculatorParams(
    new URL(url).search,
    SAMPLE_SCHEMA,
    SAMPLE_DEFAULTS
  );

  assert.equal(parsed.modelSlug, 'claude-3-5-sonnet');
  assert.equal(parsed.hasInputParams, true);
  assert.deepEqual(parsed.inputs, inputs);
});

test('parseCalculatorParams clamps out-of-range numbers and ignores invalid values', () => {
  const parsed = parseCalculatorParams(
    '?model=gpt-4o&tok=9999999&ratio=-5&lim=notanumber&en=invalid&mode=unknown',
    SAMPLE_SCHEMA,
    SAMPLE_DEFAULTS
  );

  assert.equal(parsed.modelSlug, 'gpt-4o');
  assert.equal(parsed.hasInputParams, true);
  assert.equal(parsed.inputs.tokens, 100_000);
  assert.equal(parsed.inputs.ratio, 0);
  assert.equal(parsed.inputs.optionalLimit, 500);
  assert.equal(parsed.inputs.enabled, true);
  assert.equal(parsed.inputs.mode, 'fast');
});

test('parseCalculatorParams handles model-only links without overriding defaults', () => {
  const parsed = parseCalculatorParams('?model=gemini-2.5-flash', SAMPLE_SCHEMA, SAMPLE_DEFAULTS);
  assert.equal(parsed.modelSlug, 'gemini-2.5-flash');
  assert.equal(parsed.hasInputParams, false);
  assert.deepEqual(parsed.inputs, SAMPLE_DEFAULTS);
});

test('buildCalculatorExportJson and buildCalculatorExportCsv produce valid structured outputs', () => {
  const payload: CalculatorExportPayload = {
    toolId: 'cache-batch',
    toolTitle: 'Prompt Cache, Batch API & Context-Fit Calculator',
    exportedAt: '2026-12-22T06:50:00.000Z',
    shareUrl: 'https://promptbill.online/tools/cache-batch-calculator?model=gpt-4o',
    sourceNote: 'Uses PromptBill shared pricing engine, with "verified" rates.',
    model: {
      name: 'GPT-4o',
      slug: 'gpt-4o',
      provider: 'OpenAI',
      inputPer1M: 2.5,
      outputPer1M: 10,
      contextWindow: 128000,
    },
    assumptions: [{ label: 'Input tokens / call', value: 2000, unit: 'tokens' }],
    results: [{ label: 'Combined 30-day cost', value: 42.5, unit: 'USD / 30 days' }],
  };

  const json = JSON.parse(buildCalculatorExportJson(payload));
  assert.equal(json.schemaVersion, 1);
  assert.equal(json.model.slug, 'gpt-4o');
  assert.equal(json.results[0].value, 42.5);

  const csv = buildCalculatorExportCsv(payload);
  assert.ok(csv.startsWith('Section,Metric,Value,Unit,Note\n'));
  assert.ok(csv.includes('"Uses PromptBill shared pricing engine, with ""verified"" rates."'));
  assert.ok(csv.includes('Result,Combined 30-day cost,42.5,USD / 30 days,'));
});

test('buildExportFilename sanitizes slugs safely', () => {
  assert.equal(
    buildExportFilename('rate-limit', 'openai/gpt-4o-mini', 'json'),
    'promptbill-rate-limit-openai-gpt-4o-mini.json'
  );
  assert.equal(
    buildExportFilename('agent-rag', null, 'csv'),
    'promptbill-agent-rag-scenario.csv'
  );
});
