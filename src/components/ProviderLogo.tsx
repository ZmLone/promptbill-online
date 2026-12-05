import React from 'react';
import { ModelLogo } from './ModelLogo';
import type { ModelIconKey } from '../lib/modelTypes';
import { ALL_MODELS } from '../lib/catalog';

export interface ProviderLogoProps {
  provider: string;
  providerSlug?: string;
  modelId?: string;
  id?: string;
  modelName?: string;
  modelSlug?: string;
  logoUrl?: string | null;
  iconKey?: ModelIconKey | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadge?: boolean;
  className?: string;
}

export function ProviderLogo({
  provider,
  providerSlug,
  modelId,
  id,
  modelName = '',
  modelSlug = '',
  logoUrl = null,
  iconKey,
  size = 'sm',
  showBadge = false,
  className = '',
}: ProviderLogoProps) {
  const catalogModel =
    ALL_MODELS.find(
      (model) =>
        (modelId && (model.id === modelId || model.slug === modelId)) ||
        (id && (model.id === id || model.slug === id)) ||
        (modelSlug && (model.slug === modelSlug || model.id === modelSlug))
    ) ?? null;

  return (
    <ModelLogo
      provider={provider || catalogModel?.provider || ''}
      providerSlug={providerSlug || catalogModel?.providerSlug}
      modelId={modelId}
      id={id}
      name={modelName}
      slug={modelSlug}
      logoUrl={logoUrl ?? catalogModel?.logoUrl}
      iconKey={iconKey ?? catalogModel?.iconKey}
      size={size}
      showBadge={showBadge}
      className={className}
    />
  );
}
