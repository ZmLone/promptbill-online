import React from 'react';
import type { Metadata } from 'next';
import { getTursoClient, tursoQuery } from '@/lib/turso';
import { isRequestAdminAuthenticated } from '@/lib/adminAuth';
import { AdminRegistryClient, type PendingQueuePayload } from '../../components/AdminRegistryClient';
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

async function loadCatalogFromTurso() {
  const client = getTursoClient();
  if (!client) {
return { models: [], pending: { updatedAt: new Date().toISOString(), items: [] } };
  }

  try {
    const modelsRes = await tursoQuery('SELECT * FROM models WHERE status != ?', ['archived']);
    const models = modelsRes.rows.map((row: any) => ({
      id: row.slug,
      slug: row.slug,
      name: row.name,
      provider: row.provider,
      providerSlug: row.provider_slug,
      tier: row.tier,
    }));

    const pending: PendingQueuePayload = { updatedAt: new Date().toISOString(), items: [] };
    return { models, pending };
  } catch (err) {
    console.error('Failed to load catalog from Turso:', err);
return { models: [], pending: { updatedAt: new Date().toISOString(), items: [] } }; 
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

  const { models, pending } = await loadCatalogFromTurso();
  const initialModels = models;
  const initialPending: PendingQueuePayload = pending;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl border-b border-slate-200 pb-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
          Review staged updates, edit scores and prices if needed, then publish
        </p>
        <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          PromptBill Admin — Approve Models, Prices & Benchmarks
        </h1>
      </div>
      <div className="mt-6">
        <AdminErrorBoundary>
          <AdminRegistryClient initialModels={initialModels} initialPending={initialPending} />
        </AdminErrorBoundary>
      </div>
    </main>
  );
}

