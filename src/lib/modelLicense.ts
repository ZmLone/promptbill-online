import {
  catalogLifecycleStatus,
  getModelLifecycleKey,
  type CatalogLifecycleRecord,
  type ModelLifecycleKey,
} from './catalogClient.ts';

export type CanonicalLicenseCategory =
  | 'open_permissive'
  | 'open_restricted'
  | 'closed'
  | 'unknown';

export type CanonicalWeightAccess = 'open' | 'closed' | 'unknown';

export type CommercialUseStatus =
  | 'permitted'
  | 'restricted'
  | 'non_commercial'
  | 'unknown';

export type SelfHostabilityStatus =
  | 'yes_permissive'
  | 'yes_restricted'
  | 'no'
  | 'unknown';

export interface CanonicalLicenseInfo {
  /** Exact trimmed original license string from the catalog, or null if absent. */
  rawLicense: string | null;
  /** Conservative 4-tier classification; never infers rights without evidence. */
  category: CanonicalLicenseCategory;
  /** Whether model weights are publicly accessible, closed, or unknown. */
  weightAccess: CanonicalWeightAccess;
  /** Conservative commercial use rights status. */
  commercialUse: CommercialUseStatus;
  /** Conservative self-hostability status. */
  selfHostable: SelfHostabilityStatus;
  /** True only when the license label explicitly signals non-commercial or research-only terms. */
  nonCommercialOrResearch: boolean;
  /** True when the model is eligible for open-weight filtering (includes restricted open weights). */
  isOpenWeightFilterEligible: boolean;
  /** Human-readable summary label preserving the original license string when present. */
  label: string;
  /** Concise disclosure explaining what is verified vs. what requires upstream review. */
  note: string;
}

export interface CanonicalLifecycleInfo {
  /** Normalized lifecycle key, or 'unknown' when no status or flag is recorded. */
  key: ModelLifecycleKey | 'unknown';
  /** Raw lifecycle status string from the catalog, if any. */
  rawStatus: string | null;
  /** True for active or preview models. */
  isActive: boolean;
  /** True for legacy, deprecated, retired, superseded, or archived models. */
  isInactive: boolean;
  /** True when no lifecycle status or deprecation/archive flag is present. */
  isUnknown: boolean;
}

const STRICT_PERMISSIVE_LICENSE_PATTERN =
  /^(?:open[- ]?weights\s*\(\s*)?(?:apache[- ]?2(?:\.0)?|mit(?:\s+license)?|bsd[- ]?[23][- ]?clause|isc)(?:\s*\))?$/i;

const NON_COMMERCIAL_OR_RESEARCH_PATTERN =
  /(non[- ]?commercial|cc[- ]?by[- ]?nc|research|non[- ]?production)/i;

const KNOWN_OPEN_NON_COMMERCIAL_PATTERN =
  /(?:cc[- ]?by[- ]?nc|open[- ]?weights|mistral\s+(?:research|non[- ]?production)|qwen\s+research|minimax\s+non[- ]?commercial)/i;

const CLOSED_LICENSE_PATTERN =
  /^(?:(?:proprietary|closed|closed[- ]?source|api[- ]?only)\b|commercial$)/i;

const UNKNOWN_LICENSE_PATTERN = /^(?:unknown|unspecified|n\/a|none|tbd)$/i;

const BARE_OPEN_WEIGHTS_PATTERN = /^open[- ]?weights?$/i;

const KNOWN_OPEN_CUSTOM_PATTERN =
  /(?:modified\s+mit|community\s+license|gemma\s+terms\s+of\s+use|open[- ]?weights|openmdw|qwen\s+license\s+agreement|deepseek\s+model\s+license)/i;

const INACTIVE_LIFECYCLE_KEYS = new Set<ModelLifecycleKey>([
  'legacy',
  'deprecated',
  'retired',
  'superseded',
  'archived',
]);

/**
 * Conservative canonical license classifier (P02-04).
 *
 * Preserves the original license label, separates weight accessibility from
 * commercial rights, and defaults unrecognized or missing entries to `unknown`
 * rather than inferring permissive or commercial rights without evidence.
 */
export function classifyCanonicalLicense(
  licenseLabel: string | null | undefined,
  weightAccessFlag?: 'Open' | 'Closed' | boolean | null
): CanonicalLicenseInfo {
  const trimmed = typeof licenseLabel === 'string' ? licenseLabel.trim() : '';
  const explicitWeight: CanonicalWeightAccess | null =
    weightAccessFlag === 'Open' || weightAccessFlag === true
      ? 'open'
      : weightAccessFlag === 'Closed' || weightAccessFlag === false
        ? 'closed'
        : null;

  // 1. Missing or explicitly unknown license label -> conservative unknown
  if (!trimmed || UNKNOWN_LICENSE_PATTERN.test(trimmed)) {
    return {
      rawLicense: trimmed || null,
      category: 'unknown',
      weightAccess: explicitWeight ?? 'unknown',
      commercialUse: 'unknown',
      selfHostable: explicitWeight === 'closed' ? 'no' : 'unknown',
      nonCommercialOrResearch: false,
      isOpenWeightFilterEligible: false,
      label: 'License unknown (Unverified)',
      note: 'Catalog does not list a verified license for this model. Treated conservatively: do not assume weights are downloadable or commercially self-hostable.',
    };
  }

  // 2. Explicit closed / proprietary / API-only labels (checked before non-commercial so "Proprietary Research" stays closed)
  if (CLOSED_LICENSE_PATTERN.test(trimmed)) {
    const isNonComm = NON_COMMERCIAL_OR_RESEARCH_PATTERN.test(trimmed);
    return {
      rawLicense: trimmed,
      category: 'closed',
      weightAccess: 'closed',
      commercialUse: isNonComm ? 'non_commercial' : 'unknown',
      selfHostable: 'no',
      nonCommercialOrResearch: isNonComm,
      isOpenWeightFilterEligible: false,
      label: isNonComm ? `${trimmed} (API-only — Non-Commercial / Research)` : `${trimmed} (API-only)`,
      note: isNonComm
        ? `Proprietary or closed-weight license (${trimmed}) with non-commercial or research restrictions; weights cannot be self-hosted.`
        : 'Proprietary or closed-weight models cannot be self-hosted. Use this view only to compare this model’s API spend against your own open-weight infrastructure budget.',
    };
  }

  // 3. Explicit non-commercial / research / non-production restrictions (check before permissive)
  if (NON_COMMERCIAL_OR_RESEARCH_PATTERN.test(trimmed)) {
    const hasOpenWeightEvidence =
      KNOWN_OPEN_NON_COMMERCIAL_PATTERN.test(trimmed) || explicitWeight === 'open';
    if (hasOpenWeightEvidence) {
      return {
        rawLicense: trimmed,
        category: 'open_restricted',
        weightAccess: 'open',
        commercialUse: 'non_commercial',
        selfHostable: 'yes_restricted',
        nonCommercialOrResearch: true,
        isOpenWeightFilterEligible: true,
        label: `${trimmed} (Restricted — Non-Commercial / Research)`,
        note: `Catalog license (${trimmed}) indicates non-commercial, research, or non-production restrictions. Confirm commercial rights before self-hosting in production.`,
      };
    }
    return {
      rawLicense: trimmed,
      category: 'unknown',
      weightAccess: explicitWeight ?? 'unknown',
      commercialUse: 'non_commercial',
      selfHostable: explicitWeight === 'closed' ? 'no' : 'unknown',
      nonCommercialOrResearch: true,
      isOpenWeightFilterEligible: false,
      label: `${trimmed} (Restricted — Unverified for self-hosting)`,
      note: `Catalog license (${trimmed}) indicates non-commercial or research restrictions without verified downloadable weights. Treated conservatively.`,
    };
  }

  // 4. Unmodified OSI permissive open-weight licenses (Apache-2.0, MIT, BSD, ISC)
  // Guard: if catalog explicitly flags weightAccess as Closed, do not claim open weights or fall into open_restricted.
  if (STRICT_PERMISSIVE_LICENSE_PATTERN.test(trimmed)) {
    if (explicitWeight !== 'closed') {
      return {
        rawLicense: trimmed,
        category: 'open_permissive',
        weightAccess: 'open',
        commercialUse: 'permitted',
        selfHostable: 'yes_permissive',
        nonCommercialOrResearch: false,
        isOpenWeightFilterEligible: true,
        label: `${trimmed} (Open weights — Permissive)`,
        note: `Catalog lists ${trimmed}. Permissive open weights still require verifying upstream notice/attribution terms and actual hardware/VRAM compatibility before deployment.`,
      };
    }
    return {
      rawLicense: trimmed,
      category: 'unknown',
      weightAccess: 'closed',
      commercialUse: 'unknown',
      selfHostable: 'no',
      nonCommercialOrResearch: false,
      isOpenWeightFilterEligible: false,
      label: `${trimmed} (Unverified for self-hosting)`,
      note: `Catalog lists "${trimmed}" alongside closed weight access. Treated conservatively: verify whether weights are publicly downloadable before assuming self-hosting rights.`,
    };
  }

  // 5. Known custom / community / modified open-weight licenses
  const matchesKnownOpenCustom = KNOWN_OPEN_CUSTOM_PATTERN.test(trimmed);
  if (matchesKnownOpenCustom || explicitWeight === 'open') {
    const termsUnspecified = BARE_OPEN_WEIGHTS_PATTERN.test(trimmed) || !matchesKnownOpenCustom;
    return {
      rawLicense: trimmed,
      category: 'open_restricted',
      weightAccess: 'open',
      commercialUse: termsUnspecified ? 'unknown' : 'restricted',
      selfHostable: 'yes_restricted',
      nonCommercialOrResearch: false,
      isOpenWeightFilterEligible: true,
      label: `${trimmed} (Open weights — Custom / Restricted Terms)`,
      note: `Catalog lists ${trimmed}, which carries custom, community, attribution, acceptable-use, or unspecified terms rather than a standard permissive OSI license. Verify commercial self-hosting rights and hardware compatibility before deploying.`,
    };
  }

  // 6. Fallback for unrecognized custom license strings without open-weight verification -> conservative unknown
  return {
    rawLicense: trimmed,
    category: 'unknown',
    weightAccess: explicitWeight ?? 'unknown',
    commercialUse: 'unknown',
    selfHostable: explicitWeight === 'closed' ? 'no' : 'unknown',
    nonCommercialOrResearch: false,
    isOpenWeightFilterEligible: false,
    label: `${trimmed} (Unverified for self-hosting)`,
    note: `Catalog lists "${trimmed}" without verified open-weight access. Treated conservatively: verify whether weights are publicly downloadable and licensed for commercial self-hosting.`,
  };
}

/**
 * Canonical lifecycle normalizer (P02-04).
 *
 * Wraps `getModelLifecycleKey` from `catalogClient.ts`, preserves unknown
 * lifecycle states explicitly instead of assuming `active`, and never marks
 * records flagged `archived`, `deprecated`, or `active: false` as active.
 */
export function normalizeCanonicalLifecycle(
  model: CatalogLifecycleRecord | null | undefined
): CanonicalLifecycleInfo {
  const rawStatus = catalogLifecycleStatus(model);
  const key = getModelLifecycleKey(model);

  if (key && INACTIVE_LIFECYCLE_KEYS.has(key)) {
    return {
      key,
      rawStatus,
      isActive: false,
      isInactive: true,
      isUnknown: false,
    };
  }
  if (model?.archived === true) {
    return {
      key: 'archived',
      rawStatus,
      isActive: false,
      isInactive: true,
      isUnknown: false,
    };
  }
  if (model?.deprecated === true) {
    return {
      key: 'deprecated',
      rawStatus,
      isActive: false,
      isInactive: true,
      isUnknown: false,
    };
  }
  if (model?.active === false) {
    return {
      key: 'unknown',
      rawStatus,
      isActive: false,
      isInactive: true,
      isUnknown: true,
    };
  }
  if (!key) {
    return {
      key: 'unknown',
      rawStatus,
      isActive: false,
      isInactive: false,
      isUnknown: true,
    };
  }
  return {
    key,
    rawStatus,
    isActive: true,
    isInactive: false,
    isUnknown: false,
  };
}
