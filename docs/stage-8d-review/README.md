# Stage 8D implementation and founder review

The founder approved all 17 routes at `ecbb49c` and accepted the documented performance trade-offs. See the [release verification](RELEASE.md) for the merge record and final checks.

Stage 8D moves Tools and Playground into Precision and completes the content redesign of the existing Pricing and Dashboard pilots. The comparison baseline is main at `96e2f9ea42dcba0c0dbf3229db1e388c868c1742`. Stage 8C shipped through PR #53 at `a9b6141`, with deployment confirmed by the founder.

## What changed

- Tools groups the existing 13 tools by job. Calculator workspaces put inputs beside results on wide screens and stack them on narrow screens. Result summaries, breakdowns, evidence, exports and guides stay close to the relevant workload. Wide tables scroll independently and can receive keyboard focus.
- Playground puts configuration, conversation, usage and feedback in the same workspace. Model selection, configuration limits, threading, Turnstile, rate limiting and Worker contracts still use the existing implementation.
- Pricing keeps the existing catalog table and attribution with a clearer heading, navigation and methodology. Dashboard distinguishes estimated spend from unavailable pricing and keeps on-device workloads, watchlists and activity.
- Calculator engines, endpoint modes, modality checks, rates, presets and shortcuts, saved workloads, share parameters, CSV and clipboard operations retain their existing behavior. Token Counter, Cache & Batch, Routing Simulator and Playground use the canonical formatter for displayed token rates where previous rounding obscured precision.
- Agent + RAG and Rate Limit controls were clipped at narrow widths in the recovered implementation. The final layout constrains the calculator column and scrolls detailed tables inside the viewport. Visual review also caught low contrast in the selected Agent + RAG preset description. The presets now use a readable selected state with `aria-pressed`, and the Rate Limit heading precedes its export controls. Dashboard now reports when no saved workloads have pricing. No mathematical defect was identified.

## Before and after

Each sheet covers the full 17-route inventory. The main build is on the left and the Stage 8D build is on the right. Review captures show the initial viewport. Both builds were given the same system theme preference. The legacy shell can therefore appear light in a dark-mode capture.

| Viewport | Light | Dark |
| --- | --- | --- |
| Desktop · 1440 px | [Before and after](1440-light.webp) | [Before and after](1440-dark.webp) |
| Mobile · 390 px | [Before and after](390-light.webp) | [Before and after](390-dark.webp) |

## Founder visual review

- Review Tools discovery and navigation, breadcrumb clarity, and mobile menu and theme continuity across Pricing, Dashboard and Playground.
- Compare the input and result hierarchy in Cache & Batch, Agent + RAG, Rate Limit and the multimodal calculators. Check narrow-screen density and the keyboard-scrollable breakdowns.
- Review Playground configuration, conversation and usage in both themes. Verify that Pricing methodology and Dashboard estimate availability are clear at a glance.

## Verification

| Check | Result |
| --- | --- |
| Repository regressions | 259/259 tests across 47 files. Includes canonical pricing and calculators, URL and export contracts, discovery, modality and registry checks, Worker compliance and all nine design-system tests. |
| TypeScript and ESLint | Passed. ESLint reported eight existing warnings and zero errors. Both static builds reported the same five application lint warnings. |
| Production static export | Both builds completed all 1,373 prerender entries. |
| Responsive Chromium | 204/204 layouts across all 17 routes at 320, 390, 768, 1024, 1440 and 1920 px in light and dark. No document overflow, clipped controls or unexpected console and page errors. Separate 68/68 baseline captures. |
| Interaction tests | 19/19 workflows passed, with no unexpected console or page errors. |
| Catalog and sitemap | 323 published catalog models, zero validation errors, three existing catalog warnings. All 1,358 sitemap URLs passed the search audit. |
| Visibility and structured data | Zero errors and zero unreachable orphans. The 14 existing free-tool rich-result eligibility notes remain. |
| Comparisons and duplicates | Quality, registry and duplicate audits passed. 302 published pairs, zero retired, zero blocking pending duplicates. Comparison quality output is identical to main, including 10 pairs with missing pricing and 26 cross-modality pairs. |
| SEO and release guards | All 1,365 HTML files retain their checked metadata, H1, canonical URLs, JSON-LD and historical comparison links. Sitemap, robots, ads.txt and static headers match main byte for byte. Zero live ad elements in the export. |

The interaction suite compared default calculation and JSON export results with main for all 13 tools. It exercised CSV downloads, clipboard share restoration, decimal cache and batch inputs, zero traffic, unavailable model fallback, saved workloads, Dashboard persistence, official endpoint pricing, scroll-region keyboard support, theme continuity and route isolation.

Worker, registry, catalog, ad, consent and workflow sources match main. Worker tests exercise the existing `/calculator` redirect, security headers and ad suppression. The final browser suite used local Chromium and deterministic Playground responses for successful usage, follow-up, rate-limit and verification states. Live Turnstile and real provider inference are outside this evidence.

## Performance and route inventory

The [final performance review](PERFORMANCE.md) measures main, this original visual-review build, and the updated draft after isolating the 404 assets. The figures below describe the original draft so the visual-review measurements remain reproducible.

First Load JS is the rounded Next.js build estimate. The local JS-transfer column uses the median of the four screenshot conditions with browser caching disabled and external requests suppressed. The transfer count includes JavaScript loaded through shared navigation and other local assets. It does not measure real-user latency.

| Route | First Load JS before | First Load JS after | Local JS transfer before | Local JS transfer after |
| --- | ---: | ---: | ---: | ---: |
| `/tools` | 128 kB | 128 kB | 520.2 kB | 521.4 kB |
| `/tools/llm-selector` | 179 kB | 179 kB | 649.1 kB | 968.4 kB |
| `/tools/token-counter` | 172 kB | 171 kB | 975.5 kB | 975.8 kB |
| `/tools/routing-simulator` | 169 kB | 168 kB | 1063.3 kB | 975.8 kB |
| `/tools/cache-batch-calculator` | 173 kB | 171 kB | 912.3 kB | 983.2 kB |
| `/tools/budget-margin-calculator` | 175 kB | 173 kB | 975.5 kB | 983.2 kB |
| `/tools/agent-rag-calculator` | 175 kB | 172 kB | 975.5 kB | 697.0 kB |
| `/tools/rate-limit-calculator` | 179 kB | 177 kB | 912.3 kB | 746.3 kB |
| `/tools/self-hosting-calculator` | 176 kB | 173 kB | 975.5 kB | 983.2 kB |
| `/tools/embeddings-calculator` | 177 kB | 175 kB | 789.9 kB | 809.3 kB |
| `/tools/image-cost-calculator` | 175 kB | 173 kB | 723.3 kB | 809.3 kB |
| `/tools/video-cost-calculator` | 175 kB | 172 kB | 789.9 kB | 809.3 kB |
| `/tools/audio-voice-calculator` | 176 kB | 173 kB | 789.9 kB | 809.3 kB |
| `/tools/fine-tuning-calculator` | 177 kB | 175 kB | 789.9 kB | 809.3 kB |
| `/playground` | 128 kB | 130 kB | 724.5 kB | 797.8 kB |
| `/pricing` | 138 kB | 137 kB | 552.4 kB | 554.7 kB |
| `/dashboard` | 138 kB | 137 kB | 710.7 kB | 744.3 kB |

Shared First Load JS was **104 kB → 103 kB**. Static export files totaled **342,710,095 → 342,993,234 bytes** (+0.08%).

### Script delivery investigation

The local transfer increases warranted a cold-load trace on Playground, LLM Selector, Image Cost and Dashboard. Counting only scripts named by the exported HTML and gzip-compressing the files locally gave these figures.

| Route | Main | Stage 8D | Change |
| --- | ---: | ---: | ---: |
| Playground | 138.2 kB | 205.6 kB | +67.4 kB |
| LLM Selector | 187.9 kB | 208.6 kB | +20.7 kB |
| Image Cost | 184.0 kB | 202.0 kB | +18.0 kB |
| Dashboard | 167.0 kB | 166.7 kB | −0.3 kB |

The Precision shell adds shared navigation, theme, drawer and command-search code to routes that previously used the legacy shell. The new shell chunk accounts for about 13.7 kB of gzip-compressed script, and the static export groups other shared code differently. Traces also captured additional scripts after the document load, with different totals by route and viewport. The measured increase is concentrated on migrated routes and is the cost of using the existing full application shell. These figures use local static files and do not measure CDN compression or real-user loading times.
