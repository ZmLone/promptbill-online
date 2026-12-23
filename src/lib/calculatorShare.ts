import {
  MAX_CALLS_PER_DAY,
  MAX_TOKENS_PER_CALL as MAX_CACHE_BATCH_TOKENS_PER_CALL,
  type CacheBatchInputs,
} from './cacheBatchCalculator.ts';
import {
  MAX_ACTIVE_USERS,
  MAX_CALLS_PER_USER_PER_DAY,
  MAX_TOKENS_PER_CALL as MAX_BUDGET_TOKENS_PER_CALL,
  MAX_USD_INPUT,
  type BudgetMarginInputs,
} from './budgetMarginCalculator.ts';
import {
  MAX_EMBEDDING_RATE_PER_1M,
  MAX_RAG_CHUNKS,
  MAX_SESSIONS_PER_DAY,
  MAX_TOKENS_PER_FIELD,
  MAX_TURNS_PER_SESSION,
  type AgentRagInputs,
} from './agentRagCalculator.ts';
import {
  MAX_LIMIT_VALUE,
  MAX_PEAK_BURST,
  MAX_REQUESTS_PER_DAY,
  MAX_TOK_PER_SEC,
  MAX_TOKENS_PER_REQUEST,
  MAX_TTFT_SECONDS,
  type RateLimitInputs,
} from './rateLimitCalculator.ts';
import {
  MAX_GPU_COUNT,
  MAX_GPU_HOURLY_RATE_USD,
  MAX_HOURS_PER_DAY,
  MAX_OPS_OVERHEAD_USD,
  MAX_PEAK_MULTIPLIER,
  MAX_REQUESTS_PER_DAY as MAX_SELF_HOSTING_REQUESTS_PER_DAY,
  MAX_SELF_HOSTED_TOK_PER_SEC,
  MAX_TOKENS_PER_REQUEST as MAX_SELF_HOSTING_TOKENS_PER_REQUEST,
  MIN_HOURS_PER_DAY,
  type SelfHostingInputs,
} from './selfHostingCalculator.ts';
import {
  MAX_EMBEDDING_DOCUMENTS,
  MAX_QUERIES_PER_DAY,
  MAX_REINDEXES_PER_MONTH,
  MAX_TOKENS_PER_DOCUMENT,
  MAX_TOKENS_PER_QUERY,
  type EmbeddingsInputs,
} from './embeddingsCalculator.ts';
import {
  MAX_IMAGES_PER_REQUEST,
  MAX_IMAGE_OUTPUT_TOKENS,
  MAX_IMAGE_REQUESTS_PER_DAY,
  MAX_MEGAPIXELS,
  MAX_PROMPT_TOKENS_PER_REQUEST,
  MAX_REFERENCE_IMAGES_PER_REQUEST,
  type ImageCostInputs,
} from './imageCostCalculator.ts';
import {
  MAX_VIDEOS_PER_DAY,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_PROMPT_TOKENS,
  type VideoCostInputs,
} from './videoCostCalculator.ts';
import {
  AUDIO_VOICE_MODES,
  MAX_AUDIO_MINUTES_PER_REQUEST,
  MAX_AUDIO_REQUESTS_PER_DAY,
  MAX_AUDIO_SECONDS_PER_REQUEST,
  MAX_AUDIO_TOKENS_PER_REQUEST,
  MAX_CHARS_PER_REQUEST,
  MAX_ITEMS_PER_DAY,
  type AudioVoiceInputs,
} from './audioVoiceCalculator.ts';
import {
  MAX_FT_REQUESTS_PER_DAY,
  MAX_FT_TOKENS_PER_REQUEST,
  MAX_PROJECT_HORIZON_MONTHS,
  MAX_TRAINING_DATASET_TOKENS,
  MAX_TRAINING_EPOCHS,
  MAX_TRAINING_HOURS,
  type FineTuningInputs,
} from './fineTuningCalculator.ts';

export type CalculatorId =
  | 'cache-batch'
  | 'budget-margin'
  | 'agent-rag'
  | 'rate-limit'
  | 'self-hosting'
  | 'routing-simulator'
  | 'token-counter'
  | 'llm-selector'
  | 'embeddings'
  | 'image-cost'
  | 'video-cost'
  | 'audio-voice'
  | 'fine-tuning';

export type CalculatorRouteCategory =
  | 'text'
  | 'embeddings'
  | 'image'
  | 'video'
  | 'audio_voice'
  | 'fine_tuning';

export interface CalculatorRouteInfo {
  id: CalculatorId;
  path: string;
  shortLabel: string;
  title: string;
  category: CalculatorRouteCategory;
}

export const CALCULATOR_ROUTES: readonly CalculatorRouteInfo[] = [
  {
    id: 'cache-batch',
    path: '/tools/cache-batch-calculator',
    shortLabel: 'Cache & Batch',
    title: 'Prompt Cache, Batch API & Context-Fit Calculator',
    category: 'text',
  },
  {
    id: 'budget-margin',
    path: '/tools/budget-margin-calculator',
    shortLabel: 'Budget & Margin',
    title: 'AI Budget, Break-Even & SaaS Margin Calculator',
    category: 'text',
  },
  {
    id: 'agent-rag',
    path: '/tools/agent-rag-calculator',
    shortLabel: 'Agent & RAG',
    title: 'Agent, Chatbot & RAG Workflow Cost Calculator',
    category: 'text',
  },
  {
    id: 'rate-limit',
    path: '/tools/rate-limit-calculator',
    shortLabel: 'Rate Limits',
    title: 'LLM Rate-Limit, Throughput & Concurrency Calculator',
    category: 'text',
  },
  {
    id: 'self-hosting',
    path: '/tools/self-hosting-calculator',
    shortLabel: 'Self-Hosting',
    title: 'Self-Hosting vs. API Cost & Break-Even Calculator',
    category: 'text',
  },
  {
    id: 'routing-simulator',
    path: '/tools/routing-simulator',
    shortLabel: 'Routing Simulator',
    title: 'Hybrid LLM Routing Simulator',
    category: 'text',
  },
  {
    id: 'token-counter',
    path: '/tools/token-counter',
    shortLabel: 'Token Counter',
    title: 'Estimated LLM Token Counter & Input Cost Estimator',
    category: 'text',
  },
  {
    id: 'llm-selector',
    path: '/tools/llm-selector',
    shortLabel: 'LLM Selector',
    title: 'Interactive LLM Selector',
    category: 'text',
  },
  {
    id: 'embeddings',
    path: '/tools/embeddings-calculator',
    shortLabel: 'Embeddings',
    title: 'Embeddings API Cost Calculator',
    category: 'embeddings',
  },
  {
    id: 'image-cost',
    path: '/tools/image-cost-calculator',
    shortLabel: 'Image Generation',
    title: 'Image Generation Cost Calculator',
    category: 'image',
  },
  {
    id: 'video-cost',
    path: '/tools/video-cost-calculator',
    shortLabel: 'Video Generation',
    title: 'Video Generation Cost Calculator',
    category: 'video',
  },
  {
    id: 'audio-voice',
    path: '/tools/audio-voice-calculator',
    shortLabel: 'Audio & Voice',
    title: 'Audio & Voice Cost Calculator',
    category: 'audio_voice',
  },
  {
    id: 'fine-tuning',
    path: '/tools/fine-tuning-calculator',
    shortLabel: 'Fine-Tuning',
    title: 'Fine-Tuning Cost Calculator',
    category: 'fine_tuning',
  },
] as const;

export const TEXT_CALCULATOR_ROUTES: readonly CalculatorRouteInfo[] = CALCULATOR_ROUTES.filter(
  (r) => r.category === 'text'
);

export const MULTIMODAL_CALCULATOR_ROUTES: readonly CalculatorRouteInfo[] = CALCULATOR_ROUTES.filter(
  (r) => r.category !== 'text'
);

export const MAX_QUERY_LENGTH = 4096;
export const MAX_PARAM_VALUE_LENGTH = 128;
export const MAX_SLUG_LENGTH = 120;

export type NumericParamRule = {
  type: 'number';
  param: string;
  min?: number;
  max?: number;
  integer?: boolean;
  nullable?: boolean;
};

export type BooleanParamRule = {
  type: 'boolean';
  param: string;
};

export type EnumParamRule<V extends string = string> = {
  type: 'enum';
  param: string;
  allowed: readonly V[];
};

export type SlugParamRule = {
  type: 'slug';
  param: string;
};

export type IdParamRule = {
  type: 'id';
  param: string;
};

type RuleForValue<V> = NonNullable<V> extends number
  ? NumericParamRule
  : NonNullable<V> extends boolean
    ? BooleanParamRule
    : NonNullable<V> extends string
      ? EnumParamRule<NonNullable<V>> | SlugParamRule | IdParamRule
      : never;

export type ParamSchema<T extends object> = {
  [K in keyof T]?: RuleForValue<T[K]>;
};

export const CACHE_BATCH_PARAM_SCHEMA: ParamSchema<CacheBatchInputs> = {
  inputTokensPerCall: { type: 'number', param: 'in', min: 0, max: MAX_CACHE_BATCH_TOKENS_PER_CALL, integer: true },
  outputTokensPerCall: { type: 'number', param: 'out', min: 0, max: MAX_CACHE_BATCH_TOKENS_PER_CALL, integer: true },
  callsPerDay: { type: 'number', param: 'calls', min: 0, max: MAX_CALLS_PER_DAY },
  cacheHitPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  cacheWriteSharePercent: { type: 'number', param: 'cwrite', min: 0, max: 100 },
  batchPercent: { type: 'number', param: 'batch', min: 0, max: 100 },
  retriesPercent: { type: 'number', param: 'retry', min: 0, max: 100 },
};

export const BUDGET_MARGIN_PARAM_SCHEMA: ParamSchema<BudgetMarginInputs> = {
  monthlyBudgetUsd: { type: 'number', param: 'budget', min: 0, max: MAX_USD_INPUT },
  subscriptionMonthlyUsd: { type: 'number', param: 'sub', min: 0, max: MAX_USD_INPUT },
  seatPriceMonthlyUsd: { type: 'number', param: 'seat', min: 0, max: MAX_USD_INPUT },
  activeUsers: { type: 'number', param: 'users', min: 0, max: MAX_ACTIVE_USERS, integer: true },
  callsPerUserPerDay: { type: 'number', param: 'calls', min: 0, max: MAX_CALLS_PER_USER_PER_DAY },
  otherCogsPerUserUsd: { type: 'number', param: 'cogs', min: 0, max: MAX_USD_INPUT },
  targetGrossMarginPercent: { type: 'number', param: 'margin', min: 0, max: 100 },
  inputTokensPerCall: { type: 'number', param: 'in', min: 0, max: MAX_BUDGET_TOKENS_PER_CALL, integer: true },
  outputTokensPerCall: { type: 'number', param: 'out', min: 0, max: MAX_BUDGET_TOKENS_PER_CALL, integer: true },
  cacheHitPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  cacheWriteSharePercent: { type: 'number', param: 'cwrite', min: 0, max: 100 },
  batchPercent: { type: 'number', param: 'batch', min: 0, max: 100 },
  retriesPercent: { type: 'number', param: 'retry', min: 0, max: 100 },
};

export const AGENT_RAG_PARAM_SCHEMA: ParamSchema<AgentRagInputs> = {
  workflowMode: { type: 'enum', param: 'mode', allowed: ['rag', 'chatbot', 'agent'] },
  sessionsPerDay: { type: 'number', param: 'sessions', min: 0, max: MAX_SESSIONS_PER_DAY },
  turnsPerSession: { type: 'number', param: 'turns', min: 1, max: MAX_TURNS_PER_SESSION, integer: true },
  systemPromptTokens: { type: 'number', param: 'sys', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  ragChunksPerTurn: { type: 'number', param: 'rchunks', min: 0, max: MAX_RAG_CHUNKS, integer: true },
  tokensPerChunk: { type: 'number', param: 'rtok', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  ragInjectionMode: { type: 'enum', param: 'rmode', allowed: ['every_turn', 'first_turn_only'] },
  userPromptTokensPerTurn: { type: 'number', param: 'user', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  toolObservationTokensPerTurn: { type: 'number', param: 'tool', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  outputTokensPerTurn: { type: 'number', param: 'out', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  reasoningTokensPerTurn: { type: 'number', param: 'reason', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  historyRetentionMode: { type: 'enum', param: 'hmode', allowed: ['full', 'sliding_window'] },
  historyWindowTurns: { type: 'number', param: 'swin', min: 0, max: MAX_TURNS_PER_SESSION, integer: true },
  prefixCacheHitPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  cacheWriteSharePercent: { type: 'number', param: 'cwrite', min: 0, max: 100 },
  retriesPercent: { type: 'number', param: 'retry', min: 0, max: 100 },
  embeddingTokensPerSession: { type: 'number', param: 'embtok', min: 0, max: MAX_TOKENS_PER_FIELD, integer: true },
  embeddingCostPer1MTokens: { type: 'number', param: 'embrate', min: 0, max: MAX_EMBEDDING_RATE_PER_1M },
};

export const RATE_LIMIT_PARAM_SCHEMA: ParamSchema<RateLimitInputs> = {
  requestsPerDay: { type: 'number', param: 'rpd', min: 0, max: MAX_REQUESTS_PER_DAY },
  activeHoursPerDay: { type: 'number', param: 'hrs', min: 1, max: 24 },
  peakBurstMultiplier: { type: 'number', param: 'burst', min: 1, max: MAX_PEAK_BURST },
  retriesPercent: { type: 'number', param: 'retry', min: 0, max: 100 },
  inputTokensPerRequest: { type: 'number', param: 'in', min: 0, max: MAX_TOKENS_PER_REQUEST, integer: true },
  outputTokensPerRequest: { type: 'number', param: 'out', min: 0, max: MAX_TOKENS_PER_REQUEST, integer: true },
  ttftSeconds: { type: 'number', param: 'ttft', min: 0, max: MAX_TTFT_SECONDS },
  fallbackTokPerSec: { type: 'number', param: 'tps', min: 1, max: MAX_TOK_PER_SEC },
  tpmCountsOutputTokens: { type: 'boolean', param: 'tpmout' },
  cacheHitPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  limitSourceMode: { type: 'enum', param: 'lmode', allowed: ['catalog_or_custom', 'custom_only'] },
  customRpmLimit: { type: 'number', param: 'crpm', min: 1, max: MAX_LIMIT_VALUE, nullable: true },
  customTpmLimit: { type: 'number', param: 'ctpm', min: 1, max: MAX_LIMIT_VALUE, nullable: true },
  customRpdLimit: { type: 'number', param: 'crpd', min: 1, max: MAX_LIMIT_VALUE, nullable: true },
  customTpdLimit: { type: 'number', param: 'ctpd', min: 1, max: MAX_LIMIT_VALUE, nullable: true },
  targetLatencySeconds: { type: 'number', param: 'sla', min: 0.1, max: 3600, nullable: true },
};

export interface RoutingSimulatorShareInputs {
  secondarySlug: string;
  simpleSharePct: number;
  callsPerDay: number;
  batchEnabled: boolean;
}

export const ROUTING_SIMULATOR_PARAM_SCHEMA: ParamSchema<RoutingSimulatorShareInputs> = {
  secondarySlug: { type: 'slug', param: 'secondary' },
  simpleSharePct: { type: 'number', param: 'share', min: 0, max: 100 },
  callsPerDay: { type: 'number', param: 'calls', min: 0, max: MAX_CALLS_PER_DAY },
  batchEnabled: { type: 'boolean', param: 'batch' },
};

export interface TokenCounterShareInputs {
  encoding: 'estimate' | 'o200k_base' | 'cl100k_base';
  providerStyle: 'standard' | 'anthropic' | 'gemini';
  callsVolume: number;
  hideFree: boolean;
}

export const TOKEN_COUNTER_PARAM_SCHEMA: ParamSchema<TokenCounterShareInputs> = {
  encoding: { type: 'enum', param: 'enc', allowed: ['estimate', 'o200k_base', 'cl100k_base'] },
  providerStyle: { type: 'enum', param: 'style', allowed: ['standard', 'anthropic', 'gemini'] },
  callsVolume: { type: 'number', param: 'calls', min: 0, max: 1_000_000_000, integer: true },
  hideFree: { type: 'boolean', param: 'hideFree' },
};

export interface LlmSelectorShareInputs {
  goal: 'all' | 'coding' | 'reasoning' | 'classification' | 'fast';
  maxOutputPrice: number;
  minScore: number;
  openWeightOnly: boolean;
  sortMode: 'best' | 'value' | 'price' | 'speed';
  monthlyCallsPreset: number;
  mix: 'standard' | 'short' | 'long' | 'generation';
}

export const LLM_SELECTOR_PARAM_SCHEMA: ParamSchema<LlmSelectorShareInputs> = {
  goal: { type: 'enum', param: 'task', allowed: ['all', 'coding', 'reasoning', 'classification', 'fast'] },
  maxOutputPrice: { type: 'number', param: 'maxPrice', min: 1, max: 40 },
  minScore: { type: 'number', param: 'minScore', min: 0, max: 100 },
  openWeightOnly: { type: 'boolean', param: 'openWeight' },
  sortMode: { type: 'enum', param: 'sort', allowed: ['best', 'value', 'price', 'speed'] },
  monthlyCallsPreset: { type: 'number', param: 'budget', min: 0, max: 250_000, integer: true },
  mix: { type: 'enum', param: 'mix', allowed: ['standard', 'short', 'long', 'generation'] },
};

export const SELF_HOSTING_PARAM_SCHEMA: ParamSchema<SelfHostingInputs> = {
  requestsPerDay: { type: 'number', param: 'rpd', min: 0, max: MAX_SELF_HOSTING_REQUESTS_PER_DAY, integer: true },
  inputTokensPerRequest: { type: 'number', param: 'inTok', min: 0, max: MAX_SELF_HOSTING_TOKENS_PER_REQUEST, integer: true },
  outputTokensPerRequest: { type: 'number', param: 'outTok', min: 0, max: MAX_SELF_HOSTING_TOKENS_PER_REQUEST, integer: true },
  cacheHitPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  batchPercent: { type: 'number', param: 'batch', min: 0, max: 100 },
  retriesPercent: { type: 'number', param: 'retries', min: 0, max: 100 },
  gpusPerReplica: { type: 'number', param: 'gpus', min: 1, max: MAX_GPU_COUNT, integer: true },
  gpuHourlyRateUsd: { type: 'number', param: 'gpuRate', min: 0, max: MAX_GPU_HOURLY_RATE_USD },
  gpuBilledHoursPerDay: { type: 'number', param: 'gpuHours', min: MIN_HOURS_PER_DAY, max: MAX_HOURS_PER_DAY },
  trafficActiveHoursPerDay: { type: 'number', param: 'trafficHours', min: MIN_HOURS_PER_DAY, max: MAX_HOURS_PER_DAY },
  monthlyOpsOverheadUsd: { type: 'number', param: 'ops', min: 0, max: MAX_OPS_OVERHEAD_USD },
  replicaTokPerSec: { type: 'number', param: 'tps', min: 1, max: MAX_SELF_HOSTED_TOK_PER_SEC },
  peakToAverageMultiplier: { type: 'number', param: 'burst', min: 1, max: MAX_PEAK_MULTIPLIER },
};

export const EMBEDDINGS_PARAM_SCHEMA: ParamSchema<EmbeddingsInputs> = {
  tokensPerDocument: { type: 'number', param: 'tdoc', min: 0, max: MAX_TOKENS_PER_DOCUMENT, integer: true },
  documentCount: { type: 'number', param: 'docs', min: 0, max: MAX_EMBEDDING_DOCUMENTS, integer: true },
  reindexesPerMonth: { type: 'number', param: 'reidx', min: 0, max: MAX_REINDEXES_PER_MONTH },
  queriesPerDay: { type: 'number', param: 'qpd', min: 0, max: MAX_QUERIES_PER_DAY },
  tokensPerQuery: { type: 'number', param: 'tq', min: 0, max: MAX_TOKENS_PER_QUERY, integer: true },
  useBatchForIndexing: { type: 'boolean', param: 'batch' },
  rateOptionId: { type: 'id', param: 'tier' },
  applyRegionalEuSurcharge: { type: 'boolean', param: 'eu' },
};

export const IMAGE_COST_PARAM_SCHEMA: ParamSchema<ImageCostInputs> = {
  requestsPerDay: { type: 'number', param: 'rpd', min: 0, max: MAX_IMAGE_REQUESTS_PER_DAY },
  imagesPerRequest: { type: 'number', param: 'ipr', min: 0, max: MAX_IMAGES_PER_REQUEST },
  rateOptionId: { type: 'id', param: 'tier' },
  megapixelsPerImage: { type: 'number', param: 'mp', min: 0, max: MAX_MEGAPIXELS },
  imageOutputTokensPerImage: { type: 'number', param: 'iotok', min: 0, max: MAX_IMAGE_OUTPUT_TOKENS, integer: true },
  textInputTokensPerRequest: { type: 'number', param: 'tin', min: 0, max: MAX_PROMPT_TOKENS_PER_REQUEST, integer: true },
  textOutputTokensPerRequest: { type: 'number', param: 'tout', min: 0, max: MAX_PROMPT_TOKENS_PER_REQUEST, integer: true },
  referenceImagesPerRequest: { type: 'number', param: 'ref', min: 0, max: MAX_REFERENCE_IMAGES_PER_REQUEST, integer: true },
  imageInputTokensPerRequest: { type: 'number', param: 'iitok', min: 0, max: MAX_PROMPT_TOKENS_PER_REQUEST, integer: true },
  cachedInputPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  useBatch: { type: 'boolean', param: 'batch' },
};

export const VIDEO_COST_PARAM_SCHEMA: ParamSchema<VideoCostInputs> = {
  videosPerDay: { type: 'number', param: 'vpd', min: 0, max: MAX_VIDEOS_PER_DAY },
  durationSeconds: { type: 'number', param: 'dur', min: 0, max: MAX_VIDEO_DURATION_SECONDS },
  rateOptionId: { type: 'id', param: 'tier' },
  promptInputTokensPerVideo: { type: 'number', param: 'ptok', min: 0, max: MAX_VIDEO_PROMPT_TOKENS, integer: true },
  useBatch: { type: 'boolean', param: 'batch' },
};

export const AUDIO_VOICE_PARAM_SCHEMA: ParamSchema<AudioVoiceInputs> = {
  mode: { type: 'enum', param: 'mode', allowed: AUDIO_VOICE_MODES },
  requestsPerDay: { type: 'number', param: 'rpd', min: 0, max: MAX_AUDIO_REQUESTS_PER_DAY },
  audioInputMinutesPerRequest: { type: 'number', param: 'inmin', min: 0, max: MAX_AUDIO_MINUTES_PER_REQUEST },
  audioOutputSecondsPerRequest: { type: 'number', param: 'outsec', min: 0, max: MAX_AUDIO_SECONDS_PER_REQUEST },
  charactersPerRequest: { type: 'number', param: 'chars', min: 0, max: MAX_CHARS_PER_REQUEST, integer: true },
  audioInputTokensPerRequest: { type: 'number', param: 'aintok', min: 0, max: MAX_AUDIO_TOKENS_PER_REQUEST, integer: true },
  audioOutputTokensPerRequest: { type: 'number', param: 'aouttok', min: 0, max: MAX_AUDIO_TOKENS_PER_REQUEST, integer: true },
  textInputTokensPerRequest: { type: 'number', param: 'tintok', min: 0, max: MAX_AUDIO_TOKENS_PER_REQUEST, integer: true },
  textOutputTokensPerRequest: { type: 'number', param: 'touttok', min: 0, max: MAX_AUDIO_TOKENS_PER_REQUEST, integer: true },
  itemsPerDay: { type: 'number', param: 'items', min: 0, max: MAX_ITEMS_PER_DAY },
  rateOptionId: { type: 'id', param: 'tier' },
  inputBasis: { type: 'enum', param: 'basis', allowed: ['tokens', 'duration'] },
  applyRegionalEuSurcharge: { type: 'boolean', param: 'eu' },
};

export const FINE_TUNING_PARAM_SCHEMA: ParamSchema<FineTuningInputs> = {
  trainingDatasetTokens: { type: 'number', param: 'dtok', min: 0, max: MAX_TRAINING_DATASET_TOKENS, integer: true },
  trainingEpochs: { type: 'number', param: 'epochs', min: 0, max: MAX_TRAINING_EPOCHS },
  trainingHours: { type: 'number', param: 'thrs', min: 0, max: MAX_TRAINING_HOURS },
  hostingHoursPerDay: { type: 'number', param: 'hhrs', min: 0, max: 24 },
  inferenceRequestsPerDay: { type: 'number', param: 'rpd', min: 0, max: MAX_FT_REQUESTS_PER_DAY },
  avgInputTokensPerRequest: { type: 'number', param: 'in', min: 0, max: MAX_FT_TOKENS_PER_REQUEST, integer: true },
  avgOutputTokensPerRequest: { type: 'number', param: 'out', min: 0, max: MAX_FT_TOKENS_PER_REQUEST, integer: true },
  cacheHitPercent: { type: 'number', param: 'cache', min: 0, max: 100 },
  projectHorizonMonths: { type: 'number', param: 'months', min: 1, max: MAX_PROJECT_HORIZON_MONTHS },
};

// Matches canonical catalog slugs (e.g. "gpt-6-2-astra-pro", "openai/gpt-4o-mini", "claude-3.5_sonnet")
// while rejecting path traversal (".."), leading/trailing slashes, double slashes, and control/special chars.
const SAFE_SLUG_PATTERN = /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/i;
const SAFE_ID_PATTERN = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;
const STRICT_DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const SAFE_RELATIVE_PATH_PATTERN = /^\/(?!\/)[a-zA-Z0-9/_-]*$/;

export function sanitizeModelSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_SLUG_LENGTH || !SAFE_SLUG_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function sanitizeSafeId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !SAFE_ID_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function sanitizeSafeOrigin(origin: string): string {
  const trimmed = origin.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function sanitizeRelativePathname(pathname: string): string {
  const trimmed = pathname.trim();
  if (!SAFE_RELATIVE_PATH_PATTERN.test(trimmed)) {
    return '/';
  }
  return trimmed;
}

export function buildCrossToolUrl(targetPath: string, modelSlug: string | null | undefined): string {
  const safePath = sanitizeRelativePathname(targetPath);
  const safeSlug = sanitizeModelSlug(modelSlug);
  if (!safeSlug) return safePath;
  const params = new URLSearchParams();
  params.set('model', safeSlug);
  return `${safePath}?${params.toString()}`;
}

export function buildCalculatorShareUrl<T extends object>(
  origin: string,
  pathname: string,
  modelSlug: string | null | undefined,
  inputs: T,
  schema: ParamSchema<T>,
  options?: { schemaVersion?: number },
): string {
  const params = new URLSearchParams();
  if (
    options?.schemaVersion !== undefined &&
    Number.isInteger(options.schemaVersion) &&
    options.schemaVersion >= 1
  ) {
    params.set('v', String(options.schemaVersion));
  }
  const safeSlug = sanitizeModelSlug(modelSlug);
  if (safeSlug) {
    params.set('model', safeSlug);
  }

  for (const key of Object.keys(schema) as Array<keyof T>) {
    const rule = schema[key];
    if (!rule) continue;
    const value = inputs[key];

    if (rule.type === 'number') {
      if (value === null || value === undefined) {
        if (rule.nullable) {
          params.set(rule.param, 'none');
        }
        continue;
      }
      if (typeof value === 'number' && Number.isFinite(value)) {
        const normalized = Object.is(value, -0) ? 0 : value;
        params.set(rule.param, String(normalized));
      }
    } else if (rule.type === 'boolean') {
      if (typeof value === 'boolean') {
        params.set(rule.param, value ? '1' : '0');
      }
    } else if (rule.type === 'enum') {
      if (typeof value === 'string' && (rule.allowed as readonly string[]).includes(value)) {
        params.set(rule.param, value);
      }
    } else if (rule.type === 'slug') {
      if (typeof value === 'string') {
        const safeRuleSlug = sanitizeModelSlug(value);
        if (safeRuleSlug) {
          params.set(rule.param, safeRuleSlug);
        }
      }
    } else if (rule.type === 'id') {
      if (typeof value === 'string') {
        const safeId = sanitizeSafeId(value);
        if (safeId) {
          params.set(rule.param, safeId);
        }
      }
    }
  }

  const query = params.toString();
  const safeOrigin = sanitizeSafeOrigin(origin);
  const safePath = sanitizeRelativePathname(pathname);
  const base = safeOrigin ? `${safeOrigin}${safePath}` : safePath;
  return query ? `${base}?${query}` : base;
}

export interface ParsedCalculatorParams<T extends object> {
  schemaVersion: number | null;
  modelSlug: string | null;
  modelParamPresent: boolean;
  modelParamInvalid: boolean;
  inputs: T;
  hasInputParams: boolean;
  queryTooLong: boolean;
  ignoredInvalidParams: string[];
}

export function parseCalculatorParams<T extends object>(
  search: string,
  schema: ParamSchema<T>,
  defaults: T,
): ParsedCalculatorParams<T> {
  const result: T = { ...defaults };
  const rawQuery = search.startsWith('?') ? search.slice(1) : search;

  if (!rawQuery) {
    return {
      schemaVersion: null,
      modelSlug: null,
      modelParamPresent: false,
      modelParamInvalid: false,
      inputs: result,
      hasInputParams: false,
      queryTooLong: false,
      ignoredInvalidParams: [],
    };
  }

  if (rawQuery.length > MAX_QUERY_LENGTH) {
    return {
      schemaVersion: null,
      modelSlug: null,
      modelParamPresent: false,
      modelParamInvalid: false,
      inputs: result,
      hasInputParams: false,
      queryTooLong: true,
      ignoredInvalidParams: ['query_length_exceeded'],
    };
  }

  const params = new URLSearchParams(rawQuery);
  const ignoredInvalidParams: string[] = [];

  let schemaVersion: number | null = null;
  const versionValues = params.getAll('v');
  if (versionValues.length > 1) {
    ignoredInvalidParams.push('v');
  } else if (versionValues.length === 1) {
    const rawV = versionValues[0].trim();
    if (/^[1-9]\d{0,2}$/.test(rawV)) {
      schemaVersion = Number(rawV);
    } else {
      ignoredInvalidParams.push('v');
    }
  }

  const modelValues = params.getAll('model');
  const modelParamPresent = modelValues.length > 0;
  let modelSlug: string | null = null;
  let modelParamInvalid = false;

  if (modelValues.length > 1) {
    modelParamInvalid = true;
    ignoredInvalidParams.push('model');
  } else if (modelValues.length === 1) {
    const rawModel = modelValues[0];
    if (rawModel.length > MAX_PARAM_VALUE_LENGTH) {
      modelParamInvalid = true;
      ignoredInvalidParams.push('model');
    } else {
      modelSlug = sanitizeModelSlug(rawModel);
      if (!modelSlug) {
        modelParamInvalid = true;
        ignoredInvalidParams.push('model');
      }
    }
  }

  let hasInputParams = false;

  for (const key of Object.keys(schema) as Array<keyof T>) {
    const rule = schema[key];
    if (!rule) continue;
    const values = params.getAll(rule.param);
    if (values.length === 0) continue;

    // Reject duplicate parameters (HTTP Parameter Pollution ambiguity)
    if (values.length > 1) {
      ignoredInvalidParams.push(rule.param);
      continue;
    }

    const raw = values[0];
    if (raw.length > MAX_PARAM_VALUE_LENGTH) {
      ignoredInvalidParams.push(rule.param);
      continue;
    }

    if (rule.type === 'number') {
      const trimmed = raw.trim().toLowerCase();
      if (rule.nullable && (trimmed === '' || trimmed === 'none' || trimmed === 'null')) {
        (result as Record<string, unknown>)[key as string] = null;
        hasInputParams = true;
        continue;
      }
      if (!trimmed || !STRICT_DECIMAL_PATTERN.test(trimmed)) {
        ignoredInvalidParams.push(rule.param);
        continue;
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        ignoredInvalidParams.push(rule.param);
        continue;
      }
      let val = rule.integer ? Math.round(parsed) : parsed;
      if (rule.min !== undefined) val = Math.max(rule.min, val);
      if (rule.max !== undefined) val = Math.min(rule.max, val);
      if (Object.is(val, -0)) val = 0;
      (result as Record<string, unknown>)[key as string] = val;
      hasInputParams = true;
    } else if (rule.type === 'boolean') {
      const trimmed = raw.trim().toLowerCase();
      if (trimmed === '1' || trimmed === 'true') {
        (result as Record<string, unknown>)[key as string] = true;
        hasInputParams = true;
      } else if (trimmed === '0' || trimmed === 'false') {
        (result as Record<string, unknown>)[key as string] = false;
        hasInputParams = true;
      } else {
        ignoredInvalidParams.push(rule.param);
      }
    } else if (rule.type === 'enum') {
      if ((rule.allowed as readonly string[]).includes(raw)) {
        (result as Record<string, unknown>)[key as string] = raw;
        hasInputParams = true;
      } else {
        ignoredInvalidParams.push(rule.param);
      }
    } else if (rule.type === 'slug') {
      const safeRuleSlug = sanitizeModelSlug(raw);
      if (safeRuleSlug) {
        (result as Record<string, unknown>)[key as string] = safeRuleSlug;
        hasInputParams = true;
      } else {
        ignoredInvalidParams.push(rule.param);
      }
    } else if (rule.type === 'id') {
      const safeId = sanitizeSafeId(raw);
      if (safeId) {
        (result as Record<string, unknown>)[key as string] = safeId;
        hasInputParams = true;
      } else {
        ignoredInvalidParams.push(rule.param);
      }
    }
  }

  return {
    schemaVersion,
    modelSlug,
    modelParamPresent,
    modelParamInvalid,
    inputs: result,
    hasInputParams,
    queryTooLong: false,
    ignoredInvalidParams,
  };
}

export interface ExportRow {
  label: string;
  value: string | number | boolean | null;
  unit?: string;
  note?: string;
}

export interface CalculatorExportPayload {
  toolId: CalculatorId;
  toolTitle: string;
  exportedAt: string;
  shareUrl: string;
  model: {
    name: string;
    slug?: string | null;
    provider: string;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    cachedInputPer1M?: number | null;
    cacheWritePer1M?: number | null;
    batchDiscount?: number | null;
    contextWindow?: string | number | null;
  } | null;
  assumptions: ExportRow[];
  results: ExportRow[];
  sourceNote: string;
}

function normalizeJsonValue(
  value: string | number | boolean | null | undefined,
): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return Object.is(value, -0) ? 0 : value;
  }
  return value;
}

function normalizeExportRow(row: ExportRow): ExportRow {
  return {
    label: row.label,
    value: normalizeJsonValue(row.value),
    ...(row.unit !== undefined ? { unit: row.unit } : {}),
    ...(row.note !== undefined ? { note: row.note } : {}),
  };
}

export function buildCalculatorExportJson(payload: CalculatorExportPayload): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      toolId: payload.toolId,
      toolTitle: payload.toolTitle,
      exportedAt: payload.exportedAt,
      shareUrl: payload.shareUrl,
      sourceNote: payload.sourceNote,
      model: payload.model
        ? {
            ...payload.model,
            inputPer1M: normalizeJsonValue(payload.model.inputPer1M),
            outputPer1M: normalizeJsonValue(payload.model.outputPer1M),
            ...(payload.model.cachedInputPer1M !== undefined
              ? { cachedInputPer1M: normalizeJsonValue(payload.model.cachedInputPer1M) }
              : {}),
            ...(payload.model.cacheWritePer1M !== undefined
              ? { cacheWritePer1M: normalizeJsonValue(payload.model.cacheWritePer1M) }
              : {}),
            ...(payload.model.batchDiscount !== undefined
              ? { batchDiscount: normalizeJsonValue(payload.model.batchDiscount) }
              : {}),
            ...(payload.model.contextWindow !== undefined
              ? { contextWindow: normalizeJsonValue(payload.model.contextWindow) }
              : {}),
          }
        : null,
      assumptions: payload.assumptions.map(normalizeExportRow),
      results: payload.results.map(normalizeExportRow),
    },
    null,
    2,
  );
}

// Neutralizes spreadsheet formula injection (CWE-1236) on untrusted string cells
// starting with =, +, -, @, tab (\t), or carriage return (\r), including space-padded formulas,
// while preserving genuine finite numeric values (including negative deltas) unprefixed.
const CSV_FORMULA_TRIGGER_PATTERN = /^(?:[=+\-@\t\r]| +[=+\-@\t\r])/;

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'N/A';
    const normalized = Object.is(value, -0) ? 0 : value;
    return String(normalized);
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  let str = String(value);
  if (CSV_FORMULA_TRIGGER_PATTERN.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCalculatorExportCsv(payload: CalculatorExportPayload): string {
  const lines: string[] = ['Section,Metric,Value,Unit,Note'];

  const pushRow = (
    section: string,
    metric: string,
    value: string | number | boolean | null | undefined,
    unit = '',
    note = '',
  ) => {
    lines.push([section, metric, value, unit, note].map(escapeCsvCell).join(','));
  };

  pushRow('Metadata', 'Tool', payload.toolTitle);
  pushRow('Metadata', 'Exported At (UTC)', payload.exportedAt);
  pushRow('Metadata', 'Share URL', payload.shareUrl);
  pushRow('Metadata', 'Source Note', payload.sourceNote);

  if (payload.model) {
    pushRow('Model', 'Name', payload.model.name);
    pushRow('Model', 'Slug', payload.model.slug ?? 'N/A');
    pushRow('Model', 'Provider', payload.model.provider);
    if (payload.model.inputPer1M !== undefined) {
      pushRow('Model', 'Input Price', payload.model.inputPer1M ?? 'N/A', 'USD / 1M tokens');
    }
    if (payload.model.outputPer1M !== undefined) {
      pushRow('Model', 'Output Price', payload.model.outputPer1M ?? 'N/A', 'USD / 1M tokens');
    }
    if (payload.model.cachedInputPer1M !== undefined) {
      pushRow('Model', 'Cached Input Price', payload.model.cachedInputPer1M ?? 'N/A', 'USD / 1M tokens');
    }
    if (payload.model.cacheWritePer1M !== undefined) {
      pushRow('Model', 'Cache Write Price', payload.model.cacheWritePer1M ?? 'N/A', 'USD / 1M tokens');
    }
    if (payload.model.batchDiscount !== undefined) {
      pushRow('Model', 'Batch Discount', payload.model.batchDiscount ?? 'N/A', 'fraction (0-1)');
    }
    if (payload.model.contextWindow !== undefined) {
      const cw = payload.model.contextWindow;
      pushRow(
        'Model',
        'Context Window',
        cw ?? 'N/A',
        typeof cw === 'number' ? 'tokens' : '',
      );
    }
  }

  for (const row of payload.assumptions) {
    pushRow('Assumption', row.label, row.value ?? 'N/A', row.unit ?? '', row.note ?? '');
  }

  for (const row of payload.results) {
    pushRow('Result', row.label, row.value ?? 'N/A', row.unit ?? '', row.note ?? '');
  }

  return `${lines.join('\n')}\n`;
}

export function buildExportFilename(
  toolId: CalculatorId,
  modelSlug: string | null | undefined,
  ext: 'json' | 'csv',
): string {
  const safeSlug = sanitizeModelSlug(modelSlug)?.replace(/[^a-zA-Z0-9_-]/g, '-') ?? 'scenario';
  return `promptbill-${toolId}-${safeSlug}.${ext}`;
}
