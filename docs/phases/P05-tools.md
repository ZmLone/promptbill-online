# P05 — Provide calculators that share accurate assumptions.

Status PARTIAL. Dependencies — P01/P02.

## Tasks

- **P05-01 · PARTIAL** — Existing token counter, API cost, selector and routing tools. Optional o200k_base/cl100k_base load on demand and count entered text locally. Provider encodings, message overhead and media remain distinct; support code/JSON/emoji/non-English validation.

- **P05-02 · IN PROGRESS** — Add cache, batch, context-fit, RAG, embedding, agent, chatbot, image, video, voice, fine-tuning, self-hosting, budget, break-even, rate-limit/concurrency and SaaS margin calculators when supported rates/formulas exist. **Increment 1 (`ce9abd5`, PR #23, merged):** Added `/tools/cache-batch-calculator` (`cacheBatchCalculator.ts`, `CacheBatchCalculatorClient.tsx`, unit tests) reusing `pricingEngine.ts` and `workspaceStorage.ts` saved workloads. **Increment 2 (`8e026e9`, PR #24, merged):** Added `/tools/budget-margin-calculator` (`budgetMarginCalculator.ts`, `BudgetMarginCalculatorClient.tsx`, unit tests) for budget capacity, API vs. subscription break-even, and SaaS unit economics/gross margin. **Increment 3 (`ebde267`, PR #25, merged):** Added `/tools/agent-rag-calculator` (`agentRagCalculator.ts`, `AgentRagCalculatorClient.tsx`, unit tests) for multi-turn chatbot, RAG retrieval, and tool-using agent workflows with growing history, sliding-window cache invalidation, and peak context-window fit. **Consolidated Audit (`4fbe7bb`, PR #26, merged):** Fixed cross-calculator defects across `pricingEngine.ts`, `budgetMarginCalculator.ts`/UI, `cacheBatchCalculator.ts`/UI, and `AgentRagCalculatorClient.tsx`, preserving the verified two-bucket optimization in `agentRagCalculator.ts`. **Increment 4 (`feat/p05-02-rate-limit-calculator`, PR #27):** Added `/tools/rate-limit-calculator` (`rateLimitCalculator.ts`, `RateLimitCalculatorClient.tsx`, `buildRateLimitToolModelData`, 11 unit tests) for peak RPM/TPM and separate daily RPD/TPD quota utilization (with unitless catalog `tpdLimit` non-conflation warning and incomplete-limit protection), end-to-end latency from measured tok/s, Little's Law in-flight concurrency & worker pool sizing, Saved Workloads parity, and separate sync vs. async Batch API 30-day spend via `pricingEngine.ts`.

- **P05-03 · PENDING** — Use relevant presets, saved workload settings, transparent formulas, sharing and exports. Preserve model/endpoint through navigation. Reuse before creating overlapping tools.

## Acceptance and verification
Each calculator states units, source/effective dates and unsupported factors. Numerical boundary and example fixtures must agree with shared engine. Encodings remain opt-in and private; keep phone interaction responsive.

## Decisions and unresolved issues
Exact tokenization cannot be claimed for every model. New tool priorities and source availability are unresolved within this approved backlog.
