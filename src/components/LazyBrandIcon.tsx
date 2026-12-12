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
  openai: () => import('@lobehub/icons/es/OpenAI'),
  anthropic: () => import('@lobehub/icons/es/Anthropic'),
  gemini: () => import('@lobehub/icons/es/Gemini'),
  google: () => import('@lobehub/icons/es/Google'),
  meta: () => import('@lobehub/icons/es/Meta'),
  xai: () => import('@lobehub/icons/es/XAI'),
  deepseek: () => import('@lobehub/icons/es/DeepSeek'),
  mistral: () => import('@lobehub/icons/es/Mistral'),
  qwen: () => import('@lobehub/icons/es/Qwen'),
  cohere: () => import('@lobehub/icons/es/Cohere'),
  perplexity: () => import('@lobehub/icons/es/Perplexity'),
  bfl: () => import('@lobehub/icons/es/Bfl'),
  stability: () => import('@lobehub/icons/es/Stability'),
  runway: () => import('@lobehub/icons/es/Runway'),
  luma: () => import('@lobehub/icons/es/Luma'),
  kling: () => import('@lobehub/icons/es/Kling'),
  minimax: () => import('@lobehub/icons/es/Minimax'),
  moonshot: () => import('@lobehub/icons/es/Moonshot'),
  zhipu: () => import('@lobehub/icons/es/Zhipu'),
  together: () => import('@lobehub/icons/es/Together'),
  groq: () => import('@lobehub/icons/es/Groq'),
  fireworks: () => import('@lobehub/icons/es/Fireworks'),
  openrouter: () => import('@lobehub/icons/es/OpenRouter'),
  bedrock: () => import('@lobehub/icons/es/Bedrock'),
  aws: () => import('@lobehub/icons/es/Aws'),
  azure: () => import('@lobehub/icons/es/Azure'),
  microsoft: () => import('@lobehub/icons/es/Microsoft'),
  nvidia: () => import('@lobehub/icons/es/Nvidia'),
  huggingface: () => import('@lobehub/icons/es/HuggingFace'),
  cerebras: () => import('@lobehub/icons/es/Cerebras'),
  liquid: () => import('@lobehub/icons/es/Liquid'),
  bytedance: () => import('@lobehub/icons/es/ByteDance'),
  ai21: () => import('@lobehub/icons/es/Ai21'),
  jina: () => import('@lobehub/icons/es/Jina'),
  replicate: () => import('@lobehub/icons/es/Replicate'),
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
