import React from 'react';
import type { Metadata } from 'next';
import { getTursoClient, tursoQuery } from '@/lib/turso';
import { getAllLiveRegistryRecords } from '@/lib/liveRegistryBridge';
import { isRequestAdminAuthenticated } from '@/lib/adminAuth';
import { getAllSiteUpdates } from '@/lib/siteUpdatesServer';
import pendingRegistryJson from '../../data/pending-registry.json';
import {
  AdminRegistryClient,
  type PendingQueueItem,
  type PendingQueuePayload,
} from '../../components/AdminRegistryClient';
import { AdminErrorBoundary } from '../../components/admin/AdminErrorBoundary';
import { AdminLoginForm } from '../../components/admin/AdminLoginForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin',
  description: 'Model registry review and publishing.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    noarchive: true,
    nosnippet: true,
  },
};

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

export default async function AdminRegistryPage() {
  const authenticated = await isRequestAdminAuthenticated();

  if (!authenticated) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center px-4 py-10">
        <AdminLoginForm />
      </main>
    );
  }

  const [{ models, pending }, siteUpdates] = await Promise.all([
    loadAdminCatalogData(),
    getAllSiteUpdates(),
  ]);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl border-b border-slate-200 pb-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
          Review staged updates, edit scores and prices if needed, then publish
        </p>
        <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          PromptBill Admin — Approve Models, Prices &amp; Benchmarks
        </h1>
      </div>
      <div className="mt-6">
        <AdminErrorBoundary>
          <AdminRegistryClient
            initialModels={models}
            initialPending={pending}
            initialSiteUpdates={siteUpdates}
          />
        </AdminErrorBoundary>
      </div>
    </main>
  );
}
