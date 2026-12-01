'use client';

// Disabled DOM-mutating logo hydrator: ModelLogo and ProviderLogo now render
// deterministic provider marks directly in React without MutationObserver loops
// or duplicate badge injection.
export function GlobalModelLogoHydrator() {
  return null;
}
