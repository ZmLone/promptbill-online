'use client';

import React, { useEffect, useState } from 'react';
import Script from 'next/script';

const GA_MEASUREMENT_ID = 'G-6RGR9C2389';

export function DeferredGtag() {
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    let triggered = false;

    const enable = () => {
      if (triggered) return;
      triggered = true;
      setShouldLoad(true);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((event) => window.addEventListener(event, enable, { passive: true, once: true }));

    const timer = window.setTimeout(enable, 3500);

    return () => {
      window.clearTimeout(timer);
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
