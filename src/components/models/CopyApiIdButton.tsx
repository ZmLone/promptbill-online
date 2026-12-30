'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyApiIdButton({ apiId, label = 'API ID' }: { apiId: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(apiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy ${label} ${apiId}`}
      title={`Copy ${label}: ${apiId}`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-[var(--pb-radius-sm)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-2.5 py-1 text-xs text-[var(--pb-ink-secondary)] transition-colors hover:border-[var(--pb-border-strong)] hover:text-[var(--pb-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pb-accent)]"
    >
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
        {label}
      </span>
      <code className="pb-mono truncate font-medium text-[var(--pb-ink)]">{apiId}</code>
      {copied ? (
        <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--pb-verified)]" />
      ) : (
        <Copy aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--pb-ink-muted)]" />
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? 'Copied to clipboard' : ''}
      </span>
    </button>
  );
}
