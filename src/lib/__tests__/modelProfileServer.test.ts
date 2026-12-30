import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  getModelIntelligenceProfile,
  getCompatibleBenchmarkPeers,
  getModalityAwareAlternatives,
  getModelLineage,
} from '../modelProfileServer.ts';
import type { CatalogModel } from '../catalog.ts';

const rawModels = JSON.parse(
  fs.readFileSync('src/data/models.json', 'utf8'),
) as CatalogModel[];

test('getModelIntelligenceProfile sweeps all 329 models without throwing', () => {
  assert.equal(rawModels.length, 329);
  for (const m of rawModels) {
    const p = getModelIntelligenceProfile(m.slug);
    assert.ok(p, `missing profile for ${m.slug}`);
    assert.equal(p.slug, m.slug);
    assert.match(p.observed, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('concrete Stage 9F intelligence projections across modalities', () => {
  const helium = getModelIntelligenceProfile('gemini-helium');
  assert.ok(helium);
  assert.equal(helium.evaluations?.length, 10);
  assert.equal(helium.direct?.outputLimitMode, 'shared_with_context');
  assert.equal(helium.direct?.regionalOffers?.length, 2);

  const opus56 = getModelIntelligenceProfile('claude-opus-5-6');
  assert.ok(opus56?.earliestShutdown);
  assert.equal(opus56.earliestShutdown.date, '2027-12-21');
  assert.equal(opus56.direct?.deprecatedParameters?.[0].effectiveDate, '2026-12-21');
  assert.ok(opus56.direct?.quote);

  const grok47 = getModelIntelligenceProfile('grok-4-7');
  assert.equal(grok47?.direct?.outputLimitMode, 'shared_with_context');
  assert.equal(rawModels.find((m) => m.slug === 'grok-4-7')?.longContextThresholdInclusive, true);

  const deepseek = getModelIntelligenceProfile('deepseek-v4-1-flash');
  assert.equal(deepseek?.direct?.timeWindows?.length, 2);
  assert.ok((deepseek?.routes?.filter((r) => r.review.length > 0).length ?? 0) >= 19);

  const g38 = getModelIntelligenceProfile('gemini-3-8-flash');
  assert.equal(g38?.direct?.quote?.scheduledQuotes?.[0].effectiveFrom, '2027-01-01');

  const d13 = getModelIntelligenceProfile('liquid-d1-3-ultra');
  assert.equal(d13?.direct?.outputLimitMode, 'not_applicable');
  assert.equal(d13?.direct?.outputLimit, null);

  for (const slug of ['flux-3-1-image', 'runway-gen-4-5', 'deepgram-nova-3', 'text-embedding-3-large']) {
    const p = getModelIntelligenceProfile(slug);
    assert.ok((p?.unitOffers.length ?? 0) > 0, `expected unitOffers on ${slug}`);
  }
});

test('getCompatibleBenchmarkPeers matches identical benchmark name and unit only', () => {
  const groups = getCompatibleBenchmarkPeers('gemini-helium');
  assert.ok(groups.length > 0);
  for (const g of groups) {
    assert.ok(g.rows.length >= 2);
    assert.ok(g.rows.some((r) => r.isCurrent && r.slug === 'gemini-helium'));
  }
  const slugs = new Set(groups.flatMap((g) => g.rows.map((r) => r.slug)));
  assert.ok(slugs.has('gemini-4-hydrogen'));
  assert.ok(slugs.has('claude-sonnet-5-5'));
  assert.ok(slugs.has('gpt-6-1-terra'));
});

test('getModalityAwareAlternatives and getModelLineage stay modality-safe', () => {
  for (const slug of ['claude-opus-5-6', 'flux-3-1-image', 'runway-gen-4-5', 'deepgram-nova-3', 'text-embedding-3-large']) {
    const model = rawModels.find((m) => m.slug === slug)!;
    const alts = getModalityAwareAlternatives(model, rawModels, 6);
    assert.ok(alts.length > 0, `expected alternatives for ${slug}`);
    for (const alt of alts) {
      assert.equal(alt.modality, model.modality, `modality mismatch on ${slug} -> ${alt.slug}`);
      assert.notEqual(alt.slug, model.slug);
    }
  }

  const opus45 = rawModels.find((m) => m.slug === 'claude-opus-4-5')!;
  const p45 = getModelIntelligenceProfile('claude-opus-4-5');
  const lineage = getModelLineage(opus45, rawModels, p45);
  assert.ok(lineage.successor);
  assert.equal(lineage.successor.slug, 'claude-opus-5-6');
});
