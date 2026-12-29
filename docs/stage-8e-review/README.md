# Stage 8E · Precision editorial, research and trust review

The founder-authorized scope is 11 page templates and 14 rendered documents. The comparison baseline was main at `e2803b117dbe907aa494a694d511850c35cbc065`, after the owner merged PR #55. The Workers build on that baseline passed. The branch is `design/stage-8e-editorial-research-trust`.

## Page inventory and screenshots

Each link shows baseline and Stage 8E at desktop and mobile sizes, with both requested theme preferences. The legacy baseline remains light on these pages when the browser requests dark mode. The full evidence archive also includes individual screenshots and unabridged captures. The last code change affected link prefetch behavior. The captures show the same rendered design from the visual checkpoint.

| Page | Screenshot comparison |
|---|---|
| /methodology | [Methodology](screenshots/methodology.webp) |
| /best/coding-llms | [Coding category](screenshots/best-coding-llms.webp) |
| /best/cheapest-rag-models | [RAG pricing category](screenshots/best-cheapest-rag-models.webp) |
| /best/high-context-models | [Context category](screenshots/best-high-context-models.webp) |
| /best/reasoning-llms | [Reasoning category](screenshots/best-reasoning-llms.webp) |
| /best-llms-for-coding | [Coding guide](screenshots/best-llms-for-coding.webp) |
| /best-open-weight-llms | [Open-weight guide](screenshots/best-open-weight-llms.webp) |
| /cheapest-llms-for-classification | [Classification guide](screenshots/cheapest-llms-for-classification.webp) |
| /fastest-llms-tokens-per-second | [Throughput guide](screenshots/fastest-llms-tokens-per-second.webp) |
| /about | [About](screenshots/about.webp) |
| /advertise | [Advertise](screenshots/advertise.webp) |
| /contact | [Contact](screenshots/contact.webp) |
| /privacy-policy | [Privacy policy](screenshots/privacy-policy.webp) |
| /terms | [Terms](screenshots/terms.webp) |

## Design and preservation

- Shared editorial navigation, footer, breadcrumb, page heading and responsive reading grid use the existing Precision tokens and theme preference. Article text, evidence, rankings and footer links are rendered into the static HTML.
- Methodology and legal pages use anchored contents and a comfortable reading width. Ranked and legal tables keep their sequence, values and links, with named keyboard-scroll regions for narrow screens.
- Research context explains existing ranking measures and caveats. The catalog, scoring, pricing precision, licensing filters, entry order and schema generation stay on their original paths.
- Contact uses editable multiline text and browser validation. Enquiry focuses its first invalid field. Both retain the endpoint, payloads, honeypot, pending state, error retry and response announcements. The Advertise fragment and privacy controls remain available.
- The workspace and generated cost/tier families are outside this delivery. The production infrastructure, Worker contracts, ad settings and paid-service gates remain at the baseline.

## Verification

| Check | Result |
|---|---|
| Production export | 1,373 prerender entries. 1,365 exported HTML documents, matching the baseline inventory. |
| TypeScript and ESLint | Passed. ESLint reported eight existing warnings and zero errors. |
| Regression suite | 259 checks passed. The temporarily bundled tokenizer test could not resolve a dynamic import from outside the checkout. All four tokenizer checks passed when run directly from source, including the affected test. |
| Audits | Catalog, search, visibility, structured data, comparison quality, comparison registry and duplicates completed successfully. |
| Responsive layouts | 224 passing Chromium cases across 14 pages, both themes, and eight widths from 320px to 1920px. The initial run hit screenshot and theme-wait timeouts in three page-theme combinations. The retry passed all eight widths for each affected combination and completed the missing captures. After the final prefetch change, all 64 responsive cases on the four affected guides passed again. |
| Accessibility | 28 axe WCAG A/AA checks with zero reported violations within the editorial surface. Playwright also exercised keyboard navigation, focus restoration and section links. The automated scan has limited coverage of interactive states. |
| Browser and local Worker | Theme continuity including Back after a section link, enquiry 301 with query and anchor, JavaScript-disabled reading and 404, and both forms with validation, mocked rate-limit feedback, retry and mocked success. Consent rejection, acceptance and withdrawal were tested with external traffic intercepted. |
| SEO and legal | Exported routes, titles, descriptions, H1s, canonicals, JSON-LD and historical comparison links match. The existing Pricing History WebPage and Dataset dates advance with the UTC build date and were checked against both exports. All 302 pair routes remain present. Exact Privacy Policy and Terms article text and links match. Ranking rows and data are unchanged. Sitemap, robots.txt, ads.txt and headers match byte-for-byte. |
| Cloudflare | The baseline main build and the visual checkpoint `cf3f756` passed their Workers build checks. See the pull request for the check on the current head. |

The browser checks also caught two issues that were corrected. Fragment links now keep the route in browser history when navigating back. Dark search, table and disclosure colors now use Precision tokens, and inline links have an underline. The 404 boundary stays small, and editorial HTML does not reference the homepage entry script.

Final source checkpoint `3e0cc20` disables automatic prefetch on model and provider table links in four standalone guides. All four guides’ model links navigated successfully in both themes. Main advanced to `38e8f3a` after the comparison baseline was captured. The intervening commit modified the pending admin registry. Git's merge check reported no conflicts. The measurements below use the pinned Stage 8E baseline to keep the comparison reproducible.

## Founder visual review

- Review the mobile and desktop pairs in both themes. Check the search field, menu and footer, section destinations and comfortable reading widths.
- Inspect the compact research tables, workload assumptions, unavailable values, provenance links and horizontal scrolling on mobile.
- Review the Contact and Advertise form layouts and feedback. Confirm that the enquiry link reaches the form and the privacy controls remain discoverable.
- Compare the long methodology, research and legal captures for heading rhythm, line wrapping and page spacing.

The founder visually approved all 14 pages on draft PR #56 at `385768ae4173c66fa56b72be82a273902884c03f`. The founder also authorized the final release verification. Stage 8D live smoke remains **UNVERIFIED** due to the workspace's earlier connection block. Stage 8E evidence comes from local Chromium, static exports, a local Worker and the GitHub preview check. Form deliveries were mocked.

## Performance

Numbers show baseline → release. Browser data are medians of three cold Chromium runs per route with fresh desktop contexts, served from local static exports. Transfer totals are uncompressed local measurements, while the HTML script column uses gzip. Browser timing on localhost varies with rendering and scheduling.

| Route | Next First Load JS (kB) | HTML-linked gzip JS (KiB) |
|---|---:|---:|
| `/methodology` | 128 → 125 | 172.3 → 169.8 |
| `/best/coding-llms` | 128 → 125 | 172.3 → 169.8 |
| `/best/cheapest-rag-models` | 128 → 125 | 172.3 → 169.8 |
| `/best/high-context-models` | 128 → 125 | 172.3 → 169.8 |
| `/best/reasoning-llms` | 128 → 125 | 172.3 → 169.8 |
| `/best-llms-for-coding` | 128 → 125 | 172.3 → 169.8 |
| `/best-open-weight-llms` | 128 → 125 | 172.3 → 169.8 |
| `/cheapest-llms-for-classification` | 128 → 125 | 172.3 → 169.8 |
| `/fastest-llms-tokens-per-second` | 128 → 125 | 172.3 → 169.8 |
| `/about` | 128 → 125 | 172.3 → 169.8 |
| `/advertise` | 131 → 128 | 175.2 → 172.8 |
| `/contact` | 130 → 128 | 174.8 → 172.4 |
| `/privacy-policy` | 128 → 125 | 172.2 → 169.8 |
| `/terms` | 128 → 125 | 172.3 → 169.8 |

| Route | Cold all / JS transfer (KiB) | DOM ready (ms) | LCP (ms) | CLS | Search result after input (ms) |
|---|---:|---:|---:|---:|---:|
| `/best-llms-for-coding` | 2130.7 → 1069.7 / 617.4 → 429.5 | 814 → 813 | 1012 → 616 | 0.005 → 0.001 | 146 → 151 |
| `/contact` | 842.4 → 858.2 / 471.0 → 456.1 | 411 → 348 | 532 → 392 | 0.007 → 0.000 | 92 → 92 |
| `/methodology` | 745.3 → 761.4 / 445.9 → 429.5 | 811 → 600 | 968 → 752 | 0.000 → 0.000 | 169 → 153 |
| `/privacy-policy` | 727.4 → 741.0 / 442.1 → 425.2 | 383 → 410 | 480 → 512 | 0.000 → 0.000 | 141 → 155 |

The baseline export was 293,165,927 bytes across 3,269 files. The release export is 293,532,758 bytes across 3,271 files.

The standalone coding guide exposed a prefetch regression during the recheck. In the candidate, the median transfer for prefetched route payloads was 684.7 KiB. After disabling automatic prefetch for model and provider table links across the four standalone guides, that median was 82.8 KiB. The targeted browser check recorded zero speculative model or provider payload requests while keeping the model links functional. Baseline prefetch varied across runs, so the request-level verification complements the transfer medians.

HTML-linked compressed JavaScript fell by about 2.4–2.5 KiB per page. On the measured contact, methodology and privacy pages, overall cold transfer rose by about 14–16 KiB. Local CSS transfer increased by about 33 KiB with the editorial and design-system styles, partly offset by smaller HTML and JavaScript. The total export grew by about 0.125%. Privacy Policy showed a 32 ms median LCP increase in the final local run. These measurements are local samples, with no production field data.

The responsive and accessibility results cover the visual checkpoint. The last prefetch change was checked with a new full export and targeted link, layout, SEO and audit runs.

## Final release verification baseline

The founder authorized the final release gate for [PR #56](https://github.com/ZmLone/promptbill-online/pull/56). GitHub reported a successful Cloudflare Workers preview on `1c37e0ff6908e76742502eec2f823b0a2cdbe122`. The local release checks use merge tree `055edb696a3dd13c3dc8e6d637b6d28f107e1cd617`, combining that approved revision with main `38e8f3abba063e8da208cc0fb57a4a820eb9b6d2`. Only documentation changes after the approved revision are part of this record.

The only intervening main commit refreshed the admin pending registry. The queue grew from 59 to 67 entries, with 11 additions, three removals and 49 updates. The admin chunk import and export verification passed. The duplicate audit flags the pending `qwen-plus` new-model candidate because the live catalog already contains that slug. The existing admin bulk-approval path excludes flagged candidates, individual approval requires an override and server-side catalog validation rejects duplicate slugs. This is a pending-entry approval issue. The live catalog, published comparison registry and admin code match main. The queue requires separate review before the flagged item can be published.

Production smoke remains **UNVERIFIED**. The Cloudflare check covers a branch preview, and the browser checks use local assets and mocked submissions. The release verdict and current check status are recorded on PR #56. Merge and deployment require separate authorization.
