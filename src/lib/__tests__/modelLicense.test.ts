import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  classifyCanonicalLicense,
  normalizeCanonicalLifecycle,
} from '../modelLicense.ts';
import { classifySelfHostingLicense } from '../selfHostingCalculator.ts';
import { weightAccess } from '../weightAccess.mjs';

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

  // Guard: explicit Closed weight access overrides permissive text claim (even "Open-Weights (Apache 2.0)")
  for (const label of ['Apache-2.0', 'Open-Weights (Apache 2.0)']) {
    const guarded = classifyCanonicalLicense(label, 'Closed');
    assert.equal(guarded.category, 'unknown');
    assert.equal(guarded.weightAccess, 'closed');
    assert.equal(guarded.commercialUse, 'unknown');
    assert.equal(guarded.selfHostable, 'no');
    assert.equal(guarded.isOpenWeightFilterEligible, false);
  }
});

test('classifyCanonicalLicense handles non-commercial/research restrictions without fabricating open weights', () => {
  // Known open-weight non-commercial/research licenses stay open_restricted + non_commercial
  for (const label of [
    'CC-BY-NC-4.0 Research Only',
    'CC BY-NC 4.0',
    'Mistral Research License',
    'Mistral Non-Production License',
    'Qwen RESEARCH LICENSE',
    'MiniMax Non-Commercial License',
  ]) {
    const nc = classifyCanonicalLicense(label, 'Closed');
    assert.equal(nc.rawLicense, label);
    assert.equal(nc.category, 'open_restricted');
    assert.equal(nc.weightAccess, 'open');
    assert.equal(nc.commercialUse, 'non_commercial');
    assert.equal(nc.nonCommercialOrResearch, true);
    assert.equal(nc.selfHostable, 'yes_restricted');
    assert.equal(nc.isOpenWeightFilterEligible, true);
  }

  // Unrecognized non-commercial/research labels without open-weight evidence stay conservative unknown
  const unverifiedNc = classifyCanonicalLicense('Acme Research Preview', null);
  assert.equal(unverifiedNc.rawLicense, 'Acme Research Preview');
  assert.equal(unverifiedNc.category, 'unknown');
  assert.equal(unverifiedNc.weightAccess, 'unknown');
  assert.equal(unverifiedNc.commercialUse, 'non_commercial');
  assert.equal(unverifiedNc.nonCommercialOrResearch, true);
  assert.equal(unverifiedNc.selfHostable, 'unknown');
  assert.equal(unverifiedNc.isOpenWeightFilterEligible, false);

  const closedNc = classifyCanonicalLicense('Non-Commercial Preview', 'Closed');
  assert.equal(closedNc.category, 'unknown');
  assert.equal(closedNc.weightAccess, 'closed');
  assert.equal(closedNc.commercialUse, 'non_commercial');
  assert.equal(closedNc.selfHostable, 'no');
  assert.equal(closedNc.isOpenWeightFilterEligible, false);

  // Proprietary/Closed with research qualifier stays closed (never open_restricted)
  const propResearch = classifyCanonicalLicense('Proprietary (Research Preview)', null);
  assert.equal(propResearch.category, 'closed');
  assert.equal(propResearch.weightAccess, 'closed');
  assert.equal(propResearch.commercialUse, 'non_commercial');
  assert.equal(propResearch.nonCommercialOrResearch, true);
  assert.equal(propResearch.selfHostable, 'no');
  assert.equal(propResearch.isOpenWeightFilterEligible, false);
});

test('classifyCanonicalLicense preserves custom/community open-weight restrictions without inferring permissive rights', () => {
  for (const label of [
    'Llama 3.1 Community License',
    'Gemma Terms of Use',
    'Modified MIT',
    'Qwen License Agreement',
    'DeepSeek Model License',
    'OpenMDW-1.1',
  ]) {
    const info = classifyCanonicalLicense(label);
    assert.equal(info.rawLicense, label);
    assert.equal(info.category, 'open_restricted');
    assert.equal(info.weightAccess, 'open');
    assert.equal(info.commercialUse, 'restricted');
    assert.equal(info.selfHostable, 'yes_restricted');
    assert.equal(info.isOpenWeightFilterEligible, true);
  }

  // Bare "Open Weights" carries no named commercial terms -> commercialUse remains unknown
  const bare = classifyCanonicalLicense('Open Weights', 'Open');
  assert.equal(bare.category, 'open_restricted');
  assert.equal(bare.weightAccess, 'open');
  assert.equal(bare.commercialUse, 'unknown');
  assert.equal(bare.selfHostable, 'yes_restricted');
});

test('classifyCanonicalLicense classifies proprietary/closed and unknown states conservatively', () => {
  for (const label of ['Proprietary', 'Proprietary (Enterprise)', 'Closed', 'API-only', 'Commercial']) {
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
    ['Open Weights (Apache 2.0)', 'Closed'],
    ['Llama 3.3 Community License', 'Open'],
    ['CC BY-NC 4.0', 'Closed'],
    ['Proprietary (Research Preview)', null],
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

test('normalizeCanonicalLifecycle preserves unknown states and never marks deprecated/retired/archived models active', () => {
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

  // Flag fallbacks and conflicting Active + deprecated/archived/active:false guards
  assert.equal(normalizeCanonicalLifecycle({ deprecated: true }).key, 'deprecated');
  assert.equal(normalizeCanonicalLifecycle({ archived: true }).key, 'archived');

  const conflictingDeprecated = normalizeCanonicalLifecycle({ lifecycleStatus: 'Active', deprecated: true });
  assert.equal(conflictingDeprecated.key, 'deprecated');
  assert.equal(conflictingDeprecated.isActive, false);
  assert.equal(conflictingDeprecated.isInactive, true);

  const conflictingArchived = normalizeCanonicalLifecycle({ lifecycleStatus: 'Active', archived: true });
  assert.equal(conflictingArchived.key, 'archived');
  assert.equal(conflictingArchived.isActive, false);
  assert.equal(conflictingArchived.isInactive, true);

  const conflictingInactiveFlag = normalizeCanonicalLifecycle({ lifecycleStatus: 'Active', active: false });
  assert.equal(conflictingInactiveFlag.isActive, false);
  assert.equal(conflictingInactiveFlag.isInactive, true);
  assert.equal(conflictingInactiveFlag.isUnknown, true);

  // Explicit unknown when no lifecycle evidence or unrecognized status string exists
  assert.deepEqual(normalizeCanonicalLifecycle({}), {
    key: 'unknown',
    rawStatus: null,
    isActive: false,
    isInactive: false,
    isUnknown: true,
  });
  assert.deepEqual(normalizeCanonicalLifecycle({ lifecycleStatus: 'UnrecognizedStatus' }), {
    key: 'unknown',
    rawStatus: 'UnrecognizedStatus',
    isActive: false,
    isInactive: false,
    isUnknown: true,
  });
  assert.equal(normalizeCanonicalLifecycle(null).isUnknown, true);
});

test('full catalog sweep verifies canonical license and lifecycle invariants across all models in models.json', () => {
  const catalog = JSON.parse(fs.readFileSync('src/data/models.json', 'utf8')) as Array<{
    slug: string;
    license?: string | null;
    capabilities?: { openWeight?: boolean };
    openWeight?: boolean;
    lifecycleStatus?: string | null;
    tier?: string | null;
    deprecated?: boolean;
    archived?: boolean;
    active?: boolean;
  }>;
  assert.ok(catalog.length >= 250, 'Expected full catalog in models.json');

  for (const m of catalog) {
    const rawLic = typeof m.license === 'string' ? m.license.trim() || null : null;
    const access = weightAccess(rawLic ?? '', m.capabilities?.openWeight ?? m.openWeight);
    const waFlag = access === null ? null : access ? 'Open' : 'Closed';
    const lic = classifyCanonicalLicense(rawLic, waFlag);

    // Original label always preserved verbatim (trimmed)
    assert.equal(lic.rawLicense, rawLic, `rawLicense mismatch on ${m.slug}`);

    // Internal consistency between category, weightAccess, selfHostable, and commercialUse
    if (lic.category === 'open_permissive') {
      assert.equal(lic.weightAccess, 'open', m.slug);
      assert.equal(lic.selfHostable, 'yes_permissive', m.slug);
      assert.equal(lic.commercialUse, 'permitted', m.slug);
      assert.equal(lic.isOpenWeightFilterEligible, true, m.slug);
    } else if (lic.category === 'open_restricted') {
      assert.equal(lic.weightAccess, 'open', m.slug);
      assert.equal(lic.selfHostable, 'yes_restricted', m.slug);
      assert.notEqual(lic.commercialUse, 'permitted', m.slug);
      assert.equal(lic.isOpenWeightFilterEligible, true, m.slug);
    } else if (lic.category === 'closed') {
      assert.equal(lic.weightAccess, 'closed', m.slug);
      assert.equal(lic.selfHostable, 'no', m.slug);
      assert.notEqual(lic.commercialUse, 'permitted', m.slug);
      assert.equal(lic.isOpenWeightFilterEligible, false, m.slug);
    } else {
      assert.equal(lic.category, 'unknown', m.slug);
      assert.notEqual(lic.commercialUse, 'permitted', m.slug);
      assert.notEqual(lic.selfHostable, 'yes_permissive', m.slug);
      assert.notEqual(lic.selfHostable, 'yes_restricted', m.slug);
      assert.equal(lic.isOpenWeightFilterEligible, false, m.slug);
    }

    // Lifecycle invariants
    const lc = normalizeCanonicalLifecycle({
      lifecycleStatus:
        m.lifecycleStatus ?? (m.tier?.toLowerCase() === 'legacy' ? 'Legacy' : null),
      deprecated: m.deprecated,
      archived: m.archived,
      active: m.active,
    });
    assert.notEqual(lc.isActive && lc.isInactive, true, `contradictory lifecycle on ${m.slug}`);
    if (lc.key === 'deprecated' || lc.key === 'retired' || lc.key === 'superseded' || lc.key === 'legacy' || lc.key === 'archived') {
      assert.equal(lc.isActive, false, `inactive lifecycle marked active on ${m.slug}`);
      assert.equal(lc.isInactive, true, m.slug);
    }
  }
});
