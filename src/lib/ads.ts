export const ADSENSE_CLIENT_ID = 'ca-pub-5043922092324792';
export const ADSENSE_VERIFICATION_META_NAME = 'google-adsense-account';

/**
 * Global kill-switch keeping programmatic advertising completely disabled
 * until an eligible, authorized adult publisher activates a Google-certified
 * IAB TCF CMP and explicitly flips this flag after deployment approval.
 */
export const LIVE_ADS_ENABLED = false;

export type AdBlockReason =
  | 'live_ads_disabled'
  | 'missing_pathname'
  | 'blocked_route_prefix'
  | 'error_state'
  | 'loading_state'
  | 'empty_state'
  | 'insufficient_publisher_content'
  | 'cmp_not_ready'
  | 'ad_consent_denied';

export interface AdEligibilityContext {
  isErrorState?: boolean;
  isLoadingState?: boolean;
  isEmptyState?: boolean;
  hasPublisherContent?: boolean;
}

export interface AdEligibilityResult {
  allowed: boolean;
  normalizedPath: string;
  reasons: AdBlockReason[];
}

export interface AdInitializationInput extends AdEligibilityContext {
  pathname?: string | null;
  liveAdsEnabled?: boolean;
  tcfCmpReady?: boolean;
  adStorageGranted?: boolean;
  /** Explicitly ignored for ad gating — ad consent must NEVER be inferred from analytics consent. */
  analyticsConsentGranted?: boolean;
}

export interface AdInitializationDecision {
  canInitialize: boolean;
  reasons: AdBlockReason[];
}

/**
 * Route prefixes strictly excluded from future programmatic advertising.
 * Verification metadata (<meta name="google-adsense-account">) and /ads.txt
 * remain distinct from ad serving and are preserved independently.
 */
export const AD_BLOCKED_PREFIXES = [
  '/admin',
  '/api',
  '/404',
  '/500',
  '/not-found',
  '/deals',
  '/calculator',
  '/enquiry',
  '/dashboard',
  '/watchlist',
  '/alerts',
  '/workloads',
  '/privacy-policy',
  '/terms',
  '/contact',
  '/about',
  '/advertise',
  '/playground',
  '/news',
] as const;

/**
 * Policy-safe placement rules for any future approved AdSense integration.
 * No ad slots or empty placeholders are rendered while LIVE_ADS_ENABLED is false.
 */
export const AD_PLACEMENT_POLICY = {
  requiredLabel: 'Advertisement',
  eligibleTemplates: [
    '/',
    '/models',
    '/models/[slug]',
    '/pricing',
    '/pricing/*',
    '/leaderboard',
    '/compare',
    '/compare/[slug]',
    '/compare/providers/[slug]',
    '/alternatives',
    '/alternatives/[slug]',
    '/cost/[slug]',
    '/providers/[provider]',
    '/tiers/[tier]',
    '/best/[category]',
    '/best-llms-for-coding',
    '/best-open-weight-llms',
    '/cheapest-llms-for-classification',
    '/fastest-llms-tokens-per-second',
    '/methodology',
    '/updates',
    '/tools (below-fold editorial guide area only)',
    '/tools/* (below-fold editorial guide area only — never inside inputs/results)',
  ],
  excludedLocations: [
    'Inside or immediately adjacent to calculator inputs, sliders, or calculate buttons',
    'Above or overlaying sticky navigation, mobile bottom nav, or consent dialogs',
    'Adjacent to download, copy, share, upvote, or pagination buttons (accidental-click risk)',
    'Styled to resemble cards, buttons, pricing badges, or interactive controls',
    'Empty states, loading skeletons, error boundaries, and 404/admin/redirect/legal/form screens',
    'Auto-ads anchor/vignette overlays obscuring interactive tooling on 320–390px mobile viewports',
  ],
  layoutStability: {
    reserveFixedMinHeight: true,
    requireExplicitLabelAboveSlot: true,
    minClearanceFromInteractiveControlsPx: 16,
  },
} as const;

export function normalizeAdPathname(pathname?: string | null): string {
  if (!pathname || typeof pathname !== 'string') return '';
  const stripped = pathname.split('?')[0].split('#')[0].trim().toLowerCase();
  if (!stripped) return '';
  const withLeading = stripped.startsWith('/') ? stripped : `/${stripped}`;
  if (withLeading === '/') return '/';
  return withLeading.replace(/\/+$/, '');
}

/**
 * Evaluates whether a route and UI state are eligible to host advertising
 * once (and only if) LIVE_ADS_ENABLED is turned on with valid consent.
 */
export function evaluateAdEligibility(
  pathname?: string | null,
  context: AdEligibilityContext = {},
): AdEligibilityResult {
  const normalizedPath = normalizeAdPathname(pathname);
  const reasons: AdBlockReason[] = [];

  if (!normalizedPath) {
    reasons.push('missing_pathname');
  } else {
    const blocked = AD_BLOCKED_PREFIXES.some(
      (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`),
    );
    if (blocked) {
      reasons.push('blocked_route_prefix');
    }
  }

  if (context.isErrorState) reasons.push('error_state');
  if (context.isLoadingState) reasons.push('loading_state');
  if (context.isEmptyState) reasons.push('empty_state');
  if (context.hasPublisherContent === false) reasons.push('insufficient_publisher_content');

  return {
    allowed: reasons.length === 0,
    normalizedPath,
    reasons,
  };
}

/**
 * Backward-compatible helper delegating to centralized evaluateAdEligibility().
 */
export function isAdSenseAllowedPath(
  pathname?: string | null,
  context?: AdEligibilityContext,
): boolean {
  return evaluateAdEligibility(pathname, context).allowed;
}

/**
 * Centralized gate that any future ad component MUST call before requesting
 * adsbygoogle.js or mounting ad slots. Advertising consent is NEVER inferred
 * from analyticsConsentGranted.
 */
export function canInitializeAdvertising(
  input: AdInitializationInput,
): AdInitializationDecision {
  const reasons: AdBlockReason[] = [];
  const enabled = input.liveAdsEnabled ?? LIVE_ADS_ENABLED;

  if (!enabled) {
    reasons.push('live_ads_disabled');
  }

  const routeResult = evaluateAdEligibility(input.pathname, {
    isErrorState: input.isErrorState,
    isLoadingState: input.isLoadingState,
    isEmptyState: input.isEmptyState,
    hasPublisherContent: input.hasPublisherContent,
  });
  reasons.push(...routeResult.reasons);

  if (input.tcfCmpReady !== true) {
    reasons.push('cmp_not_ready');
  }
  if (input.adStorageGranted !== true) {
    reasons.push('ad_consent_denied');
  }

  return {
    canInitialize: reasons.length === 0,
    reasons,
  };
}
