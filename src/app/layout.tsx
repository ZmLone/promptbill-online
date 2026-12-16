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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const allUpdates = await getAllSiteUpdates(); const activeUpdates = getActiveSiteUpdates(allUpdates);
  const topBarCount = activeUpdates.filter((u) => u.displayStyle !== 'sticky-note').length;
  // The banner is server-rendered in-flow (first paint), so the sticky site
  // header and the fixed detail-page header must start below it. Publishing
  // the reserved height as a CSS custom property before first paint means
  // nothing moves when JS hydrates; the dismissal script below zeroes it
  // for visitors who already dismissed every active update.
  // Measured against the real banner copy at 320/375/640/768/1280px: the
  // title+message+link wrap to ~6 lines (~196px) at 320px, ~5 lines
  // (~164px) at 375px, ~3 lines (~112px) at 640px, and a single 36px row
  // (+border) at 768px+. globals.css caps this published value per
  // breakpoint, so the server default only needs to cover the tallest
  // (320px) case; dismissed visitors get 0px from the pre-paint script.
  const bannerOffset = topBarCount > 0 ? '196px' : '0px';
  const bannerIds = activeUpdates.map((u) => u.id).join(',');

  return (
    <html
      lang="en"
      className={inter.variable}
      suppressHydrationWarning
      style={{ ['--site-banner-offset' as string]: bannerOffset }}
    >
      <head>
        <script
          // Enables the real Inter family once its preload has landed
          // (document.fonts.ready). Until then globals.css paints text in
          // the metric-adjusted "Inter Fallback" only — Arial's advances
          // differ from Inter's, so swapping families mid-paint reflowed
          // centered header/hero text by a few px on every route.
          dangerouslySetInnerHTML={{
            __html: `(function(){var done=false,mark=function(){if(done)return;done=true;document.documentElement.classList.add('font-inter-ready');};var fail=setTimeout(mark,1500);if(document.fonts&&document.fonts.load){try{Promise.all([document.fonts.load('600 16px Inter'),document.fonts.load('800 16px Inter')]).then(function(){clearTimeout(fail);mark();},function(){clearTimeout(fail);mark();});}catch(e){clearTimeout(fail);mark();}}else{clearTimeout(fail);mark();}})();`,
          }}
        />
        <script
          // Runs before first paint, so already-dismissed updates never
          // paint and the reserved offset is released in the same frame.
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var raw=localStorage.getItem('promptbill_site_updates_dismissed_v1');if(!raw)return;var dismissed=JSON.parse(raw);var ids='${bannerIds}'.split(',').filter(Boolean);var anyVisible=false;ids.forEach(function(id){if(dismissed&&dismissed[id]===true){var st=document.createElement('style');st.textContent='[data-site-update="'+id+'"]{display:none!important}';document.head.appendChild(st);}else{anyVisible=true;}});if(ids.length>0&&!anyVisible){document.documentElement.style.setProperty('--site-banner-offset','0px');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#f8fafc] text-slate-950 font-sans antialiased selection:bg-slate-900 selection:text-white">
        <JsonLd data={BRAND_ORGANIZATION_JSONLD} />
        <DeferredGtag />
        <SiteUpdatesBanner updates={activeUpdates} />
        {children}
      </body>
    </html>
  );
}
