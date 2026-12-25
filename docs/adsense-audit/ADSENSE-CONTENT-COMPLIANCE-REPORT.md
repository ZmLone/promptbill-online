# PromptBill Online — Content Policy & Intellectual Property Compliance Report (Phase I)

- **Repository:** `ZmLone/promptbill-online`
- **Branch:** `audit/adsense-compliance`
- **Date:** `2026-12-25`
- **Scope:** Google Publisher Policies, Google Publisher Restrictions (`RES-01`), UGC/Playground/shared URLs/external links, and IP/licensing attribution audit.

---

## 1. Review of Flagged Catalog Entries (`RES-01` — 10 Active Entries)

Batch 1 flagged `8` entries and the expanded Batch 2/3 scan (`uncensored`, `abliterated`, `nsfw`, `jailbreak`, `exploit`, `hack`, `malware`, `porn`, `erotic`, `casino`, `gambling`, `drug`, `weapon`, `heretic`) identified **`10` active catalog models**. Each was inspected individually in `src/data/models.json`:

| Slug | Name | Provider | Matched Term | Classification | Assessment & Action |
| --- | --- | --- | --- | --- | --- |
| `gpt-5-6-cyber` | GPT-5.6 Cyber | OpenAI | `exploit` | **Neutral technical** *(cleaned internal TODO)* | Legitimate cybersecurity model listing referencing authorized vulnerability research. **Fixed leaked internal reviewer TODO** in `notes` (`"review official API pricing and benchmarks before publishing"` → factual description). **Not prohibited.** |
| `llmgateway-providers-morph-ergo-1-0-abliterated` | Amazon Ergo Abliterated (morph) | Amazon | `abliterated` | **Demand restriction note (`RES-01`)** | Third-party gateway listing name describing standard weight-modification terminology; factual agentic coding summary. Not prohibited; no links to illegal content. |
| `nano-gpt-lyber-ling-3-1-flash-abliterated` | Ling 3.1 Flash Uncensored (Lyber) | InclusionAI | `uncensored` | **Demand restriction note (`RES-01`)** | Neutral technical MoE listing via NanoGPT. Not prohibited. |
| `nano-gpt-tee-inkling-2-mini-uncensored` | Inkling 2 Mini Uncensored TEE | Stealth | `uncensored` | **Demand restriction note (`RES-01`)** | Neutral TEE multimodal reasoning listing. Not prohibited. |
| `nano-gpt-tee-gemma4-31b-heretic` | Gemma 4 31B Heretic TEE | Google | `uncensored` | **Demand restriction note (`RES-01`)** | Neutral TEE listing name referencing modified Gemma 4 weights. Not prohibited. |
| `nano-gpt-routerhub-glm-5-3-flash-uncensored-roleplay` | GLM 5.3 Flash Uncensored Roleplay | Z.ai | `uncensored` | **Demand restriction note (`RES-01`)** | Factual creative-writing variant label; no explicit sexual or harmful descriptions. Not prohibited. |
| `nano-gpt-routerhub-qwen4-uncensored-roleplay` | Qwen4 Uncensored Roleplay | Stealth | `uncensored` | **Demand restriction note (`RES-01`)** | Factual roleplay variant label; no explicit sexual or harmful content. Not prohibited. |
| `nano-gpt-routerhub-qwen4-abliterated` | Qwen4 Abliterated | Stealth | `abliterated` | **Demand restriction note (`RES-01`)** | Neutral technical listing. Not prohibited. |
| `nano-gpt-routerhub-gemma-4-26b-uncensored` | Gemma 4 26B Uncensored | Google | `uncensored` | **Demand restriction note (`RES-01`)** | Neutral technical listing. Not prohibited. |
| `nano-gpt-heabsy-qwen4-35b-a3b-unc-fast` | Qwen4 35B A3B Uncensored Fast by Heabsy | Stealth | `uncensored` | **Demand restriction note (`RES-01`)** | Neutral high-speed coding variant listing. Not prohibited. |

**Conclusion:** None of the 10 entries contain illegal content, sexual/CSAE content, hate speech, violence, malware distribution, pirated software, or instructions to commit harm. They remain published accurately with factual technical copy (no unnecessary censorship). Automated ad-demand filters could reduce bidding on pages featuring terms like `"uncensored"`/`"abliterated"` (`PUBLISHER_RESTRICTION`, **not** a policy violation).

---

## 2. Batch 2 Owner Decision: Superseded Free Offer

- `nano-gpt-arnict-sillying-beta` (`Superseded`, `$0.00 / $0.00`): Retained per owner's Batch 2 decision (no deletion/redirect). Updated [src/app/cost/[slug]/page.tsx](file:///home/antigravity/ZmLone/promptbill-online/src/app/cost/%5Bslug%5D/page.tsx) to render a prominent amber **Historical free offer (Superseded)** warning banner and rewrite `summaryText` so it is **never presented as currently available**.

---

## 3. Playground, User-Generated Content & Shared URLs

- **Community upvotes (`/api/votes`):** Numeric counters only — zero free-text comments, avatars, usernames, or publicly rendered user strings.
- **LLM Playground (`/playground`):** Outputs remain private to the requesting browser session (never saved to a public database, never indexed, never shared by public URL). Added a neutral **Data Processing & Acceptable Use** section directly beneath the playground widget reminding visitors that prompts are sent to Google Gemini or OpenRouter only on submission and asking them not to submit sensitive personal data, credentials, or unlawful material.
- **Shared calculator URLs (`src/lib/calculatorShare.ts`):** Encode numeric workload specs and model slugs only — no user prompts, emails, or BYOK API keys.
- **External links & embeds:** No third-party ad iframes, tracking pixels, or embedded user videos found. External links point to official provider docs, OpenRouter metadata, Google privacy/opt-out pages, `github.com/ZmLone/promptbill-online`, and X/Twitter share intent on user click.

---

## 4. Intellectual Property, Licensing & Attribution Audit

| Asset / Dependency | License / Basis Verified | Attribution / Disclosure | Status / Risk |
| --- | --- | --- | --- |
| **`@lobehub/icons` (`^6.21.0`)** | **MIT** (verified in `node_modules/@lobehub/icons/package.json`) | Disclosed in `/terms`. Note: underlying company marks/logos inside the icon set belong to their respective trademark holders (OpenAI, Anthropic, Google, Meta, etc.) and are used nominatively solely for identification/comparison. | `PASS` *(with nominative trademark non-affiliation notice in `/about` & `/terms`)* |
| **`lucide-react` (`^0.469.0`)** | **ISC** (verified in `node_modules/lucide-react/package.json`) | Disclosed in `/terms`. | `PASS` |
| **Inter font (`src/app/inter.woff2`)** | **SIL Open Font License 1.1** (verified in `src/app/inter-LICENSE.txt`) | Disclosed in `/terms`. | `PASS` |
| **Pricing & Leaderboard JSON-LD `license`** | `https://creativecommons.org/licenses/by/4.0/` (CC BY 4.0) emitted on `/pricing` and `/leaderboard` | Disclosed in `/terms` for PromptBill's original structured compilation metadata (does not claim ownership over third-party provider trademarks or raw provider specs). | `PASS` *(scope clarified in `/terms`)* |
| **Custom inline SVGs (`EnquirySketch`, `icon.svg`) & app icons** | First-party repository assets under `public/` | No third-party stock screenshots or unlicensed illustrations detected. | `PASS` |
| **Catalog descriptions & benchmark data** | Original pricing-engine tables, workload scenarios, and factual summaries + explicit source citations | 52 primary official docs + 271 secondary feeds cited; 204 benchmark / 234 speed uncited entries labeled `Estimated`. | `PARTIAL` *(ongoing source backfill tracked in `ADSENSE-CONTENT-QUALITY-REPORT.md`)* |
| **`Organization.sameAs`** | Cleaned in `src/app/layout.tsx` & `src/lib/seoSchemas.ts` | Removed generic `https://dev.to`, unverified `https://dev.to/zmlone`, and legacy `tokenledger` link. Only verified `https://github.com/ZmLone/promptbill-online` remains. | `PASS` |

*No licenses, trademark permissions, or third-party endorsements were fabricated.*
