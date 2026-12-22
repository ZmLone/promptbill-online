import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalEvidenceProfile,
  classifyPriceRevisionKind,
  validateModelEvidence,
  type EvidenceNormalizationInput,
} from '../evidenceProvenance.ts';
import {
  computeModelSourceFingerprint,
  detectCatalogSourceChanges,
  type SnapshotModelRecord,
} from '../sourceChangeDetection.ts';

test('P02-05 distinguishes real provider price changes from catalog corrections and never fabricates effective dates', () => {
  assert.equal(
    classifyPriceRevisionKind({
      note: 'Observed OpenRouter rate drop',
      hasPriorSameHostObservation: true,
      ratesChangedFromPriorSameHost: true,
    }),
    'provider_price_change'
  );
  assert.equal(
    classifyPriceRevisionKind({
      note: 'Catalog correction: fixed typo in decimal point',
      hasPriorSameHostObservation: true,
      ratesChangedFromPriorSameHost: true,
    }),
    'catalog_correction'
  );
  assert.equal(
    classifyPriceRevisionKind({
      note: 'Initial observation',
      hasPriorSameHostObservation: false,
      ratesChangedFromPriorSameHost: false,
    }),
    'launch_snapshot'
  );

  const profile = buildCanonicalEvidenceProfile({
    slug: 'example-model',
    evidence: 'Verified',
    lastVerified: '2026-12-10T00:00:00Z',
    inputPer1M: 1,
    outputPer1M: 4,
    pricingProvenance: {
      status: 'Verified',
      sourceUrl: 'https://openai.com/api/pricing/',
      lastVerified: '2026-12-10T00:00:00Z',
      notes: 'Verified official API schedule',
    },
    priceHistory: [
      { date: '2026-12-01', inputPer1M: 2, outputPer1M: 8, host: 'OpenAI API', source: 'official' },
      { date: '2026-12-10', inputPer1M: 1, outputPer1M: 4, host: 'OpenAI API', source: 'official', note: 'Provider price cut' },
    ],
  });

  assert.equal(profile.fields.pricing.confidence, 'high');
  assert.equal(profile.fields.pricing.sourceKind, 'official_docs');
  assert.equal(profile.fields.pricing.effectiveDate, null, 'must never fabricate effectiveDate from lastVerified');
  assert.equal(profile.fields.pricing.revisions.length, 2);
  assert.equal(profile.fields.pricing.revisions[0].eventKind, 'launch_snapshot');
  assert.equal(profile.fields.pricing.revisions[1].eventKind, 'provider_price_change');
});

test('P02-05 validates contradictory evidence, invalid URLs/dates, incompatible endpoint units, and ambiguous unitless tpdLimit', () => {
  const issues = validateModelEvidence({
    slug: 'broken-model',
    inputPer1M: null,
    outputPer1M: null,
    license: 'Proprietary',
    openWeight: true,
    lifecycleStatus: 'Active',
    archived: true,
    tpdLimit: '14400',
    pricingProvenance: {
      status: 'Verified',
      sourceUrl: 'http://insecure.example.com',
      lastVerified: '2026-02-30',
      effectiveDate: '2026-12-31',
    },
    hostingEndpoints: [
      {
        host: 'Custom Host',
        providerType: 'Inference Cloud',
        pricingUnit: 'per_galactic_credit',
        sourceUrl: 'not-a-url',
      },
    ],
  });

  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has('invalid_source_url'));
  assert.ok(codes.has('invalid_date_format'));
  assert.ok(codes.has('contradictory_pricing_evidence'));
  assert.ok(codes.has('contradictory_license_evidence'));
  assert.ok(codes.has('contradictory_lifecycle_evidence'));
  assert.ok(codes.has('incompatible_endpoint_unit'));
  assert.ok(codes.has('ambiguous_unitless_tpd_limit'));
});

test('P02-05 sourceChangeDetection flags suspicious price jumps, rate zeroing, unit changes, and missing provenance offline', () => {
  const baseline: SnapshotModelRecord[] = [
    {
      slug: 'alpha-1',
      inputPer1M: 1,
      outputPer1M: 4,
      pricingUnit: 'per_1m_tokens',
      lifecycleStatus: 'Active',
      lastVerified: '2026-12-01',
      pricingProvenance: {
        status: 'Verified',
        sourceUrl: 'https://example.com/pricing',
        lastVerified: '2026-12-01',
      },
    },
    {
      slug: 'beta-2',
      inputPer1M: 2,
      outputPer1M: 8,
      pricingUnit: 'per_1m_tokens',
      lifecycleStatus: 'Active',
      lastVerified: '2026-12-01',
    },
    {
      slug: 'gamma-3',
      inputPer1M: 0.5,
      outputPer1M: 1.5,
      pricingUnit: 'per_1m_tokens',
      lifecycleStatus: 'Active',
      lastVerified: '2026-12-01',
    },
  ];

  // Identical snapshot produces zero candidates
  const sameReport = detectCatalogSourceChanges(baseline, baseline);
  assert.equal(sameReport.unchangedCount, 3);
  assert.equal(sameReport.candidates.length, 0);
  assert.equal(
    computeModelSourceFingerprint(baseline[0]),
    computeModelSourceFingerprint({ ...baseline[0] })
  );

  const incoming: SnapshotModelRecord[] = [
    // Extreme 10x price jump + stale verification date + missing sourceUrl -> blocking
    {
      ...baseline[0],
      inputPer1M: 10,
      pricingProvenance: {
        status: 'Verified',
        sourceUrl: null,
        lastVerified: '2026-12-01',
      },
    },
    // Unexpected zeroing of paid model + unit shift -> blocking
    {
      ...baseline[1],
      inputPer1M: 0,
      outputPer1M: 0,
      pricingUnit: 'per_image',
      pricingProvenance: {
        status: 'Verified',
        sourceUrl: 'https://example.com/pricing',
        lastVerified: '2026-12-10',
      },
    },
    // gamma-3 omitted -> blocking removal guard
  ];

  const diffReport = detectCatalogSourceChanges(baseline, incoming);
  assert.equal(diffReport.blockingCount, 3);
  assert.equal(diffReport.requiresReviewCount, 3);

  const alpha = diffReport.candidates.find((c) => c.slug === 'alpha-1')!;
  assert.equal(alpha.eventKind, 'provider_price_change');
  assert.ok(alpha.suspiciousCodes.includes('extreme_price_increase'));
  assert.ok(alpha.suspiciousCodes.includes('missing_source_url_on_price_change'));
  assert.ok(alpha.suspiciousCodes.includes('stale_verification_date_on_price_change'));

  const beta = diffReport.candidates.find((c) => c.slug === 'beta-2')!;
  assert.ok(beta.suspiciousCodes.includes('unexpected_rate_zeroing'));
  assert.ok(beta.suspiciousCodes.includes('pricing_unit_changed'));

  const gamma = diffReport.candidates.find((c) => c.slug === 'gamma-3')!;
  assert.equal(gamma.changeType, 'removed');
  assert.equal(gamma.severity, 'blocking');

  // Correction classification override works cleanly
  const correctionReport = detectCatalogSourceChanges(
    [baseline[0]],
    [
      {
        ...baseline[0],
        inputPer1M: 1.1,
        pricingProvenance: {
          status: 'Verified',
          sourceUrl: 'https://example.com/pricing',
          lastVerified: '2026-12-05',
          notes: 'Catalog correction after re-checking pricing table',
        },
      },
    ]
  );
  assert.equal(correctionReport.candidates.length, 1);
  assert.equal(correctionReport.candidates[0].eventKind, 'catalog_correction');
  assert.equal(correctionReport.candidates[0].severity, 'info');
});

test('P02-05 caps confidence at low whenever sourceUrl is missing and never treats cross-host history switches as provider price changes', () => {
  const uncorroborated = buildCanonicalEvidenceProfile({
    slug: 'bulk-imported',
    evidence: 'Verified',
    lastVerified: '2026-12-19T00:00:00Z',
    lifecycleStatus: 'Active',
    inputPer1M: 1,
    outputPer1M: 4,
    pricingProvenance: {
      status: 'Verified',
      sourceUrl: null,
      lastVerified: '2026-12-19T00:00:00Z',
      notes: 'Pricing imported via PromptBill Admin Bulk Importer',
    },
    priceHistory: [
      { date: '2026-12-01', inputPer1M: 3, outputPer1M: 15, host: 'Official API', source: 'catalog' },
      { date: '2026-12-05', inputPer1M: 0.2, outputPer1M: 15.9, host: 'OpenRouter', source: 'openrouter-live' },
    ],
  });

  assert.equal(uncorroborated.fields.pricing.confidence, 'low');
  assert.equal(uncorroborated.overallConfidence, 'low');
  assert.notEqual(uncorroborated.fields.lifecycle.verificationStatus, 'verified');
  assert.equal(uncorroborated.fields.lifecycle.confidence, 'low');
  assert.equal(uncorroborated.fields.pricing.revisions[0].eventKind, 'launch_snapshot');
  assert.equal(
    uncorroborated.fields.pricing.revisions[1].eventKind,
    'verification_audit',
    'switching hosts must not be misclassified as a same-host provider_price_change'
  );
});

test('P02-05 source-change fingerprint never suppresses long-context, capability, modality, license, or endpoint pricing changes', () => {
  const base: SnapshotModelRecord = {
    slug: 'delta-1',
    modality: 'text',
    modalities: ['text', 'image'],
    pricingUnit: 'per_1m_tokens',
    license: 'Apache-2.0',
    inputPer1M: 1,
    outputPer1M: 4,
    longContextThresholdTokens: 128000,
    longContextMultiplierInput: 2,
    longContextMultiplierOutput: 1.5,
    capabilities: { reasoning: true, toolCall: true },
    capabilityStates: { parallelTools: 'supported', search: 'unknown' },
    hostingEndpoints: [
      { host: 'OpenRouter', providerType: 'Router', inputPer1M: 1, outputPer1M: 4, cachedInputPer1M: 0.2 },
    ],
  };

  // Key order normalization stays deterministic
  const reordered: SnapshotModelRecord = {
    ...base,
    modalities: ['image', 'text'],
    capabilities: { toolCall: true, reasoning: true },
    capabilityStates: { search: 'unknown', parallelTools: 'supported' },
  };
  assert.equal(computeModelSourceFingerprint(base), computeModelSourceFingerprint(reordered));

  // Long-context multiplier change -> detected as price_updated
  const lcDiff = detectCatalogSourceChanges([base], [{ ...base, longContextMultiplierInput: 2.5 }]);
  assert.equal(lcDiff.candidates.length, 1);
  assert.equal(lcDiff.candidates[0].changeType, 'price_updated');

  // Capability tri-state change -> detected as capability_updated
  const capDiff = detectCatalogSourceChanges(
    [base],
    [{ ...base, capabilityStates: { parallelTools: 'supported', search: 'supported' } }]
  );
  assert.equal(capDiff.candidates.length, 1);
  assert.equal(capDiff.candidates[0].changeType, 'capability_updated');

  // Endpoint cached price change -> detected as endpoint_updated
  const epDiff = detectCatalogSourceChanges(
    [base],
    [
      {
        ...base,
        hostingEndpoints: [
          { host: 'OpenRouter', providerType: 'Router', inputPer1M: 1, outputPer1M: 4, cachedInputPer1M: 0.1 },
        ],
      },
    ]
  );
  assert.equal(epDiff.candidates.length, 1);
  assert.equal(epDiff.candidates[0].changeType, 'endpoint_updated');
});

test('P02-05 distinguishes primary vs secondary sourceTier, supports structured-rate-only verified pricing, and validates scheduled rate dates', () => {
  const primaryMedia = buildCanonicalEvidenceProfile({
    slug: 'lyria-4',
    evidence: 'Verified',
    lastVerified: '2026-12-22T18:15:00.000Z',
    inputPer1M: null,
    outputPer1M: null,
    rpmLimit: '150',
    rpdLimit: '500',
    structuredRates: [
      { amountUsd: 0.1, status: 'verified', sourceUrl: 'https://aistudio.google.com/docs/models/lyria-4' },
    ],
    pricingProvenance: {
      status: 'Verified',
      sourceUrl: 'https://aistudio.google.com/docs/models/lyria-4',
      lastVerified: '2026-12-22T18:15:00.000Z',
    },
    rateLimitProvenance: {
      status: 'Verified',
      sourceUrl: 'https://aistudio.google.com/docs/models/lyria-4',
      lastVerified: '2026-12-22T18:15:00.000Z',
    },
    license: 'Proprietary',
    licenseProvenance: {
      status: 'Verified',
      sourceUrl: 'https://aistudio.google.com/docs/models/lyria-4',
      lastVerified: '2026-12-22T18:15:00.000Z',
    },
  });
  assert.equal(primaryMedia.fields.pricing.sourceTier, 'primary');
  assert.equal(primaryMedia.fields.rateLimits.verificationStatus, 'verified');
  assert.equal(primaryMedia.fields.rateLimits.sourceTier, 'primary');
  assert.equal(primaryMedia.fields.license.verificationStatus, 'verified');
  assert.equal(
    validateModelEvidence(
      {
        slug: 'lyria-4',
        inputPer1M: null,
        outputPer1M: null,
        structuredRates: [
          { amountUsd: 0.1, status: 'verified', effectiveDate: '2027-01-01', sourceUrl: 'https://aistudio.google.com/docs/models/lyria-4' },
        ],
        pricingProvenance: {
          status: 'Verified',
          sourceUrl: 'https://aistudio.google.com/docs/models/lyria-4',
          lastVerified: '2026-12-22T18:15:00.000Z',
        },
      },
      primaryMedia
    ).filter((i) => i.severity === 'error').length,
    0,
    'verified structured-only media pricing and scheduled future effectiveDate must pass cleanly'
  );

  // Secondary router source must be classified as secondary, never primary
  const secondaryRouter = buildCanonicalEvidenceProfile({
    slug: 'qwen-3-7-flash',
    evidence: 'Verified',
    lastVerified: '2026-12-22T18:20:00.000Z',
    inputPer1M: 0.03,
    outputPer1M: 0.13,
    pricingProvenance: {
      status: 'Verified',
      sourceUrl: 'https://openrouter.ai/qwen/qwen3.7-flash',
      lastVerified: '2026-12-22T18:20:00.000Z',
    },
  });
  assert.equal(secondaryRouter.fields.pricing.sourceKind, 'router_feed');
  assert.equal(secondaryRouter.fields.pricing.sourceTier, 'secondary');

  // Invalid date or non-HTTPS URL inside structuredRates must produce hard errors
  const badRateIssues = validateModelEvidence({
    slug: 'bad-structured-rate',
    structuredRates: [
      { amountUsd: 1, effectiveDate: '2026-02-31', sourceUrl: 'http://insecure.example.com' },
    ],
  });
  const badCodes = new Set(badRateIssues.map((i) => i.code));
  assert.ok(badCodes.has('invalid_date_format'));
  assert.ok(badCodes.has('invalid_source_url'));
});

test('P02-05 full catalog sweep across src/data/models.json has zero hard evidence errors, zero missing pricing URLs, and preserves the 3 unverified Gemma tpdLimit entries', () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'models.json'), 'utf8')
  ) as Array<EvidenceNormalizationInput & { capabilities?: { openWeight?: boolean } }>;
  assert.ok(raw.length >= 323, `expected >=323 catalog models, got ${raw.length}`);

  let errorCount = 0;
  let missingPricingUrls = 0;
  let primaryPricingCount = 0;
  let lowConfidenceCount = 0;
  const ambiguousTpdSlugs: string[] = [];

  for (const model of raw) {
    const input: EvidenceNormalizationInput = {
      ...model,
      openWeight: model.capabilities?.openWeight ?? null,
    };
    const profile = buildCanonicalEvidenceProfile(input);
    if (profile.fields.pricing.sourceTier === 'primary') primaryPricingCount += 1;
    if (profile.overallConfidence === 'low') lowConfidenceCount += 1;
    const issues = validateModelEvidence(input, profile);
    const hardErrors = issues.filter((i) => i.severity === 'error');
    errorCount += hardErrors.length;
    missingPricingUrls += issues.filter(
      (i) => i.code === 'missing_verified_source_url' && i.field === 'pricing'
    ).length;
    if (profile.ambiguousDailyLimitRaw !== null) {
      ambiguousTpdSlugs.push(model.slug);
    }
  }

  assert.equal(errorCount, 0, 'catalog must have zero hard evidence/date/URL/contradiction errors');
  assert.equal(missingPricingUrls, 0, 'all verified pricing records must carry a citation URL');
  assert.equal(lowConfidenceCount, 0, 'backfilling pricing URLs must clear all low-confidence models');
  assert.ok(primaryPricingCount >= 50, `expected >=50 primary pricing citations, got ${primaryPricingCount}`);

  // Verify `free` now carries verified rpdLimit="50" and is no longer ambiguous
  const freeModel = raw.find((m) => m.slug === 'free')!;
  assert.equal(freeModel.rpdLimit, '50');
  assert.equal(freeModel.tpdLimit, null);
  assert.equal(buildCanonicalEvidenceProfile(freeModel).fields.rateLimits.verificationStatus, 'verified');

  assert.deepEqual(
    ambiguousTpdSlugs.sort(),
    [
      'gemma-3-27b-it',
      'gemma-4-26b-a4b-it',
      'nano-gpt-tee-gemma4-31b-heretic',
    ],
    'the 3 Gemma unitless tpdLimit entries without authoritative live provider tables must remain honestly preserved as ambiguous'
  );
});
