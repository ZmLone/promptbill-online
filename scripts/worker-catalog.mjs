import { buildSync } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const output = path.resolve('node_modules/.cache/promptbill-catalog.cjs');
buildSync({
  stdin: {
    contents: `
      export { getIncludedCatalogModels, isActivelyTrackedModel, getModelLifecycleKey } from './src/lib/catalog';
      export { buildCatalogAlternativeChanges, getSuccessorAlertSlugs } from './src/lib/catalogAlternativeAlerts';
      export { buildCatalogPriceChanges } from './src/lib/catalogPriceAlerts';
      export { buildCatalogTimeline } from './src/lib/catalogUpdates';
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  bundle: true,
  packages: 'external',
  outfile: output,
});
const { getIncludedCatalogModels, isActivelyTrackedModel, getModelLifecycleKey, buildCatalogTimeline,
  buildCatalogPriceChanges, buildCatalogAlternativeChanges, getSuccessorAlertSlugs } =
  (await import(pathToFileURL(output).href)).default;
const models = getIncludedCatalogModels().map((model) => {
  const { id, slug, name, provider, pricingUnit, inputPer1M, outputPer1M } = model;
  return { id, slug, name, provider, pricingUnit, inputPer1M, outputPer1M, active: isActivelyTrackedModel(model) };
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

const catalog = getIncludedCatalogModels();
fs.writeFileSync('public/data/worker-alerts.json', JSON.stringify({
  deprecatedSlugs: catalog.filter(model => ['deprecated', 'retired'].includes(getModelLifecycleKey(model))).map(model => model.slug),
  events: buildCatalogTimeline(catalog).filter(event => event.category === 'deprecation'),
  priceChanges: buildCatalogPriceChanges(catalog),
  successorChanges: buildCatalogAlternativeChanges(catalog),
  successorAlertSlugs: getSuccessorAlertSlugs(catalog),
}));
