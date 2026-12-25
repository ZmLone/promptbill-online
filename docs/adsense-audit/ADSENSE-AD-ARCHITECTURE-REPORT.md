# PromptBill Online — Advertising Architecture & Placement Safeguards Report (Batch 4)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance` (Batch 4 commits: `fbd4f7d`, `48ed0c3`, `5cad5ee`)
- **Date:** `2026-12-25`
- **Live Ad Status:** **DISABLED** (`LIVE_ADS_ENABLED = false`; zero `adsbygoogle.js` scripts, zero ad slots, zero empty placeholders rendered).
- **Live Site Note:** All changes verified locally on `audit/adsense-compliance`; live `https://promptbill.online/` remains pre-Batch-4 until owner merge and deploy approval.

---

## 1. Centralized Route Eligibility & Consent Gating (`src/lib/ads.ts`)

Commit `fbd4f7d` replaced the minimal `AD_BLOCKED_PREFIXES` list with a centralized, testable eligibility and initialization gate:

- **Constants:**
  - `ADSENSE_CLIENT_ID = 'ca-pub-5043922092324792'`
  - `ADSENSE_VERIFICATION_META_NAME = 'google-adsense-account'` (referenced directly in `src/app/layout.tsx`)
  - `LIVE_ADS_ENABLED = false` *(global kill-switch)*
- **Distinction Between Ownership Verification & Ad Serving:**
  - `<meta name="google-adsense-account" content="ca-pub-5043922092324792">` and `/ads.txt` prove site ownership/authorization only. They **do not** load `adsbygoogle.js`, initialize ad requests, or serve advertisements. Both are preserved intact.
- **Strictly Excluded Route Prefixes (`AD_BLOCKED_PREFIXES` — 19 prefixes):**
  - System & non-content: `/admin`, `/api`, `/404`, `/500`, `/not-found`, `/news`
  - Redirected legacy paths: `/deals`, `/calculator`, `/enquiry`
  - Private/personalized local-first workspace: `/dashboard`, `/watchlist`, `/alerts`, `/workloads`
  - Legal, trust, commercial & forms: `/privacy-policy`, `/terms`, `/contact`, `/about`, `/advertise`
  - Interactive private LLM runner: `/playground`
- **Runtime UI State Guards (`evaluateAdEligibility(pathname, context?)`):**
  - Blocks advertising on any route when `isErrorState`, `isLoadingState`, `isEmptyState`, or `hasPublisherContent === false`.
  - Returns normalized path + structured `reasons: AdBlockReason[]`.
  - `isAdSenseAllowedPath(pathname, context?)` delegates directly to `evaluateAdEligibility()`.
- **Strict Consent Separation (`canInitializeAdvertising(input)`):**
  - Requires **all four** simultaneously:
    1. `liveAdsEnabled === true` (default `LIVE_ADS_ENABLED = false`).
    2. `evaluateAdEligibility(pathname, ...).allowed === true`.
    3. `tcfCmpReady === true` (Google-certified IAB TCF CMP active for EEA/UK/CH).
    4. `adStorageGranted === true`.
  - **`analyticsConsentGranted` is explicitly ignored** — advertising consent can **never** be inferred from analytics opt-in.

---

## 2. Placement Safeguards (`AD_PLACEMENT_POLICY`)

| Policy Dimension | Rule Enforced / Documented |
| --- | --- |
| **Eligible Templates** | `/`, `/models`, `/models/[slug]`, `/pricing`, `/pricing/*`, `/leaderboard`, `/compare`, `/compare/[slug]`, `/compare/providers/[slug]`, `/alternatives`, `/alternatives/[slug]`, `/cost/[slug]`, `/providers/[provider]`, `/tiers/[tier]`, `/best/[category]`, 4 curated guides, `/methodology`, `/updates`, and **below-fold editorial guide area only** on `/tools` & `/tools/*`. |
| **Excluded Locations** | Inside/adjacent to calculator inputs, sliders, or calculate buttons; overlaying sticky nav/mobile bottom nav/consent dialogs; adjacent to download/copy/share/upvote/pagination controls; styled to look like cards/buttons/pricing badges; empty/loading/error/404/admin/redirect/legal/form screens; Auto-ads anchor/vignette overlays obscuring interactive tools on `320–390px` viewports. |
| **Labeling & Separation** | Explicit `"Advertisement"` label above any future ad slot; minimum `16px` clearance from interactive controls (`minClearanceFromInteractiveControlsPx: 16`). |
| **Layout Stability (CLS)** | `reserveFixedMinHeight: true` — no zero-height unreserved ad injections. |
| **Current State** | **Zero** visible ads and **zero** empty ad placeholders rendered anywhere in `out/`. |

---

## 3. Future Approved Activation Checklist (Owner-Gated)

Before any future change sets `LIVE_ADS_ENABLED = true`:
1. Receive explicit AdSense site approval in Google AdSense Policy Center.
2. Enable Google-certified IAB TCF CMP (Google Privacy & Messaging, TCF ID 300) for EEA/UK/CH and US States regulations message inside AdSense.
3. Update `worker/securityHeaders.ts` & `public/_headers` CSP (staged report-only first) to permit only required Google ad/CMP domains (`pagead2.googlesyndication.com`, `googleads.g.doubleclick.net`, `tpc.googlesyndication.com`, `fundingchoicesmessages.google.com`).
4. Route every future ad component through `canInitializeAdvertising(...)` and verify zero ads on blocked routes, error/loading/empty states, and mobile overlays.
5. Re-run `ads.test.ts`, Playwright responsive/CLS checks (`320–1440px`), and live consent revocation tests (`window.googlefc.showRevocationMessage`).

---

## 4. Verification Evidence

- `src/lib/__tests__/ads.test.ts`: **5/5 PASS** (all 19 blocked prefixes, normalization, error/loading/empty states, eligible routes, strict analytics≠ad consent isolation).
- Playwright `verify-batch4.py`: confirmed `adsbygoogle` script count is **`0`** across all `40/40` viewport×route checks and across consent accept/withdraw/re-accept scenarios.
