import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsentV2Update,
  buildPreTagConsentDefaultScript,
  clearStoredConsent,
  CONSENT_STORAGE_KEY,
  getDefaultConsentV2State,
  readStoredConsent,
  shouldLoadAnalytics,
  writeStoredConsent,
  type StorageLike,
} from '../consent.ts';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe('consent (Consent Mode v2)', () => {
  it('defaults all four Consent Mode v2 signals to denied', () => {
    const def = getDefaultConsentV2State();
    assert.equal(def.ad_storage, 'denied');
    assert.equal(def.ad_user_data, 'denied');
    assert.equal(def.ad_personalization, 'denied');
    assert.equal(def.analytics_storage, 'denied');
    assert.equal(def.functionality_storage, 'granted');
    assert.equal(def.security_storage, 'granted');

    const script = buildPreTagConsentDefaultScript();
    assert.ok(script.includes("'consent','default'"));
    assert.ok(script.includes('"ad_storage":"denied"'));
    assert.ok(script.includes('"ad_user_data":"denied"'));
    assert.ok(script.includes('"ad_personalization":"denied"'));
    assert.ok(script.includes('"analytics_storage":"denied"'));
  });

  it('blocks analytics on first visit, reject, withdraw, or env disable, and never grants ad signals', () => {
    const store = memoryStorage();
    assert.equal(readStoredConsent(store), null);
    assert.equal(shouldLoadAnalytics({ stored: null }), false);

    const accepted = writeStoredConsent(store, true, '2026-12-25T12:00:00Z');
    assert.deepEqual(readStoredConsent(store), accepted);
    assert.equal(shouldLoadAnalytics({ stored: accepted }), true);
    assert.equal(shouldLoadAnalytics({ stored: accepted, analyticsDisabledEnv: true }), false);
    assert.deepEqual(buildConsentV2Update(true), {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted',
      functionality_storage: 'granted',
      security_storage: 'granted',
    });

    const withdrawn = writeStoredConsent(store, false, '2026-12-25T12:05:00Z');
    assert.equal(shouldLoadAnalytics({ stored: withdrawn }), false);
    assert.equal(buildConsentV2Update(false).analytics_storage, 'denied');

    store.setItem(CONSENT_STORAGE_KEY, '{not-valid-json');
    assert.equal(readStoredConsent(store), null);
    assert.equal(shouldLoadAnalytics({ stored: readStoredConsent(store) }), false);

    clearStoredConsent(store);
    assert.equal(readStoredConsent(store), null);
  });

  it('handles throwing storage gracefully and supports accept -> withdraw -> re-accept transitions', () => {
    const throwingStorage: StorageLike = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
      removeItem: () => { throw new Error('SecurityError'); },
    };
    assert.equal(readStoredConsent(throwingStorage), null);
    const accepted = writeStoredConsent(throwingStorage, true, '2026-12-25T13:00:00Z');
    assert.equal(accepted.analytics, true);
    assert.equal(shouldLoadAnalytics({ stored: accepted }), true);
    const withdrawn = writeStoredConsent(throwingStorage, false, '2026-12-25T13:01:00Z');
    assert.equal(shouldLoadAnalytics({ stored: withdrawn }), false);
    assert.equal(buildConsentV2Update(false).analytics_storage, 'denied');
    const reAccepted = writeStoredConsent(throwingStorage, true, '2026-12-25T13:02:00Z');
    assert.equal(shouldLoadAnalytics({ stored: reAccepted }), true);
    assert.equal(buildConsentV2Update(true).analytics_storage, 'granted');
    assert.equal(buildConsentV2Update(true).ad_storage, 'denied');
    clearStoredConsent(throwingStorage);
  });
});
