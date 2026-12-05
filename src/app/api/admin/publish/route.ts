import { NextRequest, NextResponse } from 'next/server';
import {
  REDIS_HISTORY_KEY,
  REDIS_META_KEY,
  formatProviderName,
  normalizeSlugKey,
  type PricePoint,
  type StoredModelHistory,
} from '../../../../lib/openrouterHistory';

const GITHUB_OWNER = 'ZmLone';
const GITHUB_REPO = 'promptbill-online';
const GITHUB_BRANCH = 'main';

interface PublishRequestBody {
  adminPassword?: string;
  modelsJsonContent?: string;
  pendingJsonContent?: string;
  newsJsonContent?: string;
}

interface PendingRegistryPayload {
  updatedAt?: string | null;
  items: Record<string, unknown>[];
  [key: string]: unknown;
}

interface ExistingNewsArticle {
  slug?: string;
  publishedAt?: string;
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
  return {
    ...model,
    modality: normalizedModalities[0],
    modalities: normalizedModalities,
    pricingUnit: CATALOG_PRICING_UNITS.has(pricingUnit) ? pricingUnit : 'per_1m_tokens',
  };
}

function normalizePendingRegistry(value: unknown): PendingRegistryPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Pending registry must be an object with an items array.');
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
      const record = item as Record<string, unknown>;
      return {
        ...record,
        ...(record.draftModel ? { draftModel: normalizePublishedModel(record.draftModel) } : {}),
      };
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
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result) return null;
    return JSON.parse(data.result) as T;
  } catch {
    return null;
  }
}

async function redisSet(key: string, value: unknown): Promise<boolean> {
  const { url, token } = getRedisWriteConfig();
  if (!url || !token) return false;

  try {
    const res = await fetch(`${url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(value)),
    });
    return res.ok;
  } catch {
    return false;
  }
}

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

async function fetchExistingNewsArticles(token: string): Promise<ExistingNewsArticle[]> {
  const filePath = 'src/data/news.json';
  const url = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${filePath}?ref=${GITHUB_BRANCH}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed reading existing ${filePath} (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { content?: string };
  if (!data.content) return [];
  try {
    const decoded = Buffer.from(data.content, 'base64').toString('utf-8');
    const parsed = JSON.parse(decoded);
    return Array.isArray(parsed) ? (parsed as ExistingNewsArticle[]) : [];
  } catch {
    return [];
  }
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

export async function POST(req: NextRequest) {
  const expectedPassword = process.env.ADMIN_PASSWORD;
  const githubToken = process.env.GITHUB_TOKEN;

  if (!expectedPassword || !githubToken) {
    return NextResponse.json(
      {
        ok: false,
        needsSetup: true,
        error:
          'Server missing ADMIN_PASSWORD or GITHUB_TOKEN environment variables in Vercel project settings.',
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

  const headerPass =
    req.headers.get('x-admin-password') ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const providedPassword = (payload.adminPassword || headerPass || '').trim();

  if (!providedPassword || providedPassword !== expectedPassword) {
    return NextResponse.json({ ok: false, error: 'Invalid admin password.' }, { status: 401 });
  }

  let publishedModels: Record<string, unknown>[] | null = null;
  let publishedPending: PendingRegistryPayload | null = null;
  let publishedNews: unknown = null;
  try {
    if (typeof payload.modelsJsonContent === 'string' && payload.modelsJsonContent.trim()) {
      const parsed = JSON.parse(payload.modelsJsonContent);
      if (!Array.isArray(parsed)) {
        return NextResponse.json({ ok: false, error: 'Models data must be a JSON array.' }, { status: 400 });
      }
      publishedModels = parsed.map(normalizePublishedModel);
    }
    if (typeof payload.pendingJsonContent === 'string' && payload.pendingJsonContent.trim()) {
      publishedPending = normalizePendingRegistry(JSON.parse(payload.pendingJsonContent));
    }
    if (typeof payload.newsJsonContent === 'string' && payload.newsJsonContent.trim()) {
      publishedNews = JSON.parse(payload.newsJsonContent);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON payload.';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const updatedFiles: string[] = [];
  let redisHistorySynced = false;

  try {
    if (publishedModels) {
      const content = JSON.stringify(publishedModels, null, 2) + '\n';
      await putFileToGitHub(
        githubToken,
        'src/data/models.json',
        content,
        'chore(admin): publish approved catalog models.json'
      );
      updatedFiles.push('src/data/models.json');

      redisHistorySynced = await syncPublishedModelsToRedisHistory(publishedModels);
    }

    if (publishedPending) {
      await putFileToGitHub(
        githubToken,
        'src/data/pending-registry.json',
        JSON.stringify(publishedPending, null, 2) + '\n',
        'chore(admin): sync pending queue pending.json'
      );
      updatedFiles.push('src/data/pending-registry.json');
    }

    if (publishedNews !== null) {
      const parsedIncoming = publishedNews;
      const stagedArticles = Array.isArray(parsedIncoming)
        ? (parsedIncoming as ExistingNewsArticle[])
        : [];

      if (stagedArticles.length > 0) {
        const existingArticles = await fetchExistingNewsArticles(githubToken);
        const existingBySlug = new Map<string, ExistingNewsArticle>();
        for (const art of existingArticles) {
          if (art?.slug) existingBySlug.set(String(art.slug), art);
        }

        const merged: ExistingNewsArticle[] = [];
        const seenSlugs = new Set<string>();

        for (const item of stagedArticles) {
          if (!item?.slug) continue;
          const slug = String(item.slug);
          const prev = existingBySlug.get(slug);
          merged.push({
            ...prev,
            ...item,
            publishedAt:
              (prev?.publishedAt as string | undefined) ||
              (item.publishedAt as string | undefined) ||
              new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          seenSlugs.add(slug);
        }

        for (const prev of existingArticles) {
          const slug = prev?.slug ? String(prev.slug) : '';
          if (slug && !seenSlugs.has(slug)) {
            merged.push(prev);
          }
        }

        await putFileToGitHub(
          githubToken,
          'src/data/news.json',
          JSON.stringify(merged, null, 2) + '\n',
          'feat(news): publish staged news updates from PromptBill admin'
        );
        updatedFiles.push('src/data/news.json');
      }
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
      message: `Committed ${updatedFiles.join(', ')} to ZmLone/promptbill-online (main)${
        redisHistorySynced ? ' and synced Redis price history' : ''
      }. Vercel will rebuild automatically.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'GitHub publish error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
