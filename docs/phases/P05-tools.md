# P05 — Provide calculators that share accurate assumptions.

Status PARTIAL. Dependencies — P01/P02.

## Tasks

- **P05-01 · PARTIAL** — Existing token counter, API cost, selector and routing tools. Optional o200k_base/cl100k_base load on demand and count entered text locally. Provider encodings, message overhead and media remain distinct; support code/JSON/emoji/non-English validation.

- **P05-02 · IN PROGRESS** — Add cache, batch, context-fit, RAG, embedding, agent, chatbot, image, video, voice, fine-tuning, self-hosting, budget, break-even, rate-limit/concurrency and SaaS margin calculators when supported rates/formulas exist. **Increment 1 (`feat/p05-02-cache-batch-calculator`):** Added `/tools/cache-batch-calculator` (`cacheBatchCalculator.ts`, `CacheBatchCalculatorClient.tsx`, unit tests) reusing `pricingEngine.ts` and `workspaceStorage.ts` saved workloads; verified via full export and 390/1440 px browser checks.

- **P05-03 · PENDING** — Use relevant presets, saved workload settings, transparent formulas, sharing and exports. Preserve model/endpoint through navigation. Reuse before creating overlapping tools.

## Acceptance and verification
Each calculator states units, source/effective dates and unsupported factors. Numerical boundary and example fixtures must agree with shared engine. Encodings remain opt-in and private; keep phone interaction responsive.

## Decisions and unresolved issues
Exact tokenization cannot be claimed for every model. New tool priorities and source availability are unresolved within this approved backlog.
