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

const BRAND_ICONS: Record<ModelIconKey, { component: BrandIcon; label: string }> = {
  openai: { component: OpenAIIcon, label: 'OpenAI' },
  anthropic: { component: AnthropicIcon, label: 'Anthropic' },
  gemini: { component: GeminiIcon, label: 'Google Gemini' },
  google: { component: GoogleIcon, label: 'Google' },
  meta: { component: MetaIcon, label: 'Meta' },
  xai: { component: XaiIcon, label: 'xAI' },
  deepseek: { component: DeepSeekIcon, label: 'DeepSeek' },
  mistral: { component: MistralIcon, label: 'Mistral AI' },
  qwen: { component: QwenIcon, label: 'Qwen' },
  cohere: { component: CohereIcon, label: 'Cohere' },
  perplexity: { component: PerplexityIcon, label: 'Perplexity' },
  bfl: { component: BflIcon, label: 'Black Forest Labs' },
  stability: { component: StabilityIcon, label: 'Stability AI' },
  runway: { component: RunwayIcon, label: 'Runway' },
  luma: { component: LumaIcon, label: 'Luma AI' },
  kling: { component: KlingIcon, label: 'Kling AI' },
  minimax: { component: MinimaxIcon, label: 'MiniMax' },
  moonshot: { component: MoonshotIcon, label: 'Moonshot AI' },
  zhipu: { component: ZhipuIcon, label: 'Zhipu AI' },
  together: { component: TogetherIcon, label: 'Together AI' },
  groq: { component: GroqIcon, label: 'Groq' },
  fireworks: { component: FireworksIcon, label: 'Fireworks AI' },
  openrouter: { component: OpenRouterIcon, label: 'OpenRouter' },
  bedrock: { component: BedrockIcon, label: 'AWS Bedrock' },
  aws: { component: AwsIcon, label: 'Amazon Web Services' },
  azure: { component: AzureIcon, label: 'Microsoft Azure' },
  microsoft: { component: MicrosoftIcon, label: 'Microsoft' },
  nvidia: { component: NvidiaIcon, label: 'NVIDIA' },
  huggingface: { component: HuggingFaceIcon, label: 'Hugging Face' },
  cerebras: { component: CerebrasIcon, label: 'Cerebras' },
  liquid: { component: LiquidIcon, label: 'Liquid AI' },
  bytedance: { component: BytedanceIcon, label: 'ByteDance' },
  ai21: { component: Ai21Icon, label: 'AI21 Labs' },
  jina: { component: JinaIcon, label: 'Jina AI' },
  replicate: { component: ReplicateIcon, label: 'Replicate' },
};

function findBrandIcon(
  provider?: string | null,
  providerSlug?: string | null,
  modelId?: string | null,
  name?: string | null,
  slug?: string | null,
  iconKey?: ModelIconKey | null
): { key: ModelIconKey; label: string } | null {
  const key = resolveModelIconKey({ provider, providerSlug, modelId, name, slug, iconKey });
  return key ? { key, label: BRAND_ICONS[key].label } : null;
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
  xs: { box: 'h-4 w-4', iconPx: 11, radius: 'rounded-[4px]' },
  sm: { box: 'h-5 w-5', iconPx: 14, radius: 'rounded-[5px]' },
  md: { box: 'h-7 w-7', iconPx: 18, radius: 'rounded-[7px]' },
  lg: { box: 'h-9 w-9', iconPx: 23, radius: 'rounded-[9px]' },
  xl: { box: 'h-12 w-12', iconPx: 30, radius: 'rounded-xl' },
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
            width={dims.iconPx}
            height={dims.iconPx}
            color={Icon.colorPrimary || '#1e293b'}
            aria-hidden="true"
            focusable="false"
          />
        ) : (
          <span
            aria-hidden="true"
            className="font-mono text-[10px] font-extrabold tracking-tight text-slate-700"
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
