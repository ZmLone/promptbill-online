#!/usr/bin/env node
// Complete catalog integrity audit across P02-01, P02-02, P02-03, P02-04, and P02-05.
// Read-only, zero network calls.
// Usage: node --experimental-strip-types scripts/validate-catalog.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCanonicalModelArchitecture,
  validateCanonicalIdentityGraph,
} from '../src/lib/canonicalIdentity.ts';
import {
  CANONICAL_USE_CASE_IDS,
  classifyCanonicalUseCases,
  validateUseCaseClassification,
} from '../src/lib/modelUseCases.ts';
import {
  CANONICAL_CAPABILITY_KEYS,
  CANONICAL_MODALITY_KEYS,
  normalizeCanonicalCapabilities,
  validateCapabilityProfile,
} from '../src/lib/modelCapabilities.ts';
import {
  STRUCTURED_PRICING_CATEGORIES,
  buildStructuredPricingSchedule,
  validateStructuredPricingSchedule,
} from '../src/lib/structuredPricing.ts';
import {
  buildCanonicalEvidenceProfile,
  validateModelEvidence,
} from '../src/lib/evidenceProvenance.ts';
import {
  classifyCanonicalLicense,
  normalizeCanonicalLifecycle,
} from '../src/lib/modelLicense.ts';
import { detectCatalogSourceChanges } from '../src/lib/sourceChangeDetection.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modelsPath = path.join(rootDir, 'src', 'data', 'models.json');
const models = JSON.parse(fs.readFileSync(modelsPath, 'utf8'));

// 1. P02-01 Canonical Identity & Relationships
const identityReport = validateCanonicalIdentityGraph(
  models.map((m) => ({ ...m, canonical: buildCanonicalModelArchitecture(m) }))
);

// 2. P02-02 Use-case Classification
const useCaseCounts = Object.fromEntries(CANONICAL_USE_CASE_IDS.map((id) => [id, 0]));
let useCaseClassified = 0;
let useCaseUnknown = 0;
const useCaseIssues = [];

// 3. P02-03 Modalities, Capabilities & Structured Pricing
const modalitySupportCounts = Object.fromEntries(
  CANONICAL_MODALITY_KEYS.map((k) => [k, { supported: 0, unsupported: 0, unknown: 0 }])
);
const capabilitySupportCounts = Object.fromEntries(
  CANONICAL_CAPABILITY_KEYS.map((k) => [k, { supported: 0, unsupported: 0, unknown: 0 }])
);
const pricingReadinessCounts = Object.fromEntries(
  STRUCTURED_PRICING_CATEGORIES.map((c) => [c, { ready: 0, missing_rates: 0, incompatible_unit: 0 }])
);
const capabilityIssues = [];
const pricingIssues = [];

// 4. P02-04 License & Lifecycle
const licenseCounts = { open_permissive: 0, open_restricted: 0, closed: 0, unknown: 0 };
const lifecycleCounts = {};

// 5. P02-05 Evidence, Provenance & tpdLimit
const confidenceCounts = { high: 0, medium: 0, low: 0, unknown: 0 };
const pricingSourceTierCounts = { primary: 0, secondary: 0, unknown: 0 };
const missingSourceUrlByField = {
  pricing: 0,
  benchmarks: 0,
  speed: 0,
  capabilities: 0,
  rateLimits: 0,
  lifecycle: 0,
  license: 0,
};
const verifiedWithSourceUrlByField = {
  pricing: 0,
  benchmarks: 0,
  speed: 0,
  capabilities: 0,
  rateLimits: 0,
  lifecycle: 0,
  license: 0,
};
const evidenceIssues = [];
const ambiguousTpdModels = [];

for (const model of models) {
  const uc = classifyCanonicalUseCases({
    bestFor: model.bestFor,
    useCases: Array.isArray(model.useCases) ? model.useCases : null,
    unsupportedUseCases: Array.isArray(model.unsupportedUseCases) ? model.unsupportedUseCases : null,
    isNonGenerative: model.isNonGenerative,
  });
  if (uc.classificationStatus === 'classified') {
    useCaseClassified += 1;
    for (const id of uc.verifiedUseCases) useCaseCounts[id] += 1;
  } else {
    useCaseUnknown += 1;
  }
  useCaseIssues.push(
    ...validateUseCaseClassification(
      { slug: model.slug, bestFor: model.bestFor, isNonGenerative: model.isNonGenerative },
      uc
    )
  );

  const cap = normalizeCanonicalCapabilities({
    modality: model.modality,
    modalities: model.modalities,
    isNonGenerative: model.isNonGenerative,
    legacyCapabilities: model.capabilities,
    modalityStates: model.modalityStates ?? null,
    capabilityStates: model.capabilityStates ?? null,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    batchDiscount: model.batchDiscount,
    hostingEndpoints: model.hostingEndpoints,
    bestFor: model.bestFor,
  });
  for (const key of CANONICAL_MODALITY_KEYS) {
    modalitySupportCounts[key][cap.modalities[key]] += 1;
  }
  for (const key of CANONICAL_CAPABILITY_KEYS) {
    capabilitySupportCounts[key][cap.capabilities[key]] += 1;
  }
  capabilityIssues.push(
    ...validateCapabilityProfile(cap, { slug: model.slug, isNonGenerative: model.isNonGenerative })
  );

  const sched = buildStructuredPricingSchedule(model);
  for (const cat of STRUCTURED_PRICING_CATEGORIES) {
    pricingReadinessCounts[cat][sched.readiness[cat].status] += 1;
  }
  pricingIssues.push(...validateStructuredPricingSchedule(model, sched));

  const lic = classifyCanonicalLicense(model.license);
  licenseCounts[lic.category] += 1;
  const lc = normalizeCanonicalLifecycle(model);
  lifecycleCounts[lc.key] = (lifecycleCounts[lc.key] ?? 0) + 1;

  const evInput = {
    ...model,
    openWeight: model.capabilities?.openWeight ?? null,
  };
  const ev = buildCanonicalEvidenceProfile(evInput);
  confidenceCounts[ev.overallConfidence] += 1;
  pricingSourceTierCounts[ev.fields.pricing.sourceTier] += 1;
  for (const [fieldKey, fieldEv] of Object.entries(ev.fields)) {
    if (fieldEv.verificationStatus === 'verified' && fieldEv.sourceUrl) {
      verifiedWithSourceUrlByField[fieldKey] += 1;
    }
  }
  if (ev.ambiguousDailyLimitRaw !== null) {
    ambiguousTpdModels.push({ slug: model.slug, tpdLimit: ev.ambiguousDailyLimitRaw });
  }
  const modelEvIssues = validateModelEvidence(evInput, ev);
  for (const iss of modelEvIssues) {
    if (iss.code === 'missing_verified_source_url' && iss.field && iss.field in missingSourceUrlByField) {
      missingSourceUrlByField[iss.field] += 1;
    }
  }
  evidenceIssues.push(...modelEvIssues);
}

// Offline self-diff determinism check
const selfDiff = detectCatalogSourceChanges(models, models);

const countByCode = (list) =>
  list.reduce((acc, item) => {
    acc[item.code] = (acc[item.code] ?? 0) + 1;
    return acc;
  }, {});

const summary = {
  totalModels: models.length,
  p02_01_identity: {
    entityKindCounts: identityReport.entityKindCounts,
    uniqueCanonicalModels: identityReport.uniqueCanonicalModels,
    uniqueCanonicalVersions: identityReport.uniqueCanonicalVersions,
    errorCount: identityReport.errorCount,
    warningCount: identityReport.warningCount,
    issuesByCode: countByCode(identityReport.issues),
    issues: identityReport.issues,
  },
  p02_02_useCases: {
    classified: useCaseClassified,
    unknown: useCaseUnknown,
    errorCount: useCaseIssues.filter((i) => i.severity === 'error').length,
    warningCount: useCaseIssues.filter((i) => i.severity === 'warning').length,
    countsByUseCase: useCaseCounts,
  },
  p02_03_modalitiesCapabilitiesPricing: {
    modalitySupportCounts,
    capabilitySupportCounts,
    pricingReadinessCounts,
    capabilityErrors: capabilityIssues.filter((i) => i.severity === 'error').length,
    pricingErrors: pricingIssues.filter((i) => i.severity === 'error').length,
    pricingWarnings: pricingIssues.filter((i) => i.severity === 'warning').length,
    pricingIssuesByCode: countByCode(pricingIssues),
    pricingIssues,
  },
  p02_04_licenseLifecycle: {
    licenseCounts,
    lifecycleCounts,
  },
  p02_05_evidenceProvenance: {
    overallConfidenceCounts: confidenceCounts,
    pricingSourceTierCounts,
    verifiedWithSourceUrlByField,
    missingSourceUrlByField,
    errorCount: evidenceIssues.filter((i) => i.severity === 'error').length,
    warningCount: evidenceIssues.filter((i) => i.severity === 'warning').length,
    issuesByCode: countByCode(evidenceIssues),
    ambiguousTpdModels,
    selfDiffUnchangedCount: selfDiff.unchangedCount,
    selfDiffCandidatesCount: selfDiff.candidates.length,
  },
};

console.log(JSON.stringify(summary, null, 2));

const hardFailures =
  identityReport.issues.filter((i) => i.severity === 'error' && i.code !== 'duplicate_endpoint_key').length +
  summary.p02_02_useCases.errorCount +
  summary.p02_03_modalitiesCapabilitiesPricing.capabilityErrors +
  summary.p02_03_modalitiesCapabilitiesPricing.pricingErrors +
  summary.p02_05_evidenceProvenance.errorCount +
  selfDiff.candidates.length;

if (hardFailures > 0) {
  console.error(`Catalog validation failed with ${hardFailures} hard error(s).`);
  process.exit(1);
}
