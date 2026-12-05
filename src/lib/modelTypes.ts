export type ModelModality = 'text' | 'image' | 'video' | 'audio' | 'embedding';
export type ModelModalities = ModelModality[];

export type ModelPricingUnit =
  | 'per_1m_tokens'
  | 'per_image'
  | 'per_second'
  | 'per_minute'
  | 'per_1m_chars';

const MODEL_MODALITIES: readonly ModelModality[] = [
  'text',
  'image',
  'video',
  'audio',
  'embedding',
];

export function isModelModality(value: unknown): value is ModelModality {
  return MODEL_MODALITIES.some((modality) => modality === value);
}

export function normalizeModelModality(value: unknown): ModelModality {
  return isModelModality(value) ? value : 'text';
}

export function normalizeModelModalities(value: unknown, primary?: unknown): ModelModalities {
  const parsed = Array.isArray(value)
    ? Array.from(new Set(value.filter(isModelModality)))
    : [];
  const primaryModality = isModelModality(primary)
    ? primary
    : parsed[0] ?? 'text';

  if (parsed.length === 0) return [primaryModality];
  return parsed.includes(primaryModality) ? parsed : [primaryModality, ...parsed];
}

export function modelSupportsModality(
  model: { modality?: unknown; modalities?: unknown },
  modality: ModelModality
): boolean {
  return normalizeModelModalities(model.modalities, model.modality).includes(modality);
}

export function normalizeModelPricingUnit(value: unknown): ModelPricingUnit {
  return value === 'per_image' ||
    value === 'per_second' ||
    value === 'per_minute' ||
    value === 'per_1m_chars'
    ? value
    : 'per_1m_tokens';
}

export function pricingUnitLabel(unit: ModelPricingUnit): string {
  switch (unit) {
    case 'per_image':
      return '$/image';
    case 'per_second':
      return '$/sec';
    case 'per_minute':
      return '$/min';
    case 'per_1m_chars':
      return '$/1M chars';
    default:
      return '$/1M tokens';
  }
}
