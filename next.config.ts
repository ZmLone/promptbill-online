import type { NextConfig } from 'next';

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://va.vercel-scripts.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: https://www.googletagmanager.com https://*.google-analytics.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://va.vercel-scripts.com https://vitals.vercel-insights.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com https://openrouter.ai https://challenges.cloudflare.com",
  "frame-src 'self' https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com https://www.googletagmanager.com https://challenges.cloudflare.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Modern evergreen targets (mirrors the package.json browserslist:
  // chrome/edge/firefox >= 111, safari >= 16.4). Next still emits a
  // `polyfills-<hash>.js` chunk built from core-js-stable, but it is
  // referenced with `noModule`, so only browsers WITHOUT ES-module
  // support download it. Every targeted browser (Chrome 111+, Edge 111+,
  // Firefox 111+, Safari 16.4+) supports modules natively, so this file
  // is never fetched in practice — Lighthouse's "legacy JavaScript"
  // audit flags its mere presence in the manifest. Chrome 111+ has
  // Array.prototype.at/flat/flatMap, Object.fromEntries/hasOwn and
  // String.prototype.trimStart/trimEnd built in, so no replacement
  // polyfill is needed; keep the browserslist as the contract.
  images: {
    unoptimized: true,
  },
  staticPageGenerationTimeout: 180,
  experimental: {
    // NOTE: workerThreads/cpus were pinned to 1 when this site still
    // prerendered ~1000 pages (build-peak memory on the Render free
    // 512MB instance). With compare/cost detail pages generated
    // on-demand (ISR), the prerender set is small enough that the
    // default parallelism is safe AND much faster; raising the cap
    // here would bring the OOM back. Keep defaults.
    //
    // inlineCss REMOVED: it inlined the ~110KB stylesheet into every
    // one of ~1000 HTML files (no cross-page caching, +~110KB on
    // every navigation). As a linked stylesheet it is downloaded
    // once, cached immutably, and reused on every subsequent page.
    // (localStorage tracking below ensures this stays intentional.)
  },
  // Server code reads the split catalog via synchronous fs
  // (src/lib/catalog.ts reads public/data/models-full.json at module
  // load). Scope the traced include to the routes that actually run
  // the server catalog — previously '/*' shipped the whole data dir
  // into EVERY serverless function, inflating the deploy by
  // megabytes per function and pushing Render's memory limit.
  outputFileTracingIncludes: {
    '/api/*': ['./public/data/**/*'],
    '/models/*': ['./public/data/**/*'],
    '/compare/*': ['./public/data/**/*'],
    '/cost/*': ['./public/data/**/*'],
    '/providers/*': ['./public/data/**/*'],
    '/pricing/*': ['./public/data/**/*'],
    '/leaderboard': ['./public/data/**/*'],
    '/playground': ['./public/data/**/*'],
    '/tools/*': ['./public/data/**/*'],
    '/best/*': ['./public/data/**/*'],
    '/tiers/*': ['./public/data/**/*'],
    '/': ['./public/data/**/*'],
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
    ];
  },
  async headers() {
    return [
      {
        source: '/admin/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet' }],
      },
      {
        source: '/admin',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet' }],
      },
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
        ],
      },
    ];
  },
};

export default nextConfig;
