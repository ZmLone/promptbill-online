const { buildSync } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve('node_modules/.cache/promptbill-catalog.cjs');
buildSync({ entryPoints: ['src/lib/catalog.ts'], platform: 'node', bundle: true, packages: 'external', outfile: output });
const { getIncludedCatalogModels, isActivelyTrackedModel } = require(output);
const models = getIncludedCatalogModels().map((model) => {
  const { id, slug, name, provider, inputPer1M, outputPer1M } = model;
  return { id, slug, name, provider, inputPer1M, outputPer1M, active: isActivelyTrackedModel(model) };
});
fs.writeFileSync('public/data/worker-models.json', JSON.stringify(models));
