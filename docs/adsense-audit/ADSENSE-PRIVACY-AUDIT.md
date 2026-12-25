# PromptBill Online — Privacy, Cookies, Consent & Contact API Audit (Batch 3)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (Batch 3 commits: `64e5cc0`, `729670c`, `78ebe69`)
- **Date:** `2026-12-25`
- **Scope:** Phases H (`ADS-P0-01` / `POL-13`, `ADS-P0-02` / `POL-14`, `POL-15`, `POL-16`), voter cookie hardening, and Contact API privacy/reliability (`ADS-P0-04` / `QUAL-02`).
- **Live Site Note:** All changes verified locally on `audit/adsense-compliance`. Live `https://promptbill.online/` remains pre-Batch-3 until owner approval to merge and deploy.

---

## 1. Complete Code-Level Privacy Inventory

### A. Cookies

| Cookie Name | Attributes (Source Code) | Issued By | Purpose | Retention | Status |
| --- | --- | --- | --- | --- | --- |
| `promptbill_voter` | `HttpOnly; SameSite=Lax; Path=/; Max-Age=7776000; Secure` on HTTPS (`false` on `localhost`/`127.0.0.1`) | **`POST /api/votes` only** *(removed from passive `GET /api/votes`!)* | Deduplicates community upvotes and preserves vote toggle continuity via pseudonymous SHA-256 hash (`secret:ip:cookie:ua`). | **90 days** *(reduced from 365 days)* | `Active` |
| `pb_admin_session` | `HttpOnly; SameSite=Lax; Path=/; Secure` in prod | `POST /api/admin/login` | Admin-only session for `/admin` catalog management. Never set for public visitors. | Configured session `maxAge` | `Active` (admin-only) |
| `_ga`, `_ga_*`, `_gid` | First-party GA4 cookies | Google Analytics 4 (`G-6RGR9C2389`) | Aggregate analytics metrics — **only after affirmative user opt-in**. Expired immediately on withdrawal. | Per GA4 config unless withdrawn earlier | `Optional` (consent-gated) |

### B. `localStorage` & `sessionStorage` Keys

| Storage Key | Store | Feature / Purpose | Retention | Status |
| --- | --- | --- | --- | --- |
| `promptbill-consent-v1` | `localStorage` | Analytics consent record (`{ version: 1, analytics: boolean, updatedAt }`). | Until cleared or changed | `Active` |
| `promptbill-theme-v1` | `localStorage` | Explicit light/dark theme preference. | Until cleared | `Active` |
| `promptbill-shell-prefs-v1` | `localStorage` | App-shell sidebar collapse/expanded groups & width mode. | Until cleared | `Active` |
| `promptbill_site_updates_dismissed_v1` | `localStorage` | IDs of dismissed site update banners. | Until cleared | `Active` |
| `promptbill-workspace-v2` | `localStorage` | Local-first workspace container (watches/workloads). | Until cleared | `Active` |
| `promptbill-watchlist-v1` | `localStorage` | Model watchlist items. | Until cleared | `Active` |
| `promptbill-workloads-v1` | `localStorage` | Saved calculator workloads. | Until cleared | `Active` |
| `promptbill-alerts-v1` | `localStorage` | Local alert thresholds & rules. | Until cleared | `Active` |
| `promptbill-updates-visit-v1` | `localStorage` | Last-visited timestamp for `/updates` badge. | Until cleared | `Active` |
| `promptbill-saved-comparisons-v1` | `localStorage` | User-saved model comparison snapshots. | Until cleared | `Active` |
| `promptbill-recent-comparisons-v1` | `localStorage` | Recently viewed comparison pairs. | Until cleared | `Active` |
| `promptbill_compare_slugs` | `localStorage` & `sessionStorage` | Temporary selected slugs transferred from `/leaderboard` to `/compare`. | Until cleared / tab ends | `Active` |
| `promptbill-playground-sessions-v1` | `localStorage` | Client-local playground session history summary. | Until cleared | `Active` |
| `promptbill-community-votes-v1` | `localStorage` | Client cache of local vote states. | Until cleared | `Active` |
| `promptbill:openrouter-byok-key` | `sessionStorage` | Visitor-supplied OpenRouter BYOK key forwarded per request only; never stored server-side. | Current tab session | `Active` (opt-in) |
| `promptbill_admin_staged_draft_v1` | `localStorage` | Admin-only staged catalog edits on `/admin`. | Until cleared/published | `Active` (admin-only) |

### C. Third-Party Processors, APIs & Integrations

| Service / Endpoint | Classification | Actual Code Behavior | Retention / Notes |
| --- | --- | --- | --- |
| **Cloudflare Workers & Edge** | `Active` | Hosts static assets (`out/`) and Worker API routes (`/api/*`); sees IP, headers, TLS metadata. | Per Cloudflare edge policy |
| **Cloudflare Turnstile** | `Active` | Bot check for free-quota runs on `/playground` (`challenges.cloudflare.com/turnstile/v0/api.js` & `siteverify`). | Per Cloudflare Turnstile terms |
| **Upstash Redis** (`KV_REST_API_*`) | `Active` | Vote counts (`promptbill:votes:counts`), hashed voter sets (`promptbill:votes:voters:{slug}`), 1-hour hashed-IP playground rate limits (`promptbill:playground:rate:{hash}`), OpenRouter price-history cache. | Rate limits: 1 hour TTL; vote sets: retained while dedup active |
| **Google Gemini API & OpenRouter** | `Active` | Live `/playground` inference on user prompt submission; OpenRouter public `/api/v1/models` sync. | Subject to provider API terms |
| **Resend** (`api.resend.com/emails`) | `Active` | Sends `/contact`, `/advertise`, `/enquiry` emails when `RESEND_API_KEY` is set. | Inbox retention; no PII in server logs |
| **Google Analytics 4 (`G-6RGR9C2389`)** | `Optional` | **Consent-gated** via Consent Mode v2 default-denied + `promptbill-consent-v1`. Does not load on first visit or when rejected/withdrawn. | Per GA4 config unless withdrawn |
| **Contact Webhook (`CONTACT_WEBHOOK_URL`)** | `Optional` | Fires only if env var is set. Failures handled independently without hiding primary channel success. | Per configured endpoint |
| **Opt-in Email Alerts (`worker/alertEmail.ts`)** | `Disabled` | Code exists (24h unconfirmed expiry, 24h/30d keyed dedup); **no D1 bindings, enable flags, or Cron Triggers active** in `wrangler.jsonc`. | Not active in production |
| **Managed Alert Webhooks (`worker/alertWebhook.ts`)** | `Disabled` | Code exists; **disabled** in `wrangler.jsonc`. | Not active in production |
| **Google AdSense Programmatic Ads** | `Planned` | Verification `<meta name="google-adsense-account">` & `ads.txt` present; **NO ad script (`adsbygoogle.js`) or ad slot rendered**. | Not active; requires certified CMP before EEA/UK/CH ads |
| **IndexNow** (`_api/indexnow/route.ts`) | `Active` (admin) | Submits public URLs to `api.indexnow.org` when explicitly triggered; no user PII. | N/A |

---

## 2. Voter Cookie Hardening Verification

- **Files changed:** `src/lib/voterCookie.ts`, `src/lib/votesServer.ts`, `src/app/_api/votes/route.ts`, `src/lib/__tests__/voterCookie.test.ts`.
- **Fixes applied:**
  1. `Secure` set to `true` on HTTPS requests (`https://` URL or `x-forwarded-proto: https`), while remaining `false` on local HTTP (`localhost`, `127.0.0.1`, `::1`, `*.local`).
  2. `HttpOnly: true`, `SameSite: 'lax'`, `Path: '/'` enforced.
  3. Retention reduced from **365 days → 90 days** (`7,776,000` seconds).
  4. Passive `GET /api/votes` no longer mints or drops cookies — `promptbill_voter` is issued **only** when a user actively clicks to vote (`POST /api/votes`).
  5. `fingerprintVoter(req, overrideVisitorId)` keeps the first vote consistent with the newly issued UUID.
- **Note on pseudonymous hashing:** `src/lib/votesServer.ts` hashes `secret:ip:visitor:ua`. The Privacy Policy explicitly discloses that hashed network/browser identifiers are **pseudonymous**, not guaranteed anonymous. Fallback secret `'promptbill-community'` remains noted for owner env verification (`PROMPTBILL_VOTE_SECRET`).

---

## 3. Consent Mode v2 & CMP Architecture (`ADS-P0-02` / `POL-14`)

- **Official references verified (`2026-12-25`):**
  - Consent Mode v2 (`developers.google.com/tag-platform/security/guides/consent`): requires `ad_storage`, `ad_user_data`, `ad_personalization`, and `analytics_storage` default states prior to Google tag execution.
  - EU User Consent Policy & Google-certified IAB TCF CMP (`support.google.com/adsense/answer/13554116`, `answer/13554020`, `answer/16918505`): mandatory for serving personalized ads in **EEA, UK (since Jan 16, 2024)** and **Switzerland (since Jul 31, 2024)**.
- **Implemented architecture:**
  - `src/lib/consent.ts` — pure state, storage validation, `shouldLoadAnalytics`, and synchronous `<head>` inline bootstrap (`buildPreTagConsentDefaultScript()`).
  - `src/app/layout.tsx` — runs Consent Mode v2 defaults synchronously as the **first** `<head>` script (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage` all `'denied'`, `wait_for_update: 500`).
  - `src/components/DeferredGtag.tsx` — strictly gated on `shouldLoadAnalytics` + `NEXT_PUBLIC_DISABLE_ANALYTICS`; prevents duplicate init via `window.__pbGtagConfigured`; sets `window['ga-disable-G-6RGR9C2389'] = true` and expires `_ga`/`_gid`/`_ga_*` cookies on withdrawal.
  - `src/components/ConsentManager.tsx` & `ConsentPreferencesButton.tsx` — `useSyncExternalStore` (zero hydration mismatch), equal-prominence **Reject Non-Essential** and **Accept Analytics** banner on first visit (hidden on `/admin` and `/404`), accessible modal dialog from footers and `/privacy-policy`, explicit disclaimer that **this panel is NOT a Google-certified CMP**, and non-fatal hook ready for `window.googlefc?.showRevocationMessage`.
  - Advertising signals (`ad_storage`, `ad_user_data`, `ad_personalization`) **always remain `'denied'`** in code until a Google-certified IAB TCF CMP is enabled by the owner.
- **Note on Global Privacy Control (GPC):** Because optional analytics are already opt-in (default-denied for every visitor), GPC browsers automatically receive zero analytics tracking unless the user explicitly clicks **Accept Analytics**.

---

## 4. Contact API Privacy & Reliability (`ADS-P0-04` / `QUAL-02`)

- **Files changed:** `src/lib/contactDelivery.ts`, `src/app/_api/contact/route.ts`, `src/components/ContactForm.tsx`, `src/components/EnquiryForm.tsx`, `src/lib/__tests__/contactDelivery.test.ts`.
- **Fixed defects:**
  1. Eliminated `console.info('[PromptBill Contact Submission]', JSON.stringify(record))` and raw Resend error body logging.
  2. Logs now emit ONLY non-sensitive operational metadata (`event`, `id`, `formType`, `topic`, `deliveryStatus`, `deliveredTo`, `failedChannels`, `messageLength`, or `ipHash`).
  3. Eliminated false `ok: true` when no delivery channel is configured (`503 unconfigured`) or when all channels fail (`502 failed`).
  4. Handles partial delivery honestly (`200`, `partialDelivery: true`, `deliveredTo`, `failedChannels`).
  5. Added CR/LF header-injection sanitization, per-hashed-IP rate limit (`5` / `10` min → `429`), safe referer origin+path truncation, and timeout (`8s`).
  6. Standardized email address from inconsistent `support@promptbill.online` → `contact@promptbill.online`.
  7. Added concise privacy notice linking `/privacy-policy` beside both `ContactForm` and `EnquiryForm`.
- **Note:** Disabled alert email (`worker/alertEmail.ts`) and managed alert webhook (`worker/alertWebhook.ts`) remain completely untouched and disabled.

---

## 5. Runtime Verification Summary

- Unit tests: `voterCookie.test.ts` (**3/3**), `contactDelivery.test.ts` (**5/5** — incl. strict PII & API key redaction across success, 503, 502, partial, CRLF, honeypot, and 429 paths), `consent.test.ts` (**2/2**).
- Playwright privacy/consent/network scenarios (`verify-batch3.py` against local static server serving `out/`, external GA requests intercepted/blocked): **5/5 PASS**:
  - `firstVisitNoConsent`: banner visible, `dataLayer` Consent Mode v2 default all 4 `'denied'`, `0` GA requests, `0` cookies, `__tcfapi` absent with `0` errors.
  - `consentRejectedAndReload`: stored `analytics: false`, banner stays hidden after reload, `0` GA requests.
  - `consentAccepted`: stored `analytics: true`, `consent` `'update'` sets `analytics_storage: 'granted'` while `ad_storage`/`ad_user_data`/`ad_personalization` stay `'denied'`, `gtag/js` requested `1` time.
  - `returningVisitorAccepted`: banner hidden, `gtag/js` requested `1` time, `mockGtagLoads: 1` (no duplicate init).
  - `consentWithdrawn`: dialog opens via `/privacy-policy` button, `ga-disable-G-6RGR9C2389 === true`, `consent` `'update'` sets `analytics_storage: 'denied'`, `0` GA requests after reload.
- Playwright 5-viewport responsive & a11y sweep (`320`, `390`, `768`, `1024`, `1440` × `11` routes): **55/55 PASS**, `issueCount: 0` (`0` overflows, `0` `pageerror`s, `1` `<h1>`, `0` `https://dev.to` in JSON-LD).
- **Unverified production-only items:** Real Resend email deliverability to `contact@`/`privacy@`/`advertise@`, live Upstash Redis TTL inspection, Cloudflare Worker `PROMPTBILL_VOTE_SECRET` presence, and owner AdSense Privacy & Messaging CMP setup.
