'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { IconType } from '@lobehub/icons/es/types';
import Ai21Icon from '@lobehub/icons/es/Ai21';
import AnthropicIcon from '@lobehub/icons/es/Anthropic';
import AzureIcon from '@lobehub/icons/es/Azure';
import AwsIcon from '@lobehub/icons/es/Aws';
import BedrockIcon from '@lobehub/icons/es/Bedrock';
import BflIcon from '@lobehub/icons/es/Bfl';
import BytedanceIcon from '@lobehub/icons/es/ByteDance';
import CerebrasIcon from '@lobehub/icons/es/Cerebras';
import CohereIcon from '@lobehub/icons/es/Cohere';
import DeepSeekIcon from '@lobehub/icons/es/DeepSeek';
import FireworksIcon from '@lobehub/icons/es/Fireworks';
import GeminiIcon from '@lobehub/icons/es/Gemini';
import GoogleIcon from '@lobehub/icons/es/Google';
import GroqIcon from '@lobehub/icons/es/Groq';
import HuggingFaceIcon from '@lobehub/icons/es/HuggingFace';
import JinaIcon from '@lobehub/icons/es/Jina';
import KlingIcon from '@lobehub/icons/es/Kling';
import LiquidIcon from '@lobehub/icons/es/Liquid';
import LumaIcon from '@lobehub/icons/es/Luma';
import MetaIcon from '@lobehub/icons/es/Meta';
import MicrosoftIcon from '@lobehub/icons/es/Microsoft';
import MinimaxIcon from '@lobehub/icons/es/Minimax';
import MistralIcon from '@lobehub/icons/es/Mistral';
import MoonshotIcon from '@lobehub/icons/es/Moonshot';
import NvidiaIcon from '@lobehub/icons/es/Nvidia';
import OpenAIIcon from '@lobehub/icons/es/OpenAI';
import OpenRouterIcon from '@lobehub/icons/es/OpenRouter';
import PerplexityIcon from '@lobehub/icons/es/Perplexity';
import QwenIcon from '@lobehub/icons/es/Qwen';
import ReplicateIcon from '@lobehub/icons/es/Replicate';
import RunwayIcon from '@lobehub/icons/es/Runway';
import StabilityIcon from '@lobehub/icons/es/Stability';
import TogetherIcon from '@lobehub/icons/es/Together';
import XaiIcon from '@lobehub/icons/es/XAI';
import ZhipuIcon from '@lobehub/icons/es/Zhipu';
import { resolveModelIconKey, type ModelIconKey } from '../lib/modelTypes';

type BrandIcon = IconType & { colorPrimary?: string };

const BRAND_ICONS: Record<ModelIconKey, { component: BrandIcon; label: string; color: string }> = {
  openai: { component: OpenAIIcon, label: 'OpenAI', color: '#0f172a' },
  anthropic: { component: AnthropicIcon, label: 'Anthropic', color: '#18181b' },
  gemini: { component: GeminiIcon, label: 'Google Gemini', color: '#2563eb' },
  google: { component: GoogleIcon, label: 'Google', color: '#1a73e8' },
  meta: { component: MetaIcon, label: 'Meta', color: '#0668e1' },
  xai: { component: XaiIcon, label: 'xAI', color: '#0f172a' },
  deepseek: { component: DeepSeekIcon, label: 'DeepSeek', color: '#4d6bfe' },
  mistral: { component: MistralIcon, label: 'Mistral AI', color: '#f97316' },
  qwen: { component: QwenIcon, label: 'Qwen', color: '#615ced' },
  cohere: { component: CohereIcon, label: 'Cohere', color: '#39594d' },
  perplexity: { component: PerplexityIcon, label: 'Perplexity', color: '#1fb8cd' },
  bfl: { component: BflIcon, label: 'Black Forest Labs', color: '#18181b' },
  stability: { component: StabilityIcon, label: 'Stability AI', color: '#7c3aed' },
  runway: { component: RunwayIcon, label: 'Runway', color: '#0f172a' },
  luma: { component: LumaIcon, label: 'Luma AI', color: '#18181b' },
  kling: { component: KlingIcon, label: 'Kling AI', color: '#059669' },
  minimax: { component: MinimaxIcon, label: 'MiniMax', color: '#e11d48' },
  moonshot: { component: MoonshotIcon, label: 'Moonshot AI', color: '#0f172a' },
  zhipu: { component: ZhipuIcon, label: 'Zhipu AI', color: '#2563eb' },
  together: { component: TogetherIcon, label: 'Together AI', color: '#0f172a' },
  groq: { component: GroqIcon, label: 'Groq', color: '#f55036' },
  fireworks: { component: FireworksIcon, label: 'Fireworks AI', color: '#ea580c' },
  openrouter: { component: OpenRouterIcon, label: 'OpenRouter', color: '#4f46e5' },
  bedrock: { component: BedrockIcon, label: 'AWS Bedrock', color: '#047857' },
  aws: { component: AwsIcon, label: 'Amazon Web Services', color: '#d97706' },
  azure: { component: AzureIcon, label: 'Microsoft Azure', color: '#0078d4' },
  microsoft: { component: MicrosoftIcon, label: 'Microsoft', color: '#00a4ef' },
  nvidia: { component: NvidiaIcon, label: 'NVIDIA', color: '#76b900' },
  huggingface: { component: HuggingFaceIcon, label: 'Hugging Face', color: '#d97706' },
  cerebras: { component: CerebrasIcon, label: 'Cerebras', color: '#ea580c' },
  liquid: { component: LiquidIcon, label: 'Liquid AI', color: '#0284c7' },
  bytedance: { component: BytedanceIcon, label: 'ByteDance', color: '#2563eb' },
  ai21: { component: Ai21Icon, label: 'AI21 Labs', color: '#db2777' },
  jina: { component: JinaIcon, label: 'Jina AI', color: '#0d9488' },
  replicate: { component: ReplicateIcon, label: 'Replicate', color: '#18181b' },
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

function findBrandIcon(
  provider?: string | null,
  providerSlug?: string | null,
  modelId?: string | null,
  name?: string | null,
  slug?: string | null,
  iconKey?: ModelIconKey | null
): { key: ModelIconKey; label: string; color: string } | null {
  const explicitOrPrimary = resolveModelIconKey({
    provider,
    providerSlug,
    modelId,
    name,
    slug,
    iconKey,
  });

  if (explicitOrPrimary && BRAND_ICONS[explicitOrPrimary]) {
    const entry = BRAND_ICONS[explicitOrPrimary];
    return { key: explicitOrPrimary, label: entry.label, color: entry.color };
  }

  const inferred = inferIconKeyFallback(
    [provider, providerSlug, modelId, slug, name].filter(Boolean).join(' ')
  );

  if (inferred && BRAND_ICONS[inferred]) {
    const entry = BRAND_ICONS[inferred];
    return { key: inferred, label: entry.label, color: entry.color };
  }

  return null;
}

function getMonogram(provider: string): string {
  const words = provider.match(/[A-Za-z0-9]+/g) ?? [];
  if (words.length > 1) {
    return `${(words[0] ?? 'A')[0] ?? 'A'}${(words[1] ?? 'I')[0] ?? 'I'}`.toUpperCase();
  }
  return (words[0] ?? 'AI').slice(0, 2).toUpperCase();
}

export interface ModelLogoProps {
  name?: string | null;
  provider?: string | null;
  providerSlug?: string | null;
  modelId?: string | null;
  id?: string | null;
  slug?: string | null;
  logoUrl?: string | null;
  iconKey?: ModelIconKey | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<
  NonNullable<ModelLogoProps['size']>,
  { box: string; iconPx: number; radius: string }
> = {
  xs: { box: 'h-4 w-4', iconPx: 12, radius: 'rounded-[4px]' },
  sm: { box: 'h-5 w-5', iconPx: 15, radius: 'rounded-[5px]' },
  md: { box: 'h-7 w-7', iconPx: 20, radius: 'rounded-[7px]' },
  lg: { box: 'h-9 w-9', iconPx: 25, radius: 'rounded-[9px]' },
  xl: { box: 'h-12 w-12', iconPx: 32, radius: 'rounded-xl' },
};

export function resolveProviderKey(
  provider?: string | null,
  name?: string | null,
  slug?: string | null,
  providerSlug?: string | null,
  modelId?: string | null,
  id?: string | null,
  iconKey?: ModelIconKey | null
): string {
  return (
    findBrandIcon(provider, providerSlug, `${modelId ?? ''} ${id ?? ''}`, name, slug, iconKey)?.key ??
    'unknown'
  );
}

export function ModelLogo({
  name = '',
  provider = '',
  providerSlug,
  modelId,
  id,
  slug,
  logoUrl = null,
  iconKey,
  size = 'md',
  showBadge = false,
  className = '',
}: ModelLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => setImgFailed(false), [logoUrl]);

  const brand = useMemo(
    () => findBrandIcon(provider, providerSlug, `${modelId ?? ''} ${id ?? ''}`, name, slug, iconKey),
    [provider, providerSlug, modelId, id, name, slug, iconKey]
  );

  const dims = SIZE_MAP[size];
  const rawProvider = provider ?? '';
  const rawName = name ?? '';
  const displayName = brand?.label ?? (rawProvider.trim() || rawName.trim() || 'AI');
  const Icon = brand ? BRAND_ICONS[brand.key].component : null;
  const iconColor = brand?.color ?? '#0f172a';
  const logoNeedsSelection = !Icon && !(logoUrl && !imgFailed);

  return (
    <span
      className="inline-flex items-center gap-1.5 shrink-0"
      data-model-logo="true"
      data-brand-key={brand?.key ?? 'unknown'}
      data-logo-state={logoUrl && !imgFailed ? 'custom' : Icon ? 'icon' : 'monogram'}
    >
      <span
        role="img"
        aria-label={`${displayName} logo`}
        title={`${rawName || displayName} — ${displayName}`}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white dark:bg-white ring-1 ring-slate-200 dark:ring-slate-300 shadow-2xs ${dims.box} ${dims.radius} ${className}`}
      >
        {logoUrl && !imgFailed ? (
          <img
            src={logoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-0.5"
          />
        ) : Icon ? (
          <Icon
            size={dims.iconPx}
            width={dims.iconPx}
            height={dims.iconPx}
            color={iconColor}
            style={{ color: iconColor, display: 'block', flexShrink: 0 }}
            aria-hidden="true"
            focusable="false"
          />
        ) : (
          <span
            aria-hidden="true"
            className="font-mono text-[10px] font-extrabold tracking-tight text-slate-800"
          >
            {getMonogram(rawProvider || rawName)}
          </span>
        )}
      </span>
      {showBadge ? (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/80">
          {displayName}
        </span>
      ) : null}
      {logoNeedsSelection ? (
        <span
          title="Assign a logo URL or choose a known icon in the admin catalog editor."
          className="inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-amber-800 ring-1 ring-amber-200"
        >
          Logo needs selection
        </span>
      ) : null}
    </span>
  );
}
