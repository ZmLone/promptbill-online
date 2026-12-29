import { getSuccessorAlertSlugs } from './catalogAlternativeAlerts';
import type { CatalogModel } from './catalog';
import { getModelLifecycleKey, isActivelyTrackedModel } from './catalogClient';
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

export function isTextTokenCalculatorModel(model: CatalogModel): boolean {
  return (
    isActivelyTrackedModel(model) &&
    model.modality === 'text' &&
    model.pricingUnit === 'per_1m_tokens'
  );
}

export function buildToolModelData(models: CatalogModel[]): ToolModelData[] {
  return models.filter(isTextTokenCalculatorModel).map(toToolModelData);
}

function workspaceModels(models: CatalogModel[]): CatalogModel[] {
  const watchedOriginals = new Set(getSuccessorAlertSlugs(models));
  return models.filter(model => model.modality === 'text' && model.pricingUnit === 'per_1m_tokens' &&
    (isActivelyTrackedModel(model) || watchedOriginals.has(model.slug)));
}

export function buildWorkspaceModelData(models: CatalogModel[]): ToolModelData[] {
  return workspaceModels(models).map(toToolModelData);
}

export type WorkspaceWatchModel = Pick<CatalogModel, 'slug' | 'name' | 'provider' | 'inputPer1M' | 'outputPer1M'> & {
  lifecycle?: ReturnType<typeof getModelLifecycleKey>;
};

export function buildWorkspaceWatchData(models: CatalogModel[]): WorkspaceWatchModel[] {
  return workspaceModels(models).map(model => ({
    slug: model.slug,
    name: model.name,
    provider: model.provider,
    inputPer1M: model.inputPer1M,
    outputPer1M: model.outputPer1M,
    lifecycle: getModelLifecycleKey(model),
  }));
}

function toToolModelData(model: CatalogModel): ToolModelData {
  return {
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
  };
}

export interface RateLimitToolModelData extends ToolModelData {
  tokPerSec: number | null;
  speedTokensPerSec: number | null;
  maxOutputTokens: string | null;
  rpmLimit: string | null;
  tpmLimit: string | null;
  rpdLimit?: string | null;
  tpdLimit: string | null;
  speedProvenanceStatus: string | null;
  lastVerified: string | null;
}

export function buildRateLimitToolModelData(models: CatalogModel[]): RateLimitToolModelData[] {
  return models.filter(isTextTokenCalculatorModel).map((model) => ({
    ...toToolModelData(model),
    tokPerSec: model.tokPerSec,
    speedTokensPerSec: model.speedTokensPerSec,
    maxOutputTokens: model.maxOutputTokens,
    rpmLimit: model.rpmLimit,
    tpmLimit: model.tpmLimit,
    rpdLimit: model.rpdLimit ?? null,
    tpdLimit: model.tpdLimit,
    speedProvenanceStatus: model.speedProvenance?.status ?? null,
    lastVerified: model.lastVerified ?? null,
  }));
}

export interface SelfHostingToolModelData extends ToolModelData {
  license: 'Open' | 'Closed' | null;
  licenseLabel: string | null;
  tokPerSec: number | null;
  lastVerified: string | null;
}

export function buildSelfHostingToolModelData(models: CatalogModel[]): SelfHostingToolModelData[] {
  return models.filter(isTextTokenCalculatorModel).map((model) => ({
    ...toToolModelData(model),
    license: model.license ?? null,
    licenseLabel: model.licenseLabel ?? null,
    tokPerSec: model.tokPerSec ?? null,
    lastVerified: model.lastVerified ?? null,
  }));
}

