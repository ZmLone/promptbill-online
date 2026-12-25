# Google AdSense Compliance — Final Consolidated Policy Matrix (Batch 5)

- **Website:** `https://promptbill.online/`
- **Repository:** `ZmLone/promptbill-online`
- **Audit Branch:** `audit/adsense-compliance` (from `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`; `main` unchanged)
- **Date Checked:** `2026-12-25` *(independently re-verified in Batch 6)*
- **Final Verdicts:** Repository Implementation `PASS` · Merge `PASS` · Deployment `OWNER ACTION REQUIRED` · Live Production `UNVERIFIED` (pre-deploy) · AdSense Review `OWNER ACTION REQUIRED`
- **Status Taxonomy:** `PASS` | `PARTIAL` | `FAIL` | `UNVERIFIED` | `NOT APPLICABLE` | `OWNER ACTION REQUIRED`
- **Scoping Rules:**
  - Verification `<meta name="google-adsense-account">` and `/ads.txt` prove ownership only — **not** ad serving (`LIVE_ADS_ENABLED = false`).
  - Built-in Consent Mode v2 panel gates GA4 only and is **explicitly NOT** a Google-certified IAB TCF CMP.
  - Passing engineering tests does **not** guarantee Google AdSense approval.
  - Live production remains pre-Batch-2/3/4/5 until approved deployment.

| Policy ID | Policy / Requirement | Category | Repository Implementation | Local Static Export (`out/`) | Local Worker (`wrangler dev`) | Live Production (`promptbill.online`) | External Account Requirements |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **POL-01** | Eligibility — Original Content & HTML Access | `MANDATORY_POLICY` | `PARTIAL` *(Batches 2–5 enriched; 323 `/cost` retained)* | `PASS` *(1,371 HTML pages)* | `PASS` | `PARTIAL` *(pre-Batch-2)* | `OWNER ACTION REQUIRED` *(check rejection reason)* |
| **POL-02** | Eligibility — Age (18+) & Single Account | `MANDATORY_POLICY` | `NOT APPLICABLE` | `NOT APPLICABLE` | `NOT APPLICABLE` | `UNVERIFIED` | `OWNER ACTION REQUIRED` |
| **POL-03** | Site Ownership & Verification (`<meta>`) | `MANDATORY_POLICY` | `PASS` | `PASS` | `PASS` | `PASS` *(meta live)* | `OWNER ACTION REQUIRED` *(confirm account match)* |
| **POL-04** | Authorized Digital Sellers (`/ads.txt`) | `MANDATORY_POLICY` | `PASS` | `PASS` | `PASS` (`HTTP 200`, 59 B) | `PASS` *(file)* | `OWNER ACTION REQUIRED` *("Authorized" status)* |
| **POL-05** | Invalid Clicks & Invalid Traffic | `MANDATORY_POLICY` | `PASS` *(`LIVE_ADS_ENABLED=false`)* | `PASS` *(0 ad scripts)* | `PASS` | `UNVERIFIED` | `OWNER ACTION REQUIRED` *(monitor traffic)* |
| **POL-06** | Encouraging Clicks & Clear Labels | `MANDATORY_POLICY` | `PASS` | `PASS` | `PASS` | `PASS` *(no live ads)* | None until ads enabled |
| **POL-07** | Ad Placement Policies | `MANDATORY_POLICY` | `PASS` *(`src/lib/ads.ts` + `ads.test.ts` 5/5)* | `PASS` *(0 ad slots)* | `PASS` | `PASS` *(no ads served)* | None until ads enabled |
| **POL-08** | Ads Interfering & Better Ads Standards | `MANDATORY_POLICY` | `PASS` *(`AD_PLACEMENT_POLICY`)* | `PASS` *(0 overlays)* | `PASS` | `PASS` *(no ads served)* | None until ads enabled |
| **POL-09** | Screens Without Publisher Content | `MANDATORY_POLICY` | `PASS` *(19 blocked prefixes + 301s)* | `PASS` *(0 stub HTMLs; 4 workspace `noindex`)* | `PASS` *(301s verified)* | `PARTIAL` *(stubs live until deploy)* | Deploy approval |
| **POL-10** | Replicated Content | `MANDATORY_POLICY` | `PARTIAL` *(engine-backed analysis; 323 `/cost` retained)* | `PASS` *(no empty/duplicate-pair templates)* | `PASS` | `PARTIAL` *(pre-Batch-2)* | Ongoing citation backfill |
| **POL-11** | More Ads / Paid Promo Than Content | `MANDATORY_POLICY` | `PASS` *(`/advertise` excluded; 0 live ads)* | `PASS` | `PASS` | `PASS` *(no live ads)* | Maintain balance post-approval |
| **POL-12** | Unsupported Languages | `MANDATORY_POLICY` | `PASS` *(`lang="en"`)* | `PASS` | `PASS` | `PASS` | None |
| **POL-13** | Privacy Disclosures | `MANDATORY_POLICY` / `PRIVACY_LAW` | `PASS` *(complete verified tables + Redis RL)* | `PASS` | `PASS` | `FAIL` *(pre-Batch-3)* | `OWNER ACTION REQUIRED` *(optional legal review)* |
| **POL-14** | EU User Consent Policy & Certified TCF CMP | `MANDATORY_POLICY` / `PRIVACY_LAW` | `PARTIAL` *(GA4 Consent Mode v2 `PASS`; ad signals `'denied'`)* | `PASS` *(Playwright accept/withdraw/re-accept/blocked storage)* | `PASS` | `FAIL` *(pre-Batch-3)* | `OWNER ACTION REQUIRED` *(enable TCF ID 300 CMP before ads)* |
| **POL-15** | Regional Privacy (US States/GPC, LGPD) | `PRIVACY_LAW` | `PASS` *(opt-in default-denied + GPC + withdrawal)* | `PASS` | `PASS` | `PARTIAL` *(pre-Batch-3)* | `OWNER ACTION REQUIRED` *(US States message before ads)* |
| **POL-16** | No PII to Google & COPPA | `MANDATORY_POLICY` | `PASS` *(code reviewed; no `ipHash` in logs)* | `PASS` *(0 GA reqs w/o consent)* | `PASS` | `UNVERIFIED` *(post-deploy network)* | Post-deploy check |
| **POL-17** | Personalized Advertising Restrictions | `MANDATORY_POLICY` | `PASS` *(no live ads; playground private)* | `PASS` | `PASS` | `PASS` | Keep playground private |
| **POL-18** | Prohibited Content & Misrepresentation | `MANDATORY_POLICY` | `PARTIAL` *(`sameAs`, IP, non-affiliation fixed; entity open)* | `PASS` *(0 `dev.to` JSON-LD)* | `PASS` | `PARTIAL` *(pre-Batch-3)* | `OWNER ACTION REQUIRED` *(legal identity decision)* |
| **POL-19** | Dishonest Declarations (Metadata/Metrics) | `MANDATORY_POLICY` | `PASS` *(provenance, `Score/$`, superseded banner, `1200×630` OG)* | `PASS` *(`og-card.png` 1200×630)* | `PASS` *(`/api/og/race` 200 PNG 1200×630)* | `FAIL` *(pre-Batch-2/4)* | Deploy approval |
| **POL-20** | Site Navigation & Broken Widgets | `MANDATORY_POLICY` | `PASS` *(0 broken links, 301s, calm states, `EnquiryForm` a11y)* | `PASS` *(27/27 func + 50/50 responsive)* | `PASS` *(301s + 404 lookalike)* | `FAIL` *(pre-Batch-2/4)* | Deploy approval |
| **POL-21** | AdSense Crawler Accessibility & WAF | `MANDATORY_POLICY` | `PASS` *(`robots.ts` aligned, `/news` removed)* | `PASS` *(`robots.txt` verified)* | `PASS` *(`robots.txt` 200)* | `UNVERIFIED` *(WAF on real Google ASNs)* | `OWNER ACTION REQUIRED` *(Cloudflare WAF check)* |
| **POL-22** | User-Generated Content (UGC) Moderation | `MANDATORY_POLICY` | `PASS` *(numeric votes only; playground private + notice)* | `PASS` | `PASS` | `PASS` | Keep playground private |
| **POL-23** | Malware & Security Headers (`ENG_REC`) | `ENGINEERING_RECOMMENDATION` / `MANDATORY_POLICY` | `PASS` *(CSP, base headers, HSTS, zero Vercel/`unsafe-eval`)* | `PASS` *(`_headers`, 0 CSP violations)* | `PASS` *(headers verified)* | `PARTIAL` *(0 headers pre-deploy)* | `OWNER ACTION REQUIRED` *(Always Use HTTPS + live Turnstile CSP test)* |
| **POL-24** | Sanctions Compliance (OFAC) | `MANDATORY_POLICY` | `NOT APPLICABLE` | `NOT APPLICABLE` | `NOT APPLICABLE` | `UNVERIFIED` | `OWNER ACTION REQUIRED` |
| **RES-01** | Sensitive Content Restrictions (Demand Note) | `PUBLISHER_RESTRICTION` | `PARTIAL` *(10 flagged reviewed; 0 prohibited)* | `PASS` | `PASS` | `PARTIAL` *(demand note)* | Monitor demand post-approval |
| **RES-02** | Video Inventory Restrictions | `PUBLISHER_RESTRICTION` | `NOT APPLICABLE` | `NOT APPLICABLE` | `NOT APPLICABLE` | `NOT APPLICABLE` | None |
| **SRCH-01** | Spam Policies for Google Web Search | `MANDATORY_POLICY` | `PARTIAL` *(no cloaking/doorways; 323 `/cost` retained)* | `PASS` | `PASS` | `PARTIAL` *(pre-Batch-2)* | Deploy approval |
| **SRCH-02** | Google Search Essentials (Technical SEO) | `SEARCH_GUIDANCE` | `PASS` *(sitemap, canonicals, 301s, `noindex`, OG)* | `PASS` *(`audit:search` 1,356/0)* | `PASS` | `PARTIAL` *(`www` DNS missing)* | `OWNER ACTION REQUIRED` *(`www` 301 rule)* |
| **SRCH-03** | Helpful, People-First Content (E-E-A-T) | `SEARCH_GUIDANCE` | `PARTIAL` *("How"/"Why" strong; "Who" optional)* | `PASS` | `PASS` | `PARTIAL` *(pre-Batch-2/3)* | `OWNER ACTION REQUIRED` *(optional operator identity)* |
| **QUAL-01** | Sponsorship / Advertising Disclosure | `ENGINEERING_RECOMMENDATION` | `PASS` | `PASS` | `PASS` | `PARTIAL` *(pre-Batch-3)* | Deploy approval |
| **QUAL-02** | Contact Mechanism, PII Logs & Corrections | `ENGINEERING_RECOMMENDATION` / privacy | `PASS` *(zero PII/no `ipHash`, honest statuses, Redis RL)* | `PASS` *(visible labels & validation)* | `PASS` *(route wired)* | `UNVERIFIED` *(live inbox/Resend)* | `OWNER ACTION REQUIRED` *(secrets & test email)* |
