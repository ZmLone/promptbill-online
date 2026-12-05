import React from 'react';
import { ModelLogo } from './ModelLogo';

export interface ProviderLogoProps {
  provider: string;
  providerSlug?: string;
  modelId?: string;
  modelName?: string;
  modelSlug?: string;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadge?: boolean;
  className?: string;
}

export function ProviderLogo({
  provider,
  providerSlug,
  modelId,
  modelName = '',
  modelSlug = '',
  logoUrl = null,
  size = 'sm',
  showBadge = false,
  className = '',
}: ProviderLogoProps) {
  return (
    <ModelLogo
      provider={provider}
      providerSlug={providerSlug}
      modelId={modelId}
      name={modelName}
      slug={modelSlug}
      logoUrl={logoUrl}
      size={size}
      showBadge={showBadge}
      className={className}
    />
  );
}
