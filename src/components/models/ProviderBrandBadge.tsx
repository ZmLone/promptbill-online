'use client';

import React from 'react';
import { ProviderLogo } from '../ProviderLogo';

interface ProviderBrandBadgeProps {
  provider: string;
  providerSlug?: string;
  modelId?: string;
  modelSlug?: string;
  modelName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ProviderBrandBadge({
  provider,
  providerSlug,
  modelId,
  modelSlug,
  modelName,
  size = 'md',
}: ProviderBrandBadgeProps) {
  return (
    <ProviderLogo
      provider={provider}
      providerSlug={providerSlug}
      modelId={modelId}
      modelName={modelName}
      modelSlug={modelSlug}
      size={size}
      showBadge
    />
  );
}

export default ProviderBrandBadge;
