'use client';

import React, { useEffect, useState } from 'react';
import type { IconType } from '@lobehub/icons/es/types';
import type { ModelIconKey } from '../lib/modelTypes';

/**
 * Lazy brand-icon swapper for client components.
 *
 * Renders the deterministic monogram immediately (identical on server and
 * first client render, so zero hydration mismatch), then upgrades to the
 * real lobehub brand icon once its per-icon chunk loads during idle time.
 * The 35-icon set therefore never enters a client route bundle; each icon
 * is fetched on demand after first paint.
 */

const LOADERS: Record<ModelIconKey, () => Promise<{ default: IconType }>> = {
  openai: () => import('@lobehub/icons/es/OpenAI/components/Mono'),
  anthropic: () => import('@lobehub/icons/es/Anthropic/components/Mono'),
  gemini: () => import('@lobehub/icons/es/Gemini/components/Mono'),
  google: () => import('@lobehub/icons/es/Google/components/Mono'),
  meta: () => import('@lobehub/icons/es/Meta/components/Mono'),
  xai: () => import('@lobehub/icons/es/XAI/components/Mono'),
  deepseek: () => import('@lobehub/icons/es/DeepSeek/components/Mono'),
  mistral: () => import('@lobehub/icons/es/Mistral/components/Mono'),
  qwen: () => import('@lobehub/icons/es/Qwen/components/Mono'),
  cohere: () => import('@lobehub/icons/es/Cohere/components/Mono'),
  perplexity: () => import('@lobehub/icons/es/Perplexity/components/Mono'),
  bfl: () => import('@lobehub/icons/es/Bfl/components/Mono'),
  stability: () => import('@lobehub/icons/es/Stability/components/Mono'),
  runway: () => import('@lobehub/icons/es/Runway/components/Mono'),
  luma: () => import('@lobehub/icons/es/Luma/components/Mono'),
  kling: () => import('@lobehub/icons/es/Kling/components/Mono'),
  minimax: () => import('@lobehub/icons/es/Minimax/components/Mono'),
  moonshot: () => import('@lobehub/icons/es/Moonshot/components/Mono'),
  zhipu: () => import('@lobehub/icons/es/Zhipu/components/Mono'),
  together: () => import('@lobehub/icons/es/Together/components/Mono'),
  groq: () => import('@lobehub/icons/es/Groq/components/Mono'),
  fireworks: () => import('@lobehub/icons/es/Fireworks/components/Mono'),
  openrouter: () => import('@lobehub/icons/es/OpenRouter/components/Mono'),
  bedrock: () => import('@lobehub/icons/es/Bedrock/components/Mono'),
  aws: () => import('@lobehub/icons/es/Aws/components/Mono'),
  azure: () => import('@lobehub/icons/es/Azure/components/Mono'),
  microsoft: () => import('@lobehub/icons/es/Microsoft/components/Mono'),
  nvidia: () => import('@lobehub/icons/es/Nvidia/components/Mono'),
  huggingface: () => import('@lobehub/icons/es/HuggingFace/components/Mono'),
  cerebras: () => import('@lobehub/icons/es/Cerebras/components/Mono'),
  liquid: () => import('@lobehub/icons/es/Liquid/components/Mono'),
  bytedance: () => import('@lobehub/icons/es/ByteDance/components/Mono'),
  ai21: () => import('@lobehub/icons/es/Ai21/components/Mono'),
  jina: () => import('@lobehub/icons/es/Jina/components/Mono'),
  replicate: () => import('@lobehub/icons/es/Replicate/components/Mono'),
};

export function LazyBrandIcon({
  iconKey,
  size,
  color,
  monogram,
}: {
  iconKey: ModelIconKey | null;
  size: number;
  color: string;
  monogram: string;
}) {
  const [Icon, setIcon] = useState<IconType | null>(null);

  useEffect(() => {
    if (!iconKey) return;
    let cancelled = false;
    const loader = LOADERS[iconKey];
    if (!loader) return;
    const load = () => {
      loader()
        .then((mod) => {
          if (!cancelled) setIcon(() => mod.default);
        })
        .catch(() => {
          /* keep the monogram fallback */
        });
    };
    const ric = (window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }).requestIdleCallback;
    let idleId: number | undefined;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    if (typeof ric === 'function') {
      idleId = ric(load, { timeout: 2000 });
    } else {
      timerId = setTimeout(load, 400);
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined) {
        (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleId);
      }
      if (timerId !== undefined) clearTimeout(timerId);
    };
  }, [iconKey]);

  if (Icon) {
    return (
      <Icon
        size={size}
        width={size}
        height={size}
        color={color}
        style={{ color, display: 'block', flexShrink: 0 }}
        aria-hidden="true"
        focusable="false"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="font-mono text-[10px] font-extrabold tracking-tight text-slate-800"
    >
      {monogram}
    </span>
  );
}
