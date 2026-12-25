# AdSense Compliance Audit — Progress Tracker

- **Repository:** `ZmLone/promptbill-online` *(master prompt cited legacy name `ZmLone/tokenledger`)*
- **Branch:** `audit/adsense-compliance` (created from clean `main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`)
- **Production URL:** `https://promptbill.online/`
- **Last Updated:** `2026-12-25`
- **Production Code Modified:** **NO** (Batch 1 strictly read-only on `src/`, `worker/`, `public/`, `scripts/`, configs)

## Phase Status

| Phase | Scope | Batch | Status | Notes |
| --- | --- | --- | --- | --- |
| **A** | Official Google AdSense & Publisher Policy research + matrix | Batch 1 | `COMPLETE` | Saved in [ADSENSE-POLICY-MATRIX.md](ADSENSE-POLICY-MATRIX.md) (`2026-12-25`). |
| **B** | Complete website inventory (source routes, `out/`, sitemap, live spot-checks, rendered templates) | Batch 1 | `COMPLETE` | Saved in [ADSENSE-ROUTE-INVENTORY.json](ADSENSE-ROUTE-INVENTORY.json) & [ADSENSE-INITIAL-AUDIT.md](ADSENSE-INITIAL-AUDIT.md). |
| **C** | Originality & deep content quality audit (all clusters) | Batch 2 | `PENDING` | Baseline metrics captured; decision matrix per flagged cluster next. |
| **D** | Model & provider page improvements | Batch 3 | `PENDING` | Wait for owner approval to start code remediation batches. |
| **E** | Comparison & leaderboard audit / improvements | Batch 3 | `PENDING` | Preliminary finding: 269/300 compare pairs have 0 inbound static links; 0 self/reversed dupes. |
| **F** | Calculator & interactive tool audit / improvements | Batch 3 | `PENDING` | Check formulas, assumptions, UX, ad-safe spacing. |
| **G** | Publisher transparency & trust pages | Batch 2 | `PENDING` | Needs owner identity details if required on About/Privacy/Terms. |
| **H** | Privacy, cookies, storage, CMP & Consent Mode compliance | Batch 2 | `PENDING` | P0 findings confirmed (`promptbill_voter`, `localStorage`, GA4 gating, Resend/webhook/logging PII). |
| **I** | Prohibited & restricted content audit | Batch 4 | `PENDING` | 8 `uncensored`/`abliterated` catalog entries flagged for review (`RES-01`). |
| **J** | AdSense integration, `ads.txt`, placement safety & route exclusion | Batch 2 | `PENDING` | `src/lib/ads.ts` dead; global `<meta>` tag; `/deals` & `/calculator` redirect stubs. |
| **K** | Technical SEO, crawler access & security headers | Batch 4 | `PENDING` | Zero live security headers; `www` DNS/redirect missing; `/providers/router-meta` 404; stray `Google-Display-Ads-Bot` rule. |
| **L** | UX, responsive & accessibility remediation | Batch 4 | `PENDING` | `EnquiryForm` `sr-only` labels; live `/` Turnstile & votes error banners. |
| **M** | Security & traffic integrity audit | Batch 4 | `PENDING` | Missing `Secure` cookie flag; fallback vote secret; contact API logs PII & returns fake `ok: true`. |
| **N** | Prioritized remediation implementation | Batches 2–4 | `PENDING` | Held per prompt instruction: *"Stop after completing Batch 1"*. |
| **O** | Complete regression testing | Batch 5 | `PENDING` | Will run after remediations. |
| **P** | Remaining deliverables (`CONTENT-QUALITY`, `REMEDIATION-LOG`, `PRIVACY-AUDIT`, `TECHNICAL-AUDIT`, `REGRESSION-REPORT`, `OWNER-ACTION-CHECKLIST`, `FINAL-READINESS-REPORT`) | Batches 2–5 | `PENDING` | Deliverables 1, 2, 4, and 11 created in Batch 1. |

## Deliverables Created in Batch 1

1. `docs/adsense-audit/ADSENSE-POLICY-MATRIX.md`
2. `docs/adsense-audit/ADSENSE-INITIAL-AUDIT.md`
3. `docs/adsense-audit/ADSENSE-ROUTE-INVENTORY.json`
4. `docs/adsense-audit/ADSENSE-PROGRESS.md`

## Baseline Verified Metrics (`97ad91e`)

- `npm run build:next`: **1,374/1,374** static pages generated; **1,366** `.html` files in `out/` (note: Next also writes 404/internal files accounting for count delta).
- `npm run audit:catalog`: **323** models (`210` active, `53` deprecated, `31` superseded, `22` retired, `4` legacy, `3` preview), `0` errors, **`441` warnings** (`438` missing source URLs: `204` benchmark, `234` speed; `3` ambiguous TPD limits).
- `npm run audit:search`: **1,356** sitemap URLs, `0` issues.
- Live `https://promptbill.online/sitemap.xml`: **1,356** `<loc>` entries.
- Live `https://promptbill.online/ads.txt` & `http://promptbill.online/ads.txt`: HTTP 200, valid entry `google.com, pub-5043922092324792, DIRECT, f08c47fec0942fa0`.
- Live `https://promptbill.online/` security headers: **none** (`CSP`, `HSTS`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` all absent).

## Exact Next Unfinished Action

Await owner review of the Batch 1 audit report (plus owner input on AdSense Policy Center exact rejection notice, operator identity details, and whether to begin Batch 2). When authorized, start **Batch 2 (P0/P1 Privacy, Consent, Route Ad-Exclusion, Broken Links & Redirects, Data Accuracy Consistency)** on branch `audit/adsense-compliance`.
