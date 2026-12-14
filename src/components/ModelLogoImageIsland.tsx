'use client';

import React, { useEffect, useState } from 'react';

/**
 * Tiny client island for custom model-logo images (the only interactive
 * part of ModelLogo: falling back to the brand icon/monogram on error).
 * Keeping this separate lets ModelLogo itself be a server component, so
 * the 35 lobehub brand icons never enter the client bundle.
 */
export function ModelLogoImageIsland({
  logoUrl,
  className = '',
  fallback = null,
  width,
  height,
}: {
  logoUrl: string;
  className?: string;
  fallback?: React.ReactNode;
  width?: number;
  height?: number;
}) {
  // Track failure per-URL: deriving during render (React docs pattern for
  // resetting state on prop change) replaces the post-mount effect.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgFailed = failedUrl === logoUrl;

  if (imgFailed) return <>{fallback}</>;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoUrl}
      alt=""
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      onError={() => setFailedUrl(logoUrl)}
      className={className}
    />
  );
}
