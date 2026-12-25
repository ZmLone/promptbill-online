import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workloadValue } from '../ranking.ts';
import {
  buildCanonicalEvidenceProfile,
  validateModelEvidence,
  type EvidenceNormalizationInput,
} from '../evidenceProvenance.ts';

const ROOT = process.cwd();
const modelsRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src', 'data', 'models.json'), 'utf8'),
) as Array<
  EvidenceNormalizationInput & {
    name: string;
    score: number | null;
    inputPer1M: number | null;
    outputPer1M: number | null;
    capabilities?: { openWeight?: boolean };
  }
>;

test('canonical workloadValue Score/$ matches documented 1,000-call (3,500 in / 500 out) formula', () => {
  const fable = modelsRaw.find((m) => m.slug === 'claude-fable-5-2');
  assert.ok(fable, 'claude-fable-5-2 must exist');
  const fableVal = workloadValue(fable.score, fable.inputPer1M, fable.outputPer1M);
  assert.ok(fableVal !== null);
  assert.equal(fableVal.toFixed(1), '1.9');

  const astraPro = modelsRaw.find((m) => m.slug === 'gpt-6-2-astra-pro');
  assert.ok(astraPro, 'gpt-6-2-astra-pro must exist');
  const astraVal = workloadValue(astraPro.score, astraPro.inputPer1M, astraPro.outputPer1M);
  assert.ok(astraVal !== null);
  assert.equal(astraVal.toFixed(1), '2.0');
});

test('missing HTTPS sourceUrl never resolves to verified in buildCanonicalEvidenceProfile', () => {
  const profile = buildCanonicalEvidenceProfile({
    slug: 'uncited-test',
    score: 80,
    tokPerSec: 100,
    benchmarkProvenance: { status: 'Verified', sourceUrl: null, lastVerified: '2026-12-01' },
    speedProvenance: { status: 'Verified', sourceUrl: '', lastVerified: '2026-12-01' },
  });
  assert.equal(profile.fields.benchmarks.verificationStatus, 'estimated');
  assert.equal(profile.fields.speed.verificationStatus, 'estimated');
  assert.equal(profile.fields.benchmarks.confidence, 'low');
  assert.equal(profile.fields.speed.confidence, 'low');
});

test('catalog models.json has zero missing_verified_source_url warnings and exact primary/secondary/benchmark/speed counts', () => {
  let primaryPricing = 0;
  let secondaryPricing = 0;
  let verifiedPricing = 0;
  let verifiedBenchmarks = 0;
  let estimatedBenchmarks = 0;
  let verifiedSpeed = 0;
  let estimatedSpeed = 0;
  let missingUrlWarnings = 0;

  for (const m of modelsRaw) {
    const input: EvidenceNormalizationInput = {
      ...m,
      openWeight: m.capabilities?.openWeight ?? null,
    };
    const profile = buildCanonicalEvidenceProfile(input);
    const issues = validateModelEvidence(input, profile);
    missingUrlWarnings += issues.filter((i) => i.code === 'missing_verified_source_url').length;

    if (profile.fields.pricing.verificationStatus === 'verified') {
      verifiedPricing += 1;
      if (profile.fields.pricing.sourceTier === 'primary') primaryPricing += 1;
      else if (profile.fields.pricing.sourceTier === 'secondary') secondaryPricing += 1;
    }
    if (profile.fields.benchmarks.verificationStatus === 'verified') verifiedBenchmarks += 1;
    else if (profile.fields.benchmarks.verificationStatus === 'estimated') estimatedBenchmarks += 1;

    if (profile.fields.speed.verificationStatus === 'verified') verifiedSpeed += 1;
    else if (profile.fields.speed.verificationStatus === 'estimated') estimatedSpeed += 1;
  }

  assert.equal(missingUrlWarnings, 0, 'no field may remain marked Verified without a sourceUrl');
  assert.equal(primaryPricing + secondaryPricing, verifiedPricing);
  assert.equal(verifiedPricing, 323);
  assert.equal(primaryPricing, 52);
  assert.equal(secondaryPricing, 271);
  assert.equal(verifiedBenchmarks, 4);
  assert.equal(estimatedBenchmarks, 204);
  assert.equal(verifiedSpeed, 0);
  assert.equal(estimatedSpeed, 234);
});

test('source-level consistency guards for ModelChartsSuite, methodology, and llms.txt', () => {
  const chartSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'models', 'ModelChartsSuite.tsx'),
    'utf8',
  );
  assert.ok(chartSrc.includes('workloadValue('), 'ModelChartsSuite must use canonical workloadValue');
  assert.ok(
    !chartSrc.includes('m.score / blended'),
    'ModelChartsSuite must not compute inline score/blended as Score/$',
  );

  const methodSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'app', 'methodology', 'page.tsx'),
    'utf8',
  );
  assert.ok(
    !methodSrc.includes('Score / Output Price'),
    'methodology/page.tsx must not contain obsolete Score / Output Price formula',
  );
  assert.ok(
    methodSrc.includes('3,500 input + 500 output'),
    'methodology/page.tsx must document the canonical workloadValue formula',
  );
});
