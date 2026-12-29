# Model data implementation · 29 December 2026

[Requirements](requirements.md) · [all 323 records](coverage.csv) · [75 router field differences](router-differences.csv) · [initial research](README.md)

**Decision: continue evidence collection before production UI.** This update implements the data model and an offline projection. No live route, schema markup, robots, worker, deployment or paid settings changed. Counts below describe specific evidence, never whole-page approval.

## What changed

The requirements came first, then an audit against each page section. The baseline on the existing PR already had 97 text output limits, 36 nonempty sub-benchmark objects, 46 records with unit rates, 14 lifecycle references and 34 histories spanning multiple days. None of the 323 records had a release date. None of the 326 stored history entries included a source URL. Of the 34 potential charts, 18 mixed hosts. The audit also found zero speed records with verified provenance, conditions and an HTTPS reference.

The new data sits in [versioned files](../../src/data/modelProfiles) beside the catalog. The [projection](../../src/lib/modelProfile.mjs) separates publisher facts, gateway facts, router listings, specific hosts and calculated scenarios. No new large object enters the global client index. The main JSON now also contains 43 release dates and corrections to three Google lifecycle statuses. The PR changes 103 original model records in total across both passes.

| Question | What the draft can answer | Evidence still needed |
|---|---|---|
| Exact API and inputs | 229 unique router identities, 29 separate models.dev gateway listings, 66 provider specifications, 255 records with directional input/output evidence | Resolve 2 pairs sharing router IDs. Host limits stay scoped. A submission to a router is different from calling the model developer. |
| Availability | 43 provider release dates, 20 shutdown dates, 3 earliest dates, 4 Google forwarding rules, 11 withdrawn router listings | Match aliases at each provider. The [Google schedule](https://ai.google.dev/gemini-api/docs/deprecations) distinguishes routing, withdrawal and earliest possible shutdown. |
| Can my request fit? | 229 records with scoped output information, 38 provider usage-tier tables, 109 router reasoning settings, 28 example request bodies | Confirm limits, feature constraints, trial access and exact API versions on the rest. Examples are documentation-based and have not been sent to an API. |
| What will I spend? | 29 direct text tariffs, 99 native line items on 32 non-text records, 86 router batch listings, 44 listings with conditional pricing | Confirm billing increments, eligibility, rate changes, fees, currencies and gateway scope. Native lines price a selected billed quantity only. Multiple representations of a charge are alternatives. |
| Which host? | 210 route rows for 26 models, with tag, service tier, supported parameters, context, rates and router-reported uptime windows | Two route statuses require review. Two reported output limits exceed the developer cap. Retain both as evidence. No inferred regional or uptime guarantees. |
| Which model performs well? | 33 vendor-reported test results on 10 records, including [the GPT-5.4 family](https://openai.com/index/introducing-gpt-5-4-mini-and-nano/) and [embedding retrieval](https://openai.com/index/new-embedding-models-and-api-updates/) | Obtain comparable independent evaluations with version, setup and reuse rights. Legacy scores stay out of this projection. No cost per solved task from raw price alone. |
| What changed? | One historical price series from the two existing reviewed DeepSeek V3.2 revisions. 75 observed differences across 46 router listings are shown separately. | Repeated identical-scope captures, reviewer signoff and effective dates. [Router model data](https://openrouter.ai/api/v1/models) can change without an official provider announcement. |
| How fast is it? | Zero usable p50/p95 time series. All 210 endpoint responses lacked usable 30-minute latency and throughput. | Collect opt-in, documented measurements or authorized source observations with sample count, units, prompt shape and time window. No artificial values. |

## Reading the files

* The older baseline and review queue are historical outputs. Use [coverage.csv](coverage.csv) for the current pass. Its source columns describe raw catalog fields now. Other columns measure the scoped projection. True means the specific signal exists. The tasks column is a prioritized research aid, not authorization to publish. Some capabilities are inapplicable to particular aliases or retired models.
* Direct price bands use USD per million billed text tokens. The first band is the positive-input base. Subsequent bands apply strictly above their threshold to the entire request. Cache write durations select a complete replacement rate. Unsupported combinations throw. Whole-bill results are hypothetical at the evidence date. The helper does not price reasoning surcharges, external tools, storage or fees. The scenario comparator requires an explicit active provider status and excludes missing capabilities.
* Router amounts remain source strings in native units, including possible variable-price sentinels. They must not be fed to the direct calculator. [Pricing override documentation](https://openrouter.ai/docs/guides/overview/models) describes conditional rates. The importer stores the observed prompt boundaries and UTC schedule rows. It does not quote router requests. Partial-unit overrides and combined rules require dedicated support before activation. A route's active tag, listing time, request path, or model revision is never a developer launch date.
* The [endpoint reference](https://openrouter.ai/docs/api/api-reference/endpoints/list-endpoints) defines the source for the route table. Uptime is a dated snapshot only. The source can omit latency. The public listing lacks benchmark conditions for the syndicated index values. They are not copied into the benchmark projection.
* The gateway layer preserves exact models.dev paths and source blob IDs, including reported release dates that are not promoted to official release events. [Vendor benchmarks](https://openai.com/index/gpt-4-1/) include setup caveats such as task exclusions. The two Claude 5.6 intake candidates remain outside the registry and URL generator.
* [GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini) is an example of scope conflict. A [router endpoint](https://openrouter.ai/api/v1/models/openai/gpt-4.1-mini/endpoints) reported 942,818 tokens for Azure, against 32,768 on the developer spec and OpenAI route. The projection isolates this field. A live UI must suppress the disputed limit and require review.
* The primary JSON and review snapshots target 29 December. A dated comparison is not a live offer. Query the publisher again before rollout. Especially verify January changes to TTS offers and upcoming OpenAI retirements.

## Reproduce locally

Run from the repository root using Node with TypeScript stripping.

```sh
node scripts/build-split-data.mjs
node scripts/validate-comparison-registry.mjs
node --experimental-strip-types scripts/validate-catalog.mjs
node --experimental-strip-types src/lib/__tests__/pricingEngine.test.ts
node --experimental-strip-types scripts/test-model-evidence.mjs
node scripts/build-model-profiles.mjs
node scripts/audit-profile-coverage.mjs docs/model-review/coverage.csv node_modules/.cache/model-review/_audit.json
node --experimental-strip-types --test scripts/test-model-profiles.mjs
```

The private build writes one JSON per slug under node_modules/.cache/model-review. Only load the specific slug on the server in a future integration. The aggregate is for auditing only. The differences CSV in that directory is copied into this folder for review. To stage a fresh router snapshot, pass a complete Models API response with optional details keyed by exact API ID (each value is the endpoints array from that model's response) to `node scripts/collect-model-routes.mjs feed.json YYYY-MM-DD new-file.json`. Verify source dates and ID collisions, compare and retain historical snapshots, then explicitly select aligned snapshots in the builder. The collector never calls a remote service or overwrites its target.

All listed targeted checks passed on the available project files. The catalog reported zero errors and three existing warnings. The comparison registry retained 302 pairs. All 13 new tests passed, including 282 numerical comparisons with the current engine. These comparisons establish implementation consistency, not provider truth. Full Next export, worker generation, full lint/types, browser verification, mobile, schema and deployment checks remain open.

## Next phase

1. Prioritize the 46 router listings in the differences file, the five models.dev and six LiteLLM discrepancies from the earlier review (53 unique records across the three feeds). Match observed host IDs to exact versions and pricing conditions. Preserve the old quote in history before promotion. Audit the 23 records with inconsistent batch calculations.
2. Find exact feeds or document withdrawal for the 16 records still carrying no new scoped evidence. Resolve the Qwen and Cohere pairs without changing indexed URLs. Complete direct coverage, official model-level restrictions, native billing rules, licensing, methodology and independent tests.
3. After Stage 8 and source reconciliation, use the [section requirements](requirements.md) for the first cohort. Allow only specific approved claims in the SSR page, calculator, charts, metadata, comparison and schema. Recheck source changes, HTML size and crawl behavior. A generated private profile is not publication approval.
