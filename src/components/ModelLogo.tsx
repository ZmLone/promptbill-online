'use client';

import React, { useMemo, useState } from 'react';

export interface ModelLogoProps {
  name?: string | null;
  provider?: string | null;
  slug?: string | null;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

interface ProviderVisualSpec {
  id: string;
  label: string;
  domain: string;
  bg: string;
  fg: string;
  ring: string;
  svg: (sizePx: number) => React.ReactNode;
}

const SIZE_MAP: Record<
  NonNullable<ModelLogoProps['size']>,
  { box: string; icon: number; text: string; radius: string }
> = {
  xs: { box: 'h-4 w-4', icon: 11, text: 'text-[8px]', radius: 'rounded-[4px]' },
  sm: { box: 'h-5 w-5', icon: 13, text: 'text-[9px]', radius: 'rounded-[5px]' },
  md: { box: 'h-7 w-7', icon: 17, text: 'text-[10.5px]', radius: 'rounded-[7px]' },
  lg: { box: 'h-9 w-9', icon: 22, text: 'text-xs', radius: 'rounded-[9px]' },
  xl: { box: 'h-12 w-12', icon: 28, text: 'text-sm', radius: 'rounded-xl' },
};

const PROVIDER_SPECS: Record<string, ProviderVisualSpec> = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    domain: 'openai.com',
    bg: 'bg-slate-950',
    fg: 'text-white',
    ring: 'ring-slate-900/15',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M21.5 10.2a5.4 5.4 0 0 0-.47-4.44 5.5 5.5 0 0 0-5.93-2.63A5.4 5.4 0 0 0 11.02 1.3a5.5 5.5 0 0 0-5.25 3.81A5.4 5.4 0 0 0 2.15 7.7a5.5 5.5 0 0 0 .68 6.45 5.4 5.4 0 0 0 .46 4.44 5.5 5.5 0 0 0 5.93 2.63 5.4 5.4 0 0 0 4.08 1.83 5.5 5.5 0 0 0 5.26-3.81 5.4 5.4 0 0 0 3.61-2.59 5.5 5.5 0 0 0-.67-6.45ZM13.3 21.54a4.06 4.06 0 0 1-2.61-.95l.13-.07 4.33-2.5a.7.7 0 0 0 .35-.61v-6.1l1.83 1.06a.07.07 0 0 1 .04.05v5.05a4.08 4.08 0 0 1-4.07 4.07ZM4.55 17.8a4.06 4.06 0 0 1-.49-2.73l.13.08 4.33 2.5a.7.7 0 0 0 .71 0l5.28-3.05v2.11a.07.07 0 0 1-.03.06l-4.37 2.52a4.08 4.08 0 0 1-5.56-1.49ZM3.41 8.37A4.06 4.06 0 0 1 5.54 6.6v5.15a.7.7 0 0 0 .35.61l5.28 3.04-1.83 1.06a.07.07 0 0 1-.06 0L4.9 13.94a4.08 4.08 0 0 1-1.49-5.57Zm15.04 3.5-5.28-3.05L15 7.77a.07.07 0 0 1 .06 0l4.37 2.52a4.08 4.08 0 0 1-.63 7.36V12.5a.7.7 0 0 0-.35-.62Zm1.82-2.74-.13-.08-4.33-2.5a.7.7 0 0 0-.71 0L9.82 9.6V7.49a.07.07 0 0 1 .03-.06l4.37-2.52a4.08 4.08 0 0 1 6.05 4.22ZM8.8 12.9l-1.83-1.06a.07.07 0 0 1-.04-.05V6.74a4.08 4.08 0 0 1 6.69-3.13l-.13.07-4.33 2.5a.7.7 0 0 0-.36.61v6.11Zm1-2.14 2.35-1.36 2.35 1.36v2.71l-2.35 1.36-2.35-1.36v-2.71Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    domain: 'anthropic.com',
    bg: 'bg-[#d97757]',
    fg: 'text-white',
    ring: 'ring-[#d97757]/30',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M14.6 4h2.55L22 20h-2.6l-1.02-3.45h-4.76L12.6 20H10l4.6-16Zm-.24 10.2h3.28L16 8.55 14.36 14.2ZM7.15 4h2.6l4.85 16h-2.6L7.15 4ZM2 20 6.85 4h2.5L4.5 20H2Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  google: {
    id: 'google',
    label: 'Google DeepMind',
    domain: 'deepmind.google',
    bg: 'bg-gradient-to-br from-[#2563eb] via-[#4f46e5] to-[#06b6d4]',
    fg: 'text-white',
    ring: 'ring-blue-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2C12.35 7.35 16.65 11.65 22 12C16.65 12.35 12.35 16.65 12 22C11.65 16.65 7.35 12.35 2 12C7.35 11.65 11.65 7.35 12 2Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  meta: {
    id: 'meta',
    label: 'Meta Llama',
    domain: 'llama.com',
    bg: 'bg-[#0064e0]',
    fg: 'text-white',
    ring: 'ring-blue-600/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6.8 6.5c-2.7 0-4.8 2.4-4.8 5.5 0 3.1 1.9 5.5 4.4 5.5 1.8 0 3.2-1.1 4.9-3.9l.7-1.2.7 1.2c1.7 2.8 3.1 3.9 4.9 3.9 2.5 0 4.4-2.4 4.4-5.5 0-3.1-2.1-5.5-4.8-5.5-2 0-3.5 1.2-5.2 3.8-1.7-2.6-3.2-3.8-5.2-3.8Zm0 2.2c1.2 0 2.2.8 3.6 3l.4.6-.5.8c-1.3 2.1-2.2 2.8-3.5 2.8-1.4 0-2.5-1.3-2.5-3.6 0-2.2 1.1-3.6 2.5-3.6Zm10.4 0c1.4 0 2.5 1.4 2.5 3.6 0 2.3-1.1 3.6-2.5 3.6-1.3 0-2.2-.7-3.5-2.8l-.5-.8.4-.6c1.4-2.2 2.4-3 3.6-3Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  xai: {
    id: 'xai',
    label: 'xAI Grok',
    domain: 'x.ai',
    bg: 'bg-slate-950',
    fg: 'text-white',
    ring: 'ring-slate-900/20',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 4.5 10.6 13 4 19.5h2.4l5.3-5.2 4.1 5.2H20l-6.9-8.8L19.4 4.5H17l-5 4.9-3.8-4.9H4Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    domain: 'deepseek.com',
    bg: 'bg-[#4d6bfe]',
    fg: 'text-white',
    ring: 'ring-indigo-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M19.5 9.5c-1.2-3.2-4.4-5.5-8.2-5.5-4.8 0-8.6 3.7-8.6 8.3 0 4.5 3.8 8.2 8.6 8.2 4.3 0 7.8-2.9 8.5-6.8.2-1-.6-1.9-1.6-1.9h-4.7c-.7 0-1.2.5-1.2 1.2s.5 1.2 1.2 1.2h3.4c-.8 2.2-3 3.8-5.6 3.8-3.4 0-6.1-2.6-6.1-5.7s2.7-5.8 6.1-5.8c2.7 0 5 1.6 5.8 4 .3.8 1.2 1.1 1.9.7.6-.3.8-1 .5-1.7Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral AI',
    domain: 'mistral.ai',
    bg: 'bg-gradient-to-br from-[#f97316] to-[#eab308]',
    fg: 'text-slate-950',
    ring: 'ring-orange-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 5h3.5v3.5H4V5Zm12.5 0H20v3.5h-3.5V5ZM4 8.5h7v3.5H4V8.5Zm9 0h7v3.5h-7V8.5ZM4 12h16v3.5H4V12Zm0 3.5h3.5V19H4v-3.5Zm6.25 0h3.5V19h-3.5v-3.5Zm6.25 0H20V19h-3.5v-3.5Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  qwen: {
    id: 'qwen',
    label: 'Alibaba Qwen',
    domain: 'qwenlm.github.io',
    bg: 'bg-[#6366f1]',
    fg: 'text-white',
    ring: 'ring-indigo-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.5 19.5 7.8v8.4L12 20.5l-7.5-4.3V7.8L12 3.5Zm0 2.7L7 9.1v5.8l5 2.9 5-2.9V9.1l-5-2.9Zm1.3 7.2 3.2 3.2-1.6 1.6-3.2-3.2 1.6-1.6Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  cohere: {
    id: 'cohere',
    label: 'Cohere',
    domain: 'cohere.com',
    bg: 'bg-[#39594d]',
    fg: 'text-[#d8f3dc]',
    ring: 'ring-emerald-900/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="9" cy="9" r="4.5" fill="currentColor" />
        <circle cx="16.5" cy="10.5" r="3" fill="currentColor" fill-opacity="0.8" />
        <path d="M5.5 16.5a4.5 4.5 0 0 1 4.5-2.5h5a3.5 3.5 0 1 1 0 7H10a4.5 4.5 0 0 1-4.5-4.5Z" fill="currentColor" />
      </svg>
    ),
  },
  perplexity: {
    id: 'perplexity',
    label: 'Perplexity',
    domain: 'perplexity.ai',
    bg: 'bg-[#115e59]',
    fg: 'text-white',
    ring: 'ring-teal-700/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3v18M5.5 6.5l13 11M18.5 6.5l-13 11M4 12h16"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  liquid: {
    id: 'liquid',
    label: 'Liquid AI',
    domain: 'liquid.ai',
    bg: 'bg-[#0f172a]',
    fg: 'text-sky-300',
    ring: 'ring-sky-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.2C8.8 7.5 6 10.6 6 14.3A6 6 0 0 0 18 14.3c0-3.7-2.8-6.8-6-11.1Zm0 14.6a3.4 3.4 0 0 1-3.4-3.4c0-1.3.8-2.7 2.2-4.6 1.4 1.9 2.2 3.3 2.2 4.6a3.4 3.4 0 0 1-1 3.4Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  microsoft: {
    id: 'microsoft',
    label: 'Microsoft',
    domain: 'microsoft.com',
    bg: 'bg-slate-900',
    fg: 'text-white',
    ring: 'ring-slate-900/20',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="7" height="7" fill="#f25022" />
        <rect x="13" y="4" width="7" height="7" fill="#7fba00" />
        <rect x="4" y="13" width="7" height="7" fill="#00a4ef" />
        <rect x="13" y="13" width="7" height="7" fill="#ffb900" />
      </svg>
    ),
  },
  amazon: {
    id: 'amazon',
    label: 'Amazon Nova',
    domain: 'aws.amazon.com',
    bg: 'bg-[#232f3e]',
    fg: 'text-[#ff9900]',
    ring: 'ring-amber-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4.5 14.5c4.5 3.2 10.5 3.2 15 0M17.5 12.8l2.5 1.4-1.2 2.6"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M12 5 14.5 10.5 9.5 10.5 12 5Z" fill="#ffffff" />
      </svg>
    ),
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA',
    domain: 'nvidia.com',
    bg: 'bg-[#76b900]',
    fg: 'text-slate-950',
    ring: 'ring-lime-600/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 12c3.2-4.2 6.8-6 11-6 2.2 0 4 .7 5 1.7-1.6 1.5-3.4 2.3-5.5 2.3-2.5 0-4.7 1.1-6.5 3 1.8 1.9 4 3 6.5 3 2.1 0 3.9-.8 5.5-2.3-1 1-2.8 1.7-5 1.7-4.2 0-7.8-1.8-11-3.4Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  moonshot: {
    id: 'moonshot',
    label: 'Moonshot Kimi',
    domain: 'moonshot.ai',
    bg: 'bg-[#090d16]',
    fg: 'text-indigo-300',
    ring: 'ring-indigo-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M15.5 4.2A7.8 7.8 0 1 0 19.8 16a6.5 6.5 0 0 1-4.3-11.8Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  zhipu: {
    id: 'zhipu',
    label: 'Zhipu GLM',
    domain: 'zhipuai.cn',
    bg: 'bg-[#1d4ed8]',
    fg: 'text-white',
    ring: 'ring-blue-600/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 6h14l-9.5 12H19" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  minimax: {
    id: 'minimax',
    label: 'MiniMax',
    domain: 'minimaxi.com',
    bg: 'bg-gradient-to-br from-[#ec4899] to-[#8b5cf6]',
    fg: 'text-white',
    ring: 'ring-pink-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 17V7l4.5 5.5L12 7l3.5 5.5L20 7v10"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  bytedance: {
    id: 'bytedance',
    label: 'ByteDance Seed',
    domain: 'seed.bytedance.com',
    bg: 'bg-[#0284c7]',
    fg: 'text-white',
    ring: 'ring-sky-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="7" width="3" height="10" rx="1" fill="currentColor" />
        <rect x="9" y="10" width="3" height="7" rx="1" fill="currentColor" />
        <rect x="14" y="5" width="3" height="12" rx="1" fill="currentColor" />
        <rect x="19" y="8" width="3" height="9" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  ai21: {
    id: 'ai21',
    label: 'AI21 Labs',
    domain: 'ai21.com',
    bg: 'bg-[#7c3aed]',
    fg: 'text-white',
    ring: 'ring-violet-500/25',
    svg: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 18 10 6l5 12M7.2 14h5.6M18 6v12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
};

const MATCHERS: Array<{ key: string; re: RegExp }> = [
  { key: 'openai', re: /(openai|gpt-?\d|o[1345]-?(?:mini|pro|high|low)?|chatgpt|dall-e|whisper)/i },
  { key: 'anthropic', re: /(anthropic|claude|fable|sonnet|opus|haiku)/i },
  { key: 'google', re: /(google|gemini|gemma|palm|deepmind|learnlm|argon|hydrogen|neon|carbon)/i },
  { key: 'meta', re: /(meta|llama)/i },
  { key: 'xai', re: /(xai|x\.ai|grok)/i },
  { key: 'deepseek', re: /(deepseek)/i },
  { key: 'mistral', re: /(mistral|mixtral|codestral|pixtral|ministral|devstral|magistral)/i },
  { key: 'qwen', re: /(qwen|alibaba|qwq)/i },
  { key: 'cohere', re: /(cohere|command-r|command-a|aya)/i },
  { key: 'perplexity', re: /(perplexity|sonar)/i },
  { key: 'liquid', re: /(liquid|lfm|d1\.3|d1-3)/i },
  { key: 'microsoft', re: /(microsoft|phi-?\d|wizardlm)/i },
  { key: 'amazon', re: /(amazon|aws|nova|titan)/i },
  { key: 'nvidia', re: /(nvidia|nemotron)/i },
  { key: 'moonshot', re: /(moonshot|kimi)/i },
  { key: 'zhipu', re: /(zhipu|glm-?\d|chatglm|z\.ai)/i },
  { key: 'minimax', re: /(minimax|abab)/i },
  { key: 'bytedance', re: /(bytedance|doubao|seed)/i },
  { key: 'ai21', re: /(ai21|jamba)/i },
];

export function resolveProviderKey(
  provider?: string | null,
  name?: string | null,
  slug?: string | null
): string | null {
  const hay = `${provider ?? ''} ${name ?? ''} ${slug ?? ''}`
    .replace(/[-_./]+/g, ' ')
    .toLowerCase();

  for (const { key, re } of MATCHERS) {
    if (re.test(hay)) return key;
  }
  return null;
}

export function ModelLogo({
  name,
  provider,
  slug,
  logoUrl,
  size = 'md',
  className = '',
}: ModelLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = useMemo(() => {
    const key = resolveProviderKey(provider, name, slug);
    return key ? PROVIDER_SPECS[key] ?? null : null;
  }, [provider, name, slug]);

  const dims = SIZE_MAP[size];
  const label = name || provider || 'AI Model';
  const initials = useMemo(() => {
    const src = (provider || name || 'AI').trim();
    const parts = src.split(/[\s\-_/]+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }, [provider, name]);

  if (logoUrl && !imgFailed) {
    return (
      <span
        data-model-logo="true"
        title={label}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-slate-200 ${dims.box} ${dims.radius} ${className}`}
      >
        <img
          src={logoUrl}
          alt={`${label} logo`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-0.5"
        />
      </span>
    );
  }

  if (spec) {
    return (
      <span
        data-model-logo="true"
        title={`${label} (${spec.label})`}
        className={`inline-flex shrink-0 items-center justify-center shadow-2xs ring-1 ${spec.bg} ${spec.fg} ${spec.ring} ${dims.box} ${dims.radius} ${className}`}
      >
        {spec.svg(dims.icon)}
      </span>
    );
  }

  return (
    <span
      data-model-logo="true"
      title={label}
      className={`inline-flex shrink-0 items-center justify-center bg-slate-800 font-mono font-bold text-white ring-1 ring-slate-900/15 ${dims.box} ${dims.radius} ${dims.text} ${className}`}
    >
      {initials}
    </span>
  );
}
