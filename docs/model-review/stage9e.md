# Stage 9E • evidence review

Internal only. PR #59 merged externally at 78f8447 before any 9E push. Its deleted branch was restored from that merge for review. No deployment, scheduled retrieval or UI work. Dates use 2026-12-29 unless a source gives another date. Resume from the remote branch containing the latest entry. Earlier reports describe their own snapshots.

## 9E.1 · Re-audit model contracts and index scoped evidence

Parent `78f8447d80c26e02062c6b8db8c5c3110b820123`.

### Architecture re-audit before collection

The legacy catalog conflates model facts with the preferred serving offer. A blanket Verified label cannot establish every field. Use canonicalIdentity.ts to retain developer, family, alias, variant and version relationships. Never use inferred keys as evidence. Keep direct snapshots separate from gateway paths, dated router revisions and per-host tags. The private build already separates input/output modalities, supported parameters, reasoning, context, decode limits, account tiers, examples, dated releases, earliest retirement vs shutdown, licensing, weight references, conditional prompt bands and UTC overrides. Native image/audio/video/embedding lines retain billing units. The existing text estimator only handles explicitly supported whole-request bands and read/write TTLs. It cannot infer storage, blended routing, tool costs or discount stacking.

Gaps identified before ingestion included source changes, per-field review state, independent observation dates, cache storage duration and deprecation announcements. Added an offline assertion stream for scoped additions. Persist evidence separately by source, endpoint, revision, field, conditions and observation day. Superseded facts stay in Git and older input files. Interpret inherited records as review leads until matched to scoped evidence. Data from a host describes that host only. Benchmarks need a named evaluation, method, attribution and date. Performance requires samples, window, load, percentile and matching conditions. Quarantine estimated scores and legacy history without a reliable revision or source. Do not reconstruct trending data from current tariffs.

No app imports of audit outputs. Only local opt-in commands write the detailed ledger to node_modules/.cache/model-review. No production build hook. Scope dates are observation days, never invented times of day. A stale flag is a review trigger, not proof of change.

### Reproduce

Run `node scripts/build-model-profiles.mjs`, then `node --experimental-strip-types scripts/review-fields.mjs 2026-12-29` (optional final argument is a previous fields.jsonl copied elsewhere). Review fields.jsonl, field-queue.csv, verification.csv and changes.json in the cache. Field totals include positional leaves, metadata, legacy duplicates and explicit gaps, never a completeness percentage. Legacy nulls mean absent in the record. Legacy links and claimed dates do not prove review. Scoped verification means the named snapshot supports that field at its own endpoint. An aggregator match remains a lead. Host observations age after 7 days and publisher records after 30 as local triage defaults. Re-run with a later date to prioritize checks. No scheduler.

Offline import accepted all 229 mapped IDs, with no host details in the test feed. The original private snapshot retained its 210 routes. The profile and assertion suites passed 17/17. [Before](verification-before.csv) covers all 323 records, 72,025 indexed leaves and zero independent measurements. Counts include repeated host parameters and are not distinct facts. All original 75 deltas remain for reconciliation.

Next step — Reconcile the 75 router amounts, batch fields and histories against archived source snapshots.

## 9E.2 · Reconcile the OpenRouter snapshot, batch prices and mixed histories

Parent `0d35ef04145a541e1c22dd67a4da1c9d90574633`.

Replacement draft [#60](https://github.com/ZmLone/promptbill-online/pull/60) follows the external merge of #59.

- The [75 original differences](router-differences.csv) across 46 listings now match the pinned December 29 feed. [Before and after amounts](reconciled.csv) include compatibility mirrors. The host record carries its OpenRouter ID. Only 12 defaults with an explicit matching router provenance, latest history host and input/output pair were synchronized. Other direct and hosting prices remain separate. These are observations of listed base prices. [Native units](https://openrouter.ai/docs/guides/overview/models) distinguish an absent cache price from zero. The new DeepSeek V3.2 price invalidates the old December 6 latest-price alert through its existing guard. Its original two router events remain. No new alert was manufactured.
- Cleared all arithmetic conflicts across 23 models. Replaced with matching revision-specific batch quotes when available, otherwise withheld the conflicting price and discount. A uniform discount requires equal input/output proportions and no conditional bands. [Batch terms](https://openrouter.ai/docs/guides/features/batch-api) do not warrant universal half-price treatment. Untested legacy discounts still require review.
- Preserved every original observation from [18 mixed histories](history-by-host.json) by host. The legacy flat view retains the last recorded host only. Private chart approval still requires comparable cited observations.
- Split data, 302 comparison pairs, 323 model exports, engine, profile and evidence checks passed (18 tests including 282 cost comparisons). Catalog errors 0, existing warnings 3. Index 357,730 bytes, full data 1,447,882 bytes. Replayed offline triage against the three saved discovery feeds. 219 comparable router matches, 10 noncomparable, zero residual router differences. Five models.dev and six LiteLLM differences remain leads.

Next step — Review shared listing identities, missing gateway sources, publisher evidence and intake candidates.
