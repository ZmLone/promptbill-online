# PromptBill Online — Owner Action Checklist (External & Account-Level)

Items below **cannot** be completed inside the repository by an agent. They require the authorized adult publisher / domain owner.

---

## 1. Google AdSense Account & Eligibility (`POL-02`, `POL-03`, `POL-04`, `POL-24`)

- [ ] **Check exact rejection notice:** Open AdSense → *Sites* / *Policy Center* and capture the exact rejection reason for `promptbill.online` (still `UNVERIFIED` from repo/public web).
- [ ] **Confirm eligibility:** Verify publisher meets age requirement (18+, or parent/guardian account), maintains only **one** AdSense account, and complies with OFAC/sanctions rules (`POL-02`, `POL-24`).
- [ ] **Verify publisher ID match:** Confirm `ca-pub-5043922092324792` in `<meta name="google-adsense-account">` and `public/ads.txt` matches the active AdSense account.
- [ ] **Verify `ads.txt` status:** Confirm AdSense dashboard displays `"Authorized"` for `promptbill.online/ads.txt`.

## 2. Consent Management Platform (CMP) Before Enabling Any Live Ads (`POL-14`, `POL-15`)

- [ ] **Do NOT enable live ads until CMP is configured:** Code keeps `ad_storage`, `ad_user_data`, and `ad_personalization` strictly `'denied'` and does not load `adsbygoogle.js`. PromptBill's built-in analytics preferences panel is **not** a Google-certified CMP.
- [ ] **Enable Google-certified IAB TCF CMP:** In AdSense → *Privacy & messaging* → *European regulations*, create and publish a GDPR/UK/Switzerland consent message (Google LLC CMP, TCF ID 300 — free within AdSense).
- [ ] **Enable US States regulations message (if serving ads in US):** Configure US state privacy messaging (CCPA/CPRA & applicable state laws) inside AdSense → *Privacy & messaging*.
- [ ] **Verify CMP + revocation link:** After deployment and approval, verify the certified CMP displays cleanly in EEA/UK/CH regions and links properly with `window.googlefc.showRevocationMessage`.

## 3. Publisher Legal Identity & Contact Deliverability (`POL-18`, `QUAL-02`)

- [ ] **Decide legal operator disclosure:** If required by your jurisdiction (e.g., EU/UK/local business laws) or desired for trust, provide real operator/entity name, jurisdiction, and mailing address for `/about`, `/privacy-policy`, and `/terms`. *(Agent intentionally did not fabricate any.)*
- [ ] **Verify email inbox delivery:** Test real receipt at:
  - `contact@promptbill.online`
  - `privacy@promptbill.online`
  - `advertise@promptbill.online`
- [ ] **Verify optional Resend / Webhook env vars:** Confirm `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_NOTIFY_EMAIL`, `ADVERTISE_NOTIFY_EMAIL`, and (if desired) `CONTACT_WEBHOOK_URL` are set on Cloudflare Workers so `/api/contact` returns `200 delivered` instead of `503 unconfigured`. *(Do NOT print or paste secrets into chat.)*
- [ ] **Verify `PROMPTBILL_VOTE_SECRET`:** Ensure a strong random secret is configured in Cloudflare Worker secrets so `votesServer.ts` never falls back to `'promptbill-community'`.

## 4. Live Infrastructure, DNS & Cloudflare Settings (Ahead of Batch 4)

- [ ] **Fix `www.promptbill.online` DNS/redirect:** Add DNS record / Cloudflare Redirect Rule redirecting `https://www.promptbill.online/*` → `https://promptbill.online/*` (HTTP 301).
- [ ] **Verify Cloudflare Bot Fight / WAF rules:** Confirm real `Mediapartners-Google`, `AdsBot-Google`, and `Google-Display-Ads-Bot` crawler ASNs are not challenged or blocked.
- [ ] **Review planned HTTP security headers (`ENGINEERING_RECOMMENDATION`):** Approve CSP/HSTS/etc. rollout in Batch 4 without breaking GA4, Turnstile, or future AdSense/CMP scripts.

## 5. Catalog Data Decisions Carried Over from Batch 2

- [ ] **Resolve 3 ambiguous Gemma `tpdLimit: "14400"` records** (`gemma-4-26b-a4b-it`, `gemma-3-27b-it`, `nano-gpt-tee-gemma4-31b-heretic`) once official RPD vs. TPD units are confirmed.
- [ ] **Backfill 4 top-level `pricingProvenance.sourceUrl` fields** (`gpt-6-2-astra`, `gpt-6-2-sol`, `liquid-d1-3-ultra`, `gpt-6-3-astra`) and primary URLs for any of the `204` benchmark / `234` speed `Estimated` entries when verified primary sources are obtained.

## 6. Deployment & Review Gating

- [ ] **Review & approve Batches 2–3 PR** before merging `audit/adsense-compliance` into `main` or deploying to Cloudflare Workers.
- [ ] **Wait until Batch 4 completes** (fixing `/deals` & `/calculator` HTTP-200 stubs, `src/lib/ads.ts` route-exclusion enforcement, `/api/og/race` `1200×630` metadata, `robots.ts` `/news` cleanup, and initial `/` votes/Turnstile UI states) before requesting a new AdSense site review.
- [ ] **Never submit AdSense review automatically** — only the owner should request review after live deployment and verification.
