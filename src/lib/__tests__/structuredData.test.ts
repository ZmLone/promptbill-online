import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import { buildModelSoftwareSchema, buildTechArticleSchema } from '../structured-data.ts';
import { buildHomeSchema, buildModelSchema } from '../seoSchemas.ts';
import { voteInteractionStatistic } from '../votesServer.ts';

test('buildModelSoftwareSchema emits WebAPI without additionalProperty or fabricated ratings', () => {
  const schema = buildModelSoftwareSchema({
    slug: 'gpt-6-2-astra-pro',
    name: 'GPT-6.2 Astra Pro',
    provider: 'OpenAI',
    description: 'High-compute reasoning LLM API.',
    inputPricePer1M: 8,
    outputPricePer1M: 40,
    blendedPricePer1M: 16,
    contextWindow: '1.05M',
    license: 'Proprietary',
    dateModified: '2026-12-04T08:37:04.692Z',
  });

  assert.equal(schema['@type'], 'WebAPI');
  assert.equal(schema['@id'], 'https://promptbill.online/models/gpt-6-2-astra-pro#model');
  assert.equal(schema.category, 'AI Language Model API');
  assert.equal(schema.serviceType, 'Large Language Model API');
  assert.deepEqual(schema.provider, { '@type': 'Organization', name: 'OpenAI' });
  assert.equal('additionalProperty' in schema, false);
  assert.equal('applicationCategory' in schema, false);
  assert.equal('operatingSystem' in schema, false);
  assert.equal('author' in schema, false);
  assert.equal('dateModified' in schema, false);
  assert.equal('aggregateRating' in schema, false);
  assert.equal('review' in schema, false);
  assert.equal('interactionStatistic' in schema, false);
  assert.equal(schema.offers?.price, 16);
  assert.equal(schema.offers?.priceCurrency, 'USD');
  assert.equal(schema.offers?.priceSpecification.unitText, '1,000,000 tokens (3:1 blended)');
  assert.equal(schema.offers?.description, '$8.00 input / $40.00 output per 1M tokens');
});

test('buildModelSoftwareSchema omits offers when pricing is unavailable (never fabricates $0)', () => {
  const schema = buildModelSoftwareSchema({
    slug: 'unpriced-model',
    name: 'Unpriced Model',
    provider: 'Example Lab',
    description: 'Model without published pricing.',
    inputPricePer1M: null,
    outputPricePer1M: null,
    blendedPricePer1M: null,
  });

  assert.equal(schema['@type'], 'WebAPI');
  assert.equal('offers' in schema, false);
});

test('buildTechArticleSchema references model entities as WebAPI', () => {
  const schema = buildTechArticleSchema({
    path: '/models/gpt-6-2-astra-pro',
    headline: 'GPT-6.2 Astra Pro Pricing',
    description: 'Pricing analysis.',
    datePublished: '2026-12-01',
    aboutModels: [{ name: 'GPT-6.2 Astra Pro', slug: 'gpt-6-2-astra-pro' }],
  });

  assert.equal(schema['@type'], 'TechArticle');
  assert.equal(schema.about?.[0]['@type'], 'WebAPI');
  assert.equal(schema.about?.[0]['@id'], 'https://promptbill.online/models/gpt-6-2-astra-pro#model');
});

test('buildModelSchema emits WebAPI with accurate 3:1 blended offer and omits missing price', () => {
  const priced = buildModelSchema({
    name: 'Test Model',
    slug: 'test-model',
    provider: 'Test Lab',
    inputPer1M: 1,
    outputPer1M: 5,
    cachedInputPer1M: 0.25,
    contextWindow: '128K',
    score: 80,
    tokPerSec: 100,
  });

  const modelNode = priced['@graph'][1] as Record<string, unknown>;
  assert.equal(modelNode['@type'], 'WebAPI');
  assert.equal(modelNode['@id'], 'https://promptbill.online/models/test-model#model');
  assert.equal('author' in modelNode, false);
  assert.equal('applicationCategory' in modelNode, false);
  assert.equal('aggregateRating' in modelNode, false);
  const offers = modelNode.offers as { price: number; priceCurrency: string; priceSpecification: { unitText: string } };
  assert.equal(offers.price, 2);
  assert.equal(offers.priceCurrency, 'USD');
  assert.equal(offers.priceSpecification.unitText, '1,000,000 blended tokens (3:1 input/output)');

  const unpriced = buildModelSchema({
    name: 'Unpriced',
    slug: 'unpriced',
    provider: 'Test Lab',
    inputPer1M: null,
    outputPer1M: null,
    cachedInputPer1M: null,
    contextWindow: null,
    score: null,
    tokPerSec: null,
  });
  const unpricedNode = unpriced['@graph'][1] as Record<string, unknown>;
  assert.equal('offers' in unpricedNode, false);
});

test('voteInteractionStatistic omits zero/invalid counts and uses LikeAction instead of UpvoteAction', () => {
  assert.equal(voteInteractionStatistic(0, 'https://promptbill.online/playground'), null);
  assert.equal(voteInteractionStatistic(-3, 'https://promptbill.online/playground'), null);
  assert.equal(voteInteractionStatistic(Number.NaN, 'https://promptbill.online/playground'), null);

  const positive = voteInteractionStatistic(7, 'https://promptbill.online/playground');
  assert.deepEqual(positive, {
    '@type': 'InteractionCounter',
    interactionType: 'https://schema.org/LikeAction',
    userInteractionCount: 7,
    url: 'https://promptbill.online/playground',
  });
});

test('audit-structured-data flags invalid schemas and passes valid WebAPI + Dataset HTML', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'pb-sd-test-'));
  try {
    // 1. Invalid fixture
    const badHtml = `<!doctype html><html><head>
      <link rel="canonical" href="https://promptbill.online/models/demo" />
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'SoftwareApplication',
            '@id': 'https://promptbill.online/models/demo#model',
            name: 'Demo',
            additionalProperty: [{ '@type': 'PropertyValue', name: 'X', value: '1' }],
            interactionStatistic: {
              '@type': 'InteractionCounter',
              interactionType: { '@type': 'UpvoteAction' },
              userInteractionCount: 0,
            },
          },
          {
            '@type': 'WebApplication',
            '@id': 'https://promptbill.online/models/demo#app',
            name: 'BadApp',
            provider: { '@id': 'https://promptbill.online/#organization' },
            speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1'] },
          },
        ],
      })}</script>
    </head><body></body></html>`;
    const badSub = mkdtempSync(join(tmp, 'bad-'));
    const badModels = join(badSub, 'models');
    mkdirSync(badModels, { recursive: true });
    writeFileSync(join(badModels, 'demo.html'), badHtml);

    let badOutput = '';
    let badFailed = false;
    try {
      execFileSync(process.execPath, ['scripts/audit-structured-data.mjs', badSub, '--json'], {
        encoding: 'utf8',
      });
    } catch (err) {
      badFailed = true;
      badOutput = (err as { stdout?: string }).stdout ?? '';
    }
    assert.equal(badFailed, true);
    const badSummary = JSON.parse(badOutput) as { errorsByCode: Record<string, number> };
    assert.equal(badSummary.errorsByCode.SOFTWARE_APP_FOR_MODEL, 1);
    assert.equal(badSummary.errorsByCode.INVALID_TYPE, 1);
    assert.equal(badSummary.errorsByCode.INVALID_PROPERTY_DOMAIN, 3);

    // 2. Valid fixture
    const goodSub = mkdtempSync(join(tmp, 'good-'));
    const goodModels = join(goodSub, 'models');
    mkdirSync(goodModels, { recursive: true });
    const goodHtml = `<!doctype html><html><head>
      <link rel="canonical" href="https://promptbill.online/models/demo" />
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebAPI',
            '@id': 'https://promptbill.online/models/demo#model',
            name: 'Demo',
            url: 'https://promptbill.online/models/demo',
            category: 'AI Language Model API',
            serviceType: 'Large Language Model API',
            provider: { '@type': 'Organization', name: 'Demo Lab' },
          },
          {
            '@type': 'Dataset',
            '@id': 'https://promptbill.online/models/demo#specs',
            name: 'Demo Specs',
            url: 'https://promptbill.online/models/demo',
            about: { '@id': 'https://promptbill.online/models/demo#model' },
            variableMeasured: [{ '@type': 'PropertyValue', name: 'Context Window', value: '128K' }],
          },
        ],
      })}</script>
    </head><body></body></html>`;
    writeFileSync(join(goodModels, 'demo.html'), goodHtml);

    const goodOutput = execFileSync(
      process.execPath,
      ['scripts/audit-structured-data.mjs', goodSub, '--json'],
      { encoding: 'utf8' },
    );
    const goodSummary = JSON.parse(goodOutput) as { totalErrors: number };
    assert.equal(goodSummary.totalErrors, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('buildHomeSchema emits WebSite and Organization without obsolete SearchAction or search_term_string', () => {
  const schema = buildHomeSchema();
  const serialized = JSON.stringify(schema);
  assert.equal(serialized.includes('SearchAction'), false);
  assert.equal(serialized.includes('search_term_string'), false);
  assert.equal(serialized.includes('potentialAction'), false);

  const graph = schema['@graph'] as Array<Record<string, unknown>>;
  const types = graph.map((node) => node['@type']);
  assert.deepEqual(types, ['WebSite', 'Organization']);
  assert.equal(graph[0]['@id'], 'https://promptbill.online/#website');
  assert.equal(graph[1]['@id'], 'https://promptbill.online/#organization');
});

