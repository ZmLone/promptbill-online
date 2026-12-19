import type { NextConfig } from 'next';

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://va.vercel-scripts.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: https://www.googletagmanager.com https://*.google-analytics.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://va.vercel-insights.com https://vitals.vercel-insights.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com https://openrouter.ai https://challenges.cloudflare.com",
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
  output: 'export',
  experimental: { cpus: 3 },
};
export default nextConfig;
