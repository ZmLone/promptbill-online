export interface PermanentRedirectRule {
  source: string;
  targetPath: string;
  targetHash?: string;
}

/**
 * Server-side 301 permanent redirects replacing legacy HTTP-200 stub pages
 * and consolidating /enquiry into /advertise#advertise-enquiry-form.
 * Each destination is a canonical final URL (zero redirect chains or loops).
 */
export const PERMANENT_REDIRECTS: readonly PermanentRedirectRule[] = [
  { source: '/deals', targetPath: '/advertise' },
  { source: '/calculator', targetPath: '/', targetHash: '#estimator' },
  { source: '/enquiry', targetPath: '/advertise', targetHash: '#advertise-enquiry-form' },
  { source: '/providers/alibaba-qwen', targetPath: '/providers/alibaba' },
  { source: '/models/command-r7b', targetPath: '/models/cohere-command-r7b' },
  { source: '/news', targetPath: '/updates' },
];

export function normalizeRedirectPath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

export function resolvePermanentRedirect(url: URL): string | null {
  const normalized = normalizeRedirectPath(url.pathname).toLowerCase();
  const rule = PERMANENT_REDIRECTS.find((entry) => entry.source === normalized);
  if (!rule) return null;

  // Defensive loop guard: never redirect a route back onto itself.
  if (normalizeRedirectPath(rule.targetPath).toLowerCase() === normalized) {
    return null;
  }

  return `${url.origin}${rule.targetPath}${url.search}${rule.targetHash ?? ''}`;
}

export function buildPermanentRedirectResponse(location: string): Response {
  return new Response(null, {
    status: 301,
    headers: {
      Location: location,
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
