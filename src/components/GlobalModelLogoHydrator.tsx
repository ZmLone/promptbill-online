'use client';

import { useEffect } from 'react';
import { resolveBrandLogo } from '@/lib/logoManifest';

const INITIAL_ONLY_RE = /^[A-Z]{1,4}$/;
const MODEL_LIKE_RE =
  /\b(gpt|claude|fable|sonnet|opus|haiku|gemini|argon|hydrogen|neon|carbon|kimi|deepseek|mistral|llama|grok|qwen|command|sonar|lfm|phi|nova|nemotron|glm|minimax|doubao|seed|jamba|openai|anthropic|google|meta|xai|moonshot|cohere|perplexity|liquid|microsoft|amazon|nvidia|zhipu|bytedance|ai21)\b/i;

function findRowOrCardText(el: HTMLElement): string {
  const container =
    el.closest('tr, [role="row"], article, li, [data-model-card], .rounded-2xl, .rounded-xl') ||
    el.parentElement?.parentElement;
  const ownTitle = el.getAttribute('title') || el.getAttribute('aria-label') || '';
  const text = container ? (container as HTMLElement).innerText || '' : '';
  return `${ownTitle} ${text.slice(0, 220)}`.trim();
}

function tryUpgradeBadge(el: HTMLElement) {
  if (el.getAttribute('data-pb-upgraded') === '1') return;
  if (el.querySelector('svg[data-pb-svg="1"]')) {
    el.setAttribute('data-pb-upgraded', '1');
    return;
  }

  if (el.children.length > 0) return;
  const text = (el.textContent || '').trim();
  if (!text || !INITIAL_ONLY_RE.test(text)) return;
  if (el.closest('a, button, nav, header, footer, h1, h2, h3, h4')) return;

  const rect = el.getBoundingClientRect();
  if (rect.width < 14 || rect.width > 64 || rect.height < 14 || rect.height > 64) return;

  const ctx = findRowOrCardText(el);
  if (!MODEL_LIKE_RE.test(ctx)) return;

  const brand = resolveBrandLogo(ctx, ctx, ctx);
  const iconPx = Math.max(12, Math.min(28, Math.round(rect.width * 0.62)));

  el.setAttribute('data-pb-upgraded', '1');
  el.setAttribute('data-pb-brand', brand.key);
  el.setAttribute('title', `${brand.brandName}`);
  el.style.display = 'inline-flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.background = brand.badgeBgCss;
  el.style.color = brand.badgeFgCss;
  el.style.borderRadius = rect.width >= 40 ? '12px' : '7px';
  el.style.flexShrink = '0';
  el.innerHTML = `<svg data-pb-svg="1" width="${iconPx}" height="${iconPx}" viewBox="${brand.viewBox}" fill="none" aria-hidden="true">${brand.svgInner}</svg>`;
}

export function GlobalModelLogoHydrator() {
  useEffect(() => {
    const scan = () => {
      const els = document.querySelectorAll<HTMLElement>('[data-model-logo], span, div');
      for (let i = 0; i < els.length; i += 1) {
        tryUpgradeBadge(els[i]);
      }
    };

    scan();
    const timer1 = window.setTimeout(scan, 120);
    const timer2 = window.setTimeout(scan, 500);

    const observer = new MutationObserver(() => {
      scan();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      observer.disconnect();
    };
  }, []);

  return null;
}
