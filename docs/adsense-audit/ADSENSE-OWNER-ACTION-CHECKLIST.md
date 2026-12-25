# PromptBill Online — Consolidated External Owner Action Checklist (Final)

All items below require the authorized adult publisher / domain owner and **cannot** be completed by an agent inside the repository.

---

## A. Actions Required Before Merging or Deployment

| # | Item | Why It Matters | Where to Complete | How to Verify |
| --- | --- | --- | --- | --- |
| **A1** | **Review PR diff & approve merge/deploy** | Protects `main` and ensures owner signs off on Batches 1–6 (including retaining all 323 `/cost` pages & removing 3 stub routes). | GitHub (`audit/adsense-compliance` → `main`) | PR diff reviewed; explicit merge/deploy approval given. |
| **A2** | **Verify Worker secrets & email vars** (`RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_NOTIFY_EMAIL`, `ADVERTISE_NOTIFY_EMAIL`, `PROMPTBILL_VOTE_SECRET`) | Without Resend vars, `/api/contact` now honestly returns `503 unconfigured`; without `PROMPTBILL_VOTE_SECRET`, vote hashing falls back to `'promptbill-community'`. | Cloudflare Dashboard → *Workers & Pages → `promptbill-online` → Settings → Variables and Secrets* | Confirm keys exist (never paste secrets in chat); test live delivery in B3. |
| **A3** | **Decide legal operator identity disclosure** (`POL-18`, `SRCH-03`) | Some jurisdictions require operator/entity name, jurisdiction, and mailing address for commercial/ad-supported sites. Agent intentionally did **not** invent any. | Provide real text for `/about`, `/privacy-policy`, `/terms` (optional legal counsel review). | Published copy accurately reflects real operator. |

---

## B. Actions Required After Deployment

| # | Item | Why It Matters | Where to Complete | How to Verify |
| --- | --- | --- | --- | --- |
| **B1** | **Configure `www.promptbill.online` 301 redirect & Always Use HTTPS** (`SRCH-02`, `POL-23`) | Prevents duplicate-host crawl failures and enforces canonical HTTPS. | Cloudflare Dashboard → *DNS / Rules → Redirect Rules* & *SSL/TLS → Edge Certificates* | `curl -sI https://www.promptbill.online/` and `http://promptbill.online/` return `301` → `https://promptbill.online/`. |
| **B2** | **Verify WAF & genuine Google crawler access** (`POL-21`) | Bot Fight Mode can accidentally challenge genuine AdSense crawlers without appearing in local tests. | Cloudflare Dashboard → *Security → Bots / WAF Events* | Zero challenges/blocks on verified Google ASNs (`Mediapartners-Google`, `AdsBot-Google`, `Google-Display-Ads-Bot`, `Googlebot`). |
| **B3** | **Verify live inbox delivery & worker logs** (`QUAL-02`) | Confirms visitors can report pricing errors and privacy requests. | Real test submissions on `/contact`, `/advertise`, and email to `privacy@promptbill.online` + Cloudflare logs | Real inbox receipt; logs contain operational metadata only (zero PII, zero `ipHash`). |
| **B4** | **Run live post-deployment smoke tests** (`POL-16`, `POL-23`) | Local `wrangler dev` does not guarantee production edge CSP/Turnstile/GA4 behavior. | Execute [ADSENSE-POSTDEPLOYMENT-CHECKLIST.md](ADSENSE-POSTDEPLOYMENT-CHECKLIST.md) | 301s, `1200×630` `/api/og/race`, Turnstile renders w/ `0` CSP errors, consent lifecycle passes, `0` PII in GA4 `collect`. |

---

## C. Actions Required Before an Eligible Authorized Publisher Requests AdSense Review

| # | Item | Why It Matters | Where to Complete | How to Verify |
| --- | --- | --- | --- | --- |
| **C1** | **Capture exact prior rejection reason** (`POL-01`, `POL-20`) | Confirms whether any site-specific rejection flag remains unaddressed. | Google AdSense → *Sites* / *Policy Center* | Screenshot/note exact Google notice for `promptbill.online`. |
| **C2** | **Confirm publisher eligibility** (`POL-02`, `POL-24`) | Mandatory AdSense Program Policies: age 18+ (or parent/guardian), strictly **one** AdSense account, OFAC/sanctions compliance. | Google AdSense account profile | Owner attestation. |
| **C3** | **Verify publisher ID & `ads.txt` authorization** (`POL-03`, `POL-04`) | Prevents unauthorized-seller warnings or failed verification. | Google AdSense → *Sites → `promptbill.online`* | Matches `ca-pub-5043922092324792`; `ads.txt` shows `"Authorized"`. |
| **C4** | **Enable Google-certified IAB TCF CMP (before live ads)** (`POL-14`) | Mandatory for personalized ads in EEA, UK, and Switzerland. Built-in preferences panel is **not** Google-certified. | Google AdSense → *Privacy & messaging → European regulations* (TCF ID 300) | CMP published & `window.googlefc.showRevocationMessage` verified before enabling live ads. |
| **C5** | **Enable US States privacy messaging (before live ads)** (`POL-15`) | Addresses CCPA/CPRA & applicable US state opt-out laws once ads serve. | Google AdSense → *Privacy & messaging → US state regulations* | Message published in AdSense dashboard. |
| **C6** | **Check live traffic quality** (`POL-05`) | Invalid/bot/incentivized clicks cause ad limits or account closure. | GA4 / AdSense traffic reports | Organic/genuine developer traffic; zero self-clicks or bot surges. |
| **C7** | **Submit re-review manually (only after A–C6)** | Agents must never submit AdSense review requests automatically. | Google AdSense → *Sites → Request review* | Owner manually clicks Request review after live verification. |

---

## D. Optional Engineering Improvements

| # | Item | Why It Matters | Where to Complete | How to Verify |
| --- | --- | --- | --- | --- |
| **D1** | **Set `KV_REST_API_URL` & `KV_REST_API_TOKEN`** | Enables cross-instance contact rate limiting in Upstash Redis (safe in-memory fallback already active). | Cloudflare Worker secrets | Test 6 rapid `/api/contact` posts across isolates → 6th returns `429`. |
| **D2** | **Resolve `3` ambiguous Gemma `tpdLimit` & `4` missing top-level `pricingProvenance.sourceUrl` rows** | Improves catalog completeness (`gemma-4-26b-a4b-it`, `gemma-3-27b-it`, `nano-gpt-tee-gemma4-31b-heretic`; `gpt-6-2-astra`, `gpt-6-2-sol`, `liquid-d1-3-ultra`, `gpt-6-3-astra`). | `src/data/models.json` when primary docs are confirmed | `npm run audit:catalog` warnings drop `3 → 0`. |
| **D3** | **Backfill citations for `204` benchmark / `234` speed `Estimated` entries** | Upgrades records from `Estimated` to `Verified` only when real primary URLs are located. | `src/data/models.json` | `audit:catalog` `verifiedWithSourceUrlByField` increases with `missingSourceUrlByField: 0`. |
| **D4** | **P11 Hub payload optimization** | Reduces largest HTML/RSC hubs (`/pricing/price-history` `1.93 MB`, `/pricing` `1.54 MB`, `/tools/llm-selector` `1.33 MB`, `/compare` `1.31 MB`). | Future performance PR (lazy `/data/*.json` client fetches) | `du -sh out/` drops below `340 MB` while preserving SSR previews. |
| **D5** | **Edge Redirect Rule for uppercase legacy URLs** | Normalizes rare hits like `/DEALS/` that bypass case-sensitive `run_worker_first`. | Cloudflare Redirect Rules | `curl -sI https://promptbill.online/DEALS/` returns `301`. |
| **D6** | **Confirm any active direct sponsorships & future live-ads CSP update** | Ensures `/advertise` matches reality; prepares CSP for Google ad/CMP domains **only** after approval + CMP. | `worker/securityHeaders.ts` & `public/_headers` (report-only first) | Zero CSP violations before flipping `LIVE_ADS_ENABLED = true`. |
