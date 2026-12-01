'use client';

// Disabled DOM-mutating logo hydrator: ModelLogo and ProviderLogo render
// deterministic SVG provider marks directly in React without MutationObserver loops.
export function GlobalModelLogoHydrator() {
  return null;
}
