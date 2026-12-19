'use client';

import type { ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { LazyLLMPlayground as LLMPlayground } from '@/components/LazyLLMPlayground';

type Props = Omit<ComponentProps<typeof LLMPlayground>, 'initialSlugs'>;

export default function QuerySelection(props: Props) {
  const params = useSearchParams();
  const models = params.getAll('models').join(',').split(',').map((slug) => slug.trim());
  const slugs = models.filter(Boolean).slice(0, 4);
  return <LLMPlayground {...props} key={JSON.stringify(slugs)} initialSlugs={slugs} />;
}
