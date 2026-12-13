import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { JsonLd } from '@/components/JsonLd';
import { DeferredGtag } from '@/components/DeferredGtag';
import { SiteUpdatesBanner } from '@/components/SiteUpdatesBanner';
import { getAllSiteUpdates } from '@/lib/siteUpdatesServer';
import { getActiveSiteUpdates } from '@/lib/siteUpdates';
import { clampMetaDescription, SITE_URL, SITE_NAME } from '@/lib/seo';

const inter = Inter({
  subsets: ['latin'],
  weight: 'variable',
  variable: '--font-inter',
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
});

// JetBrains Mono intentionally not loaded: no CSS variable consumed it
// (font-mono resolves to the system mono stack), so its preload was pure
// render-blocking weight on every route's LCP.

const DEFAULT_TITLE = 'PromptBill — LLM API Pricing & Token Calculator';
const DEFAULT_DESC = clampMetaDescription(
  'Compare verified LLM API token prices (USD per 1M tokens) across providers, estimate 30-day spend with caching, and track benchmarks.'
);
const DEFAULT_OG_DESC =
  'Compare verified LLM API token prices (USD per 1M), estimate 30-day spend with caching, and track benchmarks.';
const DEFAULT_OG_IMAGE = `${SITE_URL}/api/og/race?view=home`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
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
    title: SITE_NAME,
    statusBarStyle: 'default',
  },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_OG_DESC,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: 'PromptBill — LLM API Pricing & Token Calculator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_OG_DESC,
    images: [DEFAULT_OG_IMAGE],
  },
  other: {
    'google-adsense-account': 'ca-pub-5043922092324792',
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
  // Required for env(safe-area-inset-*) to report real values on
  // notched iPhones/Androids — without it the mobile bottom bar
  // sits under the home-indicator/gesture area.
  viewportFit: 'cover',
};

const BRAND_ORGANIZATION_JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: 'promptbill.online',
      url: SITE_URL,
      description: DEFAULT_DESC,
      logo: {
        '@type': 'ImageObject',
        '@id': `${SITE_URL}/#logo`,
        url: `${SITE_URL}/icon-512.png?v=2`,
        contentUrl: `${SITE_URL}/icon-512.png?v=2`,
        width: 512,
        height: 512,
        caption: SITE_NAME,
      },
      image: {
        '@id': `${SITE_URL}/#logo`,
      },
      sameAs: [
        'https://github.com/ZmLone/promptbill-online',
        'https://dev.to',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: DEFAULT_DESC,
      publisher: {
        '@id': `${SITE_URL}/#organization`,
      },
      inLanguage: 'en-US',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${SITE_URL}/models?q={search_term_string}`,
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
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-[#f8fafc] text-slate-950 font-sans antialiased selection:bg-slate-900 selection:text-white">
        <JsonLd data={BRAND_ORGANIZATION_JSONLD} />
        <DeferredGtag />
        <SiteUpdatesBanner updates={getActiveSiteUpdates(getAllSiteUpdates())} />
        {children}
      </body>
    </html>
  );
}
