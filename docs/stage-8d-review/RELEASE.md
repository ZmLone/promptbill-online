# Stage 8D release verification

The founder approved the design across all 17 routes at `ecbb49cff82382f0c46a1ed08372e89e90ae1c77` and accepted the trade-offs in the [performance review](PERFORMANCE.md).

When final verification began, GitHub showed that the owner had already merged PR #54 on 2026-12-27 at 16:25 UTC. The former feature branch had been deleted. The merge is `3fa5d450ea77d6868722feebb053cef088a74a6a` and its first parent is `96e2f9ea42dcba0c0dbf3229db1e388c868c1742`. The approved revision is its second parent and their file trees are identical. The checkout therefore contains the approved code with no intervening source changes. [PR #54](https://github.com/ZmLone/promptbill-online/pull/54)

## Cloudflare checks

GitHub reports that **Workers Builds: promptbill-online** succeeded for the approved PR preview (build `75a0e2b7-bb17-4612-8ccf-dece2f3c2b63`). The main-branch Workers build check also succeeded for `3fa5d45` (build `e0fe3e79-20a4-4efc-a2b1-715ff378e281`), along with the warm-cache and IndexNow workflow checks. [PR checks](https://github.com/ZmLone/promptbill-online/pull/54/checks) · [Merge commit](https://github.com/ZmLone/promptbill-online/commit/3fa5d450ea77d6868722feebb053cef088a74a6a)

The local preview ran with Wrangler and local asset bindings only. It served all 302 published comparisons with HTTP 200, exact canonicals, and the expected asset security headers. Local checks also verified the calculator redirect, API noindex headers, and the Playground's validation of an empty request before inference. The Worker compliance suite covers HTTPS-only HSTS behavior.

## Release checks

| Check | Result |
| --- | --- |
| Production static export | 1,373 prerender entries completed and the static export succeeded. |
| TypeScript and ESLint | TypeScript passed. ESLint passed with eight existing warnings after excluding generated local Wrangler scratch files. |
| Automated regressions | 259 passed, including pricing, comparison, consent, ads and Worker compliance. |
| Repository audits | Catalog, search, visibility, structured data, comparison quality, comparison registry and duplicates passed. |
| Redesigned routes | 68 layout checks covered all 17 routes at 390 and 1440 px in both themes, with zero layout or browser errors. |
| Calculator workflows | 19 browser workflows passed, including calculation and JSON export parity against pre-Stage 8D, CSV and share links, saved workloads, first-party pricing, and keyboard and theme behavior. Canonical libraries and catalog data match pre-Stage 8D main. |
| Root 404 | A missing path returned the custom 404 at both widths with JavaScript enabled and disabled. Its Tools link works. Playground, LLM Selector and Image Cost retain the small 404 boundary without the Home entry script. |
| SEO | All 1,365 HTML files preserve route inventory, checked metadata, H1s, JSON-LD and historical comparison links. Two existing Pricing History JSON-LD timestamps advanced with the UTC build date and were verified individually. All 302 comparison pages retain exact canonicals. |
| Security and AdSense | The sitemap, robots.txt, ads.txt and static security headers are byte-identical to pre-Stage 8D main. The Worker, consent and AdSense sources match. Browser checks confirmed persistent rejection and no analytics or ad requests before consent. The export contains zero live ad elements. |

## Live production smoke test

**UNVERIFIED.** The closure review could not reach `promptbill.online` from the workspace. The proxy rejected HTTPS CONNECT, and Chrome reported a tunnel connection error. The review received no origin response. The successful Cloudflare main build and PR preview checks establish build status. Live behavior and the revision serving production traffic still need verification.

## Verdict and limits

**PASS.** The release checks passed for the exact approved code. GitHub had already marked PR #54 merged, so changing its review status no longer applies. This verification used a local Worker and mocked Playground interactions. Live inference, provider credentials, production persistence and the live site were outside the test scope. The founder-accepted performance results remain in the [performance report](PERFORMANCE.md). Stage 8E awaits explicit authorization.
