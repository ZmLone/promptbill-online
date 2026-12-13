export type ModelModality = 'text' | 'image' | 'video' | 'audio' | 'embedding';
export type ModelModalities = ModelModality[];

export interface ModelBlogPost {
  title: string;
  summary: string;
  content: string;
  published: boolean;
}

export interface ModelCapabilities {
  reasoning: boolean;
  toolCall: boolean;
  structuredOutput: boolean;
  vision: boolean;
  openWeight: boolean;
}

export type ModelPricingUnit =
  | 'per_1m_tokens'
  | 'per_image'
  | 'per_second'
  | 'per_minute'
  | 'per_1m_chars';
export type ModelIconKey =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'google'
  | 'meta'
  | 'xai'
  | 'deepseek'
  | 'mistral'
  | 'qwen'
  | 'cohere'
  | 'perplexity'
  | 'bfl'
  | 'stability'
  | 'runway'
  | 'luma'
  | 'kling'
  | 'minimax'
  | 'moonshot'
  | 'zhipu'
  | 'together'
  | 'groq'
  | 'fireworks'
  | 'openrouter'
  | 'bedrock'
  | 'aws'
  | 'azure'
  | 'microsoft'
  | 'nvidia'
  | 'huggingface'
  | 'cerebras'
  | 'liquid'
  | 'bytedance'
  | 'ai21'
  | 'jina'
  | 'replicate';

const MODEL_MODALITIES: readonly ModelModality[] = [
  'text',
  'image',
  'video',
  'audio',
  'embedding',
];

const MODEL_ICON_KEYS: readonly ModelIconKey[] = [
  'openai', 'anthropic', 'gemini', 'google', 'meta', 'xai', 'deepseek', 'mistral',
  'qwen', 'cohere', 'perplexity', 'bfl', 'stability', 'runway', 'luma', 'kling',
  'minimax', 'moonshot', 'zhipu', 'together', 'groq', 'fireworks', 'openrouter',
  'bedrock', 'aws', 'azure', 'microsoft', 'nvidia', 'huggingface', 'cerebras',
  'liquid', 'bytedance', 'ai21', 'jina', 'replicate',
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

export function normalizeModelIconKey(value: unknown): ModelIconKey | null {
  if (typeof value !== 'string') return null;
  const normalized = value.toLowerCase().replace(/[\s_-]+/g, '');
  const aliases: Record<string, ModelIconKey> = {
    blackforestlabs: 'bfl',
    flux: 'bfl',
    googlecloud: 'google',
    googlellm: 'gemini',
    awsbedrock: 'bedrock',
    microsoftazure: 'azure',
    xai: 'xai',
    huggingface: 'huggingface',
    'ai21labs': 'ai21',
  };
  const alias = aliases[normalized];
  if (alias) return alias;
  return MODEL_ICON_KEYS.find((key) => key === normalized) ?? null;
}

type ModelIconRule = { key: ModelIconKey; pattern: RegExp };

const MODEL_FAMILY_ICON_RULES: readonly ModelIconRule[] = [
  { key: 'anthropic', pattern: /\b(?:anthropic|claude)\b/ },
  { key: 'gemini', pattern: /\bgemini\b/ },
  { key: 'google', pattern: /\b(?:veo|imagen|lyria|gemma)\b/ },
  { key: 'xai', pattern: /\b(?:x\s*ai|xai|grok)\b/ },
  { key: 'openai', pattern: /\b(?:open\s*ai|gpt|chatgpt|sora|whisper)\b|\bdall\s+e\b|\bo[134]\b/ },
  { key: 'deepseek', pattern: /\bdeep\s*seek\b/ },
  { key: 'qwen', pattern: /\bqwen\b/ },
  { key: 'meta', pattern: /\b(?:meta|llama)\b/ },
  { key: 'mistral', pattern: /\bmistral\b/ },
  { key: 'cohere', pattern: /\bcohere\b|\bcommand\s+r\b/ },
  { key: 'perplexity', pattern: /\bperplexity\b|\bsonar\b/ },
  { key: 'bfl', pattern: /\b(?:black forest labs|bfl|flux)\b/ },
  { key: 'stability', pattern: /\bstability(?:\s+ai)?\b|\bstable diffusion\b|\bsdxl\b/ },
  { key: 'runway', pattern: /\brunway\b/ },
  { key: 'luma', pattern: /\bluma\b|\bdream machine\b/ },
  { key: 'kling', pattern: /\bkling\b/ },
  { key: 'minimax', pattern: /\bmini\s*max\b|\bhailuo\b/ },
  { key: 'moonshot', pattern: /\bmoonshot\b|\bkimi\b/ },
  { key: 'zhipu', pattern: /\bzhipu\b|\bz\s*ai\b|\bglm\b|\bchatglm\b/ },
];

const PROVIDER_ICON_RULES: readonly ModelIconRule[] = [
  { key: 'openrouter', pattern: /\bopen\s*router\b/ },
  { key: 'anthropic', pattern: /\banthropic\b/ },
  { key: 'openai', pattern: /\bopen\s*ai\b/ },
  { key: 'gemini', pattern: /\bgemini\b/ },
  { key: 'google', pattern: /\bgoogle\b|\bdeep\s*mind\b/ },
  { key: 'deepseek', pattern: /\bdeep\s*seek\b/ },
  { key: 'qwen', pattern: /\bqwen\b|\balibaba\b/ },
  { key: 'xai', pattern: /\bx\s*ai\b|\bxai\b|\bgrok\b/ },
  { key: 'meta', pattern: /\bmeta\b|\bllama\b/ },
  { key: 'mistral', pattern: /\bmistral\b/ },
  { key: 'cohere', pattern: /\bcohere\b/ },
  { key: 'perplexity', pattern: /\bperplexity\b/ },
  { key: 'bfl', pattern: /\bblack forest labs\b|\bbfl\b|\bflux\b/ },
  { key: 'stability', pattern: /\bstability(?:\s+ai)?\b/ },
  { key: 'runway', pattern: /\brunway\b/ },
  { key: 'luma', pattern: /\bluma\b|\bdream machine\b/ },
  { key: 'kling', pattern: /\bkling\b/ },
  { key: 'minimax', pattern: /\bmini\s*max\b|\bhailuo\b/ },
  { key: 'moonshot', pattern: /\bmoonshot\b|\bkimi\b/ },
  { key: 'zhipu', pattern: /\bzhipu\b|\bz\s*ai\b|\bglm\b/ },
  { key: 'together', pattern: /\btogether\b/ },
  { key: 'groq', pattern: /\bgroq\b/ },
  { key: 'fireworks', pattern: /\bfireworks\b/ },
  { key: 'bedrock', pattern: /\bbedrock\b/ },
  { key: 'aws', pattern: /\bamazon\b|\baws\b/ },
  { key: 'azure', pattern: /\bazure\b/ },
  { key: 'microsoft', pattern: /\bmicrosoft\b/ },
  { key: 'nvidia', pattern: /\bnvidia\b|\bnemotron\b/ },
  { key: 'huggingface', pattern: /\bhugging\s*face\b/ },
  { key: 'cerebras', pattern: /\bcerebras\b/ },
  { key: 'liquid', pattern: /\bliquid\b/ },
  { key: 'bytedance', pattern: /\bbyte\s*dance\b|\bdoubao\b/ },
  { key: 'ai21', pattern: /\bai\s*21\b|\bjamba\b/ },
  { key: 'jina', pattern: /\bjina\b/ },
  { key: 'replicate', pattern: /\breplicate\b/ },
];

function normalizeLogoIdentity(value: string): string {
  return value.toLowerCase().replace(/[-_./:]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function resolveModelIconKey(identity: {
  provider?: string | null;
  providerSlug?: string | null;
  modelId?: string | null;
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  iconKey?: unknown;
}): ModelIconKey | null {
  const explicitKey = normalizeModelIconKey(identity.iconKey);
  if (explicitKey) return explicitKey;

  const modelIdentity = normalizeLogoIdentity(
    `${identity.modelId ?? ''} ${identity.id ?? ''} ${identity.slug ?? ''} ${identity.name ?? ''}`
  );
  const familyMatch = MODEL_FAMILY_ICON_RULES.find((rule) => rule.pattern.test(modelIdentity));
  if (familyMatch) return familyMatch.key;

  const providerIdentity = normalizeLogoIdentity(
    `${identity.provider ?? ''} ${identity.providerSlug ?? ''}`
  );
  const providerMatch = PROVIDER_ICON_RULES.find((rule) => rule.pattern.test(providerIdentity));
  if (providerMatch) return providerMatch.key;

  return (
    PROVIDER_ICON_RULES.find((rule) => rule.pattern.test(modelIdentity))?.key ?? null
  );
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
