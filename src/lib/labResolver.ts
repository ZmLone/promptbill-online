export interface ModelIdentityInput {
  id?: unknown;
  slug?: unknown;
  modelId?: unknown;
  name?: unknown;
  family?: unknown;
  provider?: unknown;
  providerSlug?: unknown;
  providersSlug?: unknown;
  canonicalModelId?: unknown;
  canonical_model_id?: unknown;
  inputPer1M?: unknown;
  cachedInputPer1M?: unknown;
  cacheWritePer1M?: unknown;
  outputPer1M?: unknown;
  batchDiscount?: unknown;
  tokPerSec?: unknown;
  tokensPerSecond?: unknown;
  speedTokensPerSec?: unknown;
  [key: string]: unknown;
}

export interface CreatorLab {
  provider: string;
  providersSlug: string;
}

export interface GatewayProviderEndpoint {
  host: string;
  providerType: 'Router';
  modelId: string | null;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
}

type ResolverInput = ModelIdentityInput | string | null | undefined;

const CREATOR_LABS: Record<string, CreatorLab> = {
  alibaba: { provider: 'Alibaba', providersSlug: 'alibaba' },
  amazon: { provider: 'Amazon', providersSlug: 'amazon' },
  anthropic: { provider: 'Anthropic', providersSlug: 'anthropic' },
  arnict: { provider: 'ArniCT', providersSlug: 'arnict' },
  deepseek: { provider: 'DeepSeek', providersSlug: 'deepseek' },
  google: { provider: 'Google', providersSlug: 'google' },
  inclusionai: { provider: 'InclusionAI', providersSlug: 'inclusionai' },
  minimax: { provider: 'MiniMax', providersSlug: 'minimax' },
  meta: { provider: 'Meta', providersSlug: 'meta' },
  openai: { provider: 'OpenAI', providersSlug: 'openai' },
  recursive: { provider: 'Recursive', providersSlug: 'recursive' },
  reflection: { provider: 'Reflection', providersSlug: 'reflection' },
  scaledown: { provider: 'ScaleDown', providersSlug: 'scaledown' },
  stealth: { provider: 'Stealth', providersSlug: 'stealth' },
  stepfun: { provider: 'StepFun', providersSlug: 'stepfun' },
  subquadratic: { provider: 'Subquadratic', providersSlug: 'subquadratic' },
  tencent: { provider: 'Tencent', providersSlug: 'tencent' },
  xai: { provider: 'xAI', providersSlug: 'xai' },
  zai: { provider: 'Z.ai', providersSlug: 'z-ai' },
};

const CREATOR_ALIASES: Record<string, string> = {
  amazonwebservices: 'amazon',
  aws: 'amazon',
  googledeepmind: 'google',
  googlevertexai: 'google',
  qwen: 'alibaba',
  subq: 'subquadratic',
  zai: 'zai',
  zhipu: 'zai',
  zhipuai: 'zai',
};

const GATEWAY_HOSTS: Record<string, string> = {
  aimlapi: 'AIMLAPI',
  chutes: 'Chutes',
  kilo: 'Kilo Gateway',
  kilogateway: 'Kilo Gateway',
  llmgateway: 'LLM Gateway',
  nanogpt: 'NanoGPT',
  opencode: 'OpenCode',
  opencodego: 'OpenCode Go',
  openrouter: 'OpenRouter',
  vercel: 'Vercel AI Gateway',
  vercelaigateway: 'Vercel AI Gateway',
  venice: 'Venice AI',
  veniceai: 'Venice AI',
};

const GATEWAY_PREFIXES = [
  'openrouter',
  'vercel',
  'kilo',
  'venice',
  'nanogpt',
  'nano-gpt',
  'opencode-go',
  'opencode',
  'llm-gateway',
  'llmgateway',
  'aimlapi',
  'chutes',
] as const;

const GATEWAY_SLUG_PREFIXES = [
  'openrouter',
  'vercel',
  'kilo',
  'venice',
  'nanogpt',
  'nano-gpt',
  'opencode-go',
  'opencode',
  'llm-gateway',
  'llmgateway',
  'aimlapi',
  'chutes',
] as const;

function asRecord(input: ResolverInput): ModelIdentityInput {
  if (typeof input === 'string') return { name: input };
  return input && typeof input === 'object' ? input : {};
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function compactKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function canonicalLab(value: string): CreatorLab | null {
  const key = compactKey(value);
  const canonicalKey = CREATOR_ALIASES[key] ?? key;
  if (CREATOR_LABS[canonicalKey]) return CREATOR_LABS[canonicalKey];

  if (key.startsWith('stepfun')) return CREATOR_LABS.stepfun;
  if (key.startsWith('google')) return CREATOR_LABS.google;
  if (key.startsWith('amazon')) return CREATOR_LABS.amazon;
  if (key.startsWith('inclusionai')) return CREATOR_LABS.inclusionai;
  return null;
}

function stripGatewayPrefixes(value: string): string {
  let result = value.trim();
  let changed = true;

  while (changed) {
    changed = false;
    for (const prefix of GATEWAY_PREFIXES) {
      const pathPrefix = new RegExp(`^${prefix.replace('-', '\\-')}\\/`, 'i');
      if (pathPrefix.test(result)) {
        result = result.replace(pathPrefix, '');
        changed = true;
        break;
      }

      const slugPrefix = new RegExp(`^${prefix.replace('-', '\\-')}\\-`, 'i');
      if (slugPrefix.test(result)) {
        result = result.replace(slugPrefix, '');
        changed = true;
        break;
      }
    }
  }

  return result;
}

function creatorFromPath(value: string): CreatorLab | null {
  const stripped = stripGatewayPrefixes(value);
  const firstSegment = stripped.split('/')[0] ?? '';
  const exactLab = canonicalLab(firstSegment);
  if (exactLab) return exactLab;

  const normalized = stripped.toLowerCase();
  for (const lab of Object.values(CREATOR_LABS)) {
    if (
      normalized.startsWith(`${lab.providersSlug}/`) ||
      normalized.startsWith(`${lab.providersSlug}-`)
    ) {
      return lab;
    }
  }

  const firstSlugPart = firstSegment.split('-')[0] ?? '';
  return canonicalLab(firstSlugPart);
}

function creatorFromHints(input: ModelIdentityInput): CreatorLab | null {
  const hints = [
    input.family,
    input.name,
    input.slug,
    input.modelId,
    input.id,
  ]
    .map((value) => stripGatewayPrefixes(asText(value)))
    .join(' ')
    .toLowerCase();

  const rules: Array<[RegExp, string]> = [
    [/\bqwen\b/, 'alibaba'],
    [/\bergo\b/, 'amazon'],
    [/\bmini[\s_-]*max\b/, 'minimax'],
    [/\bstep(?:fun)?\b/, 'stepfun'],
    [/\bling\b/, 'inclusionai'],
    [/\bgemini\b/, 'google'],
    [/\bgpt(?:-|[\s0-9])|\bo[134](?:\b|-)/, 'openai'],
    [/\bclaude\b/, 'anthropic'],
    [/\bdeep[\s_-]*seek\b/, 'deepseek'],
    [/\bllama\b/, 'meta'],
    [/\bgrok\b/, 'xai'],
    [/\bglm\b/, 'zai'],
    [/\bsubq(?:uadratic)?\b/, 'subquadratic'],
    [/\breflection\b|\bbeam\b/, 'reflection'],
    [/\btencent\b|\bhy4\b/, 'tencent'],
    [/\brecursive\b/, 'recursive'],
    [/\bscale[\s_-]*down\b/, 'scaledown'],
    [/\bstealth\b/, 'stealth'],
    [/\barnict\b/, 'arnict'],
    [/\balibaba\b/, 'alibaba'],
    [/\bamazon\b/, 'amazon'],
    [/\banthropic\b/, 'anthropic'],
    [/\bopenai\b/, 'openai'],
    [/\bgoogle\b/, 'google'],
    [/\bminimax\b/, 'minimax'],
    [/\bmeta\b/, 'meta'],
    [/\bxai\b/, 'xai'],
    [/\bz[\s.-]*ai\b|\bzhipu\b/, 'zai'],
  ];

  for (const [pattern, labKey] of rules) {
    if (pattern.test(hints)) return CREATOR_LABS[labKey];
  }

  return null;
}

function gatewayHost(input: ModelIdentityInput): string | null {
  const providerValues = [input.provider, input.providerSlug, input.providersSlug];
  for (const value of providerValues) {
    const host = GATEWAY_HOSTS[compactKey(asText(value))];
    if (host) return host;
  }

  for (const value of [input.modelId, input.id, input.slug]) {
    const text = asText(value);
    if (!text) continue;

    const pathPrefix = text.split('/')[0] ?? '';
    const pathHost = GATEWAY_HOSTS[compactKey(pathPrefix)];
    if (pathHost) return pathHost;

    for (const prefix of GATEWAY_SLUG_PREFIXES) {
      if (text.toLowerCase().startsWith(`${prefix}-`)) {
        const slugHost = GATEWAY_HOSTS[compactKey(prefix)];
        if (slugHost) return slugHost;
      }
    }
  }

  return null;
}

export function resolveCreatorLab(input: ResolverInput): CreatorLab | null {
  const model = asRecord(input);
  const canonicalFields = [model.canonicalModelId, model.canonical_model_id];
  for (const value of canonicalFields) {
    const text = asText(value);
    if (!text) continue;
    const canonicalPathLab = creatorFromPath(text);
    if (canonicalPathLab) return canonicalPathLab;
  }

  const identityFields = [model.modelId, model.id, model.slug];

  for (const value of identityFields) {
    const text = asText(value);
    if (!text) continue;
    const pathLab = creatorFromPath(text);
    if (pathLab) return pathLab;
  }

  const hintedLab = creatorFromHints(model);
  if (hintedLab) return hintedLab;

  for (const value of [model.provider, model.providerSlug, model.providersSlug]) {
    const provider = asText(value);
    if (provider && !GATEWAY_HOSTS[compactKey(provider)]) {
      const providerLab = canonicalLab(provider);
      if (providerLab) return providerLab;
    }
  }

  return null;
}

function cleanLeadingProviderPrefix(name: string, provider: string): string {
  const escapedProvider = provider.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return name
    .replace(
      new RegExp(`^${escapedProvider}(?:\\s*:\\s*|\\s+-\\s+|\\s+)`, 'i'),
      ''
    )
    .trim();
}

function stripCreatorIdentityPrefix(value: string): string {
  const strippedGateway = stripGatewayPrefixes(value);
  const pathParts = strippedGateway.split('/').filter(Boolean);

  if (pathParts.length > 1 && canonicalLab(pathParts[0])) {
    return pathParts.slice(1).join('/');
  }

  const firstDash = strippedGateway.indexOf('-');
  if (firstDash > 0) {
    const firstPart = strippedGateway.slice(0, firstDash);
    if (canonicalLab(firstPart)) return strippedGateway.slice(firstDash + 1);
  }

  return strippedGateway;
}

export function normalizeModelIdentity(input: ResolverInput): string {
  const model = asRecord(input);
  const resolvedLab = resolveCreatorLab(input);
  const name = asText(model.name);
  const identity = name
    ? cleanLeadingProviderPrefix(name, resolvedLab?.provider ?? asText(model.provider))
    : asText(model.slug) || asText(model.modelId) || asText(model.id);

  return stripCreatorIdentityPrefix(identity)
    .replace(/\(free\)|(?:^|[\s_-])free$/gi, ' ')
    .replace(/(^|[-_\s])v(?=\d)/gi, '$1')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseNonNegativeNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;

  const cleaned = value.trim().replace(/[$,\s]/g, '');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function firstNumber(model: ModelIdentityInput, keys: string[]): number | null {
  for (const key of keys) {
    const value = parseNonNegativeNumber(model[key]);
    if (value !== null) return value;
  }
  return null;
}

function parseDiscount(value: unknown): number | null {
  if (typeof value === 'string' && value.trim().endsWith('%')) {
    const percentage = parseNonNegativeNumber(value.trim().slice(0, -1));
    return percentage === null ? null : percentage / 100;
  }

  const parsed = parseNonNegativeNumber(value);
  if (parsed === null) return null;
  return parsed > 1 ? parsed / 100 : parsed;
}

export function extractGatewayEndpoint(
  rawModel: ResolverInput
): GatewayProviderEndpoint | null {
  const model = asRecord(rawModel);
  const host = gatewayHost(model);
  if (!host) return null;

  return {
    host,
    providerType: 'Router',
    modelId:
      asText(model.endpointModelId) ||
      asText(model.modelId) ||
      asText(model.id) ||
      asText(model.slug) ||
      null,
    inputPer1M: firstNumber(model, ['inputPer1M']),
    cachedInputPer1M: firstNumber(model, ['cachedInputPer1M']),
    cacheWritePer1M: firstNumber(model, ['cacheWritePer1M']),
    outputPer1M: firstNumber(model, ['outputPer1M']),
    batchDiscount: parseDiscount(model.batchDiscount),
    tokPerSec: firstNumber(model, ['tokPerSec', 'tokensPerSecond', 'speedTokensPerSec']),
  };
}
