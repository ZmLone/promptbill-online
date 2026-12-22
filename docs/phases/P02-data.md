# P02 — Normalize data and trace its evidence.

Status PARTIAL. Dependencies — P01 shared correctness.

## Tasks

- **P02-01 · PARTIAL** — Separate developer, family, version, serving provider, endpoint, router/free offer, pricing tier, license, capabilities, benchmark and history. Existing aliases/endpoints help but migration is incomplete.

- **P02-02 · PARTIAL** — Use cases include general, coding, agents, math/reasoning, research, writing, translation, support, classification, extraction, summarization, RAG, long context, computer use and multimodal understanding. Keep modality, task, lifecycle and license independent.

- **P02-03 · PARTIAL** — Modalities include text, image input/generation, video input/generation, speech recognition/generation, embeddings and reranking. Capabilities include function/parallel tools, JSON schema, reasoning, search, code execution, caching, fine-tuning, batch and streaming. Do not infer generation ability from input modality.

- **P02-04 · COMPLETED** — Added `src/lib/modelLicense.ts` (`classifyCanonicalLicense`, `normalizeCanonicalLifecycle`) reusing the verified conservative Self-Hosting Calculator classification (`selfHostingCalculator.ts` now delegates to it) and wired `CatalogModel.licenseInfo` in `src/lib/catalog.ts`. Preserves original license labels, separates weight access, commercial use restrictions, self-hostability, and unknown states without inferring rights without evidence, and normalizes `preview`/`active`/`legacy`/`deprecated`/`retired`/`superseded`/`archived`/`unknown` lifecycle states.

- **P02-05 · PENDING** — Source, effective date, verification date/status, history and confidence per applicable field. Detect source changes automatically, validate suspicious updates before publication, and distinguish corrections from real price events.

## Acceptance and verification
One canonical model can have multiple deployments. Filters and recommendations agree on identity and capability evidence. Fixtures cover aliases, restrictions, unknowns and cross-provider differences. Changes retain traceable source and dates.

## Decisions and unresolved issues
Authoritative source providers, validation thresholds, migration policy and history retention need decisions during implementation. No source availability or data redistribution rights are assumed.
