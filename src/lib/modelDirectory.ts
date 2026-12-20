import type { ModelModality, ModelPricingUnit } from './modelTypes';
import type { ModelAlias } from './catalogClient';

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
  access: 'Open' | 'Closed' | 'Unknown';
  reasoning: boolean;
  toolCall: boolean;
  structuredOutput: boolean;
  lifecycleStatus: string | null;
  successorSlug: string | null;
  /** Canonical aliases (archived/variant records resolving to this keeper). */
  aliases?: ModelAlias[];
}
