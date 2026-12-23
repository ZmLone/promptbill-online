// Browser-safe canonical utilities; no pricing formulas or server catalog here.
export { evaluateModelForCompareWorkload, buildComparisonMatrix } from '../../../src/lib/compareEngine';
export type { CompareWorkloadInput, CompareModelProjection } from '../../../src/lib/compareEngine';
export { formatCurrency } from '../../../src/lib/pricingEngine';
export type { MountPrototype, PreviewContext, PreviewSnapshot } from './contract';
