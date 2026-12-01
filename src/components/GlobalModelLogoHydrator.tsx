'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { resolveProviderKey } from './ModelLogo';

const SVG_MARKS: Record<string, { bg: string; fg: string; inner: string }> = {
  openai: {
    bg: '#090d16',
    fg: '#ffffff',
    inner:
      '<path d="M21.5 10.2a5.4 5.4 0 0 0-.47-4.44 5.5 5.5 0 0 0-5.93-2.63A5.4 5.4 0 0 0 11.02 1.3a5.5 5.5 0 0 0-5.25 3.81A5.4 5.4 0 0 0 2.15 7.7a5.5 5.5 0 0 0 .68 6.45 5.4 5.4 0 0 0 .46 4.44 5.5 5.5 0 0 0 5.93 2.63 5.4 5.4 0 0 0 4.08 1.83 5.5 5.5 0 0 0 5.26-3.81 5.4 5.4 0 0 0 3.61-2.59 5.5 5.5 0 0 0-.67-6.45ZM13.3 21.54a4.06 4.06 0 0 1-2.61-.95l.13-.07 4.33-2.5a.7.7 0 0 0 .35-.61v-6.1l1.83 1.06a.07.07 0 0 1 .04.05v5.05a4.08 4.08 0 0 1-4.07 4.07ZM4.55 17.8a4.06 4.06 0 0 1-.49-2.73l.13.08 4.33 2.5a.7.7 0 0 0 .71 0l5.28-3.05v2.11a.07.07 0 0 1-.03.06l-4.37 2.52a4.08 4.08 0 0 1-5.56-1.49ZM3.41 8.37A4.06 4.06 0 0 1 5.54 6.6v5.15a.7.7 0 0 0 .35.61l5.28 3.04-1.83 1.06a.07.07 0 0 1-.06 0L4.9 13.94a4.08 4.08 0 0 1-1.49-5.57Zm15.04 3.5-5.28-3.05L15 7.77a.07.07 0 0 1 .06 0l4.37 2.52a4.08 4.08 0 0 1-.63 7.36V12.5a.7.7 0 0 0-.35-.62Zm1.82-2.74-.13-.08-4.33-2.5a.7.7 0 0 0-.71 0L9.82 9.6V7.49a.07.07 0 0 1 .03-.06l4.37-2.52a4.08 4.08 0 0 1 6.05 4.22ZM8.8 12.9l-1.83-1.06a.07.07 0 0 1-.04-.05V6.74a4.08 4.08 0 0 1 6.69-3.13l-.13.07-4.33 2.5a.7.7 0 0 0-.36.61v6.11Zm1-2.14 2.35-1.36 2.35 1.36v2.71l-2.35 1.36-2.35-1.36v-2.71Z" fill="currentColor"/>',
  },
  anthropic: {
    bg: '#d97757',
    fg: '#ffffff',
    inner:
      '<path d="M14.6 4h2.55L22 20h-2.6l-1.02-3.45h-4.76L12.6 20H10l4.6-16Zm-.24 10.2h3.28L16 8.55 14.36 14.2ZM7.15 4h2.6l4.85 16h-2.6L7.15 4ZM2 20 6.85 4h2.5L4.5 20H2Z" fill="currentColor"/>',
  },
  google: {
    bg: 'linear-gradient(135deg,#2563eb,#4f46e5,#06b6d4)',
    fg: '#ffffff',
    inner:
      '<path d="M12 2C12.35 7.35 16.65 11.65 22 12C16.65 12.35 12.35 16.65 12 22C11.65 16.65 7.35 12.35 2 12C7.35 11.65 11.65 7.35 12 2Z" fill="currentColor"/>',
  },
  meta: {
    bg: '#0064e0',
    fg: '#ffffff',
    inner:
      '<path d="M6.8 6.5c-2.7 0-4.8 2.4-4.8 5.5 0 3.1 1.9 5.5 4.4 5.5 1.8 0 3.2-1.1 4.9-3.9l.7-1.2.7 1.2c1.7 2.8 3.1 3.9 4.9 3.9 2.5 0 4.4-2.4 4.4-5.5 0-3.1-2.1-5.5-4.8-5.5-2 0-3.5 1.2-5.2 3.8-1.7-2.6-3.2-3.8-5.2-3.8Zm0 2.2c1.2 0 2.2.8 3.6 3l.4.6-.5.8c-1.3 2.1-2.2 2.8-3.5 2.8-1.4 0-2.5-1.3-2.5-3.6 0-2.2 1.1-3.6 2.5-3.6Zm10.4 0c1.4 0 2.5 1.4 2.5 3.6 0 2.3-1.1 3.6-2.5 3.6-1.3 0-2.2-.7-3.5-2.8l-.5-.8.4-.6c1.4-2.2 2.4-3 3.6-3Z" fill="currentColor"/>',
  },
  xai: {
    bg: '#090d16',
    fg: '#ffffff',
    inner:
      '<path d="M4 4.5 10.6 13 4 19.5h2.4l5.3-5.2 4.1 5.2H20l-6.9-8.8L19.4 4.5H17l-5 4.9-3.8-4.9H4Z" fill="currentColor"/>',
  },
  deepseek: {
    bg: '#4d6bfe',
    fg: '#ffffff',
    inner:
      '<path d="M19.5 9.5c-1.2-3.2-4.4-5.5-8.2-5.5-4.8 0-8.6 3.7-8.6 8.3 0 4.5 3.8 8.2 8.6 8.2 4.3 0 7.8-2.9 8.5-6.8.2-1-.6-1.9-1.6-1.9h-4.7c-.7 0-1.2.5-1.2 1.2s.5 1.2 1.2 1.2h3.4c-.8 2.2-3 3.8-5.6 3.8-3.4 0-6.1-2.6-6.1-5.7s2.7-5.8 6.1-5.8c2.7 0 5 1.6 5.8 4 .3.8 1.2 1.1 1.9.7.6-.3.8-1 .5-1.7Z" fill="currentColor"/>',
  },
  mistral: {
    bg: 'linear-gradient(135deg,#f97316,#eab308)',
    fg: '#090d16',
    inner:
      '<path d="M4 5h3.5v3.5H4V5Zm12.5 0H20v3.5h-3.5V5ZM4 8.5h7v3.5H4V8.5Zm9 0h7v3.5h-7V8.5ZM4 12h16v3.5H4V12Zm0 3.5h3.5V19H4v-3.5Zm6.25 0h3.5V19h-3.5v-3.5Zm6.25 0H20V19h-3.5v-3.5Z" fill="currentColor"/>',
  },
  qwen: {
    bg: '#6366f1',
    fg: '#ffffff',
    inner:
      '<path d="M12 3.5 19.5 7.8v8.4L12 20.5l-7.5-4.3V7.8L12 3.5Zm0 2.7L7 9.1v5.8l5 2.9 5-2.9V9.1l-5-2.9Zm1.3 7.2 3.2 3.2-1.6 1.6-3.2-3.2 1.6-1.6Z" fill="currentColor"/>',
  },
  cohere: {
    bg: '#39594d',
    fg: '#d8f3dc',
    inner:
      '<circle cx="9" cy="9" r="4.5" fill="currentColor"/><circle cx="16.5" cy="10.5" r="3" fill="currentColor" fill-opacity="0.8"/><path d="M5.5 16.5a4.5 4.5 0 0 1 4.5-2.5h5a3.5 3.5 0 1 1 0 7H10a4.5 4.5 0 0 1-4.5-4.5Z" fill="currentColor"/>',
  },
  perplexity: {
    bg: '#115e59',
    fg: '#ffffff',
    inner:
      '<path d="M12 3v18M5.5 6.5l13 11M18.5 6.5l-13 11M4 12h16" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  },
  liquid: {
    bg: '#0f172a',
    fg: '#7dd3fc',
    inner:
      '<path d="M12 3.2C8.8 7.5 6 10.6 6 14.3A6 6 0 0 0 18 14.3c0-3.7-2.8-6.8-6-11.1Zm0 14.6a3.4 3.4 0 0 1-3.4-3.4c0-1.3.8-2.7 2.2-4.6 1.4 1.9 2.2 3.3 2.2 4.6a3.4 3.4 0 0 1-1 3.4Z" fill="currentColor"/>',
  },
  microsoft: {
    bg: '#0f172a',
    fg: '#ffffff',
    inner:
      '<rect x="4" y="4" width="7" height="7" fill="#f25022"/><rect x="13" y="4" width="7" height="7" fill="#7fba00"/><rect x="4" y="13" width="7" height="7" fill="#00a4ef"/><rect x="13" y="13" width="7" height="7" fill="#ffb900"/>',
  },
  amazon: {
    bg: '#232f3e',
    fg: '#ff9900',
    inner:
      '<path d="M4.5 14.5c4.5 3.2 10.5 3.2 15 0M17.5 12.8l2.5 1.4-1.2 2.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 5 14.5 10.5 9.5 10.5 12 5Z" fill="#ffffff"/>',
  },
  nvidia: {
    bg: '#76b900',
    fg: '#090d16',
    inner:
      '<path d="M4 12c3.2-4.2 6.8-6 11-6 2.2 0 4 .7 5 1.7-1.6 1.5-3.4 2.3-5.5 2.3-2.5 0-4.7 1.1-6.5 3 1.8 1.9 4 3 6.5 3 2.1 0 3.9-.8 5.5-2.3-1 1-2.8 1.7-5 1.7-4.2 0-7.8-1.8-11-3.4Z" fill="currentColor"/>',
  },
  moonshot: {
    bg: '#090d16',
    fg: '#a5b4fc',
    inner:
      '<path d="M15.5 4.2A7.8 7.8 0 1 0 19.8 16a6.5 6.5 0 0 1-4.3-11.8Z" fill="currentColor"/>',
  },
  zhipu: {
    bg: '#1d4ed8',
    fg: '#ffffff',
    inner:
      '<path d="M5 6h14l-9.5 12H19" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  minimax: {
    bg: 'linear-gradient(135deg,#ec4899,#8b5cf6)',
    fg: '#ffffff',
    inner:
      '<path d="M4 17V7l4.5 5.5L12 7l3.5 5.5L20 7v10" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  bytedance: {
    bg: '#0284c7',
    fg: '#ffffff',
    inner:
      '<rect x="4" y="7" width="3" height="10" rx="1" fill="currentColor"/><rect x="9" y="10" width="3" height="7" rx="1" fill="currentColor"/><rect x="14" y="5" width="3" height="12" rx="1" fill="currentColor"/><rect x="19" y="8" width="3" height="9" rx="1" fill="currentColor"/>',
  },
  ai21: {
    bg: '#7c3aed',
    fg: '#ffffff',
    inner:
      '<path d="M5 18 10 6l5 12M7.2 14h5.6M18 6v12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  },
};

function renderMarkHtml(providerKey: string | null, label: string, iconPx: number): {
  background: string;
  color: string;
  html: string;
} {
  const spec = providerKey ? SVG_MARKS[providerKey] : null;
  if (spec) {
    return {
      background: spec.bg,
      color: spec.fg,
      html: `<svg width="${iconPx}" height="${iconPx}" viewBox="0 0 24 24" fill="none">${spec.inner}</svg>`,
    };
  }

  const clean = label.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (clean.slice(0, 2) || 'AI').toUpperCase();

  return {
    background: '#1e293b',
    color: '#ffffff',
    html: `<span class="pb-logo-initials">${initials}</span>`,
  };
}

function createBadgeSpan(
  providerKey: string | null,
  label: string,
  variant: 'sm' | 'md'
): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = `pb-auto-logo pb-logo-badge pb-logo-${variant}`;
  span.setAttribute('data-pb-auto-logo', '1');
  span.setAttribute('data-pb-upgraded-logo', '1');
  span.setAttribute('aria-hidden', 'true');
  span.title = label;

  const mark = renderMarkHtml(providerKey, label, variant === 'md' ? 14 : 13);
  span.style.background = mark.background;
  span.style.color = mark.color;
  span.innerHTML = mark.html;
  return span;
}

function isSimpleMonogramCandidate(el: HTMLElement): boolean {
  if (el.getAttribute('data-pb-upgraded-logo') === '1') return false;
  if (el.children.length > 0 || el.querySelector('svg, img')) return false;
  const txt = (el.textContent || '').trim();
  if (!txt || txt.length > 3) return false;
  // Avoid reading offsetWidth/offsetHeight or getBoundingClientRect() to prevent forced reflow
  const cls = el.className || '';
  return (
    cls.includes('w-5') ||
    cls.includes('w-6') ||
    cls.includes('w-7') ||
    cls.includes('w-8') ||
    cls.includes('w-9') ||
    cls.includes('rounded-md') ||
    cls.includes('rounded-lg') ||
    cls.includes('rounded-xl') ||
    cls.includes('font-mono')
  );
}

export function GlobalModelLogoHydrator() {
  const pathname = usePathname();

  useEffect(() => {
    let rafId: number | null = null;
    let observer: MutationObserver | null = null;
    let isHydrating = false;

    const hydrate = () => {
      if (isHydrating || !document.body) return;
      isHydrating = true;
      observer?.disconnect();

      try {
        const candidates = document.querySelectorAll<HTMLElement>('span, div');
        candidates.forEach((el) => {
          if (!isSimpleMonogramCandidate(el)) return;
          const container =
            el.closest('tr, [data-model-slug], [data-model-name], article, li') || el.parentElement;
          if (!container) return;

          const localModelText =
            container.querySelector('a[href^="/models/"]')?.textContent ||
            container.querySelector('strong, h2, h3')?.textContent ||
            '';

          const slug =
            container.querySelector('a[href^="/models/"]')?.getAttribute('href') ||
            container.getAttribute('data-model-slug') ||
            pathname ||
            '';

          const key = resolveProviderKey(null, localModelText, slug);
          const mark = renderMarkHtml(key, localModelText.trim() || 'Model', 14);

          el.setAttribute('data-pb-upgraded-logo', '1');
          el.setAttribute('aria-hidden', 'true');
          el.title = localModelText.trim() || 'Model';
          el.classList.add('pb-logo-badge');
          el.style.background = mark.background;
          el.style.color = mark.color;
          el.innerHTML = mark.html;
        });

        const modelLinks = document.querySelectorAll<HTMLAnchorElement>('a[href^="/models/"]');
        modelLinks.forEach((link) => {
          const href = link.getAttribute('href') || '';
          const slug = href.replace(/^\/models\//, '').split(/[?#]/)[0];
          if (!slug || slug.includes('/')) return;

          const text = (link.textContent || '').trim();
          if (!text || text.length > 64) return;
          if (/^(view|back|open|compare|see all|switch to|all models)/i.test(text)) return;

          if (
            link.querySelector('[data-pb-auto-logo], [data-pb-upgraded-logo], [data-model-logo], svg, img') ||
            link.closest('[data-no-auto-logo]')
          ) {
            return;
          }

          const cell = link.closest('td, th') || link.parentElement;
          if (cell && cell.querySelector('[data-pb-upgraded-logo="1"]')) {
            return;
          }

          const key = resolveProviderKey(null, text, slug);
          link.insertBefore(createBadgeSpan(key, text, 'sm'), link.firstChild);
        });

        const taggedNodes = document.querySelectorAll<HTMLElement>(
          '[data-model-slug], [data-model-name]'
        );
        taggedNodes.forEach((el) => {
          if (el.querySelector('[data-pb-auto-logo], [data-pb-upgraded-logo], [data-model-logo], svg, img')) {
            return;
          }
          const slug = el.getAttribute('data-model-slug');
          const name = el.getAttribute('data-model-name') || (el.textContent || '').trim();
          const provider = el.getAttribute('data-model-provider');
          if (!name && !slug) return;
          const key = resolveProviderKey(provider, name, slug);
          el.insertBefore(createBadgeSpan(key, name || slug || 'Model', 'md'), el.firstChild);
        });
      } finally {
        isHydrating = false;
        if (observer && document.body) {
          observer.observe(document.body, { childList: true, subtree: true });
        }
      }
    };

    const scheduleHydrate = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        hydrate();
      });
    };

    scheduleHydrate();

    observer = new MutationObserver(() => {
      scheduleHydrate();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [pathname]);

  return null;
}
