# PromptBill Online — Predeployment Readiness Assessment (Batch 5)

- **Repository:** `ZmLone/promptbill-online`
- **Audit Branch:** `audit/adsense-compliance` (based on `origin/main` @ `97ad91e0c3619a669af54d0854f229273be09ca2`; `main` has **0** new commits since branch creation)
- **Live Site:** `https://promptbill.online/` *(currently pre-Batch-2/3/4/5)*
- **Date:** `2026-12-25`

---

## Verdict: **`READY AFTER OWNER ACTIONS`**

- **Engineering / Repository Readiness:** Every confirmed repository-level P0, P1, and P2 AdSense compliance, privacy, consent-gating, contact-API, ad-architecture, redirect, indexing, OG-image, security-header, and UX/a11y defect has been remediated and verified locally.
- **No Guaranteed Approval:** Passing repository engineering checks does **not** guarantee Google AdSense approval. Final review outcome depends on Google's policy reviewers, the exact prior rejection reason in your AdSense Policy Center, publisher eligibility, live traffic quality, and completion of the external owner actions below.
- **Live Ads Remain OFF:** `LIVE_ADS_ENABLED = false`; no `adsbygoogle.js` or ad slots exist anywhere in `out/`.

---

## 1. Deployment Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| **Enforced CSP blocking live Turnstile or GA4 on production hostname** | Low | Medium | Playwright tested enforced CSP locally with `0` violations, and `challenges.cloudflare.com` + `*.google-analytics.com` are explicitly allowed. Immediately post-deploy, test `/playground` Turnstile widget & opted-in GA4 in a real browser. |
| **`www.promptbill.online` DNS/redirect still missing** | High *(external)* | Low–Medium | Requires Cloudflare DNS + 301 Redirect Rule in dashboard. |
| **Case-variant redirect (`/DEALS/`, `/Calculator/`)** | Very Low | Low | `wrangler.jsonc` `run_worker_first` is case-sensitive on exact lowercase strings; all canonical links and lowercase/trailing-slash paths return HTTP `301`. Optional Cloudflare Redirect Rule can normalize uppercase legacy hits at the edge. |
| **`public/_headers` emits HSTS + `upgrade-insecure-requests`** | Low | Low | Expected and desirable on live HTTPS `https://promptbill.online/`; only noteworthy in local HTTP `wrangler dev`. |
| **Missing `RESEND_API_KEY` or `PROMPTBILL_VOTE_SECRET` in Worker env** | Unknown *(external)* | Medium | `/api/contact` now honestly returns `503 unconfigured` instead of faking `ok: true`. Verify Worker secrets before re-applying. |

---

## 2. Rollback Plan

If any regression appears after merging `audit/adsense-compliance` into `main` and deploying to Cloudflare Workers:
1. **Instant Cloudflare Rollback:** In Cloudflare Dashboard → *Workers & Pages → `promptbill-online` → Deployments*, roll back to the previous known-good deployment (`97ad91e` baseline).
2. **Git Revert:** Revert the merge commit on `main` (without force-pushing) and redeploy.
3. **Zero Database Migration Risk:** Batches 1–5 introduced **no** D1 schema mutations, **no** paid services, **no** Cron Triggers, and **no** changes to disabled email/webhook alert workers.

---

## 3. Pre-Deploy & Post-Deploy Gate Checklist

### Before Merging / Deploying (Batch 6)
1. Owner reviews PR diff (`97ad91e..HEAD` on `audit/adsense-compliance`).
2. Owner completes **Mandatory** items in [ADSENSE-OWNER-ACTION-CHECKLIST.md](ADSENSE-OWNER-ACTION-CHECKLIST.md) (especially checking the prior rejection notice in AdSense Policy Center and deciding on optional legal operator identity disclosures).
3. Explicit owner approval to merge `audit/adsense-compliance` → `main` and deploy.

### Immediately After Deploying Live (Before Requesting AdSense Review)
1. `curl -sI https://promptbill.online/deals` → `301`, `Location: https://promptbill.online/advertise`.
2. `curl -sI "https://promptbill.online/calculator?x=1"` → `301`, `Location: https://promptbill.online/?x=1#estimator`.
3. `curl -sI "https://promptbill.online/enquiry?ref=check"` → `301`, `Location: https://promptbill.online/advertise?ref=check#advertise-enquiry-form`.
4. `curl -sI https://promptbill.online/api/og/race` → `200`, `Content-Type: image/png` (`1200×630`).
5. `curl -s https://promptbill.online/ads.txt` → exact `google.com, pub-5043922092324792, DIRECT, f08c47fec0942fa0`.
6. Check live `/pricing`, `/privacy-policy`, `/playground` (Turnstile loads cleanly with 0 CSP errors), `/contact` (real delivery to `contact@`), and Consent banner (accept/withdraw/re-accept).
7. **Do NOT turn on live ads until Google-certified IAB TCF CMP (TCF ID 300) and US States messaging are published inside AdSense.**
