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
