import React from 'react';
import { ModelLogo } from './ModelLogo';
import type { ModelIconKey } from '../lib/modelTypes';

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
  return (
    <ModelLogo
      provider={provider}
      providerSlug={providerSlug}
      modelId={modelId}
      id={id}
      name={modelName}
      slug={modelSlug}
      logoUrl={logoUrl}
      iconKey={iconKey}
      size={size}
      showBadge={showBadge}
      className={className}
    />
  );
}
