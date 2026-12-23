// Pure filtering, deterministic sorting, and validated URL state engine
// for the /models directory (P03 Task 2).
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import type { CanonicalEntityKind } from './canonicalIdentity.ts';
import {
  findMatchedAlias,
  getModelStatusBadge,
} from './catalogClient.ts';
import {
  compareNullableMetric,
  type CanonicalLifecycleKeyOrUnknown,
  type InputModalityFilterKey,
  type OutputModalityFilterKey,
} from './discoveryFoundation.ts';
import type { DirectoryModel } from './modelDirectory.ts';
import type { ModelModality } from './modelTypes.ts';
import { CANONICAL_USE_CASE_IDS, type CanonicalUseCaseId } from './modelUseCases.ts';

export type DirectoryCapabilityKey =
  | 'reasoning'
  | 'toolCall'
  | 'structuredOutput'
  | 'batch'
  | 'caching';

export type DirectoryPricingFilter =
  | 'all'
  | 'free'
  | 'under_1'
  | '1_to_5'
  | 'over_5'
  | 'missing';

export type DirectoryLicenseFilter =
  | 'all'
  | 'open_permissive'
  | 'open_restricted'
  | 'open_any'
  | 'closed'
  | 'unknown';

export type DirectorySelfHostFilter =
  | 'all'
  | 'yes_permissive'
  | 'yes_any'
  | 'no'
  | 'unknown';

export type DirectoryBenchmarkFilter =
  | 'all'
  | 'has_score'
  | 'has_coding'
  | 'has_reasoning'
  | 'missing_score';

export type DirectoryConfidenceFilter = 'all' | 'high' | 'medium' | 'low';

export type DirectoryVerificationFilter = 'all' | 'verified' | 'estimated' | 'unverified';

export type DirectorySortKey =
  | 'default'
  | 'score_desc'
  | 'cost_asc'
  | 'value_desc'
  | 'speed_desc'
  | 'context_desc'
  | 'name_asc';

export type DirectoryStatusFilter = 'all' | CanonicalLifecycleKeyOrUnknown;
export type DirectoryEntityKindFilter = 'all' | CanonicalEntityKind;

export interface DirectoryFilterState {
  q: string;
  lab: string;
  host: string;
  family: string;
  useCase: 'all' | CanonicalUseCaseId;
  modality: 'all' | ModelModality;
  inputModality: 'all' | InputModalityFilterKey;
  outputModality: 'all' | OutputModalityFilterKey;
  requiredCaps: DirectoryCapabilityKey[];
  minContext: number;
  pricing: DirectoryPricingFilter;
  license: DirectoryLicenseFilter;
  selfHost: DirectorySelfHostFilter;
  status: DirectoryStatusFilter;
  entityKind: DirectoryEntityKindFilter;
  benchmarks: DirectoryBenchmarkFilter;
  confidence: DirectoryConfidenceFilter;
  verification: DirectoryVerificationFilter;
  sort: DirectorySortKey;
}

export const DEFAULT_DIRECTORY_FILTERS: DirectoryFilterState = {
  q: '',
  lab: 'all',
  host: 'all',
  family: 'all',
  useCase: 'all',
  modality: 'all',
  inputModality: 'all',
  outputModality: 'all',
  requiredCaps: [],
  minContext: 0,
  pricing: 'all',
  license: 'all',
  selfHost: 'all',
  status: 'all',
  entityKind: 'all',
  benchmarks: 'all',
  confidence: 'all',
  verification: 'all',
  sort: 'default',
};

const VALID_MODALITIES = new Set<string>(['all', 'text', 'image', 'video', 'audio', 'embedding']);
const VALID_INPUT_MODALITIES = new Set<string>(['all', 'text', 'image', 'video', 'audio']);
const VALID_OUTPUT_MODALITIES = new Set<string>(['all', 'text', 'image', 'video', 'audio', 'embedding', 'reranking']);
const VALID_CAPS = new Set<string>(['reasoning', 'toolCall', 'structuredOutput', 'batch', 'caching']);
const VALID_PRICING = new Set<string>(['all', 'free', 'under_1', '1_to_5', 'over_5', 'missing']);
const VALID_LICENSES = new Set<string>(['all', 'open_permissive', 'open_restricted', 'open_any', 'closed', 'unknown']);
const VALID_SELF_HOST = new Set<string>(['all', 'yes_permissive', 'yes_any', 'no', 'unknown']);
const VALID_STATUS = new Set<string>(['all', 'active', 'preview', 'legacy', 'deprecated', 'retired', 'superseded', 'archived', 'unknown']);
const VALID_ENTITY_KINDS = new Set<string>(['all', 'canonical_model', 'version_snapshot', 'router_meta', 'gateway_listing', 'free_offer']);
const VALID_BENCHMARKS = new Set<string>(['all', 'has_score', 'has_coding', 'has_reasoning', 'missing_score']);
const VALID_CONFIDENCE = new Set<string>(['all', 'high', 'medium', 'low']);
const VALID_VERIFICATION = new Set<string>(['all', 'verified', 'estimated', 'unverified']);
const VALID_SORTS = new Set<string>(['default', 'score_desc', 'cost_asc', 'value_desc', 'speed_desc', 'context_desc', 'name_asc']);
const VALID_USE_CASES = new Set<string>(['all', ...CANONICAL_USE_CASE_IDS]);
const VALID_MIN_CONTEXTS = new Set<number>([0, 32_000, 128_000, 200_000, 1_000_000]);

const KNOWN_QUERY_KEYS = new Set<string>([
  'q',
  'lab',
  'provider',
  'host',
  'family',
  'useCase',
  'modality',
  'in',
  'out',
  'caps',
  'minCtx',
  'pricing',
  'license',
  'access',
  'selfHost',
  'status',
  'kind',
  'benchmarks',
  'confidence',
  'verification',
  'sort',
  'page',
]);

export interface ParsedDirectoryParams {
  state: DirectoryFilterState;
  ignoredParams: string[];
  hadParams: boolean;
}

export function parseDirectorySearchParams(
  search: string | URLSearchParams,
  validOptions?: {
    labs?: ReadonlySet<string>;
    hosts?: ReadonlySet<string>;
    families?: ReadonlySet<string>;
  },
): ParsedDirectoryParams {
  const rawString = typeof search === 'string' ? search : search.toString();
  if (rawString.length > 2048) {
    return {
      state: { ...DEFAULT_DIRECTORY_FILTERS, requiredCaps: [] },
      ignoredParams: ['__query__'],
      hadParams: true,
    };
  }

  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const state: DirectoryFilterState = { ...DEFAULT_DIRECTORY_FILTERS, requiredCaps: [] };
  const ignoredParams: string[] = [];
  const hadParams = Array.from(params.keys()).length > 0;

  for (const key of new Set(params.keys())) {
    if (!KNOWN_QUERY_KEYS.has(key)) {
      ignoredParams.push(key);
    }
  }

  const single = (key: string): string | null => {
    const all = params.getAll(key);
    if (all.length === 0) return null;
    if (all.length > 1) {
      ignoredParams.push(key);
      return null;
    }
    return all[0].trim();
  };

  const qVal = single('q');
  if (qVal !== null) {
    state.q = qVal.slice(0, 160);
  }

  // Support both `lab` and legacy `provider` alias
  const labVal = single('lab') ?? single('provider');
  if (labVal && labVal !== 'all') {
    const slug = labVal.toLowerCase();
    if (/^[a-z0-9-]+$/.test(slug) && (!validOptions?.labs || validOptions.labs.has(slug))) {
      state.lab = slug;
    } else {
      ignoredParams.push(params.has('lab') ? 'lab' : 'provider');
    }
  }

  const hostVal = single('host');
  if (hostVal && hostVal !== 'all') {
    const slug = hostVal.toLowerCase();
    if (/^[a-z0-9-]+$/.test(slug) && (!validOptions?.hosts || validOptions.hosts.has(slug))) {
      state.host = slug;
    } else {
      ignoredParams.push('host');
    }
  }

  const familyVal = single('family');
  if (familyVal && familyVal !== 'all') {
    const slug = familyVal.toLowerCase();
    if (/^[a-z0-9-]+$/.test(slug) && (!validOptions?.families || validOptions.families.has(slug))) {
      state.family = slug;
    } else {
      ignoredParams.push('family');
    }
  }

  const useCaseVal = single('useCase');
  if (useCaseVal) {
    if (VALID_USE_CASES.has(useCaseVal)) {
      state.useCase = useCaseVal as DirectoryFilterState['useCase'];
    } else {
      ignoredParams.push('useCase');
    }
  }

  const modalityVal = single('modality');
  if (modalityVal) {
    if (VALID_MODALITIES.has(modalityVal)) {
      state.modality = modalityVal as DirectoryFilterState['modality'];
    } else {
      ignoredParams.push('modality');
    }
  }

  const inVal = single('in');
  if (inVal) {
    if (VALID_INPUT_MODALITIES.has(inVal)) {
      state.inputModality = inVal as DirectoryFilterState['inputModality'];
    } else {
      ignoredParams.push('in');
    }
  }

  const outVal = single('out');
  if (outVal) {
    if (VALID_OUTPUT_MODALITIES.has(outVal)) {
      state.outputModality = outVal as DirectoryFilterState['outputModality'];
    } else {
      ignoredParams.push('out');
    }
  }

  const capsVal = single('caps');
  if (capsVal) {
    const parts = capsVal.split(',').map((s) => s.trim()).filter(Boolean);
    const valid: DirectoryCapabilityKey[] = [];
    let hadInvalidCap = false;
    for (const part of parts) {
      if (VALID_CAPS.has(part)) {
        if (!valid.includes(part as DirectoryCapabilityKey)) {
          valid.push(part as DirectoryCapabilityKey);
        }
      } else {
        hadInvalidCap = true;
      }
    }
    state.requiredCaps = valid;
    if (hadInvalidCap) ignoredParams.push('caps');
  }

  const minCtxVal = single('minCtx');
  if (minCtxVal) {
    const parsed = Number(minCtxVal);
    if (Number.isInteger(parsed) && VALID_MIN_CONTEXTS.has(parsed)) {
      state.minContext = parsed;
    } else {
      ignoredParams.push('minCtx');
    }
  }

  const pricingVal = single('pricing');
  if (pricingVal) {
    if (VALID_PRICING.has(pricingVal)) {
      state.pricing = pricingVal as DirectoryPricingFilter;
    } else {
      ignoredParams.push('pricing');
    }
  }

  // Support canonical `license` and legacy `access` (`Open`/`Closed`/`Unknown`)
  const licenseVal = single('license');
  const legacyAccess = single('access');
  if (licenseVal) {
    if (VALID_LICENSES.has(licenseVal)) {
      state.license = licenseVal as DirectoryLicenseFilter;
    } else {
      ignoredParams.push('license');
    }
  } else if (legacyAccess) {
    if (legacyAccess === 'Open') state.license = 'open_any';
    else if (legacyAccess === 'Closed') state.license = 'closed';
    else if (legacyAccess === 'Unknown') state.license = 'unknown';
    else if (legacyAccess === 'all') state.license = 'all';
    else ignoredParams.push('access');
  }

  const selfHostVal = single('selfHost');
  if (selfHostVal) {
    if (VALID_SELF_HOST.has(selfHostVal)) {
      state.selfHost = selfHostVal as DirectorySelfHostFilter;
    } else {
      ignoredParams.push('selfHost');
    }
  }

  const statusVal = single('status');
  if (statusVal) {
    if (VALID_STATUS.has(statusVal)) {
      state.status = statusVal as DirectoryStatusFilter;
    } else {
      ignoredParams.push('status');
    }
  }

  const kindVal = single('kind');
  if (kindVal) {
    if (VALID_ENTITY_KINDS.has(kindVal)) {
      state.entityKind = kindVal as DirectoryEntityKindFilter;
    } else {
      ignoredParams.push('kind');
    }
  }

  const benchVal = single('benchmarks');
  if (benchVal) {
    if (VALID_BENCHMARKS.has(benchVal)) {
      state.benchmarks = benchVal as DirectoryBenchmarkFilter;
    } else {
      ignoredParams.push('benchmarks');
    }
  }

  const confVal = single('confidence');
  if (confVal) {
    if (VALID_CONFIDENCE.has(confVal)) {
      state.confidence = confVal as DirectoryConfidenceFilter;
    } else {
      ignoredParams.push('confidence');
    }
  }

  const verVal = single('verification');
  if (verVal) {
    if (VALID_VERIFICATION.has(verVal)) {
      state.verification = verVal as DirectoryVerificationFilter;
    } else {
      ignoredParams.push('verification');
    }
  }

  const sortVal = single('sort');
  if (sortVal) {
    if (VALID_SORTS.has(sortVal)) {
      state.sort = sortVal as DirectorySortKey;
    } else {
      ignoredParams.push('sort');
    }
  }

  return {
    state,
    ignoredParams: Array.from(new Set(ignoredParams)),
    hadParams,
  };
}

export function buildDirectoryQueryString(state: DirectoryFilterState): string {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.lab !== 'all') params.set('lab', state.lab);
  if (state.host !== 'all') params.set('host', state.host);
  if (state.family !== 'all') params.set('family', state.family);
  if (state.useCase !== 'all') params.set('useCase', state.useCase);
  if (state.modality !== 'all') params.set('modality', state.modality);
  if (state.inputModality !== 'all') params.set('in', state.inputModality);
  if (state.outputModality !== 'all') params.set('out', state.outputModality);
  if (state.requiredCaps.length > 0) params.set('caps', state.requiredCaps.join(','));
  if (state.minContext > 0) params.set('minCtx', String(state.minContext));
  if (state.pricing !== 'all') params.set('pricing', state.pricing);
  if (state.license !== 'all') params.set('license', state.license);
  if (state.selfHost !== 'all') params.set('selfHost', state.selfHost);
  if (state.status !== 'all') params.set('status', state.status);
  if (state.entityKind !== 'all') params.set('kind', state.entityKind);
  if (state.benchmarks !== 'all') params.set('benchmarks', state.benchmarks);
  if (state.confidence !== 'all') params.set('confidence', state.confidence);
  if (state.verification !== 'all') params.set('verification', state.verification);
  if (state.sort !== 'default') params.set('sort', state.sort);
  return params.toString();
}

export function countActiveDirectoryFilters(state: DirectoryFilterState): number {
  let count = 0;
  if (state.lab !== 'all') count++;
  if (state.host !== 'all') count++;
  if (state.family !== 'all') count++;
  if (state.useCase !== 'all') count++;
  if (state.modality !== 'all') count++;
  if (state.inputModality !== 'all') count++;
  if (state.outputModality !== 'all') count++;
  count += state.requiredCaps.length;
  if (state.minContext > 0) count++;
  if (state.pricing !== 'all') count++;
  if (state.license !== 'all') count++;
  if (state.selfHost !== 'all') count++;
  if (state.status !== 'all') count++;
  if (state.entityKind !== 'all') count++;
  if (state.benchmarks !== 'all') count++;
  if (state.confidence !== 'all') count++;
  if (state.verification !== 'all') count++;
  return count;
}

function capabilitySupported(model: DirectoryModel, key: DirectoryCapabilityKey): boolean {
  // Strictly requires confirmed 'supported' — NEVER treats 'unknown' as supported.
  switch (key) {
    case 'reasoning':
      return model.reasoningState === 'supported';
    case 'toolCall':
      return model.toolCallState === 'supported';
    case 'structuredOutput':
      return model.structuredOutputState === 'supported';
    case 'batch':
      return model.batchState === 'supported';
    case 'caching':
      return model.cachingState === 'supported';
  }
}

export function filterAndSortDirectoryModels(
  models: readonly DirectoryModel[],
  state: DirectoryFilterState,
): DirectoryModel[] {
  const needle = state.q.trim().toLowerCase();

  const matched = models.filter((model) => {
    if (state.status !== 'all' && model.lifecycleKey !== state.status) {
      return false;
    }
    if (state.lab !== 'all' && model.providerSlug !== state.lab) {
      return false;
    }
    if (state.host !== 'all' && !model.servingHosts.some((h) => h.slug === state.host)) {
      return false;
    }
    if (state.family !== 'all' && model.familySlug !== state.family) {
      return false;
    }
    if (state.useCase !== 'all' && !model.useCases.includes(state.useCase)) {
      return false;
    }
    if (state.modality !== 'all' && !model.modalities.includes(state.modality)) {
      return false;
    }
    if (state.inputModality !== 'all' && !model.inputModalities.includes(state.inputModality)) {
      return false;
    }
    if (state.outputModality !== 'all' && !model.outputModalities.includes(state.outputModality)) {
      return false;
    }
    if (!state.requiredCaps.every((cap) => capabilitySupported(model, cap))) {
      return false;
    }
    if (state.minContext > 0) {
      if (model.contextTokens === null || model.contextTokens < state.minContext) {
        return false;
      }
    }
    if (state.pricing !== 'all') {
      if (state.pricing === 'free') {
        if (!model.hasVerifiedFreeOffer) return false;
      } else if (state.pricing === 'missing') {
        if (model.hasVerifiedFreeOffer) return false;
        if (model.pricingUnit === 'per_1m_tokens' && model.inputPer1M !== null && model.outputPer1M !== null) {
          return false;
        }
        if (model.pricingUnit !== 'per_1m_tokens' && model.inputPer1M !== null) {
          return false;
        }
      } else {
        // Paid token bands strictly require known non-null non-free token blended rates
        if (model.blended3to1 === null || model.hasVerifiedFreeOffer) return false;
        if (state.pricing === 'under_1' && model.blended3to1 >= 1) return false;
        if (state.pricing === '1_to_5' && (model.blended3to1 < 1 || model.blended3to1 > 5)) return false;
        if (state.pricing === 'over_5' && model.blended3to1 <= 5) return false;
      }
    }
    if (state.license !== 'all') {
      if (state.license === 'open_any') {
        if (!model.isOpenWeight) return false;
      } else if (model.licenseCategory !== state.license) {
        return false;
      }
    }
    if (state.selfHost !== 'all') {
      if (state.selfHost === 'yes_any') {
        if (model.selfHostable !== 'yes_permissive' && model.selfHostable !== 'yes_restricted') {
          return false;
        }
      } else if (model.selfHostable !== state.selfHost) {
        return false;
      }
    }
    if (state.entityKind !== 'all' && model.entityKind !== state.entityKind) {
      return false;
    }
    if (state.benchmarks !== 'all') {
      if (state.benchmarks === 'has_score' && model.score === null) return false;
      if (state.benchmarks === 'has_coding' && model.co === null) return false;
      if (state.benchmarks === 'has_reasoning' && model.re === null) return false;
      if (state.benchmarks === 'missing_score' && model.score !== null) return false;
    }
    if (state.confidence !== 'all' && model.evidenceConfidence !== state.confidence) {
      return false;
    }
    if (state.verification !== 'all') {
      if (state.verification === 'unverified') {
        if (model.evidenceStatus === 'verified' || model.evidenceStatus === 'estimated') return false;
      } else if (model.evidenceStatus !== state.verification) {
        return false;
      }
    }

    if (!needle) return true;

    const badge = getModelStatusBadge({ lifecycleStatus: model.lifecycleStatus });
    const aliasHaystack = (model.aliases ?? [])
      .map((alias) => `${alias.name ?? ''} ${alias.slug} ${alias.openrouterId ?? ''}`)
      .join(' ')
      .toLowerCase();
    const hostHaystack = model.servingHosts.map((h) => `${h.name} ${h.slug}`).join(' ').toLowerCase();
    const haystack = [
      model.name,
      model.slug,
      model.id,
      model.provider,
      model.providerSlug,
      model.family ?? '',
      model.canonicalModelKey,
      hostHaystack,
      model.lifecycleStatus ?? '',
      badge?.label ?? '',
      aliasHaystack,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(needle) || findMatchedAlias(model, needle) !== null;
  });

  // Dedupe alias rows when the canonical keeper is also matched during search
  let deduped = matched;
  if (needle) {
    const keeperByAliasSlug = new Map<string, string>();
    for (const model of matched) {
      for (const alias of model.aliases ?? []) {
        if (!keeperByAliasSlug.has(alias.slug)) keeperByAliasSlug.set(alias.slug, model.slug);
      }
    }
    const presentSlugs = new Set(matched.map((m) => m.slug));
    deduped = matched.filter((model) => {
      const keeperSlug = keeperByAliasSlug.get(model.slug);
      return !(keeperSlug && keeperSlug !== model.slug && presentSlugs.has(keeperSlug));
    });
  }

  if (state.sort === 'default') {
    return deduped;
  }

  const sorted = [...deduped];
  sorted.sort((a, b) => {
    let cmp = 0;
    if (state.sort === 'score_desc') {
      cmp = compareNullableMetric(a.score, b.score, 'desc');
    } else if (state.sort === 'cost_asc') {
      // Only compare compatible per-1M-token models; missing/non-token always sort last
      cmp = compareNullableMetric(a.blended3to1, b.blended3to1, 'asc');
    } else if (state.sort === 'value_desc') {
      cmp = compareNullableMetric(a.scorePerDollar, b.scorePerDollar, 'desc');
    } else if (state.sort === 'speed_desc') {
      cmp = compareNullableMetric(a.tokPerSec, b.tokPerSec, 'desc');
    } else if (state.sort === 'context_desc') {
      cmp = compareNullableMetric(a.contextTokens, b.contextTokens, 'desc');
    } else if (state.sort === 'name_asc') {
      cmp = a.name.localeCompare(b.name);
    }
    if (cmp !== 0) return cmp;
    return a.slug.localeCompare(b.slug);
  });

  return sorted;
}
