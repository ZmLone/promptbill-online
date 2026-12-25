# PromptBill Online — Technical Compliance Report (Batch 4)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (commits `48ed0c3`, `5cad5ee`)
- **Date:** `2026-12-25`
- **Scope:** Permanent 301 redirects, `/enquiry` consolidation, workspace indexing, `1200×630` OG card, CSP & HTTP security headers, homepage vote/Turnstile status states, Batch 3 follow-up review, and `EnquiryForm` accessibility.

---

## 1. Permanent Server-Side Redirects & `/enquiry` Consolidation (`48ed0c3`)

| Legacy Path | Before (Batch 1–3) | After (Batch 4 Worker) | Verification |
| --- | --- | --- | --- |
| **`/deals`** & `/deals/` | HTTP 200 Next.js client stub (`permanentRedirect('/advertise')`) | **HTTP `301`**, `Location: {origin}/advertise{search}` | `workerCompliance.test.ts` + local `wrangler dev` (`HTTP/1.1 301`) |
| **`/calculator`** & `/calculator/` | HTTP 200 Next.js client stub (`permanentRedirect('/#estimator')`) | **HTTP `301`**, `Location: {origin}/{search}#estimator` | `workerCompliance.test.ts` + local `wrangler dev` (`?x=1` preserved) |
| **`/enquiry`** & `/enquiry/` | Duplicate standalone form overlapping `/advertise` (`EnquiryForm` embedded on both) | **HTTP `301`**, `Location: {origin}/advertise{search}#advertise-enquiry-form` | `workerCompliance.test.ts` + local `wrangler dev` (`?ref=smoke` preserved) |

- **Implementation:** [`worker/redirects.ts`](../../worker/redirects.ts) invoked first inside [`worker/index.ts`](../../worker/index.ts); [`wrangler.jsonc`](../../wrangler.jsonc) `assets.run_worker_first` scoped to `["/api/*", "/deals", "/deals/", "/calculator", "/calculator/", "/enquiry", "/enquiry/"]` so normal static pages remain zero-invocation assets.
- **Stub cleanup:** Deleted `src/app/deals/page.tsx`, `src/app/calculator/page.tsx`, and `src/app/enquiry/page.tsx` (source page count `53 → 50`; exported static pages `1,374 → 1,371`).
- **Loop/chain guard:** Verified zero redirect chains — every destination returns `null` from `resolvePermanentRedirect()`.
- **Reference updates:** Updated `src/app/sitemap.ts`, `src/app/llms.txt/route.ts`, `src/app/llms-full.txt/route.ts`, `src/design-system/shell/appNavigation.ts`, `src/design-system/__tests__/designSystem.test.ts` (`53 → 50`), and `src/app/privacy-policy/page.tsx`.

---

## 2. Workspace Indexing Alignment (`48ed0c3`)

| Route | Content Role | Meta Robots | In `sitemap.xml`? | Ad Eligibility (`src/lib/ads.ts`) |
| --- | --- | --- | --- | --- |
| `/dashboard` | Personalized local-first workspace | **`noindex, follow`** | No | Blocked |
| `/watchlist` | Personalized local-first watchlist | **`noindex, follow`** | No | Blocked |
| `/alerts` | Personalized local-first alerts | **`noindex, follow`** | No | Blocked |
| `/workloads` | Personalized saved workloads | **`noindex, follow`** | No | Blocked |
| `/updates` | Public catalog changelog (launches/price moves) | **`index, follow`** *(+ `WebPage` JSON-LD)* | **Yes** | Eligible (below-fold changelog) |

---

## 3. Open Graph `1200×630` Image Fix (`48ed0c3`)

- **Initial defect:** `src/lib/seo.ts`, `src/app/layout.tsx`, and dynamic templates declared `1200×630` OG/Twitter metadata pointing to `/api/og/race`, while `worker/index.ts` served `public/icon-512.png` (`512×512`).
- **Fix:** Generated branded `1200×630` PNG at [`public/og-card.png`](../../public/og-card.png) (`52,938` bytes, visually inspected — crisp PromptBill mark, headline, subtitle, 4 pills, zero clipping). Updated `worker/index.ts` `/api/og/race` to serve `/og-card.png` with `Content-Type: image/png` and `Cache-Control: public, max-age=86400`.
- **Verification:** `workerCompliance.test.ts` verifies PNG signature + exact IHDR `(1200, 630)`; local `wrangler dev` returned `HTTP/1.1 200`, `Content-Type: image/png`, `(1200, 630)`, `52,938` bytes.
- *Note:* `adsense-inventory.mjs` flags `legacy_og_image_fallback: 1358` solely by matching the `/api/og/race` URL string; the endpoint itself now serves genuine `1200×630` image dimensions.

---

## 4. Security Headers & CSP (`48ed0c3`)

- **Removed obsolete config:** Deleted unused `cspHeader` (containing obsolete `va.vercel-scripts.com`, `va.vercel-insights.com`, `'unsafe-eval'`, and unused AdSense origins) from `next.config.ts`.
- **Enforced runtime + static headers:** Created [`worker/securityHeaders.ts`](../../worker/securityHeaders.ts) and matching [`public/_headers`](../../public/_headers) (`workerCompliance.test.ts` verifies exact parity):
  - `Content-Security-Policy` (no `'unsafe-eval'`, no Vercel domains; allows GA4 + Turnstile + OpenRouter + `'self'`; `upgrade-insecure-requests` on HTTPS / static `_headers`)
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
  - `X-Frame-Options: SAMEORIGIN`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (HTTPS prod / `_headers`; omitted on HTTP localhost in Worker helper)
  - `/admin/*` → `X-Robots-Tag: noindex, nofollow`
- **Local note observed in `wrangler dev`:** Static asset responses served via `public/_headers` also emit `upgrade-insecure-requests` and `Strict-Transport-Security` locally over `http://127.0.0.1:8788` (expected static-asset behavior; harmless on live HTTPS `promptbill.online`).
- **CSP runtime test:** Playwright served the enforced CSP (minus `upgrade-insecure-requests` for local HTTP) across all 40 viewport×route checks + consent flows → **`0` CSP violations**.

---

## 5. Homepage Vote/Turnstile States & `EnquiryForm` Accessibility (`5cad5ee`)

- [`HomeCommunityPlayground.tsx`](../../src/components/HomeCommunityPlayground.tsx): Separated `voteStatus` into `'loading' | 'ready' | 'unavailable' | 'error'`. Initial `GET /api/votes` unavailability shows calm copy (`"Live community vote counts are temporarily unavailable."`) with **Retry**, never faking counts and never showing a red error banner on initial static/preview load. Active `POST /api/votes` failures show a clear error + **Retry**. On `/`, the deferred playground island does not even mount vote fetches on initial load (`vote-status count: 0`).
- [`LLMPlayground.tsx`](../../src/components/LLMPlayground.tsx): Calm Turnstile `unavailable` copy (`110200` hostname mismatch or blocked script) clearly notes **"Use My Key" (BYOK)** remains available, without faking tokens.
- [`EnquiryForm.tsx`](../../src/components/EnquiryForm.tsx): Replaced `sr-only` labels on visible inputs with visible compact `<label>` elements, added client-side validation with `aria-invalid`, `aria-describedby`, and inline error text. Verified visible labels across all 5 viewports (`320–1440px`) in Playwright.

---

## 6. Batch 3 Follow-Up Review & Fixes (`5cad5ee`)

| Area Reviewed | Finding | Fix Applied & Verification |
| --- | --- | --- |
| **Withdraw → re-accept without reload** | `loadTriggered` stayed `true` after withdrawal in `DeferredGtag.tsx`, risking stale scheduling state on re-accept. | Reset `loadTriggered = false` on `!allow`; kept `window.__pbGtagConfigured` dedup guard. **Playwright PASS:** `gaDisable: false → true → false`, `mockLoads: 1`, `configCalls: 1`. |
| **GA cookie deletion across domains/paths** | `expireGaCookies()` omitted `expires=` fallback and didn't cover host + `.host` + `.apex` safely (while skipping localhost/IPs). | Updated `expireGaCookies()` with `Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax` across host/apex (skipping IP/localhost). **Playwright PASS:** `hasGaCookie: true → false`. |
| **Blocked `localStorage` (`SecurityError`)** | Direct `window.localStorage` reads could throw in restricted browsers/iframes. | Added `getSafeLocalStorage()` in `src/lib/consent.ts` + module `memoryConsentRaw` fallback in `ConsentManager.tsx`. **Unit + Playwright PASS:** banner renders, Reject hides cleanly, `gaDisable: true`, `0` errors. |
| **Modal focus management** | Preferences dialog lacked initial focus + return-focus restoration. | Added `closeButtonRef` & `previousFocusRef` in `ConsentManager.tsx`. **Playwright PASS:** `focusInDialog: true`. |
| **GPC handling** | Confirmed default-denied opt-in already sends `0` analytics requests for all visitors (incl. GPC) unless explicitly opted in. | Documented accurately; no fake signals. |
| **Contact API rate-limit persistence across Worker instances** | In-memory `Map` resets on cold starts / across edge isolates. | Added `checkDistributedRateLimit()` using Upstash Redis `/pipeline` (`INCR` + `PEXPIRE` `600000ms` `NX`) when `KV_REST_API_URL`/`KV_REST_API_TOKEN` are set, with automatic in-memory fallback on error. Updated `/privacy-policy` disclosure verbatim. **Unit PASS:** `contactDelivery.test.ts` **6/6**. |
| **PII logging, retention & vote dedup** | Confirmed zero PII/secrets logged; `promptbill_voter` `90d` `POST`-only `Secure` on HTTPS; after 90d expiry a fresh UUID is minted cleanly (standard privacy-preserving trade-off disclosed in `/privacy-policy`). | Confirmed via `voterCookie.test.ts` **3/3** and `contactDelivery.test.ts` **6/6**. |
