import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyCanonicalLicense,
  normalizeCanonicalLifecycle,
} from '../modelLicense.ts';
import { classifySelfHostingLicense } from '../selfHostingCalculator.ts';

test('classifyCanonicalLicense classifies permissive OSI open-weight licenses and preserves original labels', () => {
  for (const label of ['Apache-2.0', 'MIT', 'BSD-3-Clause', 'ISC', 'Open-Weights (Apache 2.0)']) {
    const info = classifyCanonicalLicense(label);
    assert.equal(info.rawLicense, label);
    assert.equal(info.category, 'open_permissive');
    assert.equal(info.weightAccess, 'open');
    assert.equal(info.commercialUse, 'permitted');
    assert.equal(info.selfHostable, 'yes_permissive');
    assert.equal(info.nonCommercialOrResearch, false);
    assert.equal(info.isOpenWeightFilterEligible, true);
  }

  // Guard: explicit Closed weight access overrides permissive text claim
  const guarded = classifyCanonicalLicense('Apache-2.0', 'Closed');
  assert.notEqual(guarded.category, 'open_permissive');
  assert.equal(guarded.selfHostable, 'no');
});

test('classifyCanonicalLicense flags non-commercial and research restrictions before permissive patterns', () => {
  const nc = classifyCanonicalLicense('CC-BY-NC-4.0 Research Only');
  assert.equal(nc.rawLicense, 'CC-BY-NC-4.0 Research Only');
  assert.equal(nc.category, 'open_restricted');
  assert.equal(nc.commercialUse, 'non_commercial');
  assert.equal(nc.nonCommercialOrResearch, true);
  assert.equal(nc.selfHostable, 'yes_restricted');
  assert.equal(nc.isOpenWeightFilterEligible, true);

  const closedNc = classifyCanonicalLicense('Non-Commercial Preview', 'Closed');
  assert.equal(closedNc.weightAccess, 'closed');
  assert.equal(closedNc.selfHostable, 'no');
  assert.equal(closedNc.isOpenWeightFilterEligible, false);
});

test('classifyCanonicalLicense preserves custom/community open-weight restrictions without inferring permissive rights', () => {
  for (const label of [
    'Llama 3.1 Community License',
    'Gemma Terms of Use',
    'Modified MIT',
    'Qwen License Agreement',
    'DeepSeek Model License',
    'Open-Weights',
  ]) {
    const info = classifyCanonicalLicense(label);
    assert.equal(info.rawLicense, label);
    assert.equal(info.category, 'open_restricted');
    assert.equal(info.weightAccess, 'open');
    assert.equal(info.commercialUse, 'restricted');
    assert.equal(info.selfHostable, 'yes_restricted');
    assert.equal(info.isOpenWeightFilterEligible, true);
  }
});

test('classifyCanonicalLicense classifies proprietary/closed and unknown states conservatively', () => {
  for (const label of ['Proprietary', 'Closed', 'API-only', 'Commercial']) {
    const info = classifyCanonicalLicense(label);
    assert.equal(info.rawLicense, label);
    assert.equal(info.category, 'closed');
    assert.equal(info.weightAccess, 'closed');
    assert.equal(info.commercialUse, 'unknown');
    assert.equal(info.selfHostable, 'no');
    assert.equal(info.isOpenWeightFilterEligible, false);
  }

  for (const missing of [null, undefined, '', '   ', 'Unknown', 'N/A', 'TBD']) {
    const info = classifyCanonicalLicense(missing);
    assert.equal(info.category, 'unknown');
    assert.equal(info.weightAccess, 'unknown');
    assert.equal(info.commercialUse, 'unknown');
    assert.equal(info.selfHostable, 'unknown');
    assert.equal(info.isOpenWeightFilterEligible, false);
  }

  // Unrecognized custom string without open-weight evidence stays unknown
  const custom = classifyCanonicalLicense('Acme Custom Enterprise Terms v2');
  assert.equal(custom.rawLicense, 'Acme Custom Enterprise Terms v2');
  assert.equal(custom.category, 'unknown');
  assert.equal(custom.weightAccess, 'unknown');
  assert.equal(custom.commercialUse, 'unknown');
  assert.equal(custom.selfHostable, 'unknown');
});

test('classifySelfHostingLicense stays in exact parity with classifyCanonicalLicense', () => {
  const cases: Array<[string | null, 'Open' | 'Closed' | null]> = [
    ['Apache-2.0', 'Open'],
    ['Apache-2.0', 'Closed'],
    ['Llama 3.3 Community License', 'Open'],
    ['CC-BY-NC-4.0', null],
    ['Proprietary', 'Closed'],
    [null, null],
    ['Custom Unverified Terms', null],
  ];
  for (const [label, flag] of cases) {
    const canonical = classifyCanonicalLicense(label, flag);
    const sh = classifySelfHostingLicense(label, flag);
    assert.equal(sh.category, canonical.category);
    assert.equal(sh.rawLicense, canonical.rawLicense);
    assert.equal(sh.isOpenWeightFilterEligible, canonical.isOpenWeightFilterEligible);
    assert.equal(sh.nonCommercialOrResearch, canonical.nonCommercialOrResearch);
    assert.equal(sh.label, canonical.label);
    assert.equal(sh.note, canonical.note);
  }
});

test('normalizeCanonicalLifecycle preserves preview/active/legacy/deprecated/retired/unknown states', () => {
  assert.deepEqual(normalizeCanonicalLifecycle({ lifecycleStatus: 'Active' }), {
    key: 'active',
    rawStatus: 'Active',
    isActive: true,
    isInactive: false,
    isUnknown: false,
  });
  assert.deepEqual(normalizeCanonicalLifecycle({ lifecycleStatus: 'Preview' }), {
    key: 'preview',
    rawStatus: 'Preview',
    isActive: true,
    isInactive: false,
    isUnknown: false,
  });
  for (const status of ['Legacy', 'Deprecated', 'Retired', 'Superseded', 'Archived']) {
    const res = normalizeCanonicalLifecycle({ lifecycleStatus: status });
    assert.equal(res.key, status.toLowerCase());
    assert.equal(res.isActive, false);
    assert.equal(res.isInactive, true);
    assert.equal(res.isUnknown, false);
  }

  // Flag fallbacks when no status string is recorded
  assert.equal(normalizeCanonicalLifecycle({ deprecated: true }).key, 'deprecated');
  assert.equal(normalizeCanonicalLifecycle({ archived: true }).key, 'archived');

  // Explicit unknown when no lifecycle evidence exists
  assert.deepEqual(normalizeCanonicalLifecycle({}), {
    key: 'unknown',
    rawStatus: null,
    isActive: false,
    isInactive: false,
    isUnknown: true,
  });
  assert.equal(normalizeCanonicalLifecycle(null).isUnknown, true);
});
