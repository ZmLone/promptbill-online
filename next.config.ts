import type { NextConfig } from 'next';

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://va.vercel-scripts.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://va.vercel-scripts.com https://vitals.vercel-insights.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://openrouter.ai",
  "frame-src 'self' https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join('; ');

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: '/index.html',
        destination: '/',
        permanent: true,
      },
      {
        source: '/index.php',
        destination: '/',
        permanent: true,
      },
      {
        source: '/models/gpt-6-1-sol',
        destination: '/models/gpt-6-2-sol',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: cspHeader,
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Last-Modified',
            value: 'Wed, 25 Nov 2026 09:08:00 GMT',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
```[cite: 12]

---

### 2. `src/app/layout.tsx` (Google Analytics `gtag.js` added)

```tsx
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { GlobalModelLogoHydrator } from '@/components/GlobalModelLogoHydrator';
import { JsonLd } from '@/components/JsonLd';
import { clampMetaDescription } from '@/lib/seo';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const BASE_URL = 'https://promptbill.online';
const DEFAULT_TITLE = 'PromptBill — LLM API Pricing & Token Calculator';
const DEFAULT_DESC = clampMetaDescription(
  'Compare verified LLM API token prices (USD per 1M tokens) across providers, estimate 30-day spend with caching, and track benchmarks.'
);
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || '';

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  applicationName: 'PromptBill',
  title: {
    default: DEFAULT_TITLE,
    template: '%s | PromptBill',
  },
  description: DEFAULT_DESC,
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico?v=2', sizes: '48x48' },
      { url: '/icon-192.png?v=2', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png?v=2', sizes: '512x512', type: 'image/png' },
      { url: '/favicon-48x48.png?v=2', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-32x32.png?v=2', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png?v=2', sizes: '16x16', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico?v=2'],
    apple: [
      { url: '/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    title: 'PromptBill',
    statusBarStyle: 'default',
  },
  alternates: {
    canonical: BASE_URL,
  },
  openGraph: {
    type: 'website',
    url: BASE_URL,
    siteName: 'PromptBill',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESC,
    images: [
      {
        url: `${BASE_URL}/logo.png?v=2`,
        width: 512,
        height: 512,
        alt: 'PromptBill Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESC,
    images: [`${BASE_URL}/logo.png?v=2`],
  },
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
    'max-video-preview': -1,
  },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  width: 'device-width',
  initialScale: 1,
};

const BRAND_ORGANIZATION_JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: 'PromptBill',
      alternateName: 'promptbill.online',
      url: BASE_URL,
      description: DEFAULT_DESC,
      logo: {
        '@type': 'ImageObject',
        '@id': `${BASE_URL}/#logo`,
        url: `${BASE_URL}/icon-512.png?v=2`,
        contentUrl: `${BASE_URL}/icon-512.png?v=2`,
        width: 512,
        height: 512,
        caption: 'PromptBill',
      },
      image: {
        '@id': `${BASE_URL}/#logo`,
      },
      sameAs: [
        'https://github.com/ZmLone/promptbill-online',
        'https://dev.to',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      url: BASE_URL,
      name: 'PromptBill',
      description: DEFAULT_DESC,
      publisher: {
        '@id': `${BASE_URL}/#organization`,
      },
      inLanguage: 'en-US',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${BASE_URL}/models?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        {GA_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_ID}');
              `}
            </Script>
          </>
        ) : null}
      </head>
      <body className="min-h-screen bg-white text-slate-950 font-sans antialiased selection:bg-slate-900 selection:text-white">
        <JsonLd data={BRAND_ORGANIZATION_JSONLD} />
        <GlobalModelLogoHydrator />
        {children}
      </body>
    </html>
  );
}
```[cite: 18]

---

### 3. `src/app/global-error.tsx` (PostHog removed)

```tsx
'use client';

import React from 'react';
import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="bg-[#f8fafc] text-slate-900 font-sans antialiased">
        <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
          <p className="text-sm text-slate-600">
            {error?.message || 'An unexpected error occurred while loading promptbill.online.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Try Again
            </button>
            <Link
              href="/"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Back to Leaderboard
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
```[cite: 15]

---

### 4. `instrumentation.ts` & `instrumentation-client.ts` & `posthogLog.ts`
* **`instrumentation.ts`:** Replace with this clean file so Next.js doesn't warn about missing PostHog environment variables:
  ```ts
  export function register() {
    // Server instrumentation hook
  }
  ```[cite: 13]
* **`instrumentation-client.ts`:** Delete this file on GitHub (its only job was initializing `posthog-js`)[cite: 14].
* **`posthogLog.ts`:** If other files import `logEvent` or `posthogLog` from it, keep those exports as clean no-ops for now so nothing breaks before you finish the remaining files[cite: 11]:
  ```ts
  export function logEvent(_eventName: string, _props?: Record<string, unknown>) {}

  export const posthogLog = {
    info: (_message: string, _meta?: Record<string, unknown>) => {},
    warn: (_message: string, _meta?: Record<string, unknown>) => {},
    error: (_message: string, _meta?: Record<string, unknown>) => {},
    capture: (_eventName: string, _props?: Record<string, unknown>) => {},
  };
  ```[cite: 11]

### 5. `LeaderboardClient.tsx`
In `LeaderboardClient.tsx`, remove `import posthog from 'posthog-js';` and delete the `posthog.capture(...)` block inside `handleShareGraph`, keeping the rest of `handleShareGraph` and the component untouched[cite: 19].

Also add **`NEXT_PUBLIC_GA_MEASUREMENT_ID`** (set to your `G-...` ID) in **Vercel → Settings → Environment Variables**, and leave `package.json` as is for now[cite: 17]. Paste the remaining files whenever you're ready and we'll clean those up too.
