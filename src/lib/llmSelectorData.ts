import type { CatalogModel } from './catalog';
import { isActivelyTrackedModel } from './catalogClient';
import type { FieldProvenance } from './liveRegistryBridge';

export type LlmSelectorModel = Pick<
  CatalogModel,
  | 'id'
  | 'slug'
  | 'rank'
  | 'name'
  | 'modality'
  | 'modalities'
  | 'pricingUnit'
  | 'provider'
  | 'family'
  | 'license'
  | 'score'
  | 'qualityScore'
  | 'inputPer1M'
  | 'cachedInputPer1M'
  | 'cacheWritePer1M'
  | 'outputPer1M'
  | 'batchDiscount'
  | 'longContextMultiplierInput'
  | 'longContextMultiplierOutput'
  | 'longContextThresholdTokens'
  | 'contextWindow'
  | 'tokPerSec'
  | 'co'
  | 're'
  | 'ag'
  | 'mm'
  | 'kn'
  | 'ml'
  | 'if'
  | 'ma'
  | 'elo'
  | 'notes'
  | 'licenseLabel'
  | 'isNonGenerative'
  | 'bestFor'
> & {
  benchmarkProvenance: Pick<FieldProvenance, 'status'>;
  speedProvenance: Pick<FieldProvenance, 'status'>;
};

export function buildLlmSelectorData(models: CatalogModel[]): LlmSelectorModel[] {
  return models
    .filter(
      (model) =>
        isActivelyTrackedModel(model) &&
        model.modality === 'text' &&
        model.pricingUnit === 'per_1m_tokens'
    )
    .map((model) => ({
    id: model.id,
    slug: model.slug,
    rank: model.rank,
    name: model.name,
    modality: model.modality,
    modalities: model.modalities,
    pricingUnit: model.pricingUnit,
    provider: model.provider,
    family: model.family,
    license: model.license,
    score: model.score,
    qualityScore: model.qualityScore,
    inputPer1M: model.inputPer1M,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    outputPer1M: model.outputPer1M,
    batchDiscount: model.batchDiscount,
    longContextMultiplierInput: model.longContextMultiplierInput,
    longContextMultiplierOutput: model.longContextMultiplierOutput,
    longContextThresholdTokens: model.longContextThresholdTokens,
    contextWindow: model.contextWindow,
    tokPerSec: model.tokPerSec,
    co: model.co,
    re: model.re,
    ag: model.ag,
    mm: model.mm,
    kn: model.kn,
    ml: model.ml,
    if: model.if,
    ma: model.ma,
    elo: model.elo,
    notes: model.notes,
    licenseLabel: model.licenseLabel,
    isNonGenerative: model.isNonGenerative,
    bestFor: model.bestFor,
    benchmarkProvenance: { status: model.benchmarkProvenance.status },
    speedProvenance: { status: model.speedProvenance.status },
  }));
}
