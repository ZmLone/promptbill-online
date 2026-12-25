import type { MetadataRoute } from 'next';

const DISALLOWED_PATHS = ['/admin', '/admin/', '/api/admin/', '/api/'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/og/'],
        disallow: DISALLOWED_PATHS,
      },
      {
        userAgent: 'Mediapartners-Google',
        allow: ['/', '/api/og/'],
        disallow: DISALLOWED_PATHS,
      },
      {
        userAgent: 'AdsBot-Google',
        allow: ['/', '/api/og/'],
        disallow: DISALLOWED_PATHS,
      },
      {
        userAgent: [
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'Perplexity-User',
          'Claude-SearchBot',
          'Claude-User',
          'Googlebot',
          'Bingbot',
        ],
        allow: ['/', '/api/og/'],
        disallow: DISALLOWED_PATHS,
      },
      {
        userAgent: ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended'],
        allow: ['/', '/api/og/'],
        disallow: DISALLOWED_PATHS,
      },
      {
        userAgent: 'Google-Display-Ads-Bot',
        allow: ['/', '/api/og/'],
        disallow: DISALLOWED_PATHS,
      },
    ],
    sitemap: 'https://promptbill.online/sitemap.xml',
  };
}

export const dynamic = 'force-static';
