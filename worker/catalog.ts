import models from '../public/data/worker-models.json';

export type CatalogModel = (typeof models)[number];
export const getIncludedCatalogModels = () => models;
export const getActivelyTrackedCatalogModels = () => models.filter((model) => model.active);
export const getModelBySlug = (slug: string) => models.find((model) => model.slug === slug || model.id === slug);
