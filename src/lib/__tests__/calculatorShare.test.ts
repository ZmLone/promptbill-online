import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_RAG_PARAM_SCHEMA,
  BUDGET_MARGIN_PARAM_SCHEMA,
  CACHE_BATCH_PARAM_SCHEMA,
  CALCULATOR_ROUTES,
  LLM_SELECTOR_PARAM_SCHEMA,
  MAX_PARAM_VALUE_LENGTH,
  MAX_QUERY_LENGTH,
  RATE_LIMIT_PARAM_SCHEMA,
  ROUTING_SIMULATOR_PARAM_SCHEMA,
  SELF_HOSTING_PARAM_SCHEMA,
  TOKEN_COUNTER_PARAM_SCHEMA,
  buildCalculatorExportCsv,
  buildCalculatorExportJson,
  buildCalculatorShareUrl,
  buildCrossToolUrl,
  buildExportFilename,
  escapeCsvCell,
  parseCalculatorParams,
  sanitizeModelSlug,
  type CalculatorExportPayload,
  type LlmSelectorShareInputs,
  type ParamSchema,
  type RoutingSimulatorShareInputs,
  type TokenCounterShareInputs,
} from '../calculatorShare.ts';
import {
  DEFAULT_SELF_HOSTING_INPUTS,
  calculateSelfHostingComparison,
  type SelfHostingInputs,
} from '../selfHostingCalculator.ts';
import {
  DEFAULT_CACHE_BATCH_INPUTS,
  evaluateCacheBatchScenario,
  type CacheBatchInputs,
} from '../cacheBatchCalculator.ts';
import {
  DEFAULT_BUDGET_MARGIN_INPUTS,
  evaluateBudgetMargin,
  type BudgetMarginInputs,
} from '../budgetMarginCalculator.ts';
import {
  AGENT_RAG_PRESETS,
  evaluateAgentRagModel,
  type AgentRagInputs,
} from '../agentRagCalculator.ts';
import {
  RATE_LIMIT_PRESETS,
  evaluateRateLimitModel,
  type RateLimitInputs,
  type RateLimitModel,
} from '../rateLimitCalculator.ts';
import type { ToolModelData } from '../toolModelData.ts';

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

const SAMPLE_MODEL: ToolModelData = {
  id: 'm-1',
  slug: 'openai/gpt-4o-mini',
  name: 'GPT-4o Mini',
  provider: 'OpenAI',
  inputPer1M: 0.15,
  cachedInputPer1M: 0.075,
  cacheWritePer1M: 0.2,
  outputPer1M: 0.6,
  batchDiscount: 0.5,
  longContextMultiplierInput: null,
  longContextMultiplierOutput: null,
  longContextThresholdTokens: null,
  contextWindow: '128K',
  qualityScore: 80,
  score: 80,
};

const SAMPLE_RATE_LIMIT_MODEL: RateLimitModel = {
  ...SAMPLE_MODEL,
  tokPerSec: 95,
  speedTokensPerSec: 95,
  maxOutputTokens: '16K',
  rpmLimit: '5,000 RPM',
  tpmLimit: '2,000,000 TPM',
  tpdLimit: '50,000 RPD',
  speedProvenanceStatus: 'verified',
  lastVerified: '2026-12-01',
};

test('sanitizeModelSlug accepts valid canonical slugs and rejects traversal/XSS/oversized values', () => {
  assert.equal(sanitizeModelSlug('openai/gpt-4o-mini'), 'openai/gpt-4o-mini');
  assert.equal(sanitizeModelSlug('  claude-3.5_sonnet  '), 'claude-3.5_sonnet');
  assert.equal(sanitizeModelSlug('gpt-6-2-astra-pro'), 'gpt-6-2-astra-pro');

  assert.equal(sanitizeModelSlug(''), null);
  assert.equal(sanitizeModelSlug(null), null);
  assert.equal(sanitizeModelSlug('..'), null);
  assert.equal(sanitizeModelSlug('.'), null);
  assert.equal(sanitizeModelSlug('../../etc/passwd'), null);
  assert.equal(sanitizeModelSlug('/leading-slash'), null);
  assert.equal(sanitizeModelSlug('trailing-slash/'), null);
  assert.equal(sanitizeModelSlug('double//slash'), null);
  assert.equal(sanitizeModelSlug('bad slug with spaces'), null);
  assert.equal(sanitizeModelSlug('<script>alert(1)</script>'), null);
  assert.equal(sanitizeModelSlug('a'.repeat(121)), null);
});

test('buildCrossToolUrl and buildCalculatorShareUrl sanitize origin, pathname, and model slug', () => {
  assert.equal(
    buildCrossToolUrl('/tools/rate-limit-calculator', 'gpt-4o-mini'),
    '/tools/rate-limit-calculator?model=gpt-4o-mini',
  );
  assert.equal(
    buildCrossToolUrl('/tools/rate-limit-calculator', '../../etc/passwd'),
    '/tools/rate-limit-calculator',
  );
  assert.equal(buildCrossToolUrl('//evil.example/phish', 'gpt-4o-mini'), '/?model=gpt-4o-mini');

  const safeUrl = buildCalculatorShareUrl(
    'javascript:alert(1)',
    '//evil.example/phish',
    'gpt-4o-mini',
    SAMPLE_DEFAULTS,
    SAMPLE_SCHEMA,
  );
  assert.ok(safeUrl.startsWith('/?model=gpt-4o-mini'));
  assert.ok(!safeUrl.includes('javascript:'));
  assert.ok(!safeUrl.includes('evil.example'));
});

test('shared URLs never leak extra sensitive fields (API keys, prompts, Saved Workload names)', () => {
  const dirtyInputs = {
    ...SAMPLE_DEFAULTS,
    apiKey: 'sk-live-secret-12345',
    prompt: 'confidential user prompt',
    workloadName: 'Internal Payroll Bot',
  } as SampleInputs;

  const url = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/cache-batch-calculator',
    'openai/gpt-4o-mini',
    dirtyInputs,
    SAMPLE_SCHEMA,
  );

  assert.ok(!url.includes('sk-live-secret'));
  assert.ok(!url.includes('confidential'));
  assert.ok(!url.includes('Payroll'));
  assert.ok(!url.includes('apiKey'));
  assert.ok(!url.includes('prompt='));
  assert.ok(!url.includes('workloadName'));
});

test('parseCalculatorParams rejects malformed numbers, hex/binary literals, duplicate params, and excessive lengths', () => {
  // Duplicate params (HTTP Parameter Pollution) must be rejected cleanly
  const dup = parseCalculatorParams(
    '?model=gpt-4o&model=claude-3&tok=2000&tok=9000&mode=accurate&mode=fast&en=0&en=1',
    SAMPLE_SCHEMA,
    SAMPLE_DEFAULTS,
  );
  assert.equal(dup.modelSlug, null);
  assert.equal(dup.modelParamPresent, true);
  assert.equal(dup.modelParamInvalid, true);
  assert.equal(dup.hasInputParams, false);
  assert.deepEqual(dup.inputs, SAMPLE_DEFAULTS);
  assert.deepEqual(dup.ignoredInvalidParams.sort(), ['en', 'mode', 'model', 'tok']);

  // Hex, binary, octal, NaN, Infinity literals must be rejected
  const malformed = parseCalculatorParams(
    '?tok=0x10&ratio=0b101&lim=Infinity&en=yes&mode=turbo',
    SAMPLE_SCHEMA,
    SAMPLE_DEFAULTS,
  );
  assert.equal(malformed.hasInputParams, false);
  assert.deepEqual(malformed.inputs, SAMPLE_DEFAULTS);
  assert.equal(malformed.ignoredInvalidParams.length, 5);

  // Oversized individual parameter value rejected while valid sibling params still parse
  const longVal = parseCalculatorParams(
    `?tok=${'9'.repeat(MAX_PARAM_VALUE_LENGTH + 1)}&ratio=42.5`,
    SAMPLE_SCHEMA,
    SAMPLE_DEFAULTS,
  );
  assert.equal(longVal.inputs.tokens, SAMPLE_DEFAULTS.tokens);
  assert.equal(longVal.inputs.ratio, 42.5);
  assert.ok(longVal.ignoredInvalidParams.includes('tok'));

  // Excessive total query string length aborts parsing safely
  const hugeQuery = `?tok=2000&pad=${'x'.repeat(MAX_QUERY_LENGTH + 10)}`;
  const huge = parseCalculatorParams(hugeQuery, SAMPLE_SCHEMA, SAMPLE_DEFAULTS);
  assert.equal(huge.queryTooLong, true);
  assert.equal(huge.hasInputParams, false);
  assert.deepEqual(huge.inputs, SAMPLE_DEFAULTS);
});

test('parseCalculatorParams clamps out-of-range decimals and handles model-only links', () => {
  const clamped = parseCalculatorParams(
    '?model=gpt-4o&tok=9999999&ratio=-5',
    SAMPLE_SCHEMA,
    SAMPLE_DEFAULTS,
  );
  assert.equal(clamped.modelSlug, 'gpt-4o');
  assert.equal(clamped.inputs.tokens, 100_000);
  assert.equal(clamped.inputs.ratio, 0);

  const modelOnly = parseCalculatorParams('?model=gemini-2.5-flash', SAMPLE_SCHEMA, SAMPLE_DEFAULTS);
  assert.equal(modelOnly.modelSlug, 'gemini-2.5-flash');
  assert.equal(modelOnly.modelParamPresent, true);
  assert.equal(modelOnly.modelParamInvalid, false);
  assert.equal(modelOnly.hasInputParams, false);
  assert.deepEqual(modelOnly.inputs, SAMPLE_DEFAULTS);
});

test('escapeCsvCell neutralizes CSV formula injection while preserving legitimate numbers, escaping, and Unicode', () => {
  // Formula triggers on untrusted text
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell('-2+3'), "'-2+3");
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(escapeCsvCell('\r=1+1'), `"'` + '\r=1+1"');
  assert.equal(escapeCsvCell('  =HYPERLINK("http://evil")'), `"'  =HYPERLINK(""http://evil"")"`);

  // Legitimate numeric values (including negative deltas and -0) stay numeric and unprefixed
  assert.equal(escapeCsvCell(-42.75), '-42.75');
  assert.equal(escapeCsvCell(0), '0');
  assert.equal(escapeCsvCell(-0), '0');
  assert.equal(escapeCsvCell(1234.56), '1234.56');
  assert.equal(escapeCsvCell(Number.NaN), 'N/A');
  assert.equal(escapeCsvCell(Number.POSITIVE_INFINITY), 'N/A');

  // RFC-4180 escaping of commas, quotes, newlines, and Unicode preservation
  assert.equal(escapeCsvCell('hello, "world"\nline 2 — 日本語 🚀'), '"hello, ""world""\nline 2 — 日本語 🚀"');
  assert.equal(escapeCsvCell('café naïve résumé'), 'café naïve résumé');
  assert.equal(escapeCsvCell(true), 'true');
  assert.equal(escapeCsvCell(null), '');
});

test('buildCalculatorExportJson and buildCalculatorExportCsv handle signed deltas, nulls, non-finite numbers, and formula payloads', () => {
  const payload: CalculatorExportPayload = {
    toolId: 'cache-batch',
    toolTitle: 'Prompt Cache, Batch API & Context-Fit Calculator',
    exportedAt: '2026-12-22T06:50:00.000Z',
    shareUrl: 'https://promptbill.online/tools/cache-batch-calculator?model=gpt-4o',
    sourceNote: 'Uses PromptBill shared pricing engine, with "verified" rates.',
    model: {
      name: '=HYPERLINK("https://evil.example","GPT-4o")',
      slug: 'gpt-4o',
      provider: '+OpenAI — 東京',
      inputPer1M: 2.5,
      outputPer1M: 10,
      cachedInputPer1M: null,
      contextWindow: '128K',
    },
    assumptions: [{ label: 'Input tokens / call', value: 2000, unit: 'tokens' }],
    results: [
      { label: 'Combined 30-day delta', value: -14.25, unit: 'USD / 30 days', note: '-negative surcharge' },
      { label: 'Unsupported metric', value: null, unit: '%' },
      { label: 'Non-finite guard', value: Number.NaN, unit: 'USD' },
    ],
  };

  const json = JSON.parse(buildCalculatorExportJson(payload));
  assert.equal(json.schemaVersion, 1);
  assert.equal(json.model.cachedInputPer1M, null);
  assert.equal(json.results[0].value, -14.25);
  assert.equal(json.results[1].value, null);
  assert.equal(json.results[2].value, null);

  const csv = buildCalculatorExportCsv(payload);
  assert.ok(csv.startsWith('Section,Metric,Value,Unit,Note\n'));
  // Untrusted formula strings in model name, provider, and note are neutralized
  assert.ok(csv.includes(`Model,Name,"'=HYPERLINK(""https://evil.example"",""GPT-4o"")",,`));
  assert.ok(csv.includes(`Model,Provider,'+OpenAI — 東京,,`));
  assert.ok(csv.includes(`Result,Combined 30-day delta,-14.25,USD / 30 days,'-negative surcharge`));
  // Null and NaN render as N/A in CSV; string contextWindow omits redundant "tokens" unit
  assert.ok(csv.includes('Model,Cached Input Price,N/A,USD / 1M tokens,'));
  assert.ok(csv.includes('Model,Context Window,128K,,'));
  assert.ok(csv.includes('Result,Unsupported metric,N/A,%,'));
  assert.ok(csv.includes('Result,Non-finite guard,N/A,USD,'));
});

test('share-link round-trip preserves exact inputs and calculated results across all four calculators', () => {
  // 1. Cache & Batch (including fractional callsPerDay)
  const cbInputs: CacheBatchInputs = {
    inputTokensPerCall: 8192,
    outputTokensPerCall: 1024,
    callsPerDay: 12.5,
    cacheHitPercent: 65.5,
    cacheWriteSharePercent: 15,
    batchPercent: 40,
    retriesPercent: 5,
  };
  const cbUrl = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/cache-batch-calculator',
    SAMPLE_MODEL.slug,
    cbInputs,
    CACHE_BATCH_PARAM_SCHEMA,
  );
  const cbParsed = parseCalculatorParams(new URL(cbUrl).search, CACHE_BATCH_PARAM_SCHEMA, DEFAULT_CACHE_BATCH_INPUTS);
  assert.equal(cbParsed.modelSlug, SAMPLE_MODEL.slug);
  assert.deepEqual(cbParsed.inputs, cbInputs);
  assert.deepEqual(
    evaluateCacheBatchScenario(SAMPLE_MODEL, cbParsed.inputs),
    evaluateCacheBatchScenario(SAMPLE_MODEL, cbInputs),
  );

  // 2. Budget & Margin
  const bmInputs: BudgetMarginInputs = {
    monthlyBudgetUsd: 1500.5,
    subscriptionMonthlyUsd: 29.99,
    seatPriceMonthlyUsd: 49,
    activeUsers: 250,
    callsPerUserPerDay: 14.25,
    otherCogsPerUserUsd: 3.5,
    targetGrossMarginPercent: 78.5,
    inputTokensPerCall: 3200,
    outputTokensPerCall: 640,
    cacheHitPercent: 45,
    cacheWriteSharePercent: 12,
    batchPercent: 20,
    retriesPercent: 4,
  };
  const bmUrl = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/budget-margin-calculator',
    SAMPLE_MODEL.slug,
    bmInputs,
    BUDGET_MARGIN_PARAM_SCHEMA,
  );
  const bmParsed = parseCalculatorParams(new URL(bmUrl).search, BUDGET_MARGIN_PARAM_SCHEMA, DEFAULT_BUDGET_MARGIN_INPUTS);
  assert.equal(bmParsed.modelSlug, SAMPLE_MODEL.slug);
  assert.deepEqual(bmParsed.inputs, bmInputs);
  assert.deepEqual(
    evaluateBudgetMargin(SAMPLE_MODEL, bmParsed.inputs),
    evaluateBudgetMargin(SAMPLE_MODEL, bmInputs),
  );

  // 3. Agent & RAG (including underscore enum modes and historyWindowTurns = 0)
  const arInputs: AgentRagInputs = {
    workflowMode: 'agent',
    sessionsPerDay: 350.5,
    turnsPerSession: 8,
    systemPromptTokens: 2400,
    ragChunksPerTurn: 4,
    tokensPerChunk: 500,
    ragInjectionMode: 'first_turn_only',
    userPromptTokensPerTurn: 250,
    toolObservationTokensPerTurn: 900,
    outputTokensPerTurn: 400,
    reasoningTokensPerTurn: 600,
    historyRetentionMode: 'sliding_window',
    historyWindowTurns: 0,
    prefixCacheHitPercent: 75,
    cacheWriteSharePercent: 20,
    retriesPercent: 6,
    embeddingCostPer1MTokens: 0.13,
    embeddingTokensPerSession: 1800,
  };
  const arUrl = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/agent-rag-calculator',
    SAMPLE_MODEL.slug,
    arInputs,
    AGENT_RAG_PARAM_SCHEMA,
  );
  const arParsed = parseCalculatorParams(new URL(arUrl).search, AGENT_RAG_PARAM_SCHEMA, AGENT_RAG_PRESETS[0].inputs);
  assert.equal(arParsed.modelSlug, SAMPLE_MODEL.slug);
  assert.deepEqual(arParsed.inputs, arInputs);
  assert.deepEqual(
    evaluateAgentRagModel(SAMPLE_MODEL, arParsed.inputs),
    evaluateAgentRagModel(SAMPLE_MODEL, arInputs),
  );

  // 4. Rate Limits (including activeHoursPerDay, tpmCountsOutputTokens, cacheHitPercent, limitSourceMode, nullable limits/SLA)
  const rlInputs: RateLimitInputs = {
    requestsPerDay: 85_000.5,
    activeHoursPerDay: 10,
    peakBurstMultiplier: 4.5,
    retriesPercent: 8,
    inputTokensPerRequest: 3500,
    outputTokensPerRequest: 750,
    ttftSeconds: 0.85,
    fallbackTokPerSec: 75,
    tpmCountsOutputTokens: false,
    cacheHitPercent: 55,
    limitSourceMode: 'custom_only',
    customRpmLimit: 4000,
    customTpmLimit: 3_000_000,
    customRpdLimit: null,
    customTpdLimit: 500_000_000,
    targetLatencySeconds: null,
  };
  const rlUrl = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/rate-limit-calculator',
    SAMPLE_RATE_LIMIT_MODEL.slug,
    rlInputs,
    RATE_LIMIT_PARAM_SCHEMA,
  );
  const rlParsed = parseCalculatorParams(new URL(rlUrl).search, RATE_LIMIT_PARAM_SCHEMA, RATE_LIMIT_PRESETS[0].inputs);
  assert.equal(rlParsed.modelSlug, SAMPLE_RATE_LIMIT_MODEL.slug);
  assert.deepEqual(rlParsed.inputs, rlInputs);
  assert.deepEqual(
    evaluateRateLimitModel(SAMPLE_RATE_LIMIT_MODEL, rlParsed.inputs),
    evaluateRateLimitModel(SAMPLE_RATE_LIMIT_MODEL, rlInputs),
  );
});

test('buildExportFilename sanitizes slugs safely', () => {
  assert.equal(
    buildExportFilename('rate-limit', 'openai/gpt-4o-mini', 'json'),
    'promptbill-rate-limit-openai-gpt-4o-mini.json',
  );
  assert.equal(
    buildExportFilename('agent-rag', '../../etc/passwd', 'csv'),
    'promptbill-agent-rag-scenario.csv',
  );
  assert.equal(
    buildExportFilename('agent-rag', null, 'csv'),
    'promptbill-agent-rag-scenario.csv',
  );
  assert.equal(
    buildExportFilename('routing-simulator', 'gpt-4o', 'json'),
    'promptbill-routing-simulator-gpt-4o.json',
  );
});

test('ROUTING_SIMULATOR_PARAM_SCHEMA round-trips valid slugs/inputs and rejects invalid or duplicate secondary slugs', () => {
  assert.ok(CALCULATOR_ROUTES.some((r) => r.id === 'routing-simulator' && r.path === '/tools/routing-simulator'));
  assert.equal(
    buildCrossToolUrl('/tools/routing-simulator', 'claude-sonnet-4'),
    '/tools/routing-simulator?model=claude-sonnet-4',
  );

  const defaults: RoutingSimulatorShareInputs = {
    secondarySlug: 'gpt-4o-mini',
    simpleSharePct: 65,
    callsPerDay: 5000,
    batchEnabled: false,
  };
  const custom: RoutingSimulatorShareInputs = {
    secondarySlug: 'openai/gpt-4o-mini',
    simpleSharePct: 80,
    callsPerDay: 25000,
    batchEnabled: true,
  };

  const url = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/routing-simulator',
    'claude-sonnet-4',
    custom,
    ROUTING_SIMULATOR_PARAM_SCHEMA,
  );
  const parsed = parseCalculatorParams(new URL(url).search, ROUTING_SIMULATOR_PARAM_SCHEMA, defaults);
  assert.equal(parsed.modelSlug, 'claude-sonnet-4');
  assert.deepEqual(parsed.inputs, custom);
  assert.deepEqual(parsed.ignoredInvalidParams, []);

  // Reject path traversal and duplicate secondary slug parameters
  const traversal = parseCalculatorParams(
    '?model=claude-sonnet-4&secondary=../../etc/passwd&share=50',
    ROUTING_SIMULATOR_PARAM_SCHEMA,
    defaults,
  );
  assert.equal(traversal.inputs.secondarySlug, defaults.secondarySlug);
  assert.equal(traversal.inputs.simpleSharePct, 50);
  assert.ok(traversal.ignoredInvalidParams.includes('secondary'));

  const duplicate = parseCalculatorParams(
    '?secondary=gpt-4o-mini&secondary=gemini-2.5-flash&calls=1000',
    ROUTING_SIMULATOR_PARAM_SCHEMA,
    defaults,
  );
  assert.equal(duplicate.inputs.secondarySlug, defaults.secondarySlug);
  assert.equal(duplicate.inputs.callsPerDay, 1000);
  assert.ok(duplicate.ignoredInvalidParams.includes('secondary'));
});

test('TOKEN_COUNTER_PARAM_SCHEMA round-trips settings, pins model, and never includes prompt text', () => {
  assert.ok(CALCULATOR_ROUTES.some((r) => r.id === 'token-counter' && r.path === '/tools/token-counter'));
  assert.equal(
    buildExportFilename('token-counter', 'gpt-4o', 'csv'),
    'promptbill-token-counter-gpt-4o.csv',
  );

  const defaults: TokenCounterShareInputs = {
    encoding: 'estimate',
    providerStyle: 'standard',
    callsVolume: 100_000,
    hideFree: true,
  };
  const custom: TokenCounterShareInputs = {
    encoding: 'o200k_base',
    providerStyle: 'anthropic',
    callsVolume: 250_000,
    hideFree: false,
  };

  const url = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/token-counter',
    'claude-sonnet-4',
    custom,
    TOKEN_COUNTER_PARAM_SCHEMA,
  );
  assert.ok(!url.includes('text='), 'Share URL must never serialize raw prompt text');
  assert.ok(!url.includes('prompt='), 'Share URL must never serialize raw prompt text');

  const parsed = parseCalculatorParams(new URL(url).search, TOKEN_COUNTER_PARAM_SCHEMA, defaults);
  assert.equal(parsed.modelSlug, 'claude-sonnet-4');
  assert.deepEqual(parsed.inputs, custom);
  assert.deepEqual(parsed.ignoredInvalidParams, []);

  // Invalid encoding and duplicate calls are rejected cleanly
  const bad = parseCalculatorParams(
    '?enc=unknown&calls=100&calls=200&hideFree=false',
    TOKEN_COUNTER_PARAM_SCHEMA,
    defaults,
  );
  assert.equal(bad.inputs.encoding, defaults.encoding);
  assert.equal(bad.inputs.callsVolume, defaults.callsVolume);
  assert.equal(bad.inputs.hideFree, false);
  assert.ok(bad.ignoredInvalidParams.includes('enc'));
  assert.ok(bad.ignoredInvalidParams.includes('calls'));
});

test('LLM_SELECTOR_PARAM_SCHEMA round-trips filter settings and rejects invalid/duplicate params', () => {
  assert.ok(CALCULATOR_ROUTES.some((r) => r.id === 'llm-selector' && r.path === '/tools/llm-selector'));
  assert.equal(
    buildExportFilename('llm-selector', 'gpt-4o', 'json'),
    'promptbill-llm-selector-gpt-4o.json',
  );

  const defaults: LlmSelectorShareInputs = {
    goal: 'all',
    maxOutputPrice: 40,
    minScore: 68,
    openWeightOnly: false,
    sortMode: 'best',
    monthlyCallsPreset: 50_000,
    mix: 'standard',
  };
  const custom: LlmSelectorShareInputs = {
    goal: 'coding',
    maxOutputPrice: 12.5,
    minScore: 80,
    openWeightOnly: true,
    sortMode: 'value',
    monthlyCallsPreset: 250_000,
    mix: 'long',
  };

  const url = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/llm-selector',
    null,
    custom,
    LLM_SELECTOR_PARAM_SCHEMA,
  );
  const parsed = parseCalculatorParams(new URL(url).search, LLM_SELECTOR_PARAM_SCHEMA, defaults);
  assert.equal(parsed.modelSlug, null);
  assert.deepEqual(parsed.inputs, custom);
  assert.deepEqual(parsed.ignoredInvalidParams, []);

  const bad = parseCalculatorParams(
    '?task=invalid&maxPrice=999&minScore=abc&sort=value&sort=price&mix=short',
    LLM_SELECTOR_PARAM_SCHEMA,
    defaults,
  );
  assert.equal(bad.inputs.goal, defaults.goal);
  assert.equal(bad.inputs.maxOutputPrice, 40);
  assert.equal(bad.inputs.minScore, defaults.minScore);
  assert.equal(bad.inputs.sortMode, defaults.sortMode);
  assert.equal(bad.inputs.mix, 'short');
  assert.ok(bad.ignoredInvalidParams.includes('task'));
  assert.ok(bad.ignoredInvalidParams.includes('minScore'));
  assert.ok(bad.ignoredInvalidParams.includes('sort'));
});

test('SELF_HOSTING_PARAM_SCHEMA round-trips all 13 inputs with exact calculation parity and rejects invalid/duplicate params', () => {
  assert.ok(
    CALCULATOR_ROUTES.some((r) => r.id === 'self-hosting' && r.path === '/tools/self-hosting-calculator'),
  );
  assert.equal(
    buildExportFilename('self-hosting', 'qwen3-6-35b-a3b', 'csv'),
    'promptbill-self-hosting-qwen3-6-35b-a3b.csv',
  );

  const custom: SelfHostingInputs = {
    requestsPerDay: 24_500,
    inputTokensPerRequest: 2_250,
    outputTokensPerRequest: 750,
    cacheHitPercent: 35,
    batchPercent: 40,
    retriesPercent: 8,
    gpusPerReplica: 4,
    gpuHourlyRateUsd: 3.25,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 10,
    monthlyOpsOverheadUsd: 850,
    replicaTokPerSec: 640,
    peakToAverageMultiplier: 2.8,
  };

  const url = buildCalculatorShareUrl(
    'https://promptbill.online',
    '/tools/self-hosting-calculator',
    'qwen3-6-35b-a3b',
    custom,
    SELF_HOSTING_PARAM_SCHEMA,
  );
  const parsed = parseCalculatorParams(
    new URL(url).search,
    SELF_HOSTING_PARAM_SCHEMA,
    DEFAULT_SELF_HOSTING_INPUTS,
  );
  assert.equal(parsed.modelSlug, 'qwen3-6-35b-a3b');
  assert.deepEqual(parsed.inputs, custom);
  assert.deepEqual(parsed.ignoredInvalidParams, []);

  // Verify round-tripped inputs produce bit-identical calculation results
  const sampleModel = {
    id: 'qwen3-6-35b-a3b',
    slug: 'qwen3-6-35b-a3b',
    name: 'Qwen 3.6 35B',
    provider: 'Alibaba',
    inputPer1M: 0.4,
    cachedInputPer1M: 0.2,
    cacheWritePer1M: null,
    outputPer1M: 1.2,
    batchDiscount: 0.5,
    longContextMultiplierInput: null,
    longContextMultiplierOutput: null,
    longContextThresholdTokens: null,
    contextWindow: '128k',
    qualityScore: 72,
    score: 72,
    license: 'Open' as const,
    licenseLabel: 'Apache-2.0',
    tokPerSec: 150,
    lastVerified: '2026-03-01',
  };
  const before = calculateSelfHostingComparison(sampleModel, custom);
  const after = calculateSelfHostingComparison(sampleModel, parsed.inputs);
  assert.deepEqual(after, before);

  // Reject malformed/duplicate params and clamp extreme numeric params
  const bad = parseCalculatorParams(
    '?model=../evil&rpd=-10&gpus=0&gpuHours=99&trafficHours=abc&batch=150&retries=5&retries=10&tps=500',
    SELF_HOSTING_PARAM_SCHEMA,
    DEFAULT_SELF_HOSTING_INPUTS,
  );
  assert.equal(bad.modelParamInvalid, true);
  assert.equal(bad.modelSlug, null);
  assert.equal(bad.inputs.requestsPerDay, 0);
  assert.equal(bad.inputs.gpusPerReplica, 1);
  assert.equal(bad.inputs.gpuBilledHoursPerDay, 24);
  assert.equal(bad.inputs.trafficActiveHoursPerDay, DEFAULT_SELF_HOSTING_INPUTS.trafficActiveHoursPerDay);
  assert.equal(bad.inputs.batchPercent, 100);
  assert.equal(bad.inputs.retriesPercent, DEFAULT_SELF_HOSTING_INPUTS.retriesPercent);
  assert.equal(bad.inputs.replicaTokPerSec, 500);
  assert.ok(bad.ignoredInvalidParams.includes('trafficHours'));
  assert.ok(bad.ignoredInvalidParams.includes('retries'));
});


