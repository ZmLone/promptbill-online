import fs from 'node:fs';
import {
  toAdminParityRecord,
  normalizeSiteUpdate,
} from '../src/lib/adminModelSchema.ts';

const failures = [];
function ok(cond, label) {
  if (!cond) failures.push(label);
}

const sample = {
  slug: 'test-model-x',
  name: 'Test Model X',
  provider: 'Acme',
  lifecycleStatus: 'Active',
  modality: 'text',
  releaseDate: '2026-01-15',
  contextWindow: '200K',
  maxOutputTokens: 8192,
  inputPer1M: 2,
  outputPer1M: 10,
  cachedInputPer1M: 0.2,
  batchDiscount: 0.5,
  ag: 91,
  co: 88,
  re: 90,
  mm: 70,
  kn: 85,
  ml: 95,
  if: 93,
  ma: 80,
  license: 'Apache 2.0',
  capabilities: { reasoning: true, toolCall: false, structuredOutput: true, vision: false, openWeight: true },
  blogPost: { title: 'Deep Dive', summary: 'Sum', content: '## Hi\n\nBody', published: true },
  pricingProvenance: { status: 'Verified', sourceUrl: null, lastVerified: '2026-02-01T00:00:00.000Z' },
  hostingEndpoints: [
    { host: 'Acme Official API', providerType: 'Official API', inputPer1M: 2, outputPer1M: 10, cachedInputPer1M: 0.2, batchDiscount: 0.5, tokPerSec: 120, lastVerified: '2026-02-01T00:00:00.000Z' },
    { host: 'OpenRouter', providerType: 'Router', inputPer1M: 2.2, outputPer1M: 11, batchDiscount: null, tokPerSec: 100, lastVerified: '2026-02-01T00:00:00.000Z' },
  ],
};
const out = toAdminParityRecord(sample);
ok(out.releaseDate === '2026-01-15', 'releaseDate preserved');
ok(out.lastVerified === '2026-02-01T00:00:00.000Z', 'lastVerified resolved');
ok(out.blogPost && out.blogPost.published === true && out.blogPost.content.includes('Deep Dive') === false, 'blogPost shape');
ok(out.blogPost.title === 'Deep Dive' && out.blogPost.content.includes('## Hi'), 'blogPost content');
ok(out.capabilities.reasoning === true && out.capabilities.toolCall === false && out.capabilities.openWeight === true, 'capabilities explicit preserved');
ok(out.batchInputPricePer1M === 1 && out.batchOutputPricePer1M === 5, 'batch prices derived');
ok(out.endpoints.official && out.endpoints.official.inputPricePer1M === 2, 'official endpoint view');
ok(out.endpoints.router && out.endpoints.router.inputPricePer1M === 2.2, 'router endpoint view');
ok(out.status === 'Active' && out.throughputTokPerSec === null, 'status/throughput fields exist');

const undated = toAdminParityRecord({ slug: 'nodates', name: 'No Dates' });
ok(undated.blogPost === null && undated.releaseDate === null && undated.lastVerified === null, 'empty blog/dates -> null');

const upd = normalizeSiteUpdate({
  id: 'u1', title: 'Hello', message: 'World', badgeLabel: 'New Feature',
  linkText: 'Go', linkUrl: '/models', displayStyle: 'sticky-note', active: true,
});
ok(upd && upd.displayStyle === 'sticky-note' && upd.active === true && upd.badgeLabel === 'New Feature', 'site update normalize');
const updOff = normalizeSiteUpdate({ title: 'Off', displayStyle: 'bogus', active: 'yes' });
ok(updOff && updOff.displayStyle === 'top-bar' && updOff.active === false, 'site update defaults');

// Split-data preservation: run the same slim logic checks against generated files if present.
const indexPath = 'public/data/models-index.json';
const fullPath = 'public/data/models-full.json';
if (fs.existsSync(indexPath) && fs.existsSync(fullPath)) {
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  ok(index.every((e) => !('blogPost' in e)), 'slim index excludes blogPost (no bloat)');
  ok(index.every((e) => !('capabilities' in e)), 'slim index excludes capabilities');
  const full = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  ok(Array.isArray(full) && full.length > 0, 'models-full verbatim present');
  const detailPath = `public/data/models/${full[0].slug}.json`;
  if (fs.existsSync(detailPath)) {
    const detail = JSON.parse(fs.readFileSync(detailPath, 'utf8'));
    ok('slug' in detail && 'hostingEndpoints' in detail, 'detail file carries full record');
  }
} else {
  console.log('NOTE: public/data not generated yet (run npm run build / data:build).');
}

if (failures.length) {
  console.log('FAILURES:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('ALL PART2 CHECKS PASSED');
