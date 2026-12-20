'use client';

import type { ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';

type Props = Omit<ComponentProps<typeof DynamicCompareClient>, 'initialSlugs' | 'initialA' | 'initialB'>;

export default function QuerySelection(props: Props) {
  const params = useSearchParams();
  const models = params.getAll('models').join(',').split(',').map((slug) => slug.trim());
  const volume = Number(params.get('volume'));
  const mode = params.get('mode');
  const a = params.get('a')?.trim() || '';
  const b = params.get('b')?.trim() || '';
  const slugs = Array.from(new Set([a, b, ...models].filter(slug => slug && props.models.some(m => m.slug === slug))));
  return <DynamicCompareClient {...props} initialVolume={[10, 100].includes(volume) ? volume : 1} key={JSON.stringify(slugs)}
    initialMode={mode === 'first-party' || mode === 'official' ? 'first-party' : "cheapest"} initialSlugs={slugs} initialA={slugs[0]} initialB={slugs[1]} />;
}
