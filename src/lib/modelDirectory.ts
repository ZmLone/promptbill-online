import type { ModelModality, ModelPricingUnit } from './modelTypes';

export interface DirectoryModel {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  modalities: ModelModality[];
  contextWindow: string | null;
  maxOutputTokens: string | null;
  pricingUnit: ModelPricingUnit;
  inputPer1M: number | null;
  outputPer1M: number | null;
  hostingProviderCount: number;
  reasoning: boolean;
  toolCall: boolean;
  structuredOutput: boolean;
  lifecycleStatus: string | null;
  successorSlug: string | null;
}
