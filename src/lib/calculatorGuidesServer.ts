import { getIncludedCatalogModels, getModelStructuredPricing } from './catalog';
import {
  buildCalculatorGuide,
  type CalculatorGuideData,
  type CalculatorGuideId,
} from './calculatorGuides';

export function getCalculatorGuide(toolId: CalculatorGuideId): CalculatorGuideData {
  const enriched = getIncludedCatalogModels().map((m) => ({
    ...m,
    structuredRates: getModelStructuredPricing(m).rates,
  }));
  return buildCalculatorGuide(toolId, enriched);
}
