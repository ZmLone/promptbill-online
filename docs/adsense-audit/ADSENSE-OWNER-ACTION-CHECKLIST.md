# PromptBill Online — Consolidated Owner Action Checklist (Prioritized)

Items below **cannot** be completed inside the repository by an agent. They require the authorized adult publisher / domain owner.

---

## Mandatory Before Requesting AdSense Review / Enabling Live Ads

1. **Exact AdSense Rejection Reason (`POL-01` / `POL-20`)**
   - [ ] Open Google AdSense → *Sites* / *Policy Center* and record the exact rejection notice for `promptbill.online` (currently `UNVERIFIED` from repo/public web).
2. **Authorized Adult Publisher Eligibility (`POL-02`, `POL-24`)**
   - [ ] Confirm publisher is 18+ (or operated by an eligible parent/guardian), maintains strictly **one** AdSense account, and complies with OFAC/sanctions eligibility rules.
3. **`ads.txt` Authorization & Publisher ID Match (`POL-03`, `POL-04`)**
   - [ ] Confirm `ca-pub-5043922092324792` in `<meta name="google-adsense-account">` and `public/ads.txt` matches the active AdSense account.
   - [ ] Confirm AdSense dashboard displays `"Authorized"` for `promptbill.online/ads.txt`.
4. **Google-Certified CMP Before Enabling Any Live Ads (`POL-14`)**
   - [ ] **Do NOT enable live ads until CMP is live.** PromptBill keeps `ad_storage`, `ad_user_data`, and `ad_personalization` strictly `'denied'` and `LIVE_ADS_ENABLED = false`. PromptBill's built-in analytics panel is **not** a Google-certified CMP.
   - [ ] In AdSense → *Privacy & messaging* → *European regulations*, create and publish a GDPR/UK/Switzerland consent message (Google LLC CMP, TCF ID 300 — free within AdSense).
5. **Regional Privacy Messaging (`POL-15`)**
   - [ ] In AdSense → *Privacy & messaging*, enable US States regulations message (CCPA/CPRA & applicable US state laws) before serving live ads to US visitors.
6. **Cloudflare DNS, Canonical Redirect & HTTPS (`SRCH-02`, `POL-23`)**
   - [ ] Add DNS record + Redirect Rule redirecting `https://www.promptbill.online/*` → `https://promptbill.online/*` (HTTP `301`).
   - [ ] Confirm *SSL/TLS → Edge Certificates → Always Use HTTPS* is **On**.
7. **Cloudflare WAF & Genuine Google Crawler Accessibility (`POL-21`)**
   - [ ] Inspect *Security → Bots / WAF Events* to confirm genuine ASN/reverse-DNS-verified Google crawlers (`Mediapartners-Google`, `AdsBot-Google`, `Google-Display-Ads-Bot`, `Googlebot`) are not challenged or blocked. Do **not** disable protection for spoofed user-agents.
8. **Cloudflare Worker Secrets & Live Email Deliverability (`QUAL-02`, `POL-13`)**
   - [ ] Confirm `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_NOTIFY_EMAIL`, `ADVERTISE_NOTIFY_EMAIL` are configured on Cloudflare Workers so `/api/contact` delivers (`200 delivered`) instead of returning `503 unconfigured`. *(Do NOT paste secrets in chat.)*
   - [ ] Confirm `PROMPTBILL_VOTE_SECRET` is set to a strong random value (avoiding `'promptbill-community'` fallback).
   - [ ] Send one real test submission each to `contact@promptbill.online`, `privacy@promptbill.online`, and `advertise@promptbill.online` and confirm inbox receipt.
9. **Post-Deployment Live Verification (After Merging & Deploying Batch 6)**
   - [ ] Verify HTTP `301` redirects on `/deals`, `/calculator?x=1`, `/enquiry?ref=test`.
   - [ ] Verify `/api/og/race` returns `200`, `image/png`, `1200×630`.
   - [ ] Verify live `/playground` Turnstile widget renders and GA4 respects opt-in/withdrawal under the enforced `Content-Security-Policy`.
   - [ ] Verify `POL-16` (no PII sent to Google tags) in live browser DevTools Network tab.
   - [ ] Review live traffic quality in GA4/AdSense (`POL-05`: no bot/incentivized/self-clicks).
10. **Manual Review Submission Only**
    - [ ] Only the authorized publisher should submit the AdSense re-review request after live deployment and verification.

---

## Optional / Strongly Recommended

11. **Publisher Legal Identity & Jurisdiction (`POL-18`, `SRCH-03`)**
    - [ ] Decide whether to publish real operator/entity name, jurisdiction, and mailing address on `/about`, `/privacy-policy`, and `/terms` (and obtain legal counsel review if required by your local/regional laws). *(Agent intentionally did not fabricate any.)*
12. **Distributed Contact Rate Limit (`KV_REST_API_*`)**
    - [ ] Confirm `KV_REST_API_URL` and `KV_REST_API_TOKEN` are present in Worker secrets if you want Upstash Redis cross-instance contact rate limiting (automatic in-memory fallback operates safely if unset).
13. **Future Live Ads CSP Update (Only After Approval + CMP)**
    - [ ] Stage Google ad/CMP domains (`pagead2.googlesyndication.com`, `googleads.g.doubleclick.net`, `tpc.googlesyndication.com`, `fundingchoicesmessages.google.com`) in `worker/securityHeaders.ts` & `public/_headers` (report-only first) before flipping `LIVE_ADS_ENABLED` in `src/lib/ads.ts`.
14. **Catalog Data Hygiene (Carried Over from Batch 2)**
    - [ ] Confirm official RPD vs. TPD units for `3` ambiguous Gemma `tpdLimit: "14400"` records (`gemma-4-26b-a4b-it`, `gemma-3-27b-it`, `nano-gpt-tee-gemma4-31b-heretic`).
    - [ ] Backfill top-level `pricingProvenance.sourceUrl` for `4` rows (`gpt-6-2-astra`, `gpt-6-2-sol`, `liquid-d1-3-ultra`, `gpt-6-3-astra`) and primary URLs for any of the `204` benchmark / `234` speed `Estimated` records when verified primary sources are obtained.
    - [ ] Confirm whether any active paid direct sponsorships exist on `/advertise`.
