'use client';

import React, { useEffect, useState } from 'react';
import Script from 'next/script';
import {
  buildConsentV2Update,
  CONSENT_CHANGE_EVENT,
  CONSENT_STORAGE_KEY,
  GA_MEASUREMENT_ID,
  readStoredConsent,
  shouldLoadAnalytics,
  type StoredConsentRecord,
} from '@/lib/consent';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __pbGtagConfigured?: boolean;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

function expireGaCookies() {
  if (typeof document === 'undefined') return;
  const host = window.location.hostname;
  const parts = document.cookie ? document.cookie.split(';') : [];
  for (const part of parts) {
    const name = part.trim().split('=')[0];
    if (name === '_ga' || name === '_gid' || name.startsWith('_ga_')) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      if (host && host.includes('.')) {
        document.cookie = `${name}=; Max-Age=0; path=/; domain=.${host.replace(/^www\./, '')}; SameSite=Lax`;
      }
    }
  }
}

function pushConsentUpdate(analyticsGranted: boolean) {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
  window.gtag('consent', 'update', buildConsentV2Update(analyticsGranted));
}

export function DeferredGtag() {
  const analyticsDisabledEnv = process.env.NEXT_PUBLIC_DISABLE_ANALYTICS === 'true';
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let idleCallbackId: number | null = null;
    let timerId: number | null = null;
    let loadTriggered = false;

    const clearScheduled = () => {
      if (idleCallbackId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleCallbackId);
        idleCallbackId = null;
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const triggerLoad = () => {
      if (cancelled || loadTriggered) return;
      loadTriggered = true;
      clearScheduled();
      setShouldLoad(true);
    };

    const applyRecord = (record: StoredConsentRecord | null, immediate: boolean) => {
      const allow = shouldLoadAnalytics({ stored: record, analyticsDisabledEnv });
      window[`ga-disable-${GA_MEASUREMENT_ID}`] = !allow;
      if (record !== null) {
        pushConsentUpdate(allow);
      }
      if (!allow) {
        clearScheduled();
        expireGaCookies();
        setShouldLoad(false);
        return;
      }
      if (immediate) {
        triggerLoad();
        return;
      }
      if (loadTriggered) {
        setShouldLoad(true);
        return;
      }
      const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
      const onInteract = () => {
        events.forEach((ev) => window.removeEventListener(ev, onInteract));
        triggerLoad();
      };
      events.forEach((ev) => window.addEventListener(ev, onInteract, { passive: true, once: true }));
      if (typeof window.requestIdleCallback === 'function') {
        idleCallbackId = window.requestIdleCallback(onInteract, { timeout: 10000 });
      } else {
        timerId = window.setTimeout(onInteract, 4000);
      }
    };

    // Initial load: strictly honor stored consent (default denied on first visit).
    applyRecord(readStoredConsent(window.localStorage), false);

    const onConsentChange = (e: Event) => {
      const custom = e as CustomEvent<StoredConsentRecord>;
      applyRecord(custom.detail ?? readStoredConsent(window.localStorage), true);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === CONSENT_STORAGE_KEY) {
        applyRecord(readStoredConsent(window.localStorage), true);
      }
    };

    window.addEventListener(CONSENT_CHANGE_EVENT, onConsentChange);
    window.addEventListener('storage', onStorage);

    return () => {
      cancelled = true;
      clearScheduled();
      window.removeEventListener(CONSENT_CHANGE_EVENT, onConsentChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [analyticsDisabledEnv]);

  if (!shouldLoad) return null;

  return (
    <>
      <Script
        id="gtag-js-deferred"
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="lazyOnload"
      />
      <Script id="gtag-init-deferred" strategy="lazyOnload">
        {`
          if (!window.__pbGtagConfigured) {
            window.__pbGtagConfigured = true;
            window.dataLayer = window.dataLayer || [];
            window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
            window.gtag('js', new Date());
            window.gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: true, anonymize_ip: true });
          }
        `}
      </Script>
    </>
  );
}
