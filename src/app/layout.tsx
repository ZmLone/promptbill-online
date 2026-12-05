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
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || 'G-6RGR9C2389';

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
      </head>
      <body className="min-h-screen bg-white text-slate-950 font-sans antialiased selection:bg-slate-900 selection:text-white">
        <JsonLd data={BRAND_ORGANIZATION_JSONLD} />
        <GlobalModelLogoHydrator />
        {children}
      </body>
    </html>
  );
}