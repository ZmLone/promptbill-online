import type { Metadata } from 'next';

/**
 * Metadata helpers for PromptBill: titles, descriptions, canonical URLs.
 */

export const SITE_URL = 'https://promptbill.online';
export const SITE_NAME = 'PromptBill';

export function canonicalUrl(path = '/'): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return cleanPath === '/' ? SITE_URL : `${SITE_URL}${cleanPath.replace(/\/+$/, '')}`;
}

export function clampMetaDescription(text: string, maxChars = 150): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function clampPageTitle(text: string, maxChars = 46): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = (lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim();
  // Never end a title on a dangling connector ("…Pricing &", "…Models —").
  return cut.replace(/[\s&+\-—–·:,]+$/i, '').trim() || cut;
}

/**
 * Shared metadata builder: every route gets an absolute canonical URL
 * plus complete Open Graph / Twitter cards from one call site.
 */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  robotsIndex?: boolean;
}): Metadata {
  const canonical = canonicalUrl(opts.path);
  // Base clamped so the rendered "<title>… | PromptBill" stays ≤ 60 chars.
  const title = clampPageTitle(opts.title, 46);
  const description = clampMetaDescription(opts.description);
  const image = opts.ogImage ?? `${SITE_URL}/api/og/race?view=home`;
  return {
    title: { absolute: `${title} | PromptBill` },
    description,
    alternates: { canonical },
    robots:
      opts.robotsIndex === false
        ? { index: false, follow: true }
        : {
            index: true,
            follow: true,
            'max-snippet': -1,
            'max-image-preview': 'large',
            'max-video-preview': -1,
          },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: canonical,
      siteName: SITE_NAME,
      type: opts.ogType ?? 'website',
      images: [{ url: image, width: 1200, height: 630, alt: `${title} | PromptBill` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [image],
    },
  };
}
