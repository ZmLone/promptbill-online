'use client';

import type { ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';

type Props = Omit<ComponentProps<typeof DynamicCompareClient>, 'initialSlugs' | 'initialA' | 'initialB'>;

export default function QuerySelection(props: Props) {
  const params = useSearchParams();
  const models = params.getAll('models').join(',').split(',').map((slug) => slug.trim());
  const mode = params.get('mode');
  const a = params.get('a')?.trim() || '';
  const b = params.get('b')?.trim() || '';
  const slugs = Array.from(new Set([...models, a, b].filter(Boolean)));
  return <DynamicCompareClient {...props} key={JSON.stringify([slugs, a, b])}
    initialMode={mode === 'first-party' || mode === 'official' ? mode : "cheapest"} initialSlugs={slugs} initialA={a} initialB={b} />;
}
