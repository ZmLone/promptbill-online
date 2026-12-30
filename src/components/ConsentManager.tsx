'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Shield, X } from 'lucide-react';
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_STORAGE_KEY,
  getSafeLocalStorage,
  OPEN_CONSENT_SETTINGS_EVENT,
  readStoredConsent,
  writeStoredConsent,
  type StoredConsentRecord,
} from '@/lib/consent';

declare global {
  interface Window {
    googlefc?: {
      callbackQueue?: Array<unknown>;
      showRevocationMessage?: () => void;
    };
  }
}

let memoryConsentRaw = '';

function dispatchConsentChange(record: StoredConsentRecord) {
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: record }));
}

function isSuppressedPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/') || pathname === '/404';
}

const subscribeNoop = () => () => {};

function subscribeConsent(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === CONSENT_STORAGE_KEY) callback();
  };
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getConsentSnapshot(): string {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      const value = storage.getItem(CONSENT_STORAGE_KEY);
      if (value) return value;
    } catch {
      // Fall back to in-memory snapshot when storage access fails.
    }
  }
  return memoryConsentRaw;
}

export function ConsentManager() {
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const rawConsent = useSyncExternalStore(subscribeConsent, getConsentSnapshot, () => '');
  const [dialogOpen, setDialogOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOpen = () => {
      previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setDialogOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDialogOpen(false);
    };
    window.addEventListener(OPEN_CONSENT_SETTINGS_EVENT, onOpen);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener(OPEN_CONSENT_SETTINGS_EVENT, onOpen);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (dialogOpen) {
      closeButtonRef.current?.focus();
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [dialogOpen]);

  const applyChoice = useCallback((analytics: boolean) => {
    const next = writeStoredConsent(getSafeLocalStorage(), analytics);
    memoryConsentRaw = JSON.stringify(next);
    dispatchConsentChange(next);
    setDialogOpen(false);
  }, []);

  if (!mounted) return null;

  const pathname = window.location.pathname || '';
  if (isSuppressedPath(pathname)) return null;

  const stored: StoredConsentRecord | null = rawConsent
    ? readStoredConsent({ getItem: () => rawConsent })
    : null;
  const hasGoogleCmp = typeof window.googlefc?.showRevocationMessage === 'function';
  const showBanner = stored === null && !dialogOpen;

  return (
    <>
      {showBanner ? (
        <aside
          role="region"
          aria-label="Privacy and analytics preferences"
          data-consent-banner="true"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-40 rounded-2xl border border-slate-300 bg-white p-4 shadow-lg sm:left-auto sm:right-4 sm:max-w-[26rem] md:bottom-4"
        >
          <div className="space-y-2.5 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-bold text-slate-950">
              <Shield className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Privacy &amp; Analytics Preferences</span>
            </div>
            <p className="leading-relaxed">
              PromptBill uses essential browser storage for local tools and optional Google Analytics (GA4) to measure aggregate traffic. Advertising is not currently enabled. Optional analytics stay off unless you accept.{' '}
              <Link
                href="/privacy-policy"
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Privacy Policy
              </Link>
            </p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => applyChoice(false)}
                className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
              >
                Reject Non-Essential
              </button>
              <button
                type="button"
                onClick={() => applyChoice(true)}
                className="flex-1 min-h-[40px] rounded-lg border border-slate-900 bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Accept Analytics
              </button>
            </div>
          </div>
        </aside>
      ) : null}

      {dialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pb-consent-dialog-title"
            data-consent-dialog="true"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4 text-xs sm:text-sm text-slate-700"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="space-y-0.5">
                <h2
                  id="pb-consent-dialog-title"
                  className="text-base sm:text-lg font-bold text-slate-950"
                >
                  Privacy &amp; Analytics Preferences
                </h2>
                <p className="text-xs text-slate-500">
                  Manage optional analytics consent on this browser.
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setDialogOpen(false)}
                aria-label="Close privacy preferences"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Essential Browser Storage</span>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                    Always on
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Stores your theme, consent choice, dismissed notices, and local workspace items (watchlists, saved workloads, comparisons) directly in your browser.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Optional Analytics (Google Analytics 4)</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      stored?.analytics
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {stored?.analytics ? 'Enabled' : 'Disabled (Default)'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Helps measure aggregate traffic and page reliability. Stays blocked until you opt in, and you can withdraw consent at any time.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-950">Advertising Consent</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    Ads disabled
                  </span>
                </div>
                <p className="text-xs text-amber-950/90 leading-relaxed">
                  Live programmatic advertising is currently disabled, and all Google advertising consent signals remain denied by default. Before serving personalized ads in the EEA, UK, or Switzerland, PromptBill will use a Google-certified IAB TCF CMP. This preferences panel is not a Google-certified CMP.
                </p>
                {hasGoogleCmp ? (
                  <button
                    type="button"
                    onClick={() => window.googlefc?.showRevocationMessage?.()}
                    className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                  >
                    Open Google Ad Privacy Settings
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <Link
                href="/privacy-policy"
                onClick={() => setDialogOpen(false)}
                className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Read Privacy Policy
              </Link>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyChoice(false)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                >
                  Reject / Withdraw Analytics Consent
                </button>
                <button
                  type="button"
                  onClick={() => applyChoice(true)}
                  className="min-h-[40px] rounded-lg border border-slate-900 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Accept Optional Analytics
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
