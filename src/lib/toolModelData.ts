import type { CatalogModel } from './catalog';
import { isActivelyTrackedModel } from './catalogClient';
import type { LLMModel } from './pricingEngine';

export type ToolModelData = Pick<
  LLMModel,
  | 'id'
  | 'slug'
  | 'name'
  | 'provider'
  | 'inputPer1M'
  | 'cachedInputPer1M'
  | 'cacheWritePer1M'
  | 'outputPer1M'
  | 'batchDiscount'
  | 'longContextMultiplierInput'
  | 'longContextMultiplierOutput'
  | 'longContextThresholdTokens'
  | 'contextWindow'
  | 'qualityScore'
  | 'score'
>;

export function buildToolModelData(models: CatalogModel[]): ToolModelData[] {
  return models.filter(isActivelyTrackedModel).map((model) => ({
    id: model.id,
    slug: model.slug,
    name: model.name,
    provider: model.provider,
    inputPer1M: model.inputPer1M,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    outputPer1M: model.outputPer1M,
    batchDiscount: model.batchDiscount,
    longContextMultiplierInput: model.longContextMultiplierInput,
    longContextMultiplierOutput: model.longContextMultiplierOutput,
    longContextThresholdTokens: model.longContextThresholdTokens,
    contextWindow: model.contextWindow,
    qualityScore: model.qualityScore,
    score: model.score,
  }));
}
