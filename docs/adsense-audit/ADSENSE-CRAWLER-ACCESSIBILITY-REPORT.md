# PromptBill Online — Crawler Accessibility & Indexing Report (Batch 4)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance`
- **Date:** `2026-12-25`
- **Scope:** `robots.txt`, `sitemap.xml`, `ads.txt`, `llms.txt`, canonical host consistency, static HTML completeness, user-agent vs. real crawler verification limits, and Cloudflare dashboard owner actions.

---

## 1. Static Export & Local Worker Artifact Validation

| Artifact | Status (Local `out/` & `wrangler dev`) | Findings & Details |
| --- | --- | --- |
| **`/robots.txt`** (`src/app/robots.ts`) | **`PASS`** | Removed obsolete `Google-Display-Ads-Bot` `/news` block. Now `Google-Display-Ads-Bot`, `Mediapartners-Google`, and `AdsBot-Google` share identical rules: `Allow: /`, `Allow: /api/og/`, `Disallow: /admin`, `/admin/`, `/api/admin/`, `/api/`. `Sitemap: https://promptbill.online/sitemap.xml`. |
| **`/sitemap.xml`** (`src/app/sitemap.ts`) | **`PASS`** | **1,356** unique canonical URLs (`audit:search`: **`0` issues**). Removed redirected `/enquiry` and kept `/deals`/`/calculator` excluded; **added** public changelog `/updates`. All 4 private workspace pages (`/dashboard`, `/watchlist`, `/alerts`, `/workloads`) are excluded and carry `noindex, follow`. |
| **`/ads.txt`** (`public/ads.txt`) | **`PASS`** *(syntax/file)* / `UNVERIFIED` *(AdSense dashboard)* | Exact content: `google.com, pub-5043922092324792, DIRECT, f08c47fec0942fa0` (`59` bytes, `HTTP 200`, `text/plain; charset=utf-8`). Owner must verify `"Authorized"` status in AdSense dashboard. |
| **`/llms.txt` & `/llms-full.txt`** | **`PASS`** | Updated `/calculator` references to canonical `https://promptbill.online/#estimator` (zero links to redirected stubs). |
| **Redirect Stubs / Soft 404s** | **`PASS`** *(local Worker)* | `/deals`, `/calculator`, `/enquiry` deleted from static export (`noStub_*.html: true`) and return real **HTTP `301`** via Worker `redirects.ts`. Zero broken links (`brokenLinkPages: 0`). |
| **Yandex Verification File** | **`PASS`** *(preserved)* | `yandex_c258e7a184a6e3dc.html` intentionally retained (the sole `zeroInboundCount: 1` file in `ADSENSE-ROUTE-INVENTORY.json`). |
| **Static HTML Completeness** | **`PASS`** | All `1,356` sitemap pages contain full server-rendered HTML, unique `<title>` and `<meta name="description">`, single `<h1>`, matching self-canonical URL, and valid JSON-LD (`audit:search`: `0` issues). |

---

## 2. Canonical Host & Route Inventory Comparison (Batch 3 → Batch 4)

| Metric | Batch 3 (`7c7b0b8`) | Batch 4 (`5cad5ee`) | Delta / Explanation |
| --- | --- | --- | --- |
| `sourcePageFiles` | `53` | **`50`** | `-3` (removed `/deals`, `/calculator`, `/enquiry` HTTP-200 stubs) |
| `exportedHtmlFiles` | `1,366` | **`1,363`** | `-3` (removed stub HTML files) |
| `sitemapUrls` | `1,356` | **`1,356`** | `0` net (`-/enquiry`, `+/updates`) |
| `brokenLinkPages` | `0` | **`0`** | Clean |
| `zeroInboundCount` | `3` | **`1`** | Only `yandex_c258e7a184a6e3dc.html` remains (domain verification file) |
| `low_main_content_words` | `5` | **`2`** | Removed 3 stubs; remaining 2 are `/updates` (changelog shell) & Yandex file |
| `workspace` `noindex` | `0 / 5` | **`4 / 5`** | `/dashboard`, `/watchlist`, `/alerts`, `/workloads` now `noindex, follow` |
| `selfComparePairs` / `reversedDuplicatePairs` | `0 / 0` | **`0 / 0`** | Clean across all 300 `/compare/[slug]` pages |

---

## 3. User-Agent Simulation vs. Genuine Google Crawler Traffic

- **Important limitation:** Local static-export checks and `curl` / Playwright checks can only verify **application-level responses** (`robots.txt`, HTTP status codes, HTML completeness, headers, redirects). They **cannot** verify how Cloudflare Edge WAF, Bot Fight Mode, or Super Bot Fight Mode treat **genuine Google crawler IPs/ASNs** (`Mediapartners-Google`, `AdsBot-Google`, `Google-Display-Ads-Bot`, `Googlebot`).
- **Do not weaken security indiscriminately:** Do not disable bot protection globally or allowlist spoofed user-agent strings. Instead, verify in Cloudflare Dashboard that verified bots (reverse-DNS/ASN-verified Google crawlers) are not challenged.

---

## 4. Required Cloudflare Dashboard Owner Actions

1. **`www.promptbill.online` Canonical Redirect:** Add DNS record / Redirect Rule redirecting `https://www.promptbill.online/*` → `https://promptbill.online/*` (HTTP `301`).
2. **Always Use HTTPS:** Confirm *SSL/TLS → Edge Certificates → Always Use HTTPS* is **On**.
3. **Genuine Google Crawler Access:** Check *Security → Bots / WAF Events* for any challenged or blocked requests from verified Google crawlers (`Mediapartners-Google`, `AdsBot-Google`, `Google-Display-Ads-Bot`, `Googlebot`).
4. **Live Header Check Post-Deploy:** Confirm `curl -sI https://promptbill.online/pricing` and `/deals` return the expected CSP/HSTS headers and HTTP `301` redirect after deployment (and run a CSP smoke test on live `/playground` Turnstile widget).
