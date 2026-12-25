# PromptBill Online — Static Export & Payload Performance Report (Batch 5)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance`
- **Baseline:** `97ad91e` (post-Stage 8B) / prior P03 reference (`303 MB`)
- **Current Build (`91164b5`):** **`340 MB`** (`out/`), **`1,371/1,371`** static pages, **`119s`** wall-clock `npm run build:next` (`12.5s` webpack compile).
- **Measurement Note:** No Lighthouse or Core Web Vitals field/lab scores were fabricated. All numbers below are direct local measurements from `npm run build:next`, `du -sh`, and `fs.statSync`.

---

## 1. Export Size Evolution (`303 MB` → `340 MB`)

| Stage / Reference | Total `out/` Size | Static Pages | Key Contributors |
| --- | --- | --- | --- |
| **P03 Batch 5** (`67bc6bd` in `docs/PROGRESS.md`) | `303 MB` | `~1,050+` | Reduced `out/compare` from `828 MB → 64 MB`. |
| **Batch 2** (`a16aa23`) | `334 MB` | `1,374` | Added pricing-engine 30-day tables & alternatives on 323 `/cost` pages, workload tables on 300 `/compare` pages, guides on 13 `/tools/*` pages, and static 300-pair directory on `/compare`. |
| **Batch 3** (`7c7b0b8`) | `340 MB` | `1,374` | Expanded `/privacy-policy`, `/about`, `/methodology`, `/terms`, `ConsentManager`, and trust disclosures across shells. |
| **Batch 4–5** (`91164b5`) | **`340 MB`** | **`1,371`** | Removed 3 HTTP-200 stubs (`-3` pages); added `public/og-card.png` (`52,938` B) & `public/_headers`. |

**Net growth vs. P03 (`+37 MB`, `+12.2%`)** is driven primarily by genuinely useful static HTML and Next.js RSC `.txt` payload growth across 1,246 dynamic model/cost/compare/alternatives pages (~`30–35 KB` average added value per page) and the Stage 8B redesign (`ProductionAppShell` across `/models`, `/models/[slug]`, and `/providers/[provider]`).

---

## 2. Measured `out/` Breakdown by Directory & Route Family

| Directory / Artifact | Disk Size | Notes |
| --- | --- | --- |
| `out/models` (323 detail pages + RSC) | `83 MB` | HTML `57.68 MB` (avg **`182.8 KB`**) + RSC `.txt` `23.71 MB` (avg **`75.2 KB`**) |
| `out/alternatives` (323 detail pages + RSC) | `83 MB` | HTML `54.89 MB` (avg **`174.0 KB`**) + RSC `.txt` `26.21 MB` (avg **`83.1 KB`**) |
| `out/compare` (300 pair + 15 provider + RSC) | `73 MB` | HTML `48.34 MB` (avg **`165.0 KB`**) + RSC `.txt` `20.42 MB` (avg **`69.7 KB`**) |
| `out/cost` (323 cost pages + RSC) | `58 MB` | HTML `35.94 MB` (avg **`113.9 KB`**) + RSC `.txt` `19.99 MB` (avg **`63.4 KB`**) |
| `out/providers` (28 provider hubs) | `6.8 MB` | Largest: `openai.html` (`490 KB`), `google.html` (`366 KB`) |
| `out/_next` (shared JS/CSS/font chunks) | `6.2 MB` | Shared JS = **`103 kB`** (`46.4 kB` + `54.2 kB` + `2.75 kB`) |
| `out/pricing` | `5.7 MB` | Largest: `price-history.html` (`1.93 MB`, RSC `1.46 MB`) |
| `out/tools` (13 calculators) | `5.4 MB` | Largest: `llm-selector.html` (`1.33 MB`, RSC `1.04 MB`) |
| `out/data` (split catalog JSON) | `4.8 MB` | Per-model JSON splits |
| `out/og-card.png` | `52 KB` | Branded `1200×630` PNG (replaced `icon-512.png`) |

---

## 3. Largest Individual HTML & RSC Files (Existing P11 Hub Payload Backlog)

| Route | HTML Size | RSC `.txt` Size | Cause |
| --- | --- | --- | --- |
| `/pricing/price-history` | `1,929,852 B` (`1.84 MB`) | `1,458,344 B` (`1.39 MB`) | Full serialized price-history timeline across catalog. |
| `/pricing` | `1,539,409 B` (`1.47 MB`) | `1,261,489 B` (`1.20 MB`) | Full catalog pricing matrix embedded in SSR HTML + RSC. |
| `/tools/llm-selector` | `1,333,520 B` (`1.27 MB`) | `1,041,336 B` (`0.99 MB`) | Full candidate model dataset serialized for client filtering. |
| `/compare` | `1,309,540 B` (`1.25 MB`) | `1,072,709 B` (`1.02 MB`) | Full catalog + 300-pair static directory. |
| `/models` | `865,102 B` (`0.82 MB`) | `523,401 B` (`0.50 MB`) | Stage 8B directory of 323 models. |

*(These hub payloads predate the AdSense audit and remain tracked as the existing **P11 hub payload optimization** follow-up — not altered in Batch 5 to avoid unrelated architectural churn or content loss.)*

---

## 4. First Load JS Comparison

| Route | Stage 8B Baseline (`docs/PROGRESS.md`) | Batch 5 (`91164b5`) | Delta |
| --- | --- | --- | --- |
| Shared across all routes | `103 kB` | **`103 kB`** | `0 kB` |
| `/` (Homepage) | `20.2 kB / 160 kB` | **`20.8 kB / 161 kB`** | `+0.6 kB / +1 kB` (`ConsentManager` + consent gating) |
| `/models` | `13.8 kB / 142 kB` | **`13.8 kB / 142 kB`** | `0 kB` |
| `/models/[slug]` | `15.8 kB / 158 kB` | **`16.0 kB / 158 kB`** | `+0.2 kB / 0 kB` |
| `/providers/[provider]` | `9.75 kB / 152 kB` | **`9.75 kB / 152 kB`** | `0 kB` |
| `/pricing` | — | **`2.34 kB / 138 kB`** | — |
| `/advertise` | — | **`3.41 kB / 130 kB`** | — |
| `/contact` | — | **`2.99 kB / 130 kB`** | — |

---

## 5. Recommendations (Non-Blocking Future P11 Optimization)

1. Move `/pricing/price-history`, `/pricing`, `/tools/llm-selector`, and `/compare` client filter datasets to lazy-fetched `/data/*.json` chunks (keeping concise SSR preview tables for SEO/HTML completeness) to shave `~3–5 MB` of duplicated HTML/RSC hub payloads.
2. Keep `public/og-card.png` static (`52 KB`) rather than adding runtime image generation.
3. Measure real Core Web Vitals (LCP/INP/CLS) in Google Search Console / PageSpeed Insights **after** live deployment rather than fabricating synthetic scores.
