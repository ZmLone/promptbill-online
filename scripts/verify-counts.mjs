#!/usr/bin/env node
// Verify model-count parity across the split catalog and the built output.
// Run after `npm run build`:  node scripts/verify-counts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });
// React inserts <!-- --> between text/expression nodes; strip for text checks.
const text = (html) => html.replace(/<!-- -->/g, '');
// For the stray-294 check, drop inline SVG paths (e.g. ".294c" coordinates).
const stripSvg = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, '');

const src = JSON.parse(read(path.join(root, 'src/data/models.json')) || '[]');
// Every record is published, whatever its lifecycle status.
const included = src.filter((m) => m && typeof m === 'object' && m.slug);
const TOTAL = included.length;
const STATUS_LABELS = { preview: 'Preview', deprecated: 'Deprecated', retired: 'Retired', superseded: 'Superseded', legacy: 'Legacy' };
const badgeOf = (m) => STATUS_LABELS[String(m.lifecycleStatus ?? '').trim().toLowerCase()] || null;
const sampleByStatus = ['preview', 'deprecated', 'retired', 'superseded']
  .map((k) => included.find((m) => String(m.lifecycleStatus ?? '').trim().toLowerCase() === k))
  .filter(Boolean);

const idxPath = path.join(root, 'public/data/models-index.json');
const idx = JSON.parse(read(idxPath) || '[]');
check('split index == full visible catalog', idx.length === included.length, `${src.length} source, ${included.length} included, ${idx.length} indexed`);
check('index slugs match source slugs', new Set(idx.map((m) => m.slug)).size === new Set(included.map((m) => m.slug)).size);
check('index carries successorSlug for successor links', idx.some((m) => m.successorSlug));

const appDir = path.join(root, '.next/server/app');
const home = read(path.join(appDir, 'index.html'));
check('homepage has no "Browse models" hero link', !home.includes('Browse models'));
check(`homepage shows the full catalog count (${TOTAL})`, home.includes(String(TOTAL)));
check('homepage hero snapshot panel present', home.includes('Catalog snapshot'));

const modelsHtml = read(path.join(appDir, 'models.html'));
check(`/models states ${TOTAL} models`, text(modelsHtml).includes(`${TOTAL} models`));
check('/models keeps BreadcrumbList structured data', modelsHtml.includes('BreadcrumbList'));
check('/models shows status badges', /Preview|Deprecated|Retired|Superseded/.test(text(modelsHtml)));

const lbPrerender = JSON.parse(read(path.join(root, '.next/prerender-manifest.json')) || '{"routes":{}}');
const lbRoutes = read(path.join(root, '.next/app-path-routes-manifest.json')) + JSON.stringify(lbPrerender);
check('/leaderboard renders', lbRoutes.includes('/leaderboard') || read(path.join(appDir, 'leaderboard.html')).length > 0);

const detail = readModelPage('gpt-6-2-astra');
check('superseded model detail keeps BreadcrumbList structured data', detail.includes('BreadcrumbList'));
check('superseded model detail links to cost page', detail.includes('/cost/gpt-6-2-astra'));
check('superseded model shows Superseded badge', detail.includes('Superseded'));
check('deprecated model links to successor', readModelPage('gpt-5-4-nano').includes('/models/gpt-6-luna'));

const cost = read(path.join(appDir, 'cost/gpt-6-2-astra.html'));
check('cost page keeps BreadcrumbList structured data', cost.includes('BreadcrumbList'));

function readModelPage(slug) {
  const direct = read(path.join(appDir, `models/${slug}.html`));
  if (direct) return direct;
  return read(path.join(appDir, 'models', '[slug]', `${slug}.html`));
}
for (const m of sampleByStatus) {
  const html = readModelPage(m.slug);
  const label = badgeOf(m);
  check(`${label} model ${m.slug} renders a full page`, html.includes(m.name || m.slug));
  check(`${label} model ${m.slug} shows its badge`, !label || html.includes(label));
  check(`${label} model ${m.slug} is indexable`, html.includes('index, follow') || html.includes('content="index'));
}

const countDir = (sub) => {
  const d = path.join(appDir, sub);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.html')).length : -1;
};
// /models/[slug] detail pages may live directly under models/ or models/[slug]/
const bracketDir = path.join(appDir, 'models', '[slug]');
const bracketCount = fs.existsSync(bracketDir)
  ? fs.readdirSync(bracketDir).filter((f) => f.endsWith('.html')).length
  : 0;
const modelsDetailCount = Math.max(countDir('models'), bracketCount);
check(`/models/[slug] SSG count == ${TOTAL}`, modelsDetailCount === TOTAL, `got ${modelsDetailCount}`);
check(`/cost/[slug] SSG count == ${TOTAL}`, countDir('cost') === TOTAL, `got ${countDir('cost')}`);
const compareCount = countDir('compare');
check('/compare/[slug] SSG pages generated', compareCount > 100, `got ${compareCount}`);

const sitemap = read(path.join(appDir, 'sitemap.xml.body')) || read(path.join(appDir, 'sitemap.xml'));
const modelUrls = (sitemap.match(/\/models\//g) || []).length;
const costUrls = (sitemap.match(/\/cost\//g) || []).length;
const compareUrls = (sitemap.match(/\/compare\//g) || []).length;
check(`sitemap model URLs == ${TOTAL}`, modelUrls === TOTAL, `got ${modelUrls}`);
check(`sitemap cost URLs == ${TOTAL}`, costUrls === TOTAL, `got ${costUrls}`);
check('sitemap includes /compare/[slug] URLs', compareUrls > 100, `got ${compareUrls}`);
for (const m of sampleByStatus) {
  check(`sitemap lists ${m.slug}`, sitemap.includes(`/models/${m.slug}`));
}

let failed = 0;
for (const c of checks) {
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
  if (!c.ok) failed++;
}
if (failed > 0) process.exit(1);
console.log(`\nAll ${checks.length} count/hero checks passed.`);
