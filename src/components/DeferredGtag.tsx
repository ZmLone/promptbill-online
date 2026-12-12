'use client';

import React, { useEffect, useState } from 'react';
import Script from 'next/script';

const GA_MEASUREMENT_ID = 'G-6RGR9C2389';

export function DeferredGtag() {
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    let triggered = false;
    let idleCallbackId: number | null = null;

    const enable = () => {
      if (triggered) return;
      triggered = true;
      if (idleCallbackId !== null) window.cancelIdleCallback(idleCallbackId);
      setShouldLoad(true);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((event) => window.addEventListener(event, enable, { passive: true, once: true }));

    // Safari < 26 has no requestIdleCallback — fall back to a timer so
    // analytics still loads (no crash, no main-thread work during paint).
    if (typeof window.requestIdleCallback === 'function') {
      idleCallbackId = window.requestIdleCallback(enable, { timeout: 10000 });
    } else {
      idleCallbackId = window.setTimeout(enable, 4000) as unknown as number;
    }

    return () => {
      if (idleCallbackId !== null) window.cancelIdleCallback(idleCallbackId);
      events.forEach((event) => window.removeEventListener(event, enable));
    };
  }, []);

  if (!shouldLoad) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="lazyOnload"
      />
      <Script id="gtag-init-deferred" strategy="lazyOnload">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: true });
        `}
      </Script>
    </>
  );
}
