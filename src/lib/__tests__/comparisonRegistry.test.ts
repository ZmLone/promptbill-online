import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canonicalPairId,
  resolvePublishedComparisonBySlug,
  resolvePublishedComparisons,
  validateComparisonRegistry,
  type ComparisonRegistryFile,
} from '../comparisonRegistry.ts';

interface TestModel {
  slug: string;
  name?: string;
  provider?: string;
  lifecycleStatus?: string;
  status?: string;
  score?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  successorSlug?: string | null;
  rank?: number | null;
}

const rootDir = process.cwd();
const registry = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/published-comparisons.json'), 'utf8'),
) as ComparisonRegistryFile;
const models = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/models.json'), 'utf8'),
) as TestModel[];

describe('persistent comparison lifecycle registry', () => {
  it('validates published-comparisons.json against models.json with exactly 302 unique published pairs and no fabricated dates', () => {
    const modelSlugs = new Set(models.map((m) => m.slug.toLowerCase()));
    const result = validateComparisonRegistry(registry, modelSlugs);

    assert.equal(result.valid, true, `Registry validation errors: ${result.errors.join('; ')}`);
    assert.equal(result.publishedCount, 302);
    assert.equal(result.retiredCount, 0);
    assert.equal(registry.pairs.length, 302);

    // Every seeded/restored entry explicitly marks unknown historical publication dates
    for (const entry of registry.pairs) {
      assert.equal(entry.firstPublishedAt, 'unknown');
      assert.match(entry.registeredAt, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('includes both restored active cross-provider comparison pairs', () => {
    const resolved = resolvePublishedComparisons(registry, models);
    const bySlug = new Map(resolved.map((p) => [p.slug, p]));

    for (const slug of [
      'claude-haiku-5-5-vs-gemini-4-carbon',
      'gemini-4-hydrogen-vs-qwen-3-7-flash',
    ]) {
      const pair = bySlug.get(slug);
      assert.ok(pair, `Missing restored pair: ${slug}`);
      assert.equal(pair.modelA.lifecycleStatus ?? pair.modelA.status, 'Active');
      assert.equal(pair.modelB.lifecycleStatus ?? pair.modelB.status, 'Active');
    }

    // Reversed lookup returns the locked canonical slug and model ordering
    const rev = resolvePublishedComparisonBySlug(
      registry,
      models,
      'gemini-4-carbon-vs-claude-haiku-5-5',
    );
    assert.ok(rev);
    assert.equal(rev.slug, 'claude-haiku-5-5-vs-gemini-4-carbon');
    assert.equal(rev.modelA.slug, 'claude-haiku-5-5');
    assert.equal(rev.modelB.slug, 'gemini-4-carbon');
  });

  it('never evicts or renames published pairs when models are added, reordered, repriced, rescored, or given successors', () => {
    const baseline = resolvePublishedComparisons(registry, models);
    assert.equal(baseline.length, 302);
    const baselineKeys = baseline.map((p) => `${p.pairId}|${p.slug}`);

    // Synthesize 50 higher-ranked active models at the front of the catalog
    const syntheticModels: TestModel[] = Array.from({ length: 50 }, (_, idx) => ({
      slug: `synthetic-frontier-${idx + 1}`,
      name: `Synthetic Frontier ${idx + 1}`,
      provider: 'SyntheticLab',
      lifecycleStatus: 'Active',
      score: 99 - idx * 0.1,
      inputPer1M: 0.01,
      outputPer1M: 0.02,
      rank: idx + 1,
      successorSlug: null,
    }));

    // Mutate scores, prices, ranks, and successorSlug across existing models, then reverse order
    const mutatedExisting: TestModel[] = models
      .map((m, idx) => ({
        ...m,
        score: idx % 2 === 0 ? 12.3 : 98.7,
        inputPer1M: idx % 3 === 0 ? 99 : 0.001,
        outputPer1M: idx % 3 === 0 ? 199 : 0.002,
        rank: 10_000 - idx,
        successorSlug: idx < 200 ? `synthetic-frontier-${(idx % 50) + 1}` : m.successorSlug,
      }))
      .reverse();

    const after = resolvePublishedComparisons(registry, [...syntheticModels, ...mutatedExisting]);
    const afterKeys = after.map((p) => `${p.pairId}|${p.slug}`);

    assert.deepEqual(afterKeys, baselineKeys);
  });

  it('rejects duplicates, reversed duplicates, self-comparisons, mismatched slugs, invalid dates, and excludes retired pairs', () => {
    const badRegistry: ComparisonRegistryFile = {
      schemaVersion: 1,
      registryCreatedAt: '2026-12-26',
      pairs: [
        {
          pairId: canonicalPairId('alpha', 'beta'),
          slug: 'alpha-vs-beta',
          modelA: 'alpha',
          modelB: 'beta',
          status: 'published',
          firstPublishedAt: 'unknown',
          registeredAt: '2026-12-26',
          origin: 'curated',
        },
        {
          // Reversed duplicate of alpha::beta
          pairId: canonicalPairId('beta', 'alpha'),
          slug: 'beta-vs-alpha',
          modelA: 'beta',
          modelB: 'alpha',
          status: 'published',
          firstPublishedAt: 'unknown',
          registeredAt: '2026-12-26',
          origin: 'curated',
        },
        {
          pairId: 'gamma::gamma',
          slug: 'gamma-vs-gamma',
          modelA: 'gamma',
          modelB: 'gamma',
          status: 'published',
          firstPublishedAt: '2020',
          registeredAt: 'bad-date',
          origin: 'curated',
        },
        {
          pairId: 'delta::epsilon',
          slug: 'wrong-slug',
          modelA: 'delta',
          modelB: 'epsilon',
          status: 'retired',
          firstPublishedAt: 'unknown',
          registeredAt: '2026-12-26',
          origin: 'curated',
          retirementReason: 'test retirement',
        },
      ],
    };

    const available = new Set(['alpha', 'beta', 'gamma']);
    const result = validateComparisonRegistry(badRegistry, available);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('duplicate or reversed pairId')));
    assert.ok(result.errors.some((e) => e.includes('self-comparison')));
    assert.ok(result.errors.some((e) => e.includes('does not match "delta-vs-epsilon"')));
    assert.ok(result.errors.some((e) => e.includes('invalid firstPublishedAt')));
    assert.ok(result.errors.some((e) => e.includes('invalid registeredAt')));

    // Retired entries are excluded by resolvePublishedComparisons
    const mixedRegistry: ComparisonRegistryFile = {
      schemaVersion: 1,
      registryCreatedAt: '2026-12-26',
      pairs: [
        badRegistry.pairs[0],
        {
          pairId: canonicalPairId('alpha', 'gamma'),
          slug: 'alpha-vs-gamma',
          modelA: 'alpha',
          modelB: 'gamma',
          status: 'retired',
          firstPublishedAt: 'unknown',
          registeredAt: '2026-12-26',
          origin: 'curated',
          retirementReason: 'intentionally retired',
        },
      ],
    };
    const resolved = resolvePublishedComparisons(mixedRegistry, [
      { slug: 'alpha' },
      { slug: 'beta' },
      { slug: 'gamma' },
    ]);
    assert.deepEqual(
      resolved.map((p) => p.slug),
      ['alpha-vs-beta'],
    );
  });

  it('wires sitemap and all static compare route consumers to getPublishedComparisonPairs', () => {
    const callers = [
      'src/app/sitemap.ts',
      'src/app/compare/[slug]/page.tsx',
      'src/app/compare/page.tsx',
      'src/app/models/[slug]/page.tsx',
      'src/app/cost/[slug]/page.tsx',
    ];
    for (const rel of callers) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.ok(
        content.includes('getPublishedComparisonPairs'),
        `${rel} must use getPublishedComparisonPairs`,
      );
      assert.equal(
        content.includes('getAutoComparisonPairs('),
        false,
        `${rel} must not call getAutoComparisonPairs directly`,
      );
    }
  });

  it('throws in strict mode when a published comparison model is removed or renamed (no silent disappearance)', () => {
    const missingModelCatalog = models.filter((m) => m.slug !== 'claude-haiku-5-5');
    assert.throws(
      () => resolvePublishedComparisons(registry, missingModelCatalog, { strict: true }),
      /missing|not found in catalog/i,
    );
  });

  it('removes parseComparisonSlug bypass from compare/[slug]/page.tsx and enforces registry validator in data:build', () => {
    const compareRoute = fs.readFileSync(
      path.join(rootDir, 'src/app/compare/[slug]/page.tsx'),
      'utf8',
    );
    assert.equal(compareRoute.includes('parseComparisonSlug'), false);
    assert.ok(compareRoute.includes('return getPublishedComparisonBySlug(slug);'));

    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    assert.ok(pkg.scripts?.['data:build']?.includes('validate-comparison-registry.mjs'));
    assert.ok(pkg.scripts?.['audit:compare-registry']?.includes('validate-comparison-registry.mjs'));
  });
});
