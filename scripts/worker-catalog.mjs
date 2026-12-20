import { buildSync } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const output = path.resolve('node_modules/.cache/promptbill-catalog.cjs');
buildSync({ entryPoints: ['src/lib/catalog.ts'], platform: 'node', bundle: true, packages: 'external', outfile: output });
const { getIncludedCatalogModels, isActivelyTrackedModel } = (await import(pathToFileURL(output).href)).default;
const models = getIncludedCatalogModels().map((model) => {
  const { id, slug, name, provider, inputPer1M, outputPer1M } = model;
  return { id, slug, name, provider, inputPer1M, outputPer1M, active: isActivelyTrackedModel(model) };
});
fs.writeFileSync('public/data/worker-models.json', JSON.stringify(models));

// Avoid importing the full Node catalog and filesystem in the history Worker.
const history = getIncludedCatalogModels().filter(isActivelyTrackedModel).map((model) => {
  const { id, slug, name, provider, inputPer1M, outputPer1M, modality, modalities,
    pricingUnit, priceHistory, pricingProvenance } = model;
  return { id, slug, name, provider, inputPer1M, outputPer1M, modality, modalities,
    pricingUnit, priceHistory, pricingProvenance };
});
fs.writeFileSync('public/data/worker-history.json', JSON.stringify(history));
