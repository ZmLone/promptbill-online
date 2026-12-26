import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPermanentRedirectResponse,
  PERMANENT_REDIRECTS,
  resolvePermanentRedirect,
} from '../redirects.ts';
import {
  applySecurityHeaders,
  BASE_SECURITY_HEADERS,
  buildCspHeader,
  HSTS_HEADER,
} from '../securityHeaders.ts';

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  const signature = buf.subarray(0, 8);
  const expected = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.deepEqual(signature, expected, 'Expected valid PNG signature');
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('worker compliance: redirects, security headers, and OG image', () => {
  it('resolves all permanent 301 redirects cleanly without loops or chains', () => {
    const cases: Array<[string, string]> = [
      ['https://promptbill.online/deals', 'https://promptbill.online/advertise'],
      ['https://promptbill.online/deals/', 'https://promptbill.online/advertise'],
      ['https://promptbill.online/calculator?x=1&b=2', 'https://promptbill.online/?x=1&b=2#estimator'],
      ['https://promptbill.online/calculator/', 'https://promptbill.online/#estimator'],
      ['https://promptbill.online/enquiry?ref=nav', 'https://promptbill.online/advertise?ref=nav#advertise-enquiry-form'],
      ['https://promptbill.online/enquiry/', 'https://promptbill.online/advertise#advertise-enquiry-form'],
      ['https://promptbill.online/providers/alibaba-qwen', 'https://promptbill.online/providers/alibaba'],
      ['https://promptbill.online/providers/alibaba-qwen/', 'https://promptbill.online/providers/alibaba'],
      ['https://promptbill.online/providers/alibaba-qwen?utm_source=test&ref=1', 'https://promptbill.online/providers/alibaba?utm_source=test&ref=1'],
      // resolvePermanentRedirect normalizes case once invoked by the Worker;
      // at the edge, wrangler.jsonc run_worker_first matches exact lowercase paths
      // (verified via wrangler dev --local: /PROVIDERS/ALIBABA-QWEN returns 404 from ASSETS).
      ['https://promptbill.online/PROVIDERS/ALIBABA-QWEN/', 'https://promptbill.online/providers/alibaba'],
      ['https://promptbill.online/models/command-r7b', 'https://promptbill.online/models/cohere-command-r7b'],
      ['https://promptbill.online/models/command-r7b/', 'https://promptbill.online/models/cohere-command-r7b'],
      ['https://promptbill.online/models/command-r7b/?v=2', 'https://promptbill.online/models/cohere-command-r7b?v=2'],
      ['https://promptbill.online/news', 'https://promptbill.online/updates'],
      ['https://promptbill.online/news/', 'https://promptbill.online/updates'],
      ['https://promptbill.online/news?page=2', 'https://promptbill.online/updates?page=2'],
    ];

    for (const [input, expectedLocation] of cases) {
      const loc = resolvePermanentRedirect(new URL(input));
      assert.equal(loc, expectedLocation, `Unexpected redirect for ${input}`);
      const res = buildPermanentRedirectResponse(loc!);
      assert.equal(res.status, 301);
      assert.equal(res.headers.get('Location'), expectedLocation);

      // Ensure no redirect chains (destination path never triggers another redirect)
      const secondHop = resolvePermanentRedirect(new URL(expectedLocation));
      assert.equal(secondHop, null, `Redirect chain detected at ${expectedLocation}`);
    }

    assert.equal(PERMANENT_REDIRECTS.length, 6);
    assert.equal(resolvePermanentRedirect(new URL('https://promptbill.online/pricing')), null);
    assert.equal(resolvePermanentRedirect(new URL('https://promptbill.online/advertise')), null);
    assert.equal(resolvePermanentRedirect(new URL('https://promptbill.online/')), null);
    assert.equal(resolvePermanentRedirect(new URL('https://promptbill.online/updates')), null);
  });

  it('keeps wrangler.jsonc run_worker_first in parity with every PERMANENT_REDIRECTS source', () => {
    const wranglerRaw = fs.readFileSync(path.resolve(process.cwd(), 'wrangler.jsonc'), 'utf8');
    const wrangler = JSON.parse(wranglerRaw) as {
      assets?: { run_worker_first?: string[] };
    };
    const runWorkerFirst = new Set(wrangler.assets?.run_worker_first ?? []);
    for (const rule of PERMANENT_REDIRECTS) {
      assert.ok(
        runWorkerFirst.has(rule.source),
        `Missing ${rule.source} in wrangler.jsonc assets.run_worker_first`,
      );
      assert.ok(
        runWorkerFirst.has(`${rule.source}/`),
        `Missing ${rule.source}/ in wrangler.jsonc assets.run_worker_first`,
      );
    }
  });

  it('applies CSP, security headers, and HTTPS-only HSTS without Vercel or unsafe-eval', () => {
    const prodUrl = new URL('https://promptbill.online/pricing');
    const prodRes = applySecurityHeaders(new Response('ok'), prodUrl);
    for (const [key, val] of Object.entries(BASE_SECURITY_HEADERS)) {
      assert.equal(prodRes.headers.get(key), val, `Missing header ${key}`);
    }
    const prodCsp = prodRes.headers.get('Content-Security-Policy') ?? '';
    assert.ok(prodCsp.includes('upgrade-insecure-requests'));
    assert.ok(prodCsp.includes('challenges.cloudflare.com'));
    assert.ok(prodCsp.includes('www.googletagmanager.com'));
    assert.equal(prodCsp.includes('unsafe-eval'), false);
    assert.equal(prodCsp.includes('vercel-scripts'), false);
    assert.equal(prodCsp.includes('vercel-insights'), false);
    assert.equal(prodRes.headers.get('Strict-Transport-Security'), HSTS_HEADER);

    const localUrl = new URL('http://localhost:8787/pricing');
    const localRes = applySecurityHeaders(new Response('ok'), localUrl);
    assert.equal(localRes.headers.get('Strict-Transport-Security'), null);
    assert.equal(
      (localRes.headers.get('Content-Security-Policy') ?? '').includes('upgrade-insecure-requests'),
      false,
    );
  });

  it('keeps public/_headers in exact parity with worker/securityHeaders.ts', () => {
    const headersPath = path.resolve(process.cwd(), 'public/_headers');
    const raw = fs.readFileSync(headersPath, 'utf8');
    const expectedCsp = buildCspHeader({ includeUpgradeInsecureRequests: true });
    assert.ok(raw.includes(`Content-Security-Policy: ${expectedCsp}`), 'CSP mismatch in public/_headers');
    for (const [key, val] of Object.entries(BASE_SECURITY_HEADERS)) {
      assert.ok(raw.includes(`${key}: ${val}`), `Header ${key} mismatch in public/_headers`);
    }
    assert.ok(raw.includes(`Strict-Transport-Security: ${HSTS_HEADER}`));
    assert.ok(raw.includes('/admin/*') && raw.includes('X-Robots-Tag: noindex, nofollow'));
  });

  it('verifies public/og-card.png is a valid 1200x630 PNG', () => {
    const ogPath = path.resolve(process.cwd(), 'public/og-card.png');
    const dims = readPngDimensions(ogPath);
    assert.deepEqual(dims, { width: 1200, height: 630 });
    const size = fs.statSync(ogPath).size;
    assert.ok(size > 5000 && size < 200_000, `Unexpected OG PNG size: ${size}`);
  });

  it('handles encoded query params, uppercase paths, non-matching lookalikes, and ads.txt integrity', () => {
    assert.equal(
      resolvePermanentRedirect(new URL('https://promptbill.online/DEALS/?utm_campaign=a%20b')),
      'https://promptbill.online/advertise?utm_campaign=a%20b',
    );
    assert.equal(
      resolvePermanentRedirect(new URL('https://promptbill.online/Calculator?q=hello%20world&a=1%2F2')),
      'https://promptbill.online/?q=hello%20world&a=1%2F2#estimator',
    );
    assert.equal(
      resolvePermanentRedirect(new URL('https://promptbill.online/ENQUIRY/?ref=test%2F1')),
      'https://promptbill.online/advertise?ref=test%2F1#advertise-enquiry-form',
    );

    // Lookalikes and subpaths must never accidentally match redirect rules.
    for (const nonMatch of [
      'https://promptbill.online/deals-extra',
      'https://promptbill.online/calculator/sub',
      'https://promptbill.online/enquiry-form',
      'https://promptbill.online/tools/cache-batch-calculator',
      'https://promptbill.online/news/deepseek-r1-0528-price-drop-2026-12-03',
      'https://promptbill.online/news/minimax-m3-1-flash-new-model-2026-12-03',
      'https://promptbill.online/models/muse-wonder-full',
      'https://promptbill.online/compare/claude-haiku-5-5-vs-gemini-4-carbon',
      'https://promptbill.online/compare/gemini-4-hydrogen-vs-qwen-3-7-flash',
    ]) {
      assert.equal(resolvePermanentRedirect(new URL(nonMatch)), null, `Unexpected match for ${nonMatch}`);
    }

    const adsTxt = fs.readFileSync(path.resolve(process.cwd(), 'public/ads.txt'), 'utf8').trim();
    assert.equal(adsTxt, 'google.com, pub-5043922092324792, DIRECT, f08c47fec0942fa0');
  });
});
