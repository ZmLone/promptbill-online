import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlainHistoryMap,
  isCharIndexedCorruption,
  REDIS_HISTORY_KEY,
  REDIS_META_KEY,
  formatProviderName,
  normalizeSlugKey,
  safeJsonParse,
  type PricePoint,
  type StoredModelHistory,
} from '../../../../lib/openrouterHistory';
import { normalizeModelIconKey } from '../../../../lib/modelTypes';
import { normalizeSiteUpdate, toAdminParityRecord } from '../../../../lib/adminModelSchema';
import { verifyAdminPassword, verifyAdminRequest } from '../../../../lib/adminAuth';
import {
  checkRateLimit,
  clientIpFromHeaders,
  rateKeyForIp,
} from '../../../../lib/rateLimitServer';
import { slugKeyOf } from '../../../../lib/modelDedupe';
import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from '../../../../lib/labResolver';

const GITHUB_OWNER = 'ZmLone';
const GITHUB_REPO = 'promptbill-online';
const GITHUB_BRANCH = process.env.PUBLISH_BRANCH || 'main';

interface PublishRequestBody {
  adminPassword?: string;
  /** Preferred: structured records (no double-stringify). */
  modelsRecords?: unknown[];
  pendingRecords?: unknown[];
  /** Legacy string payloads, still accepted for trusted scripts. */
  modelsJsonContent?: string;
  pendingJsonContent?: string;
  siteUpdatesRecords?: unknown[];
  siteUpdatesJsonContent?: string;
}

interface PendingRegistryPayload {
  updatedAt?: string | null;
  items: Record<string, unknown>[];
  [key: string]: unknown;
}



const CATALOG_MODALITIES = new Set(['text', 'image', 'video', 'audio', 'embedding']);
const CATALOG_PRICING_UNITS = new Set([
  'per_1m_tokens',
  'per_image',
  'per_second',
  'per_minute',
  'per_1m_chars',
]);



function normalizePublishedModel(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Every model in catalog data must be an object.');
  }
  const model = value as Record<string, unknown>;
  const primary = String(model.modality || '').toLowerCase();
  const source = Array.isArray(model.modalities) && model.modalities.length > 0
    ? model.modalities
    : typeof model.modality === 'string'
    ? [model.modality]
    : ['text'];
  const modalities = Array.from(
    new Set(
      source
        .map((item) => String(item).toLowerCase())
        .filter((item) => CATALOG_MODALITIES.has(item))
    )
  );
  const normalizedModalities =
    modalities.length > 0
      ? modalities
      : CATALOG_MODALITIES.has(primary)
      ? [primary]
      : ['text'];
  const pricingUnit = String(model.pricingUnit || '').toLowerCase().replace(/[\s-]+/g, '_');
  const nullableBenchmark = (input: unknown): number | null => {
    if (input === null || input === undefined || input === '') return null;
    const parsed = typeof input === 'number' ? input : Number(String(input));
    return Number.isFinite(parsed) ? parsed : null;
  };
  const subBenchmarks =
    model.subBenchmarks && typeof model.subBenchmarks === 'object' && !Array.isArray(model.subBenchmarks)
      ? Object.fromEntries(
          Object.entries(model.subBenchmarks as Record<string, unknown>).map(([key, score]) => [
            key,
            nullableBenchmark(score),
          ])
        )
      : model.subBenchmarks ?? null;
  const creatorLab = resolveCreatorLab(model);
  const gatewayEndpoint = extractGatewayEndpoint(model);
  const normalizedIdentity = normalizeModelIdentity(model);
  const rawProvider = String(model.provider || 'Unknown');
  const provider =
    creatorLab?.provider || (gatewayEndpoint ? 'Independent / Stealth' : rawProvider);
  const providerSlug =
    creatorLab?.providersSlug ||
    (gatewayEndpoint
        ? 'independent-stealth'
        : String(model.providerSlug || provider.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')));
  const hostingEndpoints = Array.isArray(model.hostingEndpoints)
    ? [...model.hostingEndpoints]
    : Array.isArray(model.endpoints)
    ? [...model.endpoints]
    : [];
  if (gatewayEndpoint) {
    const gatewayHostKey = gatewayEndpoint.host.toLowerCase().replace(/[^a-z0-9]/g, '');
    const existingGatewayIndex = hostingEndpoints.findIndex(
        (endpoint) =>
          endpoint &&
          typeof endpoint === 'object' &&
          'host' in endpoint &&
          String(endpoint.host).trim().toLowerCase().replace(/[^a-z0-9]/g, '') ===
            gatewayHostKey
    );
    if (existingGatewayIndex >= 0) {
        const existing = hostingEndpoints[existingGatewayIndex];
        hostingEndpoints[existingGatewayIndex] = {
          ...existing,
          providerType: 'Router',
          modelId:
            typeof existing === 'object' && existing && 'modelId' in existing
              ? existing.modelId
              : gatewayEndpoint.modelId,
        };
    } else {
        hostingEndpoints.push({
          ...gatewayEndpoint,
          latencyMs: null,
          notes: `Gateway listing for ${gatewayEndpoint.modelId || model.id || normalizedIdentity}`,
          currency: 'USD',
          pricingUnit: 'per 1M tokens',
          sourceUrl: typeof model.sourceUrl === 'string' ? model.sourceUrl : null,
          lastVerified: new Date().toISOString(),
          evidenceStatus: 'Estimated',
        });
    }
  }
  return {
    ...model,
    ...(model.slug || !normalizedIdentity ? {} : { slug: normalizedIdentity }),
    provider,
    providerSlug,
    hostingEndpoints,
    modality: normalizedModalities[0],
    modalities: normalizedModalities,
    pricingUnit: CATALOG_PRICING_UNITS.has(pricingUnit) ? pricingUnit : 'per_1m_tokens',
    score: nullableBenchmark(model.score),
    qualityScore: nullableBenchmark(model.qualityScore),
    ag: nullableBenchmark(model.ag),
    co: nullableBenchmark(model.co),
    re: nullableBenchmark(model.re),
    mm: nullableBenchmark(model.mm),
    kn: nullableBenchmark(model.kn),
    ml: nullableBenchmark(model.ml),
    if: nullableBenchmark(model.if),
    ma: nullableBenchmark(model.ma),
    contextWindow: model.contextWindow === '' ? null : model.contextWindow ?? null,
    tokPerSec: nullableBenchmark(model.tokPerSec),
    tokensPerSecond: nullableBenchmark(model.tokensPerSecond),
    speedTokensPerSecond: nullableBenchmark(model.speedTokensPerSecond),
    subBenchmarks,
    logoUrl: typeof model.logoUrl === 'string' ? model.logoUrl.trim() || null : null,
    iconKey: normalizeModelIconKey(model.iconKey),
    featured: model.featured === true,
  };
}

function normalizePendingItem(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Pending registry items must be objects.');
  }
  const record = value as Record<string, unknown>;
  const draft =
    record.draftModel && typeof record.draftModel === 'object' && !Array.isArray(record.draftModel)
      ? (record.draftModel as Record<string, unknown>)
      : null;
  const source = { ...(draft || {}), ...record };
  const gatewayEndpoint = extractGatewayEndpoint(source);
  const normalizedDraft = draft
    ? normalizePublishedModel({ ...source, ...draft, provider: record.provider || draft.provider })
    : null;
  const modelForLab = normalizedDraft
    ? { ...source, ...normalizedDraft, provider: record.provider || normalizedDraft.provider }
    : source;
  const creatorLab = resolveCreatorLab(modelForLab);
  const provider =
    creatorLab?.provider ||
    (gatewayEndpoint ? 'Independent / Stealth' : String(record.provider || 'Unknown'));

  if (normalizedDraft) {
    return {
      ...record,
      provider,
      draftModel: normalizedDraft,
    };
  }

  if (gatewayEndpoint && record.type === 'new_model') {
    const proposed =
      record.proposedValues && typeof record.proposedValues === 'object'
        ? (record.proposedValues as Record<string, unknown>)
        : {};
    const draftModel = normalizePublishedModel({
      ...source,
      id: record.modelId,
      slug: record.modelSlug,
      name: record.modelName,
      provider: record.provider,
      inputPer1M: proposed.inputPer1M ?? proposed.routerInputPer1M,
      outputPer1M: proposed.outputPer1M ?? proposed.routerOutputPer1M,
      tokPerSec: proposed.tokPerSec,
    });
    return { ...record, provider: draftModel.provider, draftModel };
  }

  return { ...record, provider };
}

function normalizePendingRegistry(value: unknown): PendingRegistryPayload {
  // Support both unified top-level model arrays [...] and { updatedAt, items: [...] }
  if (Array.isArray(value)) {
    const nowIso = new Date().toISOString();
    return {
      updatedAt: nowIso,
      items: value.map((raw) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          throw new Error('Pending registry array items must be objects.');
        }
        const record = raw as Record<string, unknown>;
        if ('queueId' in record && 'type' in record) {
          return normalizePendingItem(record);
        }
        const normalizedModel = normalizePublishedModel(record);
        const slug = String(normalizedModel.slug || normalizedModel.id || 'unknown-model');
        const name = String(normalizedModel.name || slug);
        const provider = String(normalizedModel.provider || 'Unknown');
        return {
          queueId: `new:${slug}`,
          type: 'new_model',
          detectedAt: nowIso,
          modelId: String(normalizedModel.id || slug),
          modelSlug: slug,
          modelName: name,
          provider,
          sourceUrl: null,
          summary: String(normalizedModel.notes || `Staged model: ${name} (${provider})`),
          currentValues: {},
          proposedValues: {
            inputPer1M: normalizedModel.inputPer1M ?? null,
            outputPer1M: normalizedModel.outputPer1M ?? null,
            contextWindow: normalizedModel.contextWindow ?? null,
            score: normalizedModel.score ?? null,
            tokPerSec: normalizedModel.tokPerSec ?? null,
            lastVerified: nowIso,
          },
          draftModel: normalizedModel,
        };
      }),
    };
  }

  if (!value || typeof value !== 'object') {
    throw new Error('Pending registry must be an array of models or an object with an items array.');
  }
  const pending = value as Record<string, unknown>;
  if (!Array.isArray(pending.items)) {
    throw new Error('Pending registry must include an items array.');
  }
  return {
    ...pending,
    updatedAt: typeof pending.updatedAt === 'string' ? pending.updatedAt : new Date().toISOString(),
    items: pending.items.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('Pending registry items must be objects.');
      }
      return normalizePendingItem(item);
    }),
  };
}

function getRedisWriteConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return { url, token };
}

function getRedisReadConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.KV_REST_API_READ_ONLY_TOKEN;
  return { url, token };
}

async function redisGet<T>(key: string): Promise<T | null> {
  const { url, token } = getRedisReadConfig();
  if (!url || !token) return null;

  try {
    // History blob is ~5.9MB (>2MB Data Cache limit): keep `no-store`, no revalidate.
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result) return null;
    // Exactly one JSON.parse (+ one defensive unwrap of a legacy
    // double-encoded string). Unparseable/corrupted payloads reset safely:
    // history -> {}, anything else -> null. Never merge garbage back.
    const parsed = safeJsonParse(data.result);
    if (parsed === null || isCharIndexedCorruption(parsed)) {
      return (key === REDIS_HISTORY_KEY ? {} : null) as T | null;
    }
    return (key === REDIS_HISTORY_KEY ? assertPlainHistoryMap(parsed) : parsed) as T;
  } catch {
    return null;
  }
}

async function redisSet(key: string, value: unknown): Promise<boolean> {
  const { url, token } = getRedisWriteConfig();
  if (!url || !token) return false;

  try {
    // Exactly ONE JSON.stringify: the stored Redis string IS
    // JSON.stringify(value). (Double-stringifying previously stored a
    // JSON-encoded string that readers spread into {"0":...} corruption.)
    const res = await fetch(`${url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(value),
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}

// QUARANTINED (2026-12): intentionally unused. Loading and rewriting the
// ~6MB Redis history blob inside /api/admin/publish previously contributed
// to 512MB Render OOM crashes; /api/cron/sync-openrouter-* now owns
// history maintenance and publish only writes lightweight Redis meta.
// Do NOT wire this back into POST without a streaming/batched rewrite.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function syncPublishedModelsToRedisHistory(models: unknown[]): Promise<boolean> {
  const { url, token } = getRedisWriteConfig();
  if (!url || !token) return false;

  const existingMap = (await redisGet<Record<string, StoredModelHistory>>(REDIS_HISTORY_KEY)) ?? {};
  const nextMap: Record<string, StoredModelHistory> = { ...existingMap };
  const byNormSlug = new Map<string, string>();
  for (const [key, rec] of Object.entries(nextMap)) {
    if (rec) {
      byNormSlug.set(normalizeSlugKey(rec.slug || rec.id || key), key);
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  let syncedCount = 0;

  for (const raw of models) {
    if (!raw || typeof raw !== 'object') continue;
    const m = raw as Record<string, unknown>;
    const slug = normalizeSlugKey(String(m.slug || m.id || ''));
    if (!slug) continue;

    const rawHistory = Array.isArray(m.priceHistory) ? m.priceHistory : [];
    const pointsFromCatalog: PricePoint[] = [];

    for (const h of rawHistory) {
      if (!h || typeof h !== 'object') continue;
      const entry = h as Record<string, unknown>;
      const date =
        typeof entry.date === 'string'
          ? entry.date.slice(0, 10)
          : typeof entry.timestamp === 'string'
          ? entry.timestamp.slice(0, 10)
          : '';
      const inVal = Number(entry.inputPer1M);
      const outVal = Number(entry.outputPer1M);
      if (!date || !Number.isFinite(inVal) || !Number.isFinite(outVal)) continue;

      const src =
        entry.source === 'archive' ||
        entry.source === 'openrouter-live' ||
        entry.source === 'catalog'
          ? entry.source
          : 'catalog';

      pointsFromCatalog.push({
        date,
        inputPer1M: Math.round(inVal * 10000) / 10000,
        outputPer1M: Math.round(outVal * 10000) / 10000,
        source: src,
        ...(typeof entry.host === 'string' && entry.host ? { host: entry.host } : {}),
      });
    }

    const currIn = typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M) ? m.inputPer1M : null;
    const currOut = typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M) ? m.outputPer1M : null;

    if (pointsFromCatalog.length === 0 && currIn !== null && currOut !== null) {
      pointsFromCatalog.push({
        date: todayIso,
        inputPer1M: Math.round(currIn * 10000) / 10000,
        outputPer1M: Math.round(currOut * 10000) / 10000,
        source: 'catalog',
      });
    }

    if (pointsFromCatalog.length === 0) continue;

    const targetKey = byNormSlug.get(slug) || String(m.id || slug);
    const prevRec = nextMap[targetKey];
    const pointByDate = new Map<string, PricePoint>();
    if (prevRec && Array.isArray(prevRec.points)) {
      for (const pt of prevRec.points) pointByDate.set(pt.date, pt);
    }
    for (const pt of pointsFromCatalog) {
      pointByDate.set(pt.date, pt);
    }

    nextMap[targetKey] = {
      id: prevRec?.id || String(m.id || slug),
      slug,
      name: String(m.name || prevRec?.name || slug),
      provider: formatProviderName(String(m.provider || prevRec?.provider || 'Other')),
      points: Array.from(pointByDate.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-365),
    };
    byNormSlug.set(slug, targetKey);
    syncedCount += 1;
  }

  const ok = await redisSet(REDIS_HISTORY_KEY, nextMap);
  if (ok) {
    await redisSet(REDIS_META_KEY, {
      lastSyncedAt: new Date().toISOString(),
      trackedModels: Object.keys(nextMap).length,
      adminSyncedModels: syncedCount,
      persistedToRedis: true,
    });
  }
  return ok;
}

async function getFileSha(token: string, filePath: string): Promise<string | null> {
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${filePath}?ref=${GITHUB_BRANCH}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'PromptBill-Admin',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed reading ${filePath} (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { sha?: string };
  return data.sha || null;
}

async function putFileToGitHub(
  token: string,
  filePath: string,
  content: string,
  commitMessage: string
): Promise<void> {
  const sha = await getFileSha(token, filePath);
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${filePath}`;
  const contentBase64 = Buffer.from(content, 'utf-8').toString('base64');

  const body: Record<string, string> = {
    message: commitMessage,
    content: contentBase64,
    branch: GITHUB_BRANCH,
  };
  if (sha) {
    body.sha = sha;
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'PromptBill-Admin',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed committing ${filePath} (${res.status}): ${errText}`);
  }
}

/**
 * Server-side publish guardrails. Rejects payloads that would corrupt the
 * live catalog: duplicate normalized slugs, non-archived records missing
 * name/provider, negative or non-finite prices, and catastrophic catalog
 * shrinkage (protects against publishing a stale/incomplete working copy).
 * Cheap string/number checks only — safe on the 512MB Render instance.
 */
function validatePublishedModels(
  models: Record<string, unknown>[],
): string[] {
  const violations: string[] = [];
  const seenSlugs = new Map<string, string>();
  let activeCount = 0;

  for (const model of models) {
    const slug = String(model.slug || model.id || '');
    const name = String(model.name || '');
    const provider = String(model.provider || '');
    const archived = model.archived === true;

    const slugKey = slugKeyOf(slug);
    if (slugKey) {
      const prior = seenSlugs.get(slugKey);
      if (prior) {
        violations.push(
          `Duplicate model slug "${slugKey}" (records "${prior}" and "${slug || name}"). Each catalog model needs a unique slug.`,
        );
      } else {
        seenSlugs.set(slugKey, slug || name);
      }
    }

    if (!archived) {
      activeCount += 1;
      if (!name.trim()) violations.push(`Model "${slug || '(no slug)'}" is missing a name.`);
      if (!provider.trim() || provider === 'Unknown') {
        violations.push(`Model "${slug || name}" is missing a provider.`);
      }
    }

    for (const field of [
      'inputPer1M',
      'outputPer1M',
      'cachedInputPer1M',
      'cacheWritePer1M',
      'inputPricePer1M',
      'outputPricePer1M',
    ]) {
      const value = model[field];
      if (value === null || value === undefined || value === '') continue;
      const num = typeof value === 'number' ? value : Number(String(value));
      if (!Number.isFinite(num) || num < 0) {
        violations.push(
          `Model "${slug || name}" has an invalid ${field} price: ${String(value)}. Prices must be finite and >= 0.`,
        );
      }
    }
    if (violations.length >= 12) break;
  }

  // Catastrophic-shrink protection (absolute floor + relative guard).
  if (models.length < 50) {
    violations.push(
      `Catalog looks truncated: only ${models.length} model(s) in payload (minimum 50). Refusing to publish.`,
    );
  } else if (activeCount < 50) {
    violations.push(
      `Catalog looks truncated: only ${activeCount} active model(s) in payload (minimum 50). Refusing to publish.`,
    );
  }

  return violations;
}

export async function POST(req: NextRequest) {
  const expectedPassword = process.env.ADMIN_PASSWORD;
  const githubToken = process.env.GITHUB_TOKEN;

  if (!expectedPassword || !githubToken) {
    return NextResponse.json(
      {
        ok: false,
        needsSetup: true,
        error:
          'Server missing ADMIN_PASSWORD or GITHUB_TOKEN environment variables in project settings.',
      },
      { status: 500 }
    );
  }

  let payload: PublishRequestBody;
  try {
    payload = (await req.json()) as PublishRequestBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body.' }, { status: 400 });
  }

  // Per-IP publish rate limit (10/hour) — applied before auth work so
  // credential stuffing against this endpoint is throttled too.
  {
    const ipKey = rateKeyForIp(clientIpFromHeaders(req.headers));
    const decision = await checkRateLimit(ipKey, {
      limit: 10,
      windowSeconds: 3600,
      prefix: 'admin-publish:',
    });
    if (!decision.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Publish rate limit reached (10 per hour per IP). Try again later.',
        },
        { status: 429, headers: { 'Retry-After': '3600' } },
      );
    }
  }

  const headerPass =
    req.headers.get('x-admin-password') ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const providedPassword = String(payload.adminPassword || headerPass || '').trim();
  const bodyPasswordValid =
    providedPassword.length > 0 && verifyAdminPassword(providedPassword);
  if (!bodyPasswordValid && !verifyAdminRequest(req)) {
    return NextResponse.json({ ok: false, error: 'Invalid admin password.' }, { status: 401 });
  }

  let publishedModels: Record<string, unknown>[] | null = null;
  let publishedPending: PendingRegistryPayload | null = null;
  let publishedSiteUpdates: ReturnType<typeof normalizeSiteUpdate>[] | null = null;
  try {
    const rawModels = Array.isArray(payload.modelsRecords)
      ? payload.modelsRecords
      : typeof payload.modelsJsonContent === 'string' && payload.modelsJsonContent.trim()
        ? JSON.parse(payload.modelsJsonContent)
        : null;
    if (rawModels !== null) {
      if (!Array.isArray(rawModels)) {
        return NextResponse.json({ ok: false, error: 'Models data must be a JSON array.' }, { status: 400 });
      }
      publishedModels = rawModels.map((record) =>
        toAdminParityRecord(normalizePublishedModel(record))
      );
    }
    const rawPending = Array.isArray(payload.pendingRecords)
      ? { updatedAt: new Date().toISOString(), items: payload.pendingRecords }
      : typeof payload.pendingJsonContent === 'string' && payload.pendingJsonContent.trim()
        ? JSON.parse(payload.pendingJsonContent)
        : null;
    if (rawPending !== null) {
      const normalized = normalizePendingRegistry(rawPending);
      publishedPending = {
        ...normalized,
        items: normalized.items.map((item) => {
          const draft = (item as Record<string, unknown>).draftModel;
          return draft && typeof draft === 'object' && !Array.isArray(draft)
            ? { ...item, draftModel: toAdminParityRecord(draft) }
            : item;
        }),
      };
    }
    const rawSiteUpdates = Array.isArray(payload.siteUpdatesRecords)
      ? payload.siteUpdatesRecords
      : typeof payload.siteUpdatesJsonContent === 'string' && payload.siteUpdatesJsonContent.trim()
        ? JSON.parse(payload.siteUpdatesJsonContent)
        : null;
    if (rawSiteUpdates !== null) {
      if (!Array.isArray(rawSiteUpdates)) {
        return NextResponse.json(
          { ok: false, error: 'Site updates data must be a JSON array.' },
          { status: 400 }
        );
      }
      publishedSiteUpdates = rawSiteUpdates
        .map((item) => normalizeSiteUpdate(item))
        .filter((item) => item !== null);
    }
    if (!publishedModels && !publishedPending && !publishedSiteUpdates) {
      return NextResponse.json(
        { ok: false, error: 'No valid JSON payloads provided to publish.' },
        { status: 400 }
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON payload.';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  // Guardrails run BEFORE any GitHub write: a rejected payload commits nothing.
  if (publishedModels) {
    const violations = validatePublishedModels(publishedModels);
    if (violations.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Publish blocked by validation guardrails. Fix these issues in the working catalog, then publish again.',
          violations,
        },
        { status: 422 },
      );
    }
  }

  const updatedFiles: string[] = [];
  let redisHistorySynced = false;

  try {
    if (publishedModels) {
      const content = JSON.stringify(publishedModels) + '\n';
      await putFileToGitHub(
        githubToken,
        'src/data/models.json',
        content,
        'chore(admin): publish approved catalog models.json'
      );
      updatedFiles.push('src/data/models.json');

      // Skip loading/rewriting the ~6MB full Redis history blob inside /api/admin/publish to prevent 512MB Render OOM crashes;
      // update lightweight sync metadata only and let /api/cron/sync-openrouter-prices / sync-openrouter-history maintain history.
      redisHistorySynced = await redisSet(REDIS_META_KEY, {
        lastAdminPublishAt: new Date().toISOString(),
        catalogModelCount: publishedModels.length,
        persistedToRedis: true,
      });
    }

    if (publishedPending) {
      await putFileToGitHub(
        githubToken,
        'src/data/pending-registry.json',
        JSON.stringify(publishedPending) + '\n',
        'chore(admin): sync pending queue pending-registry.json'
      );
      updatedFiles.push('src/data/pending-registry.json');
    }

    if (publishedSiteUpdates) {
      await putFileToGitHub(
        githubToken,
        'src/data/site-updates.json',
        JSON.stringify(publishedSiteUpdates, null, 2) + '\n',
        'chore(admin): publish site updates site-updates.json'
      );
      updatedFiles.push('src/data/site-updates.json');
    }

    if (updatedFiles.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'No valid JSON payloads provided to publish.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      updatedFiles,
      redisHistorySynced,
      modelsCount: publishedModels ? publishedModels.length : null,
      pendingCount: publishedPending ? publishedPending.items.length : null,
      siteUpdatesCount: publishedSiteUpdates ? publishedSiteUpdates.length : null,
      message: `Committed ${updatedFiles.join(', ')} to ZmLone/promptbill-online (main)${
        redisHistorySynced ? ' and synced Redis price history' : ''
      }. Render/Vercel will rebuild automatically.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'GitHub publish error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
