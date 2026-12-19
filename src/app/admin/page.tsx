'use client';

import { useState, useEffect, type ComponentProps } from 'react';
import { AdminRegistryClient } from '@/components/AdminRegistryClient';
import { AdminErrorBoundary } from '@/components/admin/AdminErrorBoundary';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';

type Props = ComponentProps<typeof AdminRegistryClient>;
type Registry = {
  models: Props['initialModels'];
  pending: Props['initialPending'];
  siteUpdates: Props['initialSiteUpdates'];
};

export default function AdminRegistryPage() {
  const [data, setData] = useState<Registry | 'login' | 'error' | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/admin/registry', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) return setData('login');
        if (!res.ok) throw new Error();
        setData(await res.json());
      })
      .catch(() => { if (!controller.signal.aborted) setData('error'); });
    return () => controller.abort();
  }, []);
  if (!data) return <main>Loading admin…</main>;
  if (data === 'error') return <main>Could not load registry. Please reload.</main>;
  if (data === 'login') return <AdminLoginForm />;
  const { models, pending, siteUpdates } = data;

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
