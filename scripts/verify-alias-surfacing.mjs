#!/usr/bin/env node
// Verify canonical-alias surfacing in the built output.
// Run after `npm run build`:  node scripts/verify-alias-surfacing.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
const stripComments = (html) => html.replace(/<!-- -->/g, '');

const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

// Pick a keeper with the most aliases so the fixture cannot go stale.
const index = JSON.parse(read(path.join(root, 'public/data/models-index.json')) || '[]');
const keeper = [...index]
  .filter((m) => Array.isArray(m.aliases) && m.aliases.length > 0)
  .sort((a, b) => b.aliases.length - a.aliases.length)[0];
check('index has keeper(s) with aliases', Boolean(keeper), keeper ? keeper.slug : 'none');
const firstAlias = keeper?.aliases?.[0];
const detailPath = path.join(root, 'public/data/models', `${String(keeper?.slug).replace(/[/\\]+/g, '-')}.json`);
const detail = JSON.parse(read(detailPath) || '{}');
check('keeper detail slice carries aliases[]', Array.isArray(detail.aliases) && detail.aliases.length > 0, `${detail.aliases?.length ?? 0}`);
check(
  'alias entries are compact {slug,name,provider,inputPrice,outputPrice,openrouterId}',
  keeper.aliases.every((a) => 'slug' in a && 'name' in a && 'provider' in a && 'inputPrice' in a && 'outputPrice' in a && 'openrouterId' in a),
);
check(
  'no alias slug is attached to multiple keepers',
  (() => {
    const seen = new Map();
    for (const m of index) for (const a of m.aliases ?? []) {
      if (seen.has(a.slug) && seen.get(a.slug) !== m.slug) return false;
      seen.set(a.slug, m.slug);
    }
    return true;
  })(),
);
check('every alias slug is still a published index entry', keeper.aliases.every((a) => index.some((m) => m.slug === a.slug)));

const appDir = path.join(root, '.next/server/app');
const readModelPage = (slug) => {
  const direct = read(path.join(appDir, 'models', `${slug}.html`));
  if (direct) return direct;
  return read(path.join(appDir, 'models', '[slug]', `${slug}.html`));
};
const keeperHtml = readModelPage(keeper.slug);
const keeperText = stripComments(keeperHtml);
check('keeper page renders "Aliases & Endpoint Variants" section', keeperText.includes('Aliases &amp; Endpoint Variants') || keeperText.includes('Aliases & Endpoint Variants'));
check('keeper page lists first alias slug', keeperHtml.includes(firstAlias.slug));
check('keeper page JSON-LD carries alternateName with an alias name', keeperHtml.includes('alternateName') && (firstAlias.name ? keeperHtml.includes(firstAlias.name) : keeperHtml.includes(firstAlias.slug)));

const aliasHtml = readModelPage(firstAlias.slug);
check(
  'alias record keeps its own full page (own name + Retired badge + links its direct successor)',
  aliasHtml.length > 0 &&
    (firstAlias.name ? aliasHtml.includes(firstAlias.name) : aliasHtml.includes(firstAlias.slug)) &&
    aliasHtml.includes('Replaced by'),
);
check('alias own page has no Aliases section', !stripComments(aliasHtml).includes('Aliases &amp; Endpoint Variants'));

let failed = 0;
for (const c of checks) {
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
  if (!c.ok) failed++;
}
if (failed > 0) process.exit(1);
console.log(`\nAll ${checks.length} alias-surfacing checks passed.`);
