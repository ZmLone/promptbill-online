# PromptBill Online — Post-Deployment Live Verification Checklist

Run these checks **immediately after** merging `audit/adsense-compliance` → `main` and deploying to `https://promptbill.online/`. Do **not** submit an AdSense review request until every mandatory check passes.

---

## 1. Automated Live `curl` Smoke Checks

```bash
# 1. Permanent 301 redirects (expect HTTP 301 + exact Location + security headers)
curl -sI https://promptbill.online/deals
curl -sI "https://promptbill.online/calculator?x=1"
curl -sI "https://promptbill.online/enquiry?ref=smoke"

# 2. Branded 1200x630 Open Graph card (expect HTTP 200, image/png, 1200x630)
curl -sI https://promptbill.online/api/og/race
curl -s -o /tmp/live-og.png https://promptbill.online/api/og/race && file /tmp/live-og.png

# 3. Ads authorization & crawler files (expect HTTP 200)
curl -s https://promptbill.online/ads.txt
# Exact expected line:
# google.com, pub-5043922092324792, DIRECT, f08c47fec0942fa0

curl -s https://promptbill.online/robots.txt | grep -A3 "Google-Display-Ads-Bot"
curl -sI https://promptbill.online/sitemap.xml

# 4. Canonical WWW & HTTPS checks
curl -sI https://www.promptbill.online/
curl -sI http://promptbill.online/

# 5. Security headers on HTML & API 404
curl -sI https://promptbill.online/pricing | grep -iE "content-security-policy|strict-transport-security|x-content-type-options|referrer-policy|permissions-policy|x-frame-options"
curl -sI https://promptbill.online/api/unknown | grep -iE "^HTTP/|content-security-policy|x-content-type-options"
```

---

## 2. Live Browser & Privacy Verification

1. **First Visit (No Consent):** Open `https://promptbill.online/` in a fresh Incognito window with DevTools *Network* open:
   - Confirm banner displays with equal-prominence **Reject Non-Essential** and **Accept Analytics**.
   - Confirm **`0` requests** to `googletagmanager.com` / `google-analytics.com` and **`0` `adsbygoogle.js`** requests.
   - Confirm **`0` cookies** set on passive load.
2. **Consent Lifecycle (No Reload):**
   - Click **Accept Analytics** → confirm GA4 loads once (`_ga` cookie appears).
   - Open footer **Privacy & Analytics Preferences** → click **Reject / Withdraw Analytics Consent** → confirm `_ga` cookie clears and `window['ga-disable-G-6RGR9C2389'] === true`.
   - Re-open dialog → click **Accept Optional Analytics** → confirm no duplicate `gtag('config')` calls and `ad_storage`, `ad_user_data`, `ad_personalization` remain `'denied'`.
3. **No PII to Google (`POL-16`):** Inspect outgoing GA4 `collect` requests (only when opted in) to verify zero emails, prompts, names, or BYOK keys appear in URLs or payloads.
4. **CSP Compatibility on Live Turnstile & Interactive Pages:**
   - Open `/playground`, `/models`, `/pricing`, `/advertise`, `/dashboard`, `/updates`.
   - Confirm **`0` CSP errors** in Console and confirm Cloudflare Turnstile renders cleanly on live `promptbill.online`.
5. **Contact & Enquiry Delivery (`QUAL-02`):**
   - Submit one real test message via `/contact` and one via `/advertise` (no fake `ok: true` — expect `200 delivered` and real inbox receipt at `contact@promptbill.online` / `advertise@promptbill.online`).
   - Send one direct test email to `privacy@promptbill.online`.
   - Verify Cloudflare Worker logs emit operational metadata **only** (zero names, emails, message bodies, raw IPs, or `ipHash`).
6. **Workspace `noindex` & Public `/updates`:** Confirm View-Source on `/dashboard`, `/watchlist`, `/alerts`, `/workloads` contains `noindex, follow`; `/updates` contains `index, follow`.
7. **Historical Free Offer:** Confirm `/cost/nano-gpt-arnict-sillying-beta` displays the amber **Historical free offer (`Superseded`)** warning banner.

---

## 3. Cloudflare Edge & AdSense Dashboard Checks

- [ ] *Security → Bots / WAF Events*: Confirm zero challenges/blocks on verified Google crawlers (`Mediapartners-Google`, `AdsBot-Google`, `Google-Display-Ads-Bot`, `Googlebot`).
- [ ] *AdSense → Sites*: Confirm `ads.txt` status shows `"Authorized"`.
- [ ] *AdSense → Privacy & messaging*: Confirm Google-certified IAB TCF CMP (TCF ID 300) and US States message are live **before** ever flipping `LIVE_ADS_ENABLED = true`.
- [ ] Check real Core Web Vitals (LCP/INP/CLS) in Google Search Console / PageSpeed Insights after traffic accrues.
