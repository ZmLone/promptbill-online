import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_BLOCKED_PREFIXES,
  ADSENSE_CLIENT_ID,
  ADSENSE_VERIFICATION_META_NAME,
  canInitializeAdvertising,
  evaluateAdEligibility,
  isAdSenseAllowedPath,
  LIVE_ADS_ENABLED,
  normalizeAdPathname,
} from '../ads.ts';

describe('ads route eligibility and consent gating', () => {
  it('keeps live advertising disabled by default and preserves verification constants', () => {
    assert.equal(LIVE_ADS_ENABLED, false);
    assert.equal(ADSENSE_CLIENT_ID, 'ca-pub-5043922092324792');
    assert.equal(ADSENSE_VERIFICATION_META_NAME, 'google-adsense-account');
  });

  it('normalizes trailing slashes, query strings, hashes, and casing', () => {
    assert.equal(normalizeAdPathname('/Models/GPT-4o/?utm_source=x#top'), '/models/gpt-4o');
    assert.equal(normalizeAdPathname('/'), '/');
    assert.equal(normalizeAdPathname('pricing/'), '/pricing');
    assert.equal(normalizeAdPathname(''), '');
    assert.equal(normalizeAdPathname(null), '');
  });

  it('blocks every unsuitable route prefix and nested subpath', () => {
    const blockedSamples = [
      '/admin',
      '/admin/queue',
      '/api/votes',
      '/api/contact',
      '/404',
      '/500',
      '/not-found',
      '/deals',
      '/deals/',
      '/calculator?x=1',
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
      '/news/sample',
    ];
    for (const prefix of AD_BLOCKED_PREFIXES) {
      assert.equal(isAdSenseAllowedPath(prefix), false, `Expected prefix ${prefix} blocked`);
    }
    for (const path of blockedSamples) {
      const res = evaluateAdEligibility(path);
      assert.equal(res.allowed, false, `Expected ${path} blocked`);
      assert.ok(res.reasons.includes('blocked_route_prefix'), `Missing reason on ${path}`);
    }
  });

  it('allows eligible publisher content routes only when UI state is healthy', () => {
    const allowedPaths = [
      '/',
      '/models',
      '/models/gpt-4o',
      '/pricing',
      '/pricing/cheapest-models',
      '/leaderboard',
      '/compare',
      '/compare/gpt-4o-vs-claude-sonnet-4',
      '/compare/providers/openai-vs-anthropic',
      '/alternatives',
      '/alternatives/gpt-4o',
      '/cost/gpt-4o',
      '/providers/openai',
      '/tiers/budget',
      '/best/coding-llms',
      '/methodology',
      '/updates',
      '/tools/token-counter',
    ];
    for (const path of allowedPaths) {
      assert.equal(isAdSenseAllowedPath(path), true, `Expected ${path} eligible`);
    }

    assert.deepEqual(
      evaluateAdEligibility('/models/gpt-4o', { isErrorState: true }).reasons,
      ['error_state'],
    );
    assert.deepEqual(
      evaluateAdEligibility('/models/gpt-4o', { isLoadingState: true }).reasons,
      ['loading_state'],
    );
    assert.deepEqual(
      evaluateAdEligibility('/models/gpt-4o', { isEmptyState: true }).reasons,
      ['empty_state'],
    );
    assert.deepEqual(
      evaluateAdEligibility('/models/gpt-4o', { hasPublisherContent: false }).reasons,
      ['insufficient_publisher_content'],
    );
    assert.deepEqual(evaluateAdEligibility(undefined).reasons, ['missing_pathname']);
  });

  it('never allows ad initialization from analytics consent alone or while LIVE_ADS_ENABLED is false', () => {
    const defaultDecision = canInitializeAdvertising({
      pathname: '/pricing',
      tcfCmpReady: true,
      adStorageGranted: true,
      analyticsConsentGranted: true,
    });
    assert.equal(defaultDecision.canInitialize, false);
    assert.ok(defaultDecision.reasons.includes('live_ads_disabled'));

    const analyticsOnly = canInitializeAdvertising({
      pathname: '/pricing',
      liveAdsEnabled: true,
      tcfCmpReady: false,
      adStorageGranted: false,
      analyticsConsentGranted: true,
    });
    assert.equal(analyticsOnly.canInitialize, false);
    assert.ok(analyticsOnly.reasons.includes('cmp_not_ready'));
    assert.ok(analyticsOnly.reasons.includes('ad_consent_denied'));

    const noCmp = canInitializeAdvertising({
      pathname: '/pricing',
      liveAdsEnabled: true,
      tcfCmpReady: false,
      adStorageGranted: true,
    });
    assert.equal(noCmp.canInitialize, false);
    assert.ok(noCmp.reasons.includes('cmp_not_ready'));

    const blockedRoute = canInitializeAdvertising({
      pathname: '/privacy-policy',
      liveAdsEnabled: true,
      tcfCmpReady: true,
      adStorageGranted: true,
    });
    assert.equal(blockedRoute.canInitialize, false);
    assert.ok(blockedRoute.reasons.includes('blocked_route_prefix'));

    const fullyApprovedFuture = canInitializeAdvertising({
      pathname: '/pricing',
      liveAdsEnabled: true,
      tcfCmpReady: true,
      adStorageGranted: true,
    });
    assert.equal(fullyApprovedFuture.canInitialize, true);
    assert.deepEqual(fullyApprovedFuture.reasons, []);
  });
});
