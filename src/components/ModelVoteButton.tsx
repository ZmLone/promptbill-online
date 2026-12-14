'use client';

import React from 'react';
import { ArrowBigUp } from 'lucide-react';
import { useModelVote } from '../lib/votesClient';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800';

/**
 * Shared upvote control used on playground output cards, homepage model
 * cards, leaderboard rows and model detail pages. Counts come from the
 * persistent vote store via /api/votes; updates are optimistic and toggle.
 */
export function ModelVoteButton({
  slug,
  modelName,
  initialCount = 0,
  size = 'md',
  className = '',
}: {
  slug: string;
  modelName: string;
  initialCount?: number;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const { count, voted, toggle } = useModelVote(slug, initialCount);
  // Fixed minimum width: the count slot never grows/shrinks the button
  // when the live count hydrates (0 -> 123+) or toggles, so neighbours in
  // flex rows (model hero actions, arena headers) never shift sideways.
  const pad =
    size === 'sm'
      ? 'min-w-[76px] justify-center min-h-[40px] px-3 text-xs'
      : 'min-w-[92px] justify-center min-h-[44px] px-4 text-sm';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={voted}
      aria-label={
        voted
          ? `Remove your upvote for ${modelName} (${count} community upvotes)`
          : `Upvote ${modelName} (${count} community upvotes)`
      }
      title={voted ? 'Remove your upvote' : 'Upvote this model'}
      className={`inline-flex items-center gap-1.5 rounded-full font-bold tabular-nums transition-colors ${pad} ${FOCUS} ${
        voted
          ? 'bg-emerald-900 text-white'
          : 'border border-slate-300 bg-white text-slate-900 hover:border-emerald-800 hover:text-emerald-900'
      } ${className}`}
    >
      <ArrowBigUp className={size === 'sm' ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'} aria-hidden="true" />
      <span className="tabular-nums">{count.toLocaleString('en-US')}</span>
      <span className="sr-only">community upvotes</span>
    </button>
  );
}

export default ModelVoteButton;
