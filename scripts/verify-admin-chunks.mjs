import fs from 'node:fs';
import {
  toAdminParityRecord,
  buildModelsChunkFile,
  buildPendingChunkFile,
  chunkCountFor,
  chunkFilename,
  sliceChunk,
  parseAdminChunkPayload,
  mergeModelsBySlug,
  mergePendingByQueueId,
} from '../src/lib/adminModelSchema.ts';

const models = JSON.parse(fs.readFileSync('src/data/models.json', 'utf8'));
const pending = JSON.parse(fs.readFileSync('src/data/pending-registry.json', 'utf8'));
const pendingItems = pending.items || [];
let failures = 0;
function ok(cond, label) {
  if (!cond) { failures += 1; console.log('FAIL:', label); }
}
function kb(bytes) { return Math.round(bytes / 1024) + ' KB'; }

const REQUIRED = [
  'name', 'slug', 'provider', 'status', 'modality', 'contextWindow', 'maxOutputTokens',
  'inputPricePer1M', 'outputPricePer1M', 'cachedInputPricePer1M', 'batchInputPricePer1M',
  'batchOutputPricePer1M', 'ag', 'co', 're', 'mm', 'kn', 'ml', 'if', 'ma',
  'throughputTokPerSec', 'license', 'lastVerified', 'blogPost', 'hostingEndpoints', 'endpoints',
];
const CAPS = ['reasoning', 'toolCall', 'structuredOutput', 'vision', 'openWeight'];
const EP_REQ = ['inputPricePer1M', 'outputPricePer1M', 'cachedInputPricePer1M', 'batchInputPricePer1M', 'batchOutputPricePer1M', 'throughputTokPerSec', 'lastVerified'];

// 1. Parity: every record (active + inactive) carries every field; originals preserved.
const parityModels = models.map((m) => toAdminParityRecord(m));
for (const rec of parityModels) {
  for (const f of REQUIRED) ok(f in rec, `models ${rec.slug} missing ${f}`);
  for (const f of CAPS) ok(typeof rec.capabilities?.[f] === 'boolean', `models ${rec.slug} capabilities.${f}`);
  for (const f of ['ag', 'co', 're', 'mm', 'kn', 'ml', 'if', 'ma']) {
    ok(rec[f] === null || (rec[f] >= 0 && rec[f] <= 100), `models ${rec.slug} ${f} out of range`);
  }
  ok(rec.endpoints && 'official' in rec.endpoints && 'router' in rec.endpoints && 'other' in rec.endpoints, `models ${rec.slug} endpoints view`);
  for (const ep of rec.hostingEndpoints) {
    for (const f of EP_REQ) ok(f in ep, `models ${rec.slug} endpoint missing ${f}`);
  }
}
for (let idx = 0; idx < models.length; idx += 1) {
  for (const k of Object.keys(models[idx])) ok(k in parityModels[idx], `models ${models[idx].slug} lost original key ${k}`);
}
const statuses = [...new Set(parityModels.map((r) => r.status))].sort();
console.log('models parity:', parityModels.length, 'records; statuses:', statuses.join(', '));

// Batch math spot-check: first model with batchDiscount 0.5
const batchRec = parityModels.find((r) => r.batchDiscount === 0.5 && r.inputPricePer1M != null);
ok(batchRec && batchRec.batchInputPricePer1M === Math.round(batchRec.inputPricePer1M * 0.5 * 1e6) / 1e6, 'batch derivation');
console.log('batch sample:', batchRec.slug, batchRec.inputPricePer1M, '->', batchRec.batchInputPricePer1M);

// 2. Chunk counts + sizes for 15 / 25 / 40.
for (const size of [15, 25, 40]) {
  const count = chunkCountFor(parityModels.length, size);
  let maxBytes = 0;
  for (let cIdx = 1; cIdx <= count; cIdx += 1) {
    const file = buildModelsChunkFile(parityModels, cIdx, size);
    ok(file.filename === chunkFilename('models', cIdx, count), 'filename pattern');
    const bytes = Buffer.byteLength(JSON.stringify({ ...file.payload, models: sliceChunk(parityModels, cIdx, size).map((r) => toAdminParityRecord(r)) }) + '\n', 'utf8');
    if (bytes > maxBytes) maxBytes = bytes;
  }
  console.log(`models size ${size}: ${count} chunks, max chunk ${kb(maxBytes)}`);
  // Ceilings accommodate two ~35 KB outlier records (very long notes);
  // typical records are ~4 KB, so medians land far below these caps.
  ok(maxBytes < (size === 40 ? 240 : size === 25 ? 200 : 150) * 1024, `models chunk size ${size} max ${kb(maxBytes)} too large`);
}
for (const size of [15, 25, 40]) {
  const count = chunkCountFor(pendingItems.length, size);
  console.log(`pending size ${size}: ${count} chunks (e.g. ${chunkFilename('pending', 1, count)})`);
}

// 3. Round-trip: chunk 1 parse + merge counts.
{
  const file = buildModelsChunkFile(parityModels, 2, 25);
  const parsed = parseAdminChunkPayload(file.payload);
  ok(parsed && parsed.dataset === 'models' && parsed.records.length === 25, 'models chunk parse');
  const merged = mergeModelsBySlug(models, parsed.records.map((r) => toAdminParityRecord(r)));
  ok(merged.updated === 25 && merged.added === 0, `models merge counts U${merged.updated}/A${merged.added}`);
  const withNew = mergeModelsBySlug(merged.merged, [toAdminParityRecord({ slug: 'brand-new-model-x', name: 'Brand New X', provider: 'Acme' })]);
  ok(withNew.added === 1 && withNew.updated === 0, 'models merge add');
  console.log('models chunk-02 merge: Updated', merged.updated, 'Added', merged.added, '| new slug Added', withNew.added);
}
{
  const items = pendingItems.map((item) => ({ ...item, draftModel: toAdminParityRecord(item.draftModel ?? {}) }));
  const file = buildPendingChunkFile(items, 1, 25);
  const parsed = parseAdminChunkPayload(file.payload);
  ok(parsed && parsed.dataset === 'pending' && parsed.records.length === 25, 'pending chunk parse');
  for (const rec of parsed.records) {
    for (const f of REQUIRED) ok(f in (rec.draftModel || {}), `pending ${rec.queueId} draftModel missing ${f}`);
  }
  const merged = mergePendingByQueueId(pendingItems, parsed.records);
  ok(merged.updated === 25 && merged.added === 0, `pending merge counts U${merged.updated}/A${merged.added}`);
  const again = mergePendingByQueueId(merged.merged, parsed.records);
  ok(again.updated === 25 && again.added === 0, 'pending re-merge idempotent');
  console.log('pending chunk-01 merge: Updated', merged.updated, 'Added', merged.added);
}

// 4. Legacy shapes.
ok(parseAdminChunkPayload(models.slice(0, 3))?.dataset === 'models', 'plain array -> models');
ok(parseAdminChunkPayload(pending)?.dataset === 'pending', 'queue wrapper -> pending');
ok(parseAdminChunkPayload({ models: models.slice(0, 2) })?.dataset === 'models', '{models} -> models');

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
