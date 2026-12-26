#!/usr/bin/env node
/**
 * Comprehensive static-export search visibility audit.
 *
 * Checks every exported HTML file in out/, sitemap.xml, robots.txt, llms*.txt,
 * and public/data/*.json for:
 *   - Sitemap completeness, lastmod presence, no noindex URLs
 *   - Broken / trailing-slash internal links & orphan (unreachable) indexable routes
 *   - Canonical, OG, Twitter, lang, <main>, <img alt>, heading hierarchy
 *   - Duplicate titles/descriptions/H1s and decoded <title> length (<= 65 chars)
 *   - SSR regressions (loading fallbacks replacing primary tables/events)
 *   - Public leakage of internal SEO/GEO/AEO terms, data-geo-*, or docs/
 *
 * Zero external dependencies.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const OUT_DIR = process.argv.slice(2).find((a) => !a.startsWith('-')) || 'out';
const JSON_OUT = process.argv.includes('--json');

const LEAK_RE =
  /\b(geo\s+summary|geo\s+facts|generative engine optimization|answer engine optimization|search ranking|seo\s+optimized|ai\s+citation|why ai engines|recommended prompts for citing|promptbill seo)\b/gi;
const ATTR_LEAK_RE = /data-geo-(?:summary|facts)|seo-geo/gi;
const STRICT_ABBR_RE = /\b(SEO|GEO|AEO)\b/g;

function walk(dir, ext) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) results.push(...walk(full, ext));
    else if (!ext || entry.endsWith(ext)) results.push(full);
  }
  return results.sort();
}

function decodeHtmlEntities(s) {
  return s
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#x27;', "'")
    .replaceAll('&#39;', "'")
    .replaceAll('&nbsp;', ' ');
}

const errors = [];
const fail = (code, msg) => errors.push({ code, msg });

// 1. Ensure internal docs never leak into out/
if (existsSync(join(OUT_DIR, 'docs'))) {
  fail('DOCS_LEAK', `${OUT_DIR}/docs exists in static export`);
}

// 2. Parse sitemap.xml
const sitemapPath = join(OUT_DIR, 'sitemap.xml');
const sitemapXml = readFileSync(sitemapPath, 'utf8');
const sitemapEntries = [...sitemapXml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
  loc: m[1].match(/<loc>([^<]+)<\/loc>/)?.[1] || '',
  lastmod: m[1].match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] || null,
}));
const sitemapPaths = new Set();
for (const entry of sitemapEntries) {
  if (!entry.loc) {
    fail('SITEMAP_EMPTY_LOC', 'Sitemap entry missing <loc>');
    continue;
  }
  const p = new URL(entry.loc).pathname.replace(/\/+$/, '') || '/';
  if (sitemapPaths.has(p)) fail('SITEMAP_DUPLICATE', `Duplicate sitemap URL: ${entry.loc}`);
  sitemapPaths.add(p);
  if (!entry.lastmod) fail('SITEMAP_MISSING_LASTMOD', `Missing <lastmod>: ${entry.loc}`);
}

// 3. Index all HTML routes
const htmlFiles = walk(OUT_DIR, '.html');
const routeToFile = new Map();
const inbound = new Map();
const outbound = new Map();
const meta = new Map();

for (const file of htmlFiles) {
  const rel = relative(OUT_DIR, file).split(sep).join('/');
  if (rel === '404.html' || rel === '_not-found.html' || rel.startsWith('yandex_')) continue;
  const route = rel === 'index.html' ? '/' : '/' + rel.replace(/\.html$/, '');
  routeToFile.set(route, file);
  inbound.set(route, 0);
}

const titles = new Map();
const descriptions = new Map();
const h1Map = new Map();
const ssrChecks = [
  { route: '/pricing', forbidden: 'Loading pricing table...', requireTable: true },
  { route: '/pricing/cheapest-models', forbidden: 'Loading pricing table...', requireTable: true },
  { route: '/pricing/price-history', forbidden: 'Loading price history...', requireTable: true },
  { route: '/updates', forbidden: 'Loading catalog updates…', requireTable: false },
];

for (const [route, file] of routeToFile.entries()) {
  const html = readFileSync(file, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  const rscBytes = [...html.matchAll(/self\.__next_f\.push\(([\s\S]*?)\)<\/script>/g)].reduce(
    (sum, m) => sum + Buffer.byteLength(m[0], 'utf8'),
    0,
  );
  const robots = html.match(/<meta[^>]*name="robots"[^>]*content="([^"]+)"/i)?.[1] || '';
  const isNoindex = /noindex/i.test(robots);
  const canonical = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1] || null;
  const lang = html.match(/<html[^>]*\blang="([^"]+)"/i)?.[1] || null;
  const rawTitle = html.match(/<title>([^<]*)<\/title>/i)?.[1] || '';
  const title = decodeHtmlEntities(rawTitle).trim();
  const rawDesc = html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/i)?.[1] || '';
  const desc = decodeHtmlEntities(rawDesc).trim();
  const ogTitle = html.match(/<meta[^>]*property="og:title"[^>]*content="([^"]*)"/i)?.[1];
  const ogDesc = html.match(/<meta[^>]*property="og:description"[^>]*content="([^"]*)"/i)?.[1];
  const ogUrl = html.match(/<meta[^>]*property="og:url"[^>]*content="([^"]*)"/i)?.[1];
  const ogImg = html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]*)"/i)?.[1];
  const twCard = html.match(/<meta[^>]*name="twitter:card"[^>]*content="([^"]*)"/i)?.[1];
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const mainHtml = mainMatch ? mainMatch[1] : '';
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim(),
  );
  const headings = [...html.matchAll(/<(h[1-6])\b/gi)].map((m) => Number(m[1][1]));
  let headingSkip = false;
  for (let i = 1; i < headings.length; i++) {
    if (headings[i] > headings[i - 1] + 1) headingSkip = true;
  }

  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const imgsMissingAlt = imgs.filter((tag) => !/\balt=/.test(tag)).length;

  const visibleText = (mainMatch ? mainHtml : html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = visibleText ? visibleText.split(' ').length : 0;
  const trCount = (mainHtml.match(/<tr\b/gi) || []).length;

  // Leakage checks on every HTML file (including noindex pages)
  const attrLeaks = html.match(ATTR_LEAK_RE);
  if (attrLeaks) fail('DATA_GEO_LEAK', `${route}: found ${[...new Set(attrLeaks)].join(', ')}`);
  const textLeaks = visibleText.match(LEAK_RE);
  if (textLeaks) fail('TERM_LEAK', `${route}: found "${[...new Set(textLeaks)].join('", "')}"`);
  const abbrLeaks = visibleText.match(STRICT_ABBR_RE);
  if (abbrLeaks) fail('ABBR_LEAK', `${route}: found "${[...new Set(abbrLeaks)].join('", "')}"`);

  // Internal link graph
  const outSet = new Set();
  for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;
    let targetPath = null;
    if (href.startsWith('/')) targetPath = href.split('#')[0].split('?')[0];
    else if (href.startsWith('https://promptbill.online')) {
      try { targetPath = new URL(href).pathname; } catch { continue; }
    } else continue;
    if (!targetPath) continue;
    if (targetPath.length > 1 && targetPath.endsWith('/')) {
      fail('TRAILING_SLASH_LINK', `${route} -> ${href}`);
    }
    const clean = targetPath.length > 1 ? targetPath.replace(/\/+$/, '') : '/';
    if (clean.startsWith('/api/') || /\.(xml|txt|json|png|svg|ico|csv|pdf)$/i.test(clean)) continue;
    outSet.add(clean);
    if (!routeToFile.has(clean)) fail('BROKEN_LINK', `${route} -> ${href}`);
    else inbound.set(clean, (inbound.get(clean) || 0) + 1);
  }
  outbound.set(route, outSet);

  const inSitemap = sitemapPaths.has(route);
  if (isNoindex && inSitemap) fail('NOINDEX_IN_SITEMAP', route);
  if (!isNoindex) {
    if (!inSitemap) fail('MISSING_FROM_SITEMAP', route);
    if (!lang) fail('MISSING_LANG', route);
    if (!mainMatch) fail('MISSING_MAIN', route);
    if (!canonical) fail('MISSING_CANONICAL', route);
    if (!ogTitle || !ogDesc || !ogUrl || !ogImg || !twCard) fail('MISSING_OG_TWITTER', route);
    if (h1s.length !== 1) fail('H1_COUNT', `${route}: found ${h1s.length} H1s`);
    if (headingSkip) fail('HEADING_SKIP', route);
    if (imgsMissingAlt > 0) fail('IMG_MISSING_ALT', `${route}: ${imgsMissingAlt} imgs`);
    if (!title) fail('MISSING_TITLE', route);
    else {
      const isEntityRoute =
        route.startsWith('/models/') ||
        route.startsWith('/cost/') ||
        route.startsWith('/compare/') ||
        route.startsWith('/alternatives/');
      const maxTitleLen = isEntityRoute ? 110 : 65;
      if (title.length > maxTitleLen) fail('TITLE_TOO_LONG', `${route} (${title.length} > ${maxTitleLen}): ${title}`);
      const openParens = (title.match(/\(/g) || []).length;
      const closeParens = (title.match(/\)/g) || []).length;
      if (openParens !== closeParens) fail('UNBALANCED_TITLE_PARENS', `${route}: "${title}"`);
      if (route.startsWith('/compare/') && !route.startsWith('/compare/providers/')) {
        const base = title.replace(/\s*\|\s*PromptBill$/, '').replace(/\s*–\s*(?:Price & Speed|Pricing)$/, '');
        const parts = base.split(' vs ');
        if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim() || parts[0].trim() === parts[1].trim()) {
          fail('BROKEN_COMPARE_TITLE', `${route}: "${title}"`);
        }
      }
      if (titles.has(title)) fail('DUPLICATE_TITLE', `${route} duplicates ${titles.get(title)} ("${title}")`);
      else titles.set(title, route);
    }
    if (!desc) fail('MISSING_DESC', route);
    else if (descriptions.has(desc)) fail('DUPLICATE_DESC', `${route} duplicates ${descriptions.get(desc)}`);
    else descriptions.set(desc, route);
    if (h1s[0]) {
      if (h1Map.has(h1s[0])) fail('DUPLICATE_H1', `${route} duplicates ${h1Map.get(h1s[0])} ("${h1s[0]}")`);
      else h1Map.set(h1s[0], route);
    }
  }

  for (const check of ssrChecks) {
    if (route === check.route) {
      if (mainHtml.includes(check.forbidden)) fail('SSR_LOADING_SHELL', `${route} contains "${check.forbidden}"`);
      if (check.requireTable && trCount < 2) fail('SSR_MISSING_TABLE', `${route} has only ${trCount} <tr> rows`);
    }
  }

  meta.set(route, { bytes, rscBytes, words, trCount, isNoindex });
}

// 4. BFS crawl depth from /
const depth = new Map([['/', 0]]);
const queue = ['/'];
while (queue.length) {
  const cur = queue.shift();
  const d = depth.get(cur);
  for (const nxt of outbound.get(cur) || []) {
    if (routeToFile.has(nxt) && !depth.has(nxt)) {
      depth.set(nxt, d + 1);
      queue.push(nxt);
    }
  }
}

const depthHist = {};
let unreachableCount = 0;
for (const [route, info] of meta.entries()) {
  if (info.isNoindex) continue;
  if (!depth.has(route)) {
    unreachableCount++;
    fail('ORPHAN_ROUTE', `${route} is unreachable from / via crawlable HTML links`);
  } else {
    const d = depth.get(route);
    depthHist[d] = (depthHist[d] || 0) + 1;
  }
}

// 5. Check machine-readable text/json artifacts for leaks
for (const p of [join(OUT_DIR, 'robots.txt'), join(OUT_DIR, 'llms.txt'), join(OUT_DIR, 'llms-full.txt')]) {
  if (!existsSync(p)) continue;
  const content = readFileSync(p, 'utf8');
  const leaks = [...(content.match(LEAK_RE) || []), ...(content.match(ATTR_LEAK_RE) || []), ...(content.match(STRICT_ABBR_RE) || [])];
  if (leaks.length) fail('PUBLIC_FILE_LEAK', `${p}: found ${[...new Set(leaks)].join(', ')}`);
}
for (const jf of walk('public/data', '.json').filter((f) => f.endsWith('models-index.json') || f.endsWith('models-full.json'))) {
  const content = readFileSync(jf, 'utf8');
  const leaks = [...(content.match(LEAK_RE) || []), ...(content.match(ATTR_LEAK_RE) || [])];
  if (leaks.length) fail('PUBLIC_DATA_LEAK', `${jf}: found ${[...new Set(leaks)].join(', ')}`);
}

// Summary stats
const byCode = new Map();
for (const e of errors) byCode.set(e.code, (byCode.get(e.code) || 0) + 1);
const keyRoutes = ['/pricing', '/pricing/cheapest-models', '/pricing/price-history', '/updates', '/leaderboard', '/models', '/compare', '/tools/llm-selector'];
const keyStats = Object.fromEntries(
  keyRoutes
    .filter((r) => meta.has(r))
    .map((r) => [
      r,
      {
        kb: Number((meta.get(r).bytes / 1024).toFixed(1)),
        rscKb: Number((meta.get(r).rscBytes / 1024).toFixed(1)),
        words: meta.get(r).words,
        tr: meta.get(r).trCount,
      },
    ]),
);
const lowInbound = [...inbound.entries()].filter(([r, c]) => !meta.get(r)?.isNoindex && c <= 1).length;

const summary = {
  outDir: OUT_DIR,
  htmlFilesScanned: htmlFiles.length,
  routeFiles: routeToFile.size,
  sitemapUrls: sitemapEntries.length,
  depthHist,
  unreachableCount,
  lowInboundCount: lowInbound,
  totalErrors: errors.length,
  errorsByCode: Object.fromEntries([...byCode.entries()].sort((a, b) => b[1] - a[1])),
  keyRoutes: keyStats,
};

if (JSON_OUT) {
  console.log(JSON.stringify({ ...summary, errors: errors.slice(0, 50) }, null, 2));
} else {
  console.log(`=== Search Visibility Audit (${OUT_DIR}) ===`);
  console.log(`HTML files scanned:   ${summary.htmlFilesScanned}`);
  console.log(`Route HTML pages:     ${summary.routeFiles}`);
  console.log(`Sitemap URLs:         ${summary.sitemapUrls}`);
  console.log(`Unreachable orphans:  ${summary.unreachableCount}`);
  console.log(`Low-inbound (<=1):    ${summary.lowInboundCount}`);
  console.log(`Depth histogram:      ${JSON.stringify(summary.depthHist)}`);
  console.log(`Total errors:         ${summary.totalErrors}`);
  if (byCode.size > 0) {
    console.log('\nErrors by code:');
    for (const [code, count] of [...byCode.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${code.padEnd(24)} ${count}`);
    }
    console.log('\nSample errors (first 30):');
    for (const e of errors.slice(0, 30)) {
      console.log(`  [${e.code}] ${e.msg}`);
    }
  }
  console.log('\nKey route payloads & SSR stats:');
  for (const [r, st] of Object.entries(keyStats)) {
    console.log(`  ${r.padEnd(28)} ${String(st.kb).padStart(7)} KB  (RSC ${String(st.rscKb).padStart(6)} KB)  words:${String(st.words).padStart(4)}  tr:${st.tr}`);
  }
}

if (errors.length > 0) process.exitCode = 1;
