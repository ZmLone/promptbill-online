// Read-only duplicate audit for the live catalog + pending queues.
// Usage:
//   node --experimental-strip-types scripts/audit-duplicates.mjs
//   node --experimental-strip-types scripts/audit-duplicates.mjs --pending src/data/pending-models.json
import fs from 'node:fs';
import {
  findDuplicateClusters,
  findDuplicatesForCandidate,
} from '../src/lib/modelDedupe.ts';

const args = process.argv.slice(2);
const modelsPath = 'src/data/models.json';
let pendingPath = 'src/data/pending-registry.json';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--pending' && args[i + 1]) pendingPath = args[i + 1];
  if (args[i] === '--models' && args[i + 1]) {
    // honored below via reassignment through closure trick
  }
}
const modelsIndex = args.indexOf('--models');
const effectiveModelsPath = modelsIndex >= 0 && args[modelsIndex + 1] ? args[modelsIndex + 1] : modelsPath;

function loadItems(path) {
  const parsed = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed.items)) return parsed.items;
  return [];
}

const models = loadItems(effectiveModelsPath);
console.log(`Catalog: ${effectiveModelsPath} (${models.length} models)`);

const clusters = findDuplicateClusters(models);
console.log(`\nDuplicate clusters inside catalog: ${clusters.length}`);
for (const cluster of clusters) {
  console.log(
    `\n[${cluster.tier.toUpperCase()}] keeper=${cluster.recommendedKeeperSlug} — ${cluster.rationale}`,
  );
  for (const record of cluster.records) {
    const fp = record.fingerprint;
    console.log(
      `  - ${record.slug} | ${record.name} | ${record.provider} | in=${fp.inputPer1M} out=${fp.outputPer1M} ctx=${fp.contextWindow ?? 'n/a'}${record.slug === cluster.recommendedKeeperSlug ? ' [KEEPER]' : ''}`,
    );
  }
  for (const edge of cluster.edges.slice(0, 6)) {
    console.log(`    edge ${edge.a} <-> ${edge.b} (${edge.tier}): ${edge.reasons.join('; ')}`);
  }
}

const pending = loadItems(pendingPath);
const newModels = pending.filter((item) => !item || item.type !== 'price_update' && item.type !== 'benchmark_update');
console.log(`\nPending queue: ${pendingPath} (${pending.length} items, ${newModels.length} new-model checks)`);
let blocked = 0;
for (const item of newModels) {
  const matches = findDuplicatesForCandidate(item, models);
  if (matches.length === 0) continue;
  const top = matches[0];
  const label = item.modelName || (item.draftModel && item.draftModel.name) || item.modelSlug || item.queueId;
  console.log(`  ${label}: ${top.tier} -> ${top.slug} (${top.name}) — ${top.reasons.join('; ')}`);
  if (top.tier === 'exact_duplicate' || top.tier === 'probable_duplicate') blocked += 1;
}
console.log(`\nBlocking (exact/probable) pending items: ${blocked}`);
