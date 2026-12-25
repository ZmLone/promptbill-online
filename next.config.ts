import type { NextConfig } from 'next';

// Security headers (including CSP and HSTS) are enforced by Cloudflare Workers
// in worker/securityHeaders.ts and static asset rules in public/_headers.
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
