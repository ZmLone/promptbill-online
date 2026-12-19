import { verifyAdminRequest } from '@/lib/adminAuth';
import type { PendingQueueItem, PendingQueuePayload } from '@/components/AdminRegistryClient';
import { getTursoClient, tursoQuery } from '@/lib/turso';
import { getAllLiveRegistryRecords } from '@/lib/liveRegistryBridge';

import { getAllSiteUpdates } from '@/lib/siteUpdatesServer';
import pendingRegistryJson from '@/data/pending-registry.json';
function getBundledPendingQueue(): PendingQueuePayload {
  const raw = pendingRegistryJson as unknown;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as { updatedAt?: unknown; items?: unknown };
    return {
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : null,
      items: Array.isArray(obj.items) ? (obj.items as PendingQueueItem[]) : [],
    };
  }
  return { updatedAt: null, items: [] };
}

async function loadAdminCatalogData(): Promise<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  pending: PendingQueuePayload;
}> {
  const fallbackModels = getAllLiveRegistryRecords();
  const fallbackPending = getBundledPendingQueue();

  const client = getTursoClient();
  if (!client) {
    return { models: fallbackModels, pending: fallbackPending };
  }

  try {
    const modelsRes = await tursoQuery(
      'SELECT slug, name, provider, provider_slug, tier, status, data_json FROM models WHERE status != ?',
      ['archived'],
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const activeModels: any[] = [];
    for (const rawRow of modelsRes.rows) {
      const row = rawRow as Record<string, unknown>;
      if (String(row.status ?? '').toLowerCase() === 'pending') continue;
      if (typeof row.data_json === 'string' && row.data_json.trim()) {
        try {
          activeModels.push(JSON.parse(row.data_json));
          continue;
        } catch {
          // Fall back to column projection below
        }
      }
      activeModels.push({
        id: String(row.slug ?? ''),
        slug: String(row.slug ?? ''),
        name: String(row.name ?? ''),
        provider: String(row.provider ?? ''),
        providerSlug: String(row.provider_slug ?? ''),
        tier: row.tier ? String(row.tier) : null,
      });
    }

    return {
      models: activeModels.length > 0 ? activeModels : fallbackModels,
      pending: fallbackPending,
    };
  } catch (err) {
    console.error('Failed to load catalog from Turso, falling back to bundled registry:', err);
    return { models: fallbackModels, pending: fallbackPending };
  }
}


export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!verifyAdminRequest(request)) return new Response(null, { status: 401, headers });
  const [catalog, siteUpdates] = await Promise.all([loadAdminCatalogData(), getAllSiteUpdates()]);
  return Response.json({ ...catalog, siteUpdates }, { headers });
}
