export const CONSENT_STORAGE_KEY = 'promptbill-consent-v1';
export const CONSENT_CHANGE_EVENT = 'promptbill:consent-change';
export const OPEN_CONSENT_SETTINGS_EVENT = 'promptbill:open-consent-settings';
export const GA_MEASUREMENT_ID = 'G-6RGR9C2389';

export type ConsentSignal = 'granted' | 'denied';

export interface GoogleConsentV2State {
  ad_storage: ConsentSignal;
  ad_user_data: ConsentSignal;
  ad_personalization: ConsentSignal;
  analytics_storage: ConsentSignal;
  functionality_storage: ConsentSignal;
  security_storage: ConsentSignal;
  wait_for_update?: number;
}

export interface StoredConsentRecord {
  version: 1;
  analytics: boolean;
  updatedAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Conservative Consent Mode v2 default state set synchronously in <head>
 * before any Google tag can initialize. Advertising signals stay 'denied'
 * because live ads are disabled and no Google-certified IAB TCF CMP is active.
 */
export function getDefaultConsentV2State(): GoogleConsentV2State {
  return {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
    wait_for_update: 500,
  };
}

/**
 * Computes Consent Mode v2 update payload from an explicit user choice.
 * Ad signals remain strictly 'denied' until a Google-certified IAB TCF CMP
 * collects affirmative consent in an approved future release.
 */
export function buildConsentV2Update(
  analyticsGranted: boolean,
): Omit<GoogleConsentV2State, 'wait_for_update'> {
  return {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: analyticsGranted ? 'granted' : 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
  };
}

export function readStoredConsent(storage: Pick<StorageLike, 'getItem'> | null | undefined): StoredConsentRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredConsentRecord>;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.analytics === 'boolean' &&
      typeof parsed.updatedAt === 'string' &&
      parsed.updatedAt.length > 0
    ) {
      return {
        version: 1,
        analytics: parsed.analytics,
        updatedAt: parsed.updatedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeStoredConsent(
  storage: Pick<StorageLike, 'setItem'> | null | undefined,
  analytics: boolean,
  nowIso: string = new Date().toISOString(),
): StoredConsentRecord {
  const record: StoredConsentRecord = {
    version: 1,
    analytics: Boolean(analytics),
    updatedAt: nowIso,
  };
  if (storage) {
    try {
      storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Storage may be blocked in private browsing; in-memory/event state still updates.
    }
  }
  return record;
}

export function clearStoredConsent(storage: Pick<StorageLike, 'removeItem'> | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

/**
 * Returns window.localStorage when accessible, or null when blocked by
 * browser privacy settings, sandboxing, or SecurityError.
 */
export function getSafeLocalStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Determines whether GA4 should load and send telemetry.
 * Conservative rule: never load analytics on first visit before explicit opt-in.
 */
export function shouldLoadAnalytics(opts: {
  stored: StoredConsentRecord | null;
  analyticsDisabledEnv?: boolean;
}): boolean {
  if (opts.analyticsDisabledEnv) return false;
  if (!opts.stored) return false;
  return opts.stored.analytics === true;
}

/**
 * Synchronous inline <head> bootstrap establishing Consent Mode v2 defaults
 * before any Google tag script executes.
 */
export function buildPreTagConsentDefaultScript(): string {
  const defaultsJson = JSON.stringify(getDefaultConsentV2State());
  return `(function(){window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};window.gtag('consent','default',${defaultsJson});})();`;
}
