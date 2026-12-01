import React from 'react';
import { ModelLogo } from './ModelLogo';

export interface ProviderLogoProps {
  provider: string;
  modelName?: string;
  modelSlug?: string;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function ProviderLogo({
  provider,
  modelName = '',
  modelSlug = '',
  logoUrl = null,
  size = 'sm',
  className = '',
}: ProviderLogoProps) {
  return (
    <ModelLogo
      provider={provider}
      name={modelName}
      slug={modelSlug}
      logoUrl={logoUrl}
      size={size}
      className={className}
    />
  );
}
