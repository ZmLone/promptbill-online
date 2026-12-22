import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalModelArchitecture,
  validateCanonicalIdentityGraph,
  type CanonicalIdentityInput,
} from '../canonicalIdentity.ts';

test('P02-01 separates developer, family, version snapshot, and serving endpoints without merging distinct versions', () => {
  const baseGpt4o = buildCanonicalModelArchitecture({
    id: 'gpt-4o',
    slug: 'gpt-4o',
    name: 'GPT-4o',
    provider: 'OpenAI',
    family: 'GPT-4o',
    inputPer1M: 2.5,
    outputPer1M: 10,
    cachedInputPer1M: 1.25,
    batchDiscount: 0.5,
    hostingEndpoints: [
      { host: 'OpenAI API', modelId: 'gpt-4o', providerType: 'Official API', inputPer1M: 2.5, outputPer1M: 10 },
      { host: 'OpenRouter', modelId: 'openai/gpt-4o', providerType: 'Router', inputPer1M: 2.5, outputPer1M: 10 },
    ],
  });

  const snapMay = buildCanonicalModelArchitecture({
    id: 'gpt-4o-2024-05-13',
    slug: 'gpt-4o-2024-05-13',
    name: 'GPT-4o (2024-05-13)',
    provider: 'OpenAI',
    family: 'GPT-4o',
    inputPer1M: 5,
    outputPer1M: 15,
    hostingEndpoints: [
      { host: 'OpenAI API', modelId: 'gpt-4o-2024-05-13', providerType: 'Official API', inputPer1M: 5, outputPer1M: 15 },
    ],
  });

  const snapNov = buildCanonicalModelArchitecture({
    id: 'gpt-4o-2024-11-20',
    slug: 'gpt-4o-2024-11-20',
    name: 'GPT-4o (2024-11-20)',
    provider: 'OpenAI',
    family: 'GPT-4o',
    inputPer1M: 2.5,
    outputPer1M: 10,
    hostingEndpoints: [
      { host: 'OpenAI API', modelId: 'gpt-4o-2024-11-20', providerType: 'Official API', inputPer1M: 2.5, outputPer1M: 10 },
    ],
  });

  // Same conceptual model key
  assert.equal(baseGpt4o.canonicalModelKey, snapMay.canonicalModelKey);
  assert.equal(baseGpt4o.canonicalModelKey, snapNov.canonicalModelKey);

  // Distinct version keys — never collapsed together
  assert.notEqual(baseGpt4o.canonicalVersionKey, snapMay.canonicalVersionKey);
  assert.notEqual(snapMay.canonicalVersionKey, snapNov.canonicalVersionKey);
  assert.equal(baseGpt4o.entityKind, 'canonical_model');
  assert.equal(snapMay.entityKind, 'version_snapshot');
  assert.equal(snapMay.version.snapshotDate, '2024-05-13');
  assert.equal(snapNov.version.snapshotDate, '2024-11-20');

  // Multiple serving endpoints on one canonical model
  assert.equal(baseGpt4o.endpoints.length, 2);
  assert.equal(baseGpt4o.relationships.officialEndpointCount, 1);
  assert.equal(baseGpt4o.relationships.routerEndpointCount, 1);
  assert.notEqual(baseGpt4o.endpoints[0].endpointKey, baseGpt4o.endpoints[1].endpointKey);
  assert.equal(baseGpt4o.pricingTier.hasPromptCaching, true);
  assert.equal(baseGpt4o.pricingTier.hasBatchPricing, true);
});

test('P02-01 distinguishes gateway listings, router meta-offers, and free offers from creator labs', () => {
  const freeRouter = buildCanonicalModelArchitecture({
    id: 'free',
    slug: 'free',
    name: 'Free Models Router',
    provider: 'Independent / Stealth',
    tier: 'Router',
    inputPer1M: 0,
    outputPer1M: 0,
    hostingEndpoints: [
      { host: 'OpenRouter', modelId: 'openrouter/free', providerType: 'Router', inputPer1M: 0, outputPer1M: 0 },
    ],
  });
  assert.equal(freeRouter.entityKind, 'router_meta');
  assert.equal(freeRouter.developer.slug, 'router-meta');
  assert.equal(freeRouter.relationships.freeOfferEndpointCount, 1);

  const gatewayListing = buildCanonicalModelArchitecture({
    id: 'kilo-stepfun-step-5',
    slug: 'kilo-stepfun-step-5',
    name: 'StepFun: Step 5',
    provider: 'StepFun',
    inputPer1M: 0.5,
    outputPer1M: 2,
    hostingEndpoints: [
      { host: 'Kilo Gateway', modelId: 'stepfun/step-5', providerType: 'Router', inputPer1M: 0.5, outputPer1M: 2 },
    ],
  });
  assert.equal(gatewayListing.entityKind, 'gateway_listing');
  assert.equal(gatewayListing.developer.slug, 'stepfun');
  assert.equal(gatewayListing.relationships.isGatewayPrefixedSlug, true);
  assert.equal(gatewayListing.relationships.gatewayHost, 'Kilo Gateway');

  const freeOffer = buildCanonicalModelArchitecture({
    id: 'opencode-seaglass-alpha-free',
    slug: 'opencode-seaglass-alpha-free',
    name: 'Seaglass Alpha Free',
    provider: 'Stealth',
    inputPer1M: 0,
    outputPer1M: 0,
  });
  assert.equal(freeOffer.entityKind, 'free_offer');
  assert.equal(freeOffer.pricingTier.isFreeOffer, true);
});

test('P02-01 validateCanonicalIdentityGraph catches duplicate slugs, endpoint collisions, successor cycles, and mislabeled routers', () => {
  const fixtures: CanonicalIdentityInput[] = [
    {
      id: 'dup-id',
      slug: 'model-a',
      name: 'Model A',
      provider: 'OpenAI',
      successorSlug: 'model-b',
      hostingEndpoints: [
        { host: 'OpenRouter', modelId: 'openai/model-a', providerType: 'Official API', inputPer1M: 1, outputPer1M: 2 },
        { host: 'OpenRouter', modelId: 'openai/model-a', providerType: 'Official API', inputPer1M: 1, outputPer1M: 2 },
      ],
    },
    {
      id: 'dup-id',
      slug: 'model-b',
      name: 'Model B',
      provider: 'OpenAI',
      successorSlug: 'model-a',
    },
    {
      id: 'unique-c',
      slug: 'model-c',
      name: 'Model C',
      provider: 'OpenAI',
      successorSlug: 'nonexistent-target',
    },
  ];

  const report = validateCanonicalIdentityGraph(fixtures);
  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('duplicate_id'), 'expected duplicate_id error');
  assert.ok(codes.has('duplicate_endpoint_key'), 'expected duplicate_endpoint_key error');
  assert.ok(codes.has('successor_cycle'), 'expected successor_cycle error');
  assert.ok(codes.has('broken_successor_slug'), 'expected broken_successor_slug warning');
  assert.ok(codes.has('router_mislabeled_official'), 'expected router_mislabeled_official warning');
  assert.ok(report.errorCount >= 3);
});

test('P02-01 keeps Command R and Command R+ distinct and does not misclassify $0/$0 non-text media models as free_offer', () => {
  const commandR = buildCanonicalModelArchitecture({
    id: 'command-r-08-2024',
    slug: 'command-r-08-2024',
    name: 'Command R (08-2024)',
    provider: 'Cohere',
  });
  const commandRPlus = buildCanonicalModelArchitecture({
    id: 'command-r-plus-08-2024',
    slug: 'command-r-plus-08-2024',
    name: 'Command R+ (08-2024)',
    provider: 'Cohere',
  });
  assert.notEqual(commandR.canonicalModelKey, commandRPlus.canonicalModelKey);
  assert.notEqual(commandR.canonicalVersionKey, commandRPlus.canonicalVersionKey);

  const audioPlaceholder = buildCanonicalModelArchitecture({
    id: 'music-gen-preview',
    slug: 'music-gen-preview',
    name: 'Music Gen Preview',
    provider: 'Google',
    modality: 'audio',
    pricingUnit: 'per_1m_tokens',
    inputPer1M: 0,
    outputPer1M: 0,
  });
  assert.equal(audioPlaceholder.pricingTier.isFreeOffer, false);
  assert.equal(audioPlaceholder.entityKind, 'version_snapshot');
});

test('P02-01 full catalog sweep across src/data/models.json enforces zero identity defects after Batch 3 remediation', () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'models.json'), 'utf8')
  ) as CanonicalIdentityInput[];
  assert.ok(raw.length >= 323, `expected >=323 catalog models, got ${raw.length}`);

  const report = validateCanonicalIdentityGraph(raw);
  assert.equal(report.totalModels, raw.length);
  assert.equal(report.errorCount, 0, `unexpected identity errors: ${JSON.stringify(report.issues)}`);
  assert.equal(report.warningCount, 0, `unexpected identity warnings: ${JSON.stringify(report.issues)}`);
  assert.equal(report.issues.filter((i) => i.code === 'duplicate_slug').length, 0);
  assert.equal(report.issues.filter((i) => i.code === 'duplicate_id').length, 0);
  assert.equal(report.issues.filter((i) => i.code === 'duplicate_endpoint_key').length, 0);
  assert.equal(report.issues.filter((i) => i.code === 'broken_successor_slug').length, 0);
  assert.equal(report.issues.filter((i) => i.code === 'router_mislabeled_official').length, 0);
  assert.equal(report.issues.filter((i) => i.code === 'successor_cycle').length, 0);
  assert.equal(report.issues.filter((i) => i.code === 'unlinked_version_collision').length, 0);

  const bySlug = new Map(raw.map((m) => [m.slug, m]));
  assert.ok(bySlug.has('gpt-audio-1-5'), 'gpt-audio successor target must exist');
  assert.ok(bySlug.has('gpt-image-2-6-sunburst'), 'gpt-5-image successor target must exist');
  assert.equal(bySlug.get('mistral-medium-3-5')?.successorSlug, 'mistral-large-4-0');
  assert.equal(bySlug.get('qwen3-14b')?.successorSlug, 'qwen3-30b-a3b-instruct-2507');
  assert.ok(report.uniqueCanonicalModels > 100);
  assert.ok(report.uniqueCanonicalVersions >= report.uniqueCanonicalModels);
});
