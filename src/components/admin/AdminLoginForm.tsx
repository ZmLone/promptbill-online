'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

export function AdminLoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!password.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (res.ok && data?.ok) {
        router.refresh();
        return;
      }
      setError(data?.error || 'Could not unlock the admin dashboard.');
    } catch {
      setError('Network error while unlocking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-slate-950">Unlock PromptBill Admin</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Enter the admin password configured in your environment variables to review and
          publish model, pricing, and benchmark updates.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter admin password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 pr-16 text-sm text-slate-900"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-600"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        {error ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={submitting || !password.trim()}
          className="min-h-[42px] w-full rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
        >
          {submitting ? 'Unlocking…' : 'Open Approval Dashboard'}
        </button>
      </form>
    </div>
  );
}
