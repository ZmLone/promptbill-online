import type { CatalogModel } from './catalog';
import { isActivelyTrackedModel } from './catalogClient';
import { modelSupportsModality, type ModelModalities, type ModelModality, type ModelPricingUnit } from './modelTypes';

export type PriceMetricKey = 'input' | 'output';

export interface PricePoint {
  date: string; // YYYY-MM-DD
  inputPer1M: number;
  outputPer1M: number;
  source: 'archive' | 'openrouter-live' | 'catalog';
  host?: string;
}

export interface StoredModelHistory {
  id: string;
  slug: string;
  name: string;
  provider: string;
  points: PricePoint[];
}

export interface ModelHistoryRecord {
  id: string;
  slug: string;
  name: string;
  provider: string;
  modality: ModelModality;
  modalities: ModelModalities;
  pricingUnit: ModelPricingUnit;
  color: string;
  points: PricePoint[];
  startPrice: number;
  currentPrice: number;
  pctChange: number;
  lastUpdated: string;
  changeCount: number;
}

export interface OpenRouterRawModel {
  id: string;
  name?: string;
  created?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

export const REDIS_HISTORY_KEY = 'promptbill:openrouter:history:v1';
export const REDIS_META_KEY = 'promptbill:openrouter:history:meta:v1';

/**
 * Upstash REST serialization contract for the history blob (and meta key):
 *
 * WRITE (exactly one JSON.stringify):
 *   POST {KV_REST_API_URL}/set/{encodeURIComponent(key)}
 *   body: JSON.stringify(value)          <-- stored Redis string
 *   The previous `JSON.stringify(JSON.stringify(value))` stored a
 *   double-encoded JSON string; readers that parsed once got a string,
 *   treated it as an indexable record, and spread it into a
 *   character-indexed object ({"0":"{","1":"\"","2":"q"...}) which was then
 *   merged back and re-persisted, inflating the key on every cycle.
 *
 * READ (exactly one JSON.parse, plus one defensive unwrap):
 *   GET {KV_REST_API_URL}/get/{encodeURIComponent(key)}
 *   value = JSON.parse(await res.json().result)
 *   If `value` is still a string (legacy double-encoded payload), unwrap it
 *   with ONE more parse. If the result is unparseable, not a plain object,
 *   or a character-indexed artifact (keys "0","1","2",... from spreading a
 *   string), discard it and return {} — corrupted keys must never be merged
 *   back into the history map or re-persisted.
 */
export function isCharIndexedCorruption(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    '0' in value &&
    '1' in value
  );
}

/** Parse a raw Upstash `/get` result string exactly once (plus one legacy unwrap). */
export function safeJsonParse(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    let parsed: unknown = JSON.parse(raw);
    // Legacy double-encoded value: the stored string was itself JSON text.
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Guard for the history map: only a plain, non-array object passes. Anything
 * else (null, string, array, char-indexed corruption) resets to {} so the
 * caller rebuilds from live OpenRouter + catalog instead of merging garbage.
 */
export function assertPlainHistoryMap(
  value: unknown,
): Record<string, StoredModelHistory> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    isCharIndexedCorruption(value)
  ) {
    return {};
  }
  return value as Record<string, StoredModelHistory>;
}

/**
 * The full Redis history blob is ~6MB (5,959,958 bytes in production logs),
 * which exceeds Next.js's 2MB Data Cache limit — every Upstash `/get/` for
 * this key MUST use `cache: 'no-store'` and never `next: { revalidate }`.
 * These helpers additionally bound how much history we keep in memory on
 * small instances (Render free tier: 512MB): keep the first point (baseline
 * for % change) plus the most recent points, dropping the long tail.
 */
export const MAX_HISTORY_POINTS_PER_MODEL = 120;

export function trimPricePoints<T extends { date: string }>(
  points: T[],
  maxPoints: number = MAX_HISTORY_POINTS_PER_MODEL
): T[] {
  if (!Array.isArray(points) || points.length <= maxPoints) return points ?? [];
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return [sorted[0], ...sorted.slice(-(maxPoints - 1))];
}

export function trimStoredHistoryMap(
  stored: Record<string, StoredModelHistory>
): Record<string, StoredModelHistory> {
  // Defensive: a corrupted/character-indexed blob must never flow through.
  const safeStored = assertPlainHistoryMap(stored);
  const trimmed: Record<string, StoredModelHistory> = {};
  for (const [key, rec] of Object.entries(safeStored)) {
    if (!rec || !Array.isArray(rec.points) || rec.points.length === 0) continue;
    trimmed[key] = { ...rec, points: trimPricePoints(rec.points) };
  }
  return trimmed;
}

export function trimModelHistoryRecords(
  records: ModelHistoryRecord[]
): ModelHistoryRecord[] {
  return (records ?? []).map((r) => ({ ...r, points: trimPricePoints(r.points ?? []) }));
}

const PALETTE = [
  '#e11d48',
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#4f46e5',
  '#0d9488',
  '#ea580c',
  '#65a30d',
  '#0284c7',
];

const CANONICAL_PROVIDERS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  'google-gemini': 'Google',
  'google gemini': 'Google',
  deepseek: 'DeepSeek',
  mistral: 'Mistral',
  mistralai: 'Mistral',
  meta: 'Meta',
  'meta-llama': 'Meta',
  qwen: 'Qwen',
  xai: 'xAI',
  'x-ai': 'xAI',
  'x ai': 'xAI',
  cohere: 'Cohere',
  perplexity: 'Perplexity',
  amazon: 'Amazon',
  nvidia: 'NVIDIA',
  zai: 'Z.ai',
  'z-ai': 'Z.ai',
  'z ai': 'Z.ai',
  moonshotai: 'Moonshot AI',
  'moonshot-ai': 'Moonshot AI',
  'moonshot ai': 'Moonshot AI',
  minimax: 'MiniMax',
};

export function formatProviderName(rawProvider: string): string {
  const cleaned = rawProvider
    .replace(/^[~]+/, '')
    .trim()
    .toLowerCase();

  if (!cleaned) return 'Other';
  if (CANONICAL_PROVIDERS[cleaned]) return CANONICAL_PROVIDERS[cleaned];

  const hyphenNormalized = cleaned.replace(/\s+/g, '-');
  if (CANONICAL_PROVIDERS[hyphenNormalized]) {
    return CANONICAL_PROVIDERS[hyphenNormalized];
  }

  return cleaned
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

interface FlagshipArchiveSeed {
  idMatches: string[];
  pattern: RegExp;
  provider: string;
  points: Array<{ date: string; inputPer1M: number; outputPer1M: number }>;
}

const FLAGSHIP_ARCHIVE: FlagshipArchiveSeed[] = [
  {
    idMatches: ['openai/gpt-4o'],
    pattern: /gpt-4o(?!-mini)/i,
    provider: 'OpenAI',
    points: [
      { date: '2025-05-01', inputPer1M: 5.0, outputPer1M: 15.0 },
      { date: '2025-08-01', inputPer1M: 2.5, outputPer1M: 10.0 },
      { date: '2026-02-01', inputPer1M: 2.5, outputPer1M: 10.0 },
    ],
  },
  {
    idMatches: ['openai/gpt-4o-mini'],
    pattern: /gpt-4o-mini/i,
    provider: 'OpenAI',
    points: [
      { date: '2025-05-01', inputPer1M: 0.3, outputPer1M: 1.2 },
      { date: '2025-09-01', inputPer1M: 0.15, outputPer1M: 0.6 },
      { date: '2026-03-01', inputPer1M: 0.15, outputPer1M: 0.6 },
    ],
  },
  {
    idMatches: ['openai/gpt-4.1', 'openai/gpt-5'],
    pattern: /gpt-4\.1(?!-mini|-nano)|gpt-5(?!-mini|-nano)/i,
    provider: 'OpenAI',
    points: [
      { date: '2025-05-01', inputPer1M: 3.0, outputPer1M: 12.0 },
      { date: '2025-11-01', inputPer1M: 2.0, outputPer1M: 8.0 },
      { date: '2026-06-01', inputPer1M: 1.5, outputPer1M: 6.0 },
    ],
  },
  {
    idMatches: ['anthropic/claude-3-5-sonnet', 'anthropic/claude-3.7-sonnet', 'anthropic/claude-sonnet-4'],
    pattern: /claude-(3-5|3\.7|sonnet-4|sonnet-5)/i,
    provider: 'Anthropic',
    points: [
      { date: '2025-05-01', inputPer1M: 6.0, outputPer1M: 30.0 },
      { date: '2025-10-01', inputPer1M: 3.0, outputPer1M: 15.0 },
      { date: '2026-06-01', inputPer1M: 2.5, outputPer1M: 12.5 },
    ],
  },
  {
    idMatches: ['anthropic/claude-3-5-haiku', 'anthropic/claude-haiku-4'],
    pattern: /claude-(3-5|haiku)/i,
    provider: 'Anthropic',
    points: [
      { date: '2025-05-01', inputPer1M: 1.0, outputPer1M: 5.0 },
      { date: '2025-11-01', inputPer1M: 0.8, outputPer1M: 4.0 },
      { date: '2026-06-01', inputPer1M: 0.5, outputPer1M: 2.5 },
    ],
  },
  {
    idMatches: ['anthropic/claude-opus-4', 'anthropic/claude-opus-4.5', 'anthropic/claude-opus-5'],
    pattern: /claude-opus/i,
    provider: 'Anthropic',
    points: [
      { date: '2025-06-01', inputPer1M: 15.0, outputPer1M: 75.0 },
      { date: '2026-03-01', inputPer1M: 10.0, outputPer1M: 50.0 },
      { date: '2026-09-01', inputPer1M: 5.0, outputPer1M: 25.0 },
    ],
  },
  {
    idMatches: ['google/gemini-2.5-pro', 'google/gemini-pro-1.5'],
    pattern: /gemini-.*pro/i,
    provider: 'Google',
    points: [
      { date: '2025-05-01', inputPer1M: 3.5, outputPer1M: 10.5 },
      { date: '2025-10-01', inputPer1M: 1.25, outputPer1M: 10.0 },
      { date: '2026-07-01', inputPer1M: 1.25, outputPer1M: 5.0 },
    ],
  },
  {
    idMatches: ['google/gemini-2.5-flash', 'google/gemini-flash-1.5'],
    pattern: /gemini-.*flash/i,
    provider: 'Google',
    points: [
      { date: '2025-05-01', inputPer1M: 0.35, outputPer1M: 1.05 },
      { date: '2025-11-01', inputPer1M: 0.15, outputPer1M: 0.6 },
      { date: '2026-07-01', inputPer1M: 0.1, outputPer1M: 0.4 },
    ],
  },
  {
    idMatches: ['deepseek/deepseek-chat', 'deepseek/deepseek-v3', 'deepseek/deepseek-r1'],
    pattern: /deepseek/i,
    provider: 'DeepSeek',
    points: [
      { date: '2025-05-01', inputPer1M: 0.55, outputPer1M: 2.19 },
      { date: '2025-12-01', inputPer1M: 0.27, outputPer1M: 1.1 },
      { date: '2026-07-01', inputPer1M: 0.14, outputPer1M: 0.56 },
    ],
  },
  {
    idMatches: ['mistralai/mistral-large', 'mistralai/mistral-large-2411'],
    pattern: /mistral-large/i,
    provider: 'Mistral',
    points: [
      { date: '2025-05-01', inputPer1M: 4.0, outputPer1M: 12.0 },
      { date: '2025-11-01', inputPer1M: 2.0, outputPer1M: 6.0 },
      { date: '2026-06-01', inputPer1M: 1.5, outputPer1M: 4.5 },
    ],
  },
];

function roundRate(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function normalizeSlugKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^/]+\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type HistoryModel = Pick<CatalogModel,
  'id' | 'slug' | 'name' | 'provider' | 'inputPer1M' | 'outputPer1M' | 'modality' |
  'modalities' | 'pricingUnit' | 'priceHistory' | 'pricingProvenance' | 'lifecycleStatus'>;

function extractCatalogModelPoints(m: HistoryModel): PricePoint[] {
  const pointMap = new Map<string, PricePoint>();
  const rawHistory = (m as unknown as { priceHistory?: unknown }).priceHistory;

  if (Array.isArray(rawHistory)) {
    for (const entry of rawHistory) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const rawDate =
        typeof obj.date === 'string'
          ? obj.date.slice(0, 10)
          : typeof obj.timestamp === 'string'
          ? obj.timestamp.slice(0, 10)
          : '';
      const inVal = Number(obj.inputPer1M);
      const outVal = Number(obj.outputPer1M);
      if (!rawDate || !Number.isFinite(inVal) || !Number.isFinite(outVal)) continue;

      const src =
        obj.source === 'archive' || obj.source === 'openrouter-live' || obj.source === 'catalog'
          ? obj.source
          : 'catalog';

      pointMap.set(rawDate, {
        date: rawDate,
        inputPer1M: roundRate(inVal),
        outputPer1M: roundRate(outVal),
        source: src,
        ...(typeof obj.host === 'string' && obj.host ? { host: obj.host } : {}),
      });
    }
  }

  const verifiedDate = m.pricingProvenance?.lastVerified?.slice(0, 10);
  if (
    verifiedDate &&
    typeof m.inputPer1M === 'number' &&
    Number.isFinite(m.inputPer1M) &&
    m.inputPer1M >= 0 &&
    typeof m.outputPer1M === 'number' &&
    Number.isFinite(m.outputPer1M) &&
    !pointMap.has(verifiedDate)
  ) {
    pointMap.set(verifiedDate, {
      date: verifiedDate,
      inputPer1M: roundRate(m.inputPer1M),
      outputPer1M: roundRate(m.outputPer1M),
      source: 'catalog',
    });
  }

  if (
    m.pricingUnit === 'per_1m_tokens' &&
    modelSupportsModality(m, 'text') &&
    typeof m.inputPer1M === 'number' &&
    Number.isFinite(m.inputPer1M) &&
    m.inputPer1M >= 0 &&
    typeof m.outputPer1M === 'number' &&
    Number.isFinite(m.outputPer1M) &&
    m.outputPer1M >= 0
  ) {
    const currentDate = new Date().toISOString().slice(0, 10);
    pointMap.set(currentDate, {
      date: currentDate,
      inputPer1M: roundRate(m.inputPer1M),
      outputPer1M: roundRate(m.outputPer1M),
      source: 'catalog',
    });
  }

  return Array.from(pointMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function findArchiveSeed(
  modelId: string,
  modelName: string,
  provider: string
): FlagshipArchiveSeed | undefined {
  const lowerId = modelId.toLowerCase();
  const combined = `${modelId} ${modelName}`;
  return FLAGSHIP_ARCHIVE.find(
    (seed) =>
      seed.provider.toLowerCase() === provider.toLowerCase() &&
      (seed.idMatches.some((m) => lowerId.startsWith(m)) || seed.pattern.test(combined))
  );
}

export async function fetchOpenRouterLiveModels(): Promise<
  Array<{
    id: string;
    slug: string;
    name: string;
    provider: string;
    createdDate: string;
    inputPer1M: number;
    outputPer1M: number;
  }>
> {
  const res = await fetch('https://openrouter.ai/api/v1/models', {
    headers: { Accept: 'application/json' },
    next: { revalidate: 3600 },
  });

  if (!res.ok) {
    throw new Error(`OpenRouter API returned HTTP ${res.status}`);
  }

  const payload = (await res.json()) as { data?: OpenRouterRawModel[] };
  const rawList = Array.isArray(payload.data) ? payload.data : [];
  const results: Array<{
    id: string;
    slug: string;
    name: string;
    provider: string;
    createdDate: string;
    inputPer1M: number;
    outputPer1M: number;
  }> = [];

  for (const item of rawList) {
    if (!item?.id || !item.pricing) continue;
    if (item.id.endsWith(':free')) continue;

    const promptPerTok = Number(item.pricing.prompt);
    const completionPerTok = Number(item.pricing.completion);

    if (
      !Number.isFinite(promptPerTok) ||
      !Number.isFinite(completionPerTok) ||
      promptPerTok <= 0 ||
      completionPerTok < 0
    ) {
      continue;
    }

    const slashIdx = item.id.indexOf('/');
    const rawPrefix = slashIdx > 0 ? item.id.slice(0, slashIdx) : 'other';
    const rawModelSlug = slashIdx > 0 ? item.id.slice(slashIdx + 1) : item.id;
    const provider = formatProviderName(rawPrefix);

    const cleanName = (item.name || rawModelSlug)
      .replace(/^[~]*[^:]+:\s*/, '')
      .trim();

    const createdDate =
      typeof item.created === 'number' && Number.isFinite(item.created) && item.created > 0
        ? new Date(item.created * 1000).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    results.push({
      id: item.id,
      slug: normalizeSlugKey(rawModelSlug),
      name: cleanName,
      provider,
      createdDate,
      inputPer1M: roundRate(promptPerTok * 1_000_000),
      outputPer1M: roundRate(completionPerTok * 1_000_000),
    });
  }

  return results;
}

export function mergeLiveWithStoredHistory(
  storedMap: Record<string, StoredModelHistory>,
  liveModels: Array<{
    id: string;
    slug: string;
    name: string;
    provider: string;
    createdDate: string;
    inputPer1M: number;
    outputPer1M: number;
  }>,
  todayIso: string
): {
  updatedMap: Record<string, StoredModelHistory>;
  changesDetected: number;
  newModelsAdded: number;
} {
  const updatedMap: Record<string, StoredModelHistory> = {};
  let changesDetected = 0;
  let newModelsAdded = 0;

  // Defensive: never merge corrupted character keys back into Redis.
  const safeStoredMap = assertPlainHistoryMap(storedMap);
  for (const [k, prevRec] of Object.entries(safeStoredMap)) {
    if (prevRec && Array.isArray(prevRec.points) && prevRec.points.length > 0) {
      updatedMap[k] = {
        ...prevRec,
        slug: normalizeSlugKey(prevRec.slug || prevRec.id),
        provider: formatProviderName(prevRec.provider),
        points: [...prevRec.points],
      };
    }
  }

  for (const live of liveModels) {
    const normalizedProvider = formatProviderName(live.provider);
    const seed = findArchiveSeed(live.id, live.name, normalizedProvider);
    const existing = safeStoredMap[live.id];

    const pointByDate = new Map<string, PricePoint>();

    if (seed) {
      for (const p of seed.points) {
        if (p.date < todayIso) {
          pointByDate.set(p.date, {
            date: p.date,
            inputPer1M: p.inputPer1M,
            outputPer1M: p.outputPer1M,
            source: 'archive',
          });
        }
      }
    } else if (!existing && live.createdDate && live.createdDate < todayIso) {
      pointByDate.set(live.createdDate, {
        date: live.createdDate,
        inputPer1M: live.inputPer1M,
        outputPer1M: live.outputPer1M,
        source: 'openrouter-live',
        host: 'OpenRouter',
      });
    }

    if (existing && Array.isArray(existing.points)) {
      for (const pt of existing.points) {
        pointByDate.set(pt.date, pt);
      }
    }

    const sortedBefore = Array.from(pointByDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const lastPt = sortedBefore[sortedBefore.length - 1];
    const priceChanged =
      !lastPt ||
      Math.abs(lastPt.inputPer1M - live.inputPer1M) > 0.0001 ||
      Math.abs(lastPt.outputPer1M - live.outputPer1M) > 0.0001;

    if (!existing) {
      newModelsAdded += 1;
    } else if (priceChanged) {
      changesDetected += 1;
    }

    pointByDate.set(todayIso, {
      date: todayIso,
      inputPer1M: live.inputPer1M,
      outputPer1M: live.outputPer1M,
      source: 'openrouter-live',
      host: 'OpenRouter',
    });

    updatedMap[live.id] = {
      id: live.id,
      slug: normalizeSlugKey(live.slug || live.id),
      name: live.name,
      provider: normalizedProvider,
      points: Array.from(pointByDate.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-365),
    };
  }

  return { updatedMap, changesDetected, newModelsAdded };
}

export function toModelHistoryRecords(
  storedMap: Record<string, StoredModelHistory>,
  fallbackCatalog: HistoryModel[]
): ModelHistoryRecord[] {
  // Public price history covers currently-active models.
  fallbackCatalog = fallbackCatalog.filter(isActivelyTrackedModel);
  const mergedBySlug = new Map<string, StoredModelHistory>();

  for (const item of Object.values(storedMap)) {
    if (!item || !Array.isArray(item.points) || item.points.length === 0) continue;
    const key = normalizeSlugKey(item.slug || item.id);
    if (!key) continue;
    const existing = mergedBySlug.get(key);
    const pointByDate = new Map<string, PricePoint>();
    if (existing) {
      for (const pt of existing.points) pointByDate.set(pt.date, pt);
    }
    for (const pt of item.points) pointByDate.set(pt.date, pt);

    mergedBySlug.set(key, {
      id: existing?.id || item.id,
      slug: key,
      name: existing?.name || item.name,
      provider: formatProviderName(existing?.provider || item.provider),
      points: Array.from(pointByDate.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-365),
    });
  }

  for (const m of fallbackCatalog) {
    if (
      !isActivelyTrackedModel(m) ||
      !modelSupportsModality(m, 'text') ||
      m.pricingUnit !== 'per_1m_tokens'
    ) {
      continue;
    }
    const catPoints = extractCatalogModelPoints(m);
    if (catPoints.length === 0) continue;

    const key = normalizeSlugKey(m.slug || m.id);
    if (!key) continue;
    const existing = mergedBySlug.get(key);

    if (existing) {
      const pointByDate = new Map<string, PricePoint>();
      for (const pt of existing.points) {
        pointByDate.set(pt.date, pt);
      }
      for (const cpt of catPoints) {
        pointByDate.set(cpt.date, cpt);
      }
      mergedBySlug.set(key, {
        ...existing,
        slug: key,
        name: m.name || existing.name,
        provider: formatProviderName(m.provider || existing.provider),
        points: Array.from(pointByDate.values())
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-365),
      });
    } else {
      mergedBySlug.set(key, {
        id: m.id,
        slug: key,
        name: m.name,
        provider: formatProviderName(m.provider || 'Other'),
        points: catPoints,
      });
    }
  }

  const catalogBySlug = new Map(
    fallbackCatalog.map((model) => [normalizeSlugKey(model.slug || model.id), model])
  );
  const entries = Array.from(mergedBySlug.values()).filter((item) => {
    const currentModel = catalogBySlug.get(normalizeSlugKey(item.slug || item.id));
    return Boolean(
      currentModel &&
        isActivelyTrackedModel(currentModel) &&
        modelSupportsModality(currentModel, 'text') &&
        currentModel.pricingUnit === 'per_1m_tokens'
    );
  });

  return entries
    .filter((item) => Array.isArray(item.points) && item.points.length > 0)
    .map((item, idx): ModelHistoryRecord => {
      const canonicalProvider = formatProviderName(item.provider);
      const sortedPts = [...item.points].sort((a, b) => a.date.localeCompare(b.date));
      const first = sortedPts[0];
      const last = sortedPts[sortedPts.length - 1];
      const rawPct =
        first.inputPer1M > 0
          ? ((last.inputPer1M - first.inputPer1M) / first.inputPer1M) * 100
          : 0;
      const pctChange = Math.max(-100, Math.min(300, rawPct));

      let revisions = 0;
      for (let i = 1; i < sortedPts.length; i++) {
        if (
          Math.abs(sortedPts[i].inputPer1M - sortedPts[i - 1].inputPer1M) > 0.0001 ||
          Math.abs(sortedPts[i].outputPer1M - sortedPts[i - 1].outputPer1M) > 0.0001
        ) {
          revisions += 1;
        }
      }

      return {
        id: item.id,
        slug: item.slug,
        name: item.name,
        provider: canonicalProvider,
        modality: catalogBySlug.get(normalizeSlugKey(item.slug || item.id))?.modality ?? 'text',
        modalities:
          catalogBySlug.get(normalizeSlugKey(item.slug || item.id))?.modalities ?? ['text'],
        pricingUnit:
          catalogBySlug.get(normalizeSlugKey(item.slug || item.id))?.pricingUnit ?? 'per_1m_tokens',
        color: PALETTE[idx % PALETTE.length],
        points: sortedPts,
        startPrice: first.inputPer1M,
        currentPrice: last.inputPer1M,
        pctChange,
        lastUpdated: last.date,
        changeCount: revisions,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
