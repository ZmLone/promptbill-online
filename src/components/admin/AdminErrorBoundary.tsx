'use client';

import React from 'react';

export const ADMIN_DRAFT_STORAGE_KEY = 'promptbill_admin_staged_draft_v1';

interface AdminErrorBoundaryProps {
  children: React.ReactNode;
}

interface AdminErrorBoundaryState {
  error: Error | null;
}

/**
 * Client error boundary for the /admin workspace. Any render/runtime error
 * in the registry client (including hydration failures surfaced as throws)
 * shows a clean recovery UI instead of a white screen. The primary action
 * clears the persisted draft — a corrupted/stale draft is the most common
 * cause of repeat /admin crashes — then reloads into fresh server data.
 */
export class AdminErrorBoundary extends React.Component<
  AdminErrorBoundaryProps,
  AdminErrorBoundaryState
> {
  state: AdminErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AdminErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep diagnostics in the console for the admin; never throw here.
    console.error('[admin] render error:', error, info.componentStack);
  }

  private handleClearDraftAndReload = (): void => {
    try {
      window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
    } catch {
      // Storage may be unavailable; reload anyway.
    }
    window.location.reload();
  };

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <main className="flex min-h-[50vh] items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-rose-200 bg-white p-6 shadow-sm" role="alert">
          <h2 className="text-lg font-bold text-slate-950">Admin hit a snag</h2>
          <p className="text-sm leading-relaxed text-slate-600">
            The dashboard failed to render. A corrupted or stale saved draft is the most
            common cause — clearing it reloads the latest server data. Your published
            catalog is unaffected.
          </p>
          <p className="rounded-lg bg-rose-50 px-3 py-2 font-mono text-[11px] text-rose-800">
            {error.name}: {error.message}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleClearDraftAndReload}
              className="min-h-[40px] rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
            >
              Clear saved draft &amp; reload
            </button>
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Retry render
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reload
            </button>
          </div>
        </div>
      </main>
    );
  }
}
