import { resolveModelIconKey, type ModelIconKey } from '../lib/modelTypes';

/**
 * Pure brand-key resolution shared by server and client logos.
 *
 * Lives in its own module so client components (LazyProviderLogo) can
 * resolve a provider's icon key WITHOUT statically importing the 35
 * lobehub brand icons: importing ModelLogo.server from the client would
 * drag the whole icon set into every route bundle.
 */

export const BRAND_LABELS: Record<ModelIconKey, { label: string; color: string }> = {
  openai: { label: 'OpenAI', color: '#0f172a' },
  anthropic: { label: 'Anthropic', color: '#18181b' },
  gemini: { label: 'Google Gemini', color: '#2563eb' },
  google: { label: 'Google', color: '#1a73e8' },
  meta: { label: 'Meta', color: '#0668e1' },
  xai: { label: 'xAI', color: '#0f172a' },
  deepseek: { label: 'DeepSeek', color: '#4d6bfe' },
  mistral: { label: 'Mistral AI', color: '#f97316' },
  qwen: { label: 'Qwen', color: '#615ced' },
  cohere: { label: 'Cohere', color: '#39594d' },
  perplexity: { label: 'Perplexity', color: '#1fb8cd' },
  bfl: { label: 'Black Forest Labs', color: '#18181b' },
  stability: { label: 'Stability AI', color: '#7c3aed' },
  runway: { label: 'Runway', color: '#0f172a' },
  luma: { label: 'Luma AI', color: '#18181b' },
  kling: { label: 'Kling AI', color: '#059669' },
  minimax: { label: 'MiniMax', color: '#e11d48' },
  moonshot: { label: 'Moonshot AI', color: '#0f172a' },
  zhipu: { label: 'Zhipu AI', color: '#2563eb' },
  together: { label: 'Together AI', color: '#0f172a' },
  groq: { label: 'Groq', color: '#f55036' },
  fireworks: { label: 'Fireworks AI', color: '#ea580c' },
  openrouter: { label: 'OpenRouter', color: '#4f46e5' },
  bedrock: { label: 'AWS Bedrock', color: '#047857' },
  aws: { label: 'Amazon Web Services', color: '#d97706' },
  azure: { label: 'Microsoft Azure', color: '#0078d4' },
  microsoft: { label: 'Microsoft', color: '#00a4ef' },
  nvidia: { label: 'NVIDIA', color: '#76b900' },
  huggingface: { label: 'Hugging Face', color: '#d97706' },
  cerebras: { label: 'Cerebras', color: '#ea580c' },
  liquid: { label: 'Liquid AI', color: '#0284c7' },
  bytedance: { label: 'ByteDance', color: '#2563eb' },
  ai21: { label: 'AI21 Labs', color: '#db2777' },
  jina: { label: 'Jina AI', color: '#0d9488' },
  replicate: { label: 'Replicate', color: '#18181b' },
};

const KEYWORD_RULES: Array<{ key: ModelIconKey; patterns: RegExp[] }> = [
  { key: 'anthropic', patterns: [/\banthropic\b/, /\bclaude\b/] },
  { key: 'gemini', patterns: [/\bgemini\b/, /\bimagen\b/, /\bveo\b/, /\blyria\b/] },
  { key: 'google', patterns: [/\bgoogle\b/, /\bgemma\b/, /\bpalm\b/, /\bvertex\b/] },
  { key: 'xai', patterns: [/\bxai\b/, /\bx-ai\b/, /\bgrok\b/] },
  { key: 'openai', patterns: [/\bopenai\b/, /\bgpt\b/, /\bo1\b/, /\bo3\b/, /\bo4\b/, /\bsora\b/, /\bdall-?e\b/, /\bwhisper\b/] },
  { key: 'deepseek', patterns: [/\bdeepseek\b/] },
  { key: 'qwen', patterns: [/\bqwen\b/, /\bqwq\b/, /\bwan\b/, /\balibaba\b/] },
  { key: 'meta', patterns: [/\bmeta\b/, /\bllama\b/] },
  { key: 'mistral', patterns: [/\bmistral\b/, /\bmixtral\b/, /\bcodestral\b/, /\bpixtral\b/, /\bdevstral\b/] },
  { key: 'bfl', patterns: [/\bblack forest\b/, /\bbfl\b/, /\bflux\b/] },
  { key: 'stability', patterns: [/\bstability\b/, /\bstable-?diffusion\b/, /\bsdxl\b/, /\bsd3\b/] },
  { key: 'runway', patterns: [/\brunway\b/, /\bgen-?[234]\b/] },
  { key: 'luma', patterns: [/\bluma\b/, /\bray-?[12]\b/, /\bdream-?machine\b/] },
  { key: 'kling', patterns: [/\bkling\b/, /\bkuaishou\b/] },
  { key: 'minimax', patterns: [/\bminimax\b/, /\babab\b/, /\bhailuo\b/] },
  { key: 'moonshot', patterns: [/\bmoonshot\b/, /\bkimi\b/] },
  { key: 'zhipu', patterns: [/\bzhipu\b/, /\bglm\b/, /\bchatglm\b/] },
  { key: 'cohere', patterns: [/\bcohere\b/, /\bcommand-?[ar]\b/, /\baya\b/] },
  { key: 'perplexity', patterns: [/\bperplexity\b/, /\bsonar\b/] },
  { key: 'nvidia', patterns: [/\bnvidia\b/, /\bnemotron\b/] },
  { key: 'microsoft', patterns: [/\bmicrosoft\b/, /\bphi-?[1234]\b/] },
  { key: 'bytedance', patterns: [/\bbytedance\b/, /\bdoubao\b/, /\bseedance\b/, /\bseedream\b/] },
  { key: 'ai21', patterns: [/\bai21\b/, /\bjamba\b/] },
  { key: 'jina', patterns: [/\bjina\b/] },
  { key: 'liquid', patterns: [/\bliquid\b/, /\blfm\b/] },
  { key: 'cerebras', patterns: [/\bcerebras\b/] },
  { key: 'groq', patterns: [/\bgroq\b/] },
  { key: 'together', patterns: [/\btogether\b/] },
  { key: 'fireworks', patterns: [/\bfireworks\b/] },
  { key: 'openrouter', patterns: [/\bopenrouter\b/] },
  { key: 'bedrock', patterns: [/\bbedrock\b/] },
  { key: 'aws', patterns: [/\baws\b/, /\bamazon\b/, /\bnova\b/, /\btitan\b/] },
  { key: 'azure', patterns: [/\bazure\b/] },
  { key: 'huggingface', patterns: [/\bhuggingface\b/, /\bhugging-?face\b/] },
  { key: 'replicate', patterns: [/\breplicate\b/] },
];

function inferIconKeyFallback(haystack: string): ModelIconKey | null {
  const normalized = haystack.toLowerCase().trim();
  if (!normalized) return null;
  for (const rule of KEYWORD_RULES) {
    if (rule.patterns.some((re) => re.test(normalized))) {
      return rule.key;
    }
  }
  return null;
}

/**
 * Resolves the brand icon key for a provider/model, or null when unknown.
 * Pure and deterministic (same inputs, same outputs on server and client).
 */
export function resolveBrandIconKey(args: {
  provider?: string | null;
  providerSlug?: string | null;
  modelId?: string | null;
  name?: string | null;
  slug?: string | null;
  iconKey?: ModelIconKey | null;
}): ModelIconKey | null {
  const { provider, providerSlug, modelId, name, slug, iconKey } = args;
  const explicitOrPrimary = resolveModelIconKey({
    provider,
    providerSlug,
    modelId,
    name,
    slug,
    iconKey,
  });

  if (explicitOrPrimary && BRAND_LABELS[explicitOrPrimary]) {
    return explicitOrPrimary;
  }

  const inferred = inferIconKeyFallback(
    [provider, providerSlug, modelId, slug, name].filter(Boolean).join(' '),
  );

  if (inferred && BRAND_LABELS[inferred]) {
    return inferred;
  }

  return null;
}

export function getBrandMonogram(provider: string): string {
  const words = provider.match(/[A-Za-z0-9]+/g) ?? [];
  if (words.length > 1) {
    return `${(words[0] ?? 'A')[0] ?? 'A'}${(words[1] ?? 'I')[0] ?? 'I'}`.toUpperCase();
  }
  return (words[0] ?? 'AI').slice(0, 2).toUpperCase();
}
