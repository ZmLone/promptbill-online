// Node-only adapter. Run from an empty cwd so catalog.ts uses its bundled,
// versioned fallback rather than a potentially stale public/data generation.
import { getIncludedCatalogModels } from '../../../src/lib/catalog';
import { buildDirectoryModel } from '../../../src/lib/discoveryProjections';
import { buildCompareModelProjection } from '../../../src/lib/compareModelData';
import { buildCatalogTimeline } from '../../../src/lib/catalogUpdates';

export function createPreviewData() {
  const models = getIncludedCatalogModels();
  return {
    models: models.map(buildDirectoryModel),
    comparisonModels: models.map(buildCompareModelProjection),
    timeline: buildCatalogTimeline(models),
    releases: models.map(({ slug, releaseDate, updatedAt }) => ({ slug, releaseDate, updatedAt })),
  };
}

console.log(JSON.stringify(createPreviewData()));
