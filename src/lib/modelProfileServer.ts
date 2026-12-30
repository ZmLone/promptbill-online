import fs from 'node:fs';
import path from 'node:path';
import { buildProfile } from './modelProfile.mjs';
import type { CatalogModel } from './catalog';

export interface QuoteBand {
  above: number;
  inclusive?: boolean;
  input: number;
  output: number;
  read?: number;
  writes?: Record<string, number>;
}

export interface ScheduledQuote {
  effectiveFrom: string;
  until?: string | null;
  url: string;
  standard: QuoteBand[];
  batch?: QuoteBand[];
}

export interface DirectQuote {
  url: string;
  currency: string;
  unit: string;
  scope: string;
  validThrough?: string;
  standard: QuoteBand[];
  batch?: QuoteBand[];
  scheduledQuotes?: ScheduledQuote[];
}

export interface TimeWindow {
  name: string;
  utcRanges: string[];
  days: string;
  url: string;
}

export interface RegionalOffer {
  region: string;
  serviceTier?: string;
  currency: string;
  input: number;
  output: number;
  read?: number;
  url: string;
}

export interface DeprecatedParameter {
  parameters: string[];
  effectiveDate: string;
  behavior: string;
  url: string;
}

export interface UsageTier {
  tier: string;
  rpm?: number | null;
  tpm?: number | null;
  rpd?: number | null;
  tpd?: number | null;
  batchQueue?: number | null;
}

export interface RequestExample {
  method: string;
  path: string;
  documentation: string;
  body: Record<string, unknown>;
}

export interface DirectSpecProfile {
  apiId: string;
  url: string;
  context: number;
  outputLimit?: number | null;
  outputLimitMode?: 'fixed' | 'shared_with_context' | 'not_applicable' | 'unknown';
  longDecodeLimit?: number | null;
  snapshot?: string;
  cutoff?: string;
  knowledgeCutoff?: string;
  inputs?: string[];
  outputs?: string[];
  tools?: boolean;
  jsonSchema?: boolean;
  usageTiers?: UsageTier[];
  note?: string;
  quote?: DirectQuote;
  timeWindows?: TimeWindow[];
  regionalOffers?: RegionalOffer[];
  deprecatedParameters?: DeprecatedParameter[];
  example?: RequestExample;
}

export interface VendorEvaluation {
  name: string;
  value: number;
  unit: string;
  direction?: 'higher' | 'lower';
  reportedBy: string;
  type?: string;
  method: string;
  url: string;
  date: string;
}

export interface IndependentBenchmark {
  name: string;
  value: number;
  unit: string;
  direction?: 'higher' | 'lower';
  reportedBy: string;
  method: string;
  conditions: string;
  samples: number;
  url: string;
  date: string;
}

export interface UnitOffer {
  index: number;
  metric: string;
  amount: number;
  unit: string;
  source: string;
  tier: string;
  from: string;
  until: string | null;
  conditions?: Array<{ kind?: string; label?: string } | string> | string | null;
}

export interface TariffOverride {
  kind: string;
  boundary?: number | string;
  start?: string;
  end?: string;
  prices?: Record<string, string | number | null>;
}

export interface RouterTariff {
  base: Record<string, string | number | null>;
  overrides?: TariffOverride[];
}

export interface RouterRouteSummary {
  host: string;
  tag: string;
  tier?: string | null;
  statusCode: number;
  quantization?: string | null;
  context: number;
  maxInput?: number | null;
  maxOutput?: number | null;
  parameters?: string[];
  tariff: RouterTariff;
  uptimePercent?: { day?: number; halfHour?: number; fiveMinutes?: number };
  observed: string;
  review: string[];
}

export interface RouterInfo {
  id: string;
  revision: string;
  listedUnix?: number | null;
  inputs?: string[];
  outputs?: string[];
  tokenizer?: string | null;
  routerContext?: number | null;
  routerOutputLimit?: number | null;
  parameters?: string[];
  apiPaths?: string[];
  reasoning?: {
    mandatory?: boolean;
    default_enabled?: boolean;
    supported_efforts?: string[];
    default_effort?: string | null;
  } | null;
  routerExpiry?: string | null;
  reportedCutoff?: string | null;
  weightsId?: string | null;
  reportedOpenWeight?: boolean | null;
  tariff: RouterTariff;
  batch?: { id: string; revision: string; tariff: RouterTariff } | null;
  variableRate?: boolean;
  url: string;
}

export interface GatewayListing {
  source: string;
  blob: string;
  gateway: string;
  listing: string;
  baseModel?: string | null;
  lastReportedRelease?: string | null;
  status?: string | null;
}

export interface InactiveRouteNotice {
  host: string;
  inactiveSince: string;
  url: string;
}

export interface ScopedClaim {
  slug: string;
  endpoint: string;
  version: string;
  field: string;
  value: string | number | boolean | null;
  currency?: string;
  unit?: string;
  condition?: string | null;
  source: string;
  checked: string;
  status: string;
  authority: string;
}

export interface ModelIntelligenceProfile {
  slug: string;
  modality: string;
  observed: string;
  direct?: DirectSpecProfile;
  release?: { date: string; url: string; apiId?: string };
  availability?: { status: string; url: string };
  license?: { name: string; scope?: string; url: string };
  shutdown?: { date: string; url: string; replacementId?: string };
  earliestShutdown?: { date: string; url: string; replacementId?: string };
  redirect?: { replacementId: string; effective?: string; url: string };
  identityReview?: string;
  routeReview?: { resolvedListing?: string; action?: string; url: string };
  priceFloors?: { url: string; note?: string; [key: string]: unknown };
  decisionRate?: { url: string; note?: string; [key: string]: unknown };
  evaluations?: VendorEvaluation[];
  independentBenchmarks?: IndependentBenchmark[];
  unitOffers: UnitOffer[];
  router?: RouterInfo;
  routes?: RouterRouteSummary[];
  routeSource?: string;
  gateway?: GatewayListing;
  inactiveRoute?: InactiveRouteNotice;
  claims: ScopedClaim[];
}

export interface BenchmarkPeerRow {
  slug: string;
  name: string;
  provider: string;
  value: number;
  date: string;
  reportedBy: string;
  method: string;
  url: string;
  isCurrent: boolean;
}

export interface CompatibleBenchmarkGroup {
  benchmark: string;
  unit: string;
  direction: 'higher' | 'lower';
  rows: BenchmarkPeerRow[];
}

export interface ModelLineage {
  previousVersions: CatalogModel[];
  sameFamily: CatalogModel[];
  successor: CatalogModel | null;
}

interface RawModelEntry {
  slug: string;
  name: string;
  provider: string;
  modality: string;
  releaseDate?: string | null;
  structuredRates?: unknown[];
  hostingEndpoints?: Array<{
    host: string;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    cachedInputPer1M?: number | null;
  }>;
  pricingUnit?: string;
}

interface DirectFile {
  observed: string;
  entries: Record<string, Record<string, unknown>>;
}

interface RouterFile {
  observed: string;
  source: string;
  entries: Record<string, Record<string, unknown>>;
}

interface GatewaysFile {
  observed: string;
  gateway: Record<string, GatewayListing>;
  withdrawn: Record<string, InactiveRouteNotice>;
}

interface ServerStore {
  rawBySlug: Map<string, RawModelEntry>;
  direct: DirectFile;
  router: RouterFile;
  gateways: GatewaysFile;
  claimsBySlug: Map<string, ScopedClaim[]>;
  profileCache: Map<string, ModelIntelligenceProfile>;
  evalIndex: Map<string, Array<{ slug: string; eval: VendorEvaluation }>>;
  apiIdToSlug: Map<string, string>;
}

let cachedStore: ServerStore | null = null;

function readJson<T>(relPath: string): T {
  const fullPath = path.join(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function getStore(): ServerStore {
  if (cachedStore) return cachedStore;
  const models = readJson<RawModelEntry[]>('src/data/models.json');
  const direct = readJson<DirectFile>('src/data/modelProfiles/direct-2026-12-29.json');
  const router = readJson<RouterFile>('src/data/modelProfiles/router-2026-12-29.json');
  const gateways = readJson<GatewaysFile>('src/data/modelProfiles/gateways-2026-12-29.json');
  const claims = readJson<ScopedClaim[]>('src/data/modelProfiles/claims-2026-12-29.json');

  const rawBySlug = new Map<string, RawModelEntry>();
  for (const m of models) rawBySlug.set(m.slug, m);

  const claimsBySlug = new Map<string, ScopedClaim[]>();
  for (const c of claims) {
    const arr = claimsBySlug.get(c.slug);
    if (arr) arr.push(c);
    else claimsBySlug.set(c.slug, [c]);
  }

  const evalIndex = new Map<string, Array<{ slug: string; eval: VendorEvaluation }>>();
  const apiIdToSlug = new Map<string, string>();
  for (const [slug, entry] of Object.entries(direct.entries)) {
    const dSpec = entry.direct as { apiId?: string } | undefined;
    if (dSpec?.apiId && !apiIdToSlug.has(dSpec.apiId)) {
      apiIdToSlug.set(dSpec.apiId, slug);
    }
    const evals = entry.evaluations as VendorEvaluation[] | undefined;
    if (Array.isArray(evals)) {
      for (const ev of evals) {
        const key = `${ev.name}||${ev.unit}`;
        const list = evalIndex.get(key);
        if (list) list.push({ slug, eval: ev });
        else evalIndex.set(key, [{ slug, eval: ev }]);
      }
    }
  }

  cachedStore = {
    rawBySlug,
    direct,
    router,
    gateways,
    claimsBySlug,
    profileCache: new Map(),
    evalIndex,
    apiIdToSlug,
  };
  return cachedStore;
}

/**
 * Server-only single-slug projection of verified Stage 9E evidence.
 * Never import this module from a client component.
 */
export function getModelIntelligenceProfile(slug: string): ModelIntelligenceProfile | null {
  const store = getStore();
  const cached = store.profileCache.get(slug);
  if (cached) return cached;

  const raw = store.rawBySlug.get(slug);
  if (!raw) return null;

  const built = buildProfile(raw, store.direct, store.router) as Omit<
    ModelIntelligenceProfile,
    'gateway' | 'inactiveRoute' | 'claims'
  >;

  const profile: ModelIntelligenceProfile = {
    ...built,
    ...(store.gateways.gateway[slug] ? { gateway: store.gateways.gateway[slug] } : {}),
    ...(store.gateways.withdrawn[slug] ? { inactiveRoute: store.gateways.withdrawn[slug] } : {}),
    claims: store.claimsBySlug.get(slug) ?? [],
  };

  store.profileCache.set(slug, profile);
  return profile;
}

/**
 * Returns strictly compatible cross-model benchmark peer groups matched by
 * identical benchmark name and unit. Never averages or mixes unlike benchmarks.
 */
export function getCompatibleBenchmarkPeers(
  slug: string,
  maxBenchmarks = 6,
  maxPeersPerBenchmark = 6,
): CompatibleBenchmarkGroup[] {
  const store = getStore();
  const profile = getModelIntelligenceProfile(slug);
  const evals = profile?.evaluations ?? [];
  if (evals.length === 0) return [];

  const groups: CompatibleBenchmarkGroup[] = [];
  const seenKeys = new Set<string>();

  for (const ev of evals) {
    const key = `${ev.name}||${ev.unit}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const matches = store.evalIndex.get(key) ?? [];
    if (matches.length < 2) continue;

    // Keep the most recent row per model slug for this exact benchmark + unit
    const latestBySlug = new Map<string, VendorEvaluation>();
    for (const m of matches) {
      const prev = latestBySlug.get(m.slug);
      if (!prev || m.eval.date > prev.date) latestBySlug.set(m.slug, m.eval);
    }
    if (latestBySlug.size < 2) continue;

    const direction: 'higher' | 'lower' = ev.direction === 'lower' ? 'lower' : 'higher';
    const sorted = [...latestBySlug.entries()]
      .map(([rowSlug, rowEval]) => {
        const meta = store.rawBySlug.get(rowSlug);
        return {
          slug: rowSlug,
          name: meta?.name ?? rowSlug,
          provider: meta?.provider ?? 'Unknown',
          value: rowEval.value,
          date: rowEval.date,
          reportedBy: rowEval.reportedBy,
          method: rowEval.method,
          url: rowEval.url,
          isCurrent: rowSlug === slug,
        };
      })
      .sort((a, b) => (direction === 'lower' ? a.value - b.value : b.value - a.value));

    const currentIdx = sorted.findIndex((r) => r.isCurrent);
    let selected = sorted.slice(0, maxPeersPerBenchmark);
    if (currentIdx >= maxPeersPerBenchmark) {
      selected = [...sorted.slice(0, maxPeersPerBenchmark - 1), sorted[currentIdx]];
    }

    groups.push({
      benchmark: ev.name,
      unit: ev.unit,
      direction,
      rows: selected,
    });
    if (groups.length >= maxBenchmarks) break;
  }

  return groups;
}

export function getModelLineage(
  model: CatalogModel,
  allModels: CatalogModel[],
  profile?: ModelIntelligenceProfile | null,
): ModelLineage {
  const store = getStore();
  const previousVersions = allModels
    .filter((m) => m.slug !== model.slug && m.successorSlug === model.slug)
    .slice(0, 6);

  const sameFamily = model.family
    ? allModels
        .filter(
          (m) =>
            m.slug !== model.slug &&
            m.providerSlug === model.providerSlug &&
            m.family === model.family &&
            !previousVersions.some((p) => p.slug === m.slug),
        )
        .sort((a, b) => {
          const aDate = a.releaseDate ?? '';
          const bDate = b.releaseDate ?? '';
          return bDate.localeCompare(aDate) || (a.rank ?? 9999) - (b.rank ?? 9999);
        })
        .slice(0, 6)
    : [];

  let successor: CatalogModel | null = null;
  const candidateIds = [
    profile?.shutdown?.replacementId,
    profile?.redirect?.replacementId,
    model.successorSlug,
    profile?.earliestShutdown?.replacementId,
  ].filter((x): x is string => Boolean(x));

  for (const cid of candidateIds) {
    const resolvedSlug =
      allModels.find((m) => m.slug === cid)?.slug ?? store.apiIdToSlug.get(cid) ?? null;
    if (resolvedSlug && resolvedSlug !== model.slug) {
      successor = allModels.find((m) => m.slug === resolvedSlug) ?? null;
      if (successor) break;
    }
  }

  return { previousVersions, sameFamily, successor };
}

/**
 * Selects same-modality alternatives:
 * - Scored text models: closest active benchmark peers.
 * - Unscored text models: active text models closest in 3:1 blended price.
 * - Non-text models (image, video, audio, embedding): active same-modality peers.
 */
export function getModalityAwareAlternatives(
  model: CatalogModel,
  allModels: CatalogModel[],
  limit = 8,
): CatalogModel[] {
  const isActive = (m: CatalogModel) => {
    const st = (m.lifecycleStatus ?? m.status ?? 'Active').toLowerCase();
    return st === 'active' || st === 'preview';
  };

  if (model.modality !== 'text') {
    const sameMod = allModels.filter((m) => m.slug !== model.slug && m.modality === model.modality);
    const active = sameMod.filter(isActive);
    const pool = active.length > 0 ? active : sameMod;
    return pool
      .sort((a, b) => {
        const aHasP = a.inputPer1M !== null || a.outputPer1M !== null ? 1 : 0;
        const bHasP = b.inputPer1M !== null || b.outputPer1M !== null ? 1 : 0;
        return (
          bHasP - aHasP ||
          (a.providerSlug === model.providerSlug ? 0 : 1) -
            (b.providerSlug === model.providerSlug ? 0 : 1) ||
          a.name.localeCompare(b.name)
        );
      })
      .slice(0, limit);
  }

  const textPool = allModels.filter((m) => m.slug !== model.slug && m.modality === 'text');
  const activeText = textPool.filter(isActive);
  const pool = activeText.length >= limit ? activeText : textPool;

  if (model.score !== null) {
    return pool
      .filter((m) => m.score !== null)
      .sort((a, b) => Math.abs(a.score! - model.score!) - Math.abs(b.score! - model.score!))
      .slice(0, limit);
  }

  const modelBlend =
    model.inputPer1M !== null && model.outputPer1M !== null
      ? (3 * model.inputPer1M + model.outputPer1M) / 4
      : null;

  if (modelBlend !== null) {
    return pool
      .filter((m) => m.inputPer1M !== null && m.outputPer1M !== null)
      .sort((a, b) => {
        const ab = (3 * a.inputPer1M! + a.outputPer1M!) / 4;
        const bb = (3 * b.inputPer1M! + b.outputPer1M!) / 4;
        return Math.abs(ab - modelBlend) - Math.abs(bb - modelBlend);
      })
      .slice(0, limit);
  }

  return pool.slice(0, limit);
}
