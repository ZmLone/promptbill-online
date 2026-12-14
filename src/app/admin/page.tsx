import React from 'react';
import type { Metadata } from 'next';
import modelsJson from '../../data/models.json';
import pendingJson from '../../data/pending-registry.json';
import siteUpdatesJson from '../../data/site-updates.json';
import { parseSiteUpdatesFile } from '../../lib/siteUpdates';
import { AdminRegistryClient, type PendingQueuePayload } from '../../components/AdminRegistryClient';
import { AdminErrorBoundary } from '../../components/admin/AdminErrorBoundary';
import { AdminLoginForm } from '../../components/admin/AdminLoginForm';
import { isRequestAdminAuthenticated } from '../../lib/adminAuth';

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

export default async function AdminRegistryPage() {
  const authenticated = await isRequestAdminAuthenticated();

  if (!authenticated) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center px-4 py-10">
        <AdminLoginForm />
      </main>
    );
  }

  const initialModels = Array.isArray(modelsJson) ? modelsJson : [];
  const rawPending = pendingJson as unknown as
    | PendingQueuePayload
    | PendingQueuePayload['items']
    | null;

  const initialPending: PendingQueuePayload = Array.isArray(rawPending)
    ? { updatedAt: null, items: rawPending }
    : rawPending && Array.isArray(rawPending.items)
    ? {
        updatedAt: typeof rawPending.updatedAt === 'string' ? rawPending.updatedAt : null,
        items: rawPending.items,
      }
    : { updatedAt: null, items: [] };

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
            initialModels={initialModels}
            initialPending={initialPending}
            initialSiteUpdates={parseSiteUpdatesFile(siteUpdatesJson)}
          />
        </AdminErrorBoundary>
      </div>
    </main>
  );
}

