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
const EX = new Set(['archived', 'deprecated', 'retired', 'superseded']);
const lc = (m) => String(m.lifecycleStatus ?? '').trim().toLowerCase();
const inc = (m) => m.archived !== true && m.active !== false && m.deprecated !== true && !EX.has(lc(m));
const included = src.filter(inc);

const idxPath = path.join(root, 'public/data/models-index.json');
const idx = JSON.parse(read(idxPath) || '[]');
check('split index == actively-tracked set', idx.length === included.length, `${src.length} source, ${included.length} included, ${idx.length} indexed`);
check('index slugs match source included slugs', new Set(idx.map((m) => m.slug)).size === new Set(included.map((m) => m.slug)).size);

const appDir = path.join(root, '.next/server/app');
const home = read(path.join(appDir, 'index.html'));
check('homepage has no "Browse models" hero link', !home.includes('Browse models'));
check('homepage shows the one catalog count (189)', home.includes('189'));
check('homepage has no stray 294 count', !stripSvg(home).includes('294'));
check('homepage hero snapshot panel present', home.includes('Catalog snapshot'));

const modelsHtml = read(path.join(appDir, 'models.html'));
check('/models states 189 actively-tracked models', text(modelsHtml).includes('189 actively-tracked'));
check('/models keeps BreadcrumbList structured data', modelsHtml.includes('BreadcrumbList'));

const lb = read(path.join(appDir, 'leaderboard.html'));
check('/leaderboard states 189 actively-tracked models', text(lb).includes('189 actively-tracked'));

const detail = read(path.join(appDir, 'models/gpt-6-2-astra.html'));
check('model detail keeps BreadcrumbList structured data', detail.includes('BreadcrumbList'));
check('model detail links to cost page', detail.includes('/cost/gpt-6-2-astra'));

const cost = read(path.join(appDir, 'cost/gpt-6-2-astra.html'));
check('cost page keeps BreadcrumbList structured data', cost.includes('BreadcrumbList'));

const countDir = (sub) => {
  const d = path.join(appDir, sub);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.html')).length : -1;
};
check('/models/[slug] SSG count == 189', countDir('models') === 189, `got ${countDir('models')}`);
check('/cost/[slug] SSG count == 189', countDir('cost') === 189, `got ${countDir('cost')}`);

const sitemap = read(path.join(appDir, 'sitemap.xml.body')) || read(path.join(appDir, 'sitemap.xml'));
const modelUrls = (sitemap.match(/\/models\//g) || []).length;
const costUrls = (sitemap.match(/\/cost\//g) || []).length;
check('sitemap model URLs == 189', modelUrls === 189, `got ${modelUrls}`);
check('sitemap cost URLs == 189', costUrls === 189, `got ${costUrls}`);

let failed = 0;
for (const c of checks) {
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
  if (!c.ok) failed++;
}
if (failed > 0) process.exit(1);
console.log(`\nAll ${checks.length} count/hero checks passed.`);
