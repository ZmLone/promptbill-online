import { calculateModelCost, computeBlendedPrice, type LLMModel } from './pricingEngine.ts';
import { formatTokenPrice } from './formatPrice.ts';
import { workloadValue } from './ranking.ts';

export type CalculatorGuideId =
  | 'token-counter'
  | 'llm-selector'
  | 'routing-simulator'
  | 'cache-batch-calculator'
  | 'budget-margin-calculator'
  | 'agent-rag-calculator'
  | 'rate-limit-calculator'
  | 'self-hosting-calculator'
  | 'embeddings-calculator'
  | 'image-cost-calculator'
  | 'video-cost-calculator'
  | 'audio-voice-calculator'
  | 'fine-tuning-calculator';

export interface CalculatorGuideFormula {
  label: string;
  expression: string;
  note?: string;
}

export interface CalculatorGuideData {
  toolId: CalculatorGuideId;
  heading: string;
  howToUse: string[];
  formulas: CalculatorGuideFormula[];
  workedExample: {
    title: string;
    inputs: string;
    calculation: string;
    result: string;
    sourceNote: string;
  };
  interpretation: string[];
  limitations: string[];
  relatedLinks: Array<{ href: string; label: string }>;
}

export interface GuideModelInput extends LLMModel {
  slug: string;
  isNonGenerative?: boolean | null;
  rpmLimit?: string | number | null;
  tpmLimit?: string | number | null;
  capabilities?: { openWeight?: boolean | null } | null;
  structuredRates?: ReadonlyArray<{
    category?: string | null;
    metric?: string | null;
    unit?: string | null;
    amountUsd?: number | null;
    pricingTier?: string | null;
    sourceUrl?: string | null;
  }> | null;
}

export const ALL_CALCULATOR_GUIDE_IDS: readonly CalculatorGuideId[] = [
  'token-counter',
  'llm-selector',
  'routing-simulator',
  'cache-batch-calculator',
  'budget-margin-calculator',
  'agent-rag-calculator',
  'rate-limit-calculator',
  'self-hosting-calculator',
  'embeddings-calculator',
  'image-cost-calculator',
  'video-cost-calculator',
  'audio-voice-calculator',
  'fine-tuning-calculator',
] as const;

function isPos(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

function isNonNeg(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function findTextModel(models: ReadonlyArray<GuideModelInput>, preferredSlugs: string[] = []): GuideModelInput | undefined {
  for (const s of preferredSlugs) {
    const hit = models.find(
      (m) =>
        m.slug === s &&
        m.pricingUnit === 'per_1m_tokens' &&
        isPos(m.inputPer1M) &&
        isPos(m.outputPer1M)
    );
    if (hit) return hit;
  }
  return models.find(
    (m) =>
      m.pricingUnit === 'per_1m_tokens' &&
      !m.isNonGenerative &&
      isPos(m.inputPer1M) &&
      isPos(m.outputPer1M)
  );
}

function findStructuredRate(
  models: ReadonlyArray<GuideModelInput>,
  categoryIncludes: string[]
): { model: GuideModelInput; rate: { metric: string; unit: string; amountUsd: number; pricingTier: string } } | null {
  for (const m of models) {
    if (!Array.isArray(m.structuredRates)) continue;
    for (const r of m.structuredRates) {
      if (!r || !isPos(r.amountUsd)) continue;
      const cat = String(r.category ?? '').toLowerCase();
      if (categoryIncludes.some((k) => cat.includes(k))) {
        return {
          model: m,
          rate: {
            metric: String(r.metric ?? 'Unit rate'),
            unit: String(r.unit ?? 'per_unit').replace(/^per_/, '/ ').replace(/_/g, ' '),
            amountUsd: r.amountUsd,
            pricingTier: String(r.pricingTier ?? 'Standard'),
          },
        };
      }
    }
  }
  return null;
}

function fmtUsd(val: number | null | undefined): string {
  return formatTokenPrice(val, { compactLarge: false });
}

export function buildCalculatorGuide(
  toolId: CalculatorGuideId,
  models: ReadonlyArray<GuideModelInput>
): CalculatorGuideData {
  const flagship =
    findTextModel(models, ['claude-fable-5-2', 'gpt-5', 'claude-sonnet-4-6']) ??
    findTextModel(models);
  const economy =
    models
      .filter(
        (m) =>
          m.slug !== flagship?.slug &&
          m.pricingUnit === 'per_1m_tokens' &&
          !m.isNonGenerative &&
          isPos(m.inputPer1M) &&
          isPos(m.outputPer1M)
      )
      .sort((a, b) => (a.inputPer1M ?? 999) - (b.inputPer1M ?? 999))[0] ?? flagship;

  switch (toolId) {
    case 'token-counter': {
      const m = flagship;
      const est = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 1500,
            outputTokensPerCall: 500,
            callsPerDay: 1000,
            cacheHitPercent: 0,
            batchPercent: 0,
          })
        : null;
      return {
        toolId,
        heading: 'How Token Counting & Cost Estimation Work',
        howToUse: [
          'Paste a representative system prompt, user query, or JSON payload into the input box.',
          'Adjust expected output tokens per response and daily request volume to reflect real traffic.',
          'Compare per-request and 30-day totals across model families sorted by cost or capability.',
        ],
        formulas: [
          {
            label: 'Single-Request Cost',
            expression: '(Input Tokens / 1,000,000 × Input Rate) + (Output Tokens / 1,000,000 × Output Rate)',
          },
          {
            label: '30-Day Monthly Estimate',
            expression: 'Single-Request Cost × Calls per Day × 30',
          },
        ],
        workedExample:
          m && est
            ? {
                title: `Worked Example: ${m.name} (1,500 in / 500 out, 1,000 calls/day)`,
                inputs: `${fmtUsd(m.inputPer1M)} / 1M input · ${fmtUsd(m.outputPer1M)} / 1M output`,
                calculation: `(1,500 / 1M × ${fmtUsd(m.inputPer1M)}) + (500 / 1M × ${fmtUsd(m.outputPer1M)}) × 30,000 monthly calls`,
                result: `${fmtUsd(est.costPerRequest)}/request · ${fmtUsd(est.costPer1KCalls)}/1K calls · ${fmtUsd(est.monthlyTotalCost)}/30 days`,
                sourceNote: `Computed live from current catalog pricing for ${m.name}.`,
              }
            : {
                title: 'Worked Example',
                inputs: 'Standard 1,500 input / 500 output tokens at 1,000 calls/day',
                calculation: 'Single-request cost multiplied by 30,000 monthly requests',
                result: 'Select a priced model above to inspect live totals.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Output tokens typically cost 3× to 8× more than input tokens, so constraining response length yields larger savings than trimming short prompts.',
          'Use the 3:1 blended rate only for headline comparisons; match actual prompt/completion ratios for budgeting.',
        ],
        limitations: [
          'Client-side tokenization approximates provider tokenizers; non-English text, code, and dense JSON can vary by 5–20% across model families.',
          'Estimates exclude hidden reasoning tokens, taxes, committed-use discounts, and minimum spend tiers.',
        ],
        relatedLinks: [
          { href: '/tools/cache-batch-calculator', label: 'Cache & Batch Calculator' },
          { href: '/tools/agent-rag-calculator', label: 'Agent & RAG Calculator' },
          { href: '/pricing', label: 'Full Pricing Table' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'llm-selector': {
      const m = flagship;
      const eff = m ? workloadValue(m.score ?? null, m.inputPer1M, m.outputPer1M) : null;
      const std1K = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 3500,
            outputTokensPerCall: 500,
            callsPerDay: 1000 / 30,
            cacheHitPercent: 0,
            batchPercent: 0,
          }).costPer1KCalls
        : null;
      return {
        toolId,
        heading: 'Selection Formulas & Canonical Efficiency Metric',
        howToUse: [
          'Filter required capabilities first (context length, structured output, tool calling, or open weights).',
          'Set your expected monthly budget and traffic shape to eliminate models that exceed unit-economics caps.',
          'Shortlist 2–3 finalists and validate them on your own evaluation prompts before switching production traffic.',
        ],
        formulas: [
          {
            label: 'Canonical Score/$ (1K std calls)',
            expression: 'Composite Benchmark Score ÷ Cost of 1,000 calls (3,500 input / 500 output tokens)',
          },
          {
            label: '3:1 Blended Price ($/1M tokens)',
            expression: '(3 × Input Rate + 1 × Output Rate) ÷ 4',
            note: 'Separate from Score/$; used for quick headline rate comparisons.',
          },
        ],
        workedExample:
          m && std1K !== null
            ? {
                title: `Worked Example: ${m.name} Canonical Efficiency`,
                inputs: `Score: ${m.score ?? 'N/A'} · Input: ${fmtUsd(m.inputPer1M)}/1M · Output: ${fmtUsd(m.outputPer1M)}/1M`,
                calculation: `1,000 calls × (3,500 in / 500 out) = ${fmtUsd(std1K)}${m.score != null && eff !== null ? `; ${m.score.toFixed(1)} ÷ ${std1K.toFixed(4)}` : ''}`,
                result: eff !== null ? `${eff.toFixed(1)} Score/$ (1K std reqs)` : `${fmtUsd(std1K)} per 1,000 standard calls`,
                sourceNote: `Computed live from current catalog data for ${m.name}. Benchmark score status is shown on the model page.`,
              }
            : {
                title: 'Worked Example',
                inputs: '3,500 input / 500 output tokens × 1,000 requests',
                calculation: 'Composite Score ÷ 1,000-call cost',
                result: 'Select a scored, priced model above.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Higher Score/$ favors low-cost models on general benchmarks, not necessarily highest raw accuracy on hard tasks.',
          'Pair Score/$ with required latency, context headroom, and data-residency constraints.',
        ],
        limitations: [
          'Many catalog benchmark scores are labeled Estimated without direct external citation URLs; check model-level provenance before procurement.',
          'General composite scores cannot predict accuracy on proprietary domain workflows.',
        ],
        relatedLinks: [
          { href: '/leaderboard', label: 'Model Leaderboard' },
          { href: '/compare', label: 'Compare Models' },
          { href: '/alternatives', label: 'Model Alternatives' },
          { href: '/methodology', label: 'Methodology & Provenance' },
        ],
      };
    }

    case 'routing-simulator': {
      const f = flagship;
      const e = economy;
      const callsPerDay = 5000;
      const simpleShare = 0.65;
      const fCost = f
        ? calculateModelCost(f, {
            inputTokensPerCall: 1500,
            outputTokensPerCall: 500,
            callsPerDay,
            cacheHitPercent: 0,
            batchPercent: 0,
          }).monthlyTotalCost
        : null;
      const eCost = e
        ? calculateModelCost(e, {
            inputTokensPerCall: 1500,
            outputTokensPerCall: 500,
            callsPerDay,
            cacheHitPercent: 0,
            batchPercent: 0,
          }).monthlyTotalCost
        : null;
      const routed = fCost !== null && eCost !== null ? eCost * simpleShare + fCost * (1 - simpleShare) : null;
      const savingsPct = fCost && routed !== null ? Math.round(((fCost - routed) / fCost) * 100) : null;
      return {
        toolId,
        heading: 'Tiered Routing Math & Break-Even Assumptions',
        howToUse: [
          'Choose a high-capability flagship model for complex requests and a lower-cost model for routine traffic.',
          'Slide the simple-traffic share percentage to reflect how much volume can safely run on the economy tier.',
          'Inspect net monthly savings after accounting for your router/classifier overhead.',
        ],
        formulas: [
          {
            label: 'Blended Routed Cost',
            expression: '(p × Economy Model Cost) + ((1 − p) × Flagship Model Cost) + Classifier Overhead',
            note: 'p is the fraction of requests routed to the economy model.',
          },
          {
            label: 'Savings Percentage',
            expression: '((Flagship-Only Cost − Blended Routed Cost) ÷ Flagship-Only Cost) × 100',
          },
        ],
        workedExample:
          f && e && fCost !== null && eCost !== null && routed !== null
            ? {
                title: `Worked Example: 65% ${e.name} / 35% ${f.name}`,
                inputs: `5,000 calls/day (1,500 in / 500 out) · Flagship-only: ${fmtUsd(fCost)}/mo · Economy-only: ${fmtUsd(eCost)}/mo`,
                calculation: `(0.65 × ${fmtUsd(eCost)}) + (0.35 × ${fmtUsd(fCost)})`,
                result: `${fmtUsd(routed)}/mo (${savingsPct ?? 0}% savings vs flagship-only, before classifier overhead)`,
                sourceNote: `Computed live from current catalog pricing for ${f.name} and ${e.name}.`,
              }
            : {
                title: 'Worked Example',
                inputs: '65% economy / 35% flagship split at 5,000 calls/day',
                calculation: 'Weighted average of both model monthly totals',
                result: 'Select two priced models above to calculate savings.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Routing produces meaningful savings only when the price gap between tiers is wide and fallback retries stay low.',
          'Start conservatively (e.g. 30–50% routed) and monitor user retry/escalation rates in production.',
        ],
        limitations: [
          'Simple traffic splits assume zero quality degradation or retry loops; misclassified hard prompts that escalate to the flagship pay for both calls.',
          'Excludes engineering overhead for maintaining router prompts, evals, and dual-provider fallbacks.',
        ],
        relatedLinks: [
          { href: '/tools/cache-batch-calculator', label: 'Cache & Batch Calculator' },
          { href: '/tools/budget-margin-calculator', label: 'Budget & Margin Calculator' },
          { href: '/compare', label: 'Model Comparator' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'cache-batch-calculator': {
      const m =
        models.find(
          (x) =>
            x.pricingUnit === 'per_1m_tokens' &&
            isPos(x.inputPer1M) &&
            isPos(x.outputPer1M) &&
            isNonNeg(x.cachedInputPer1M) &&
            isPos(x.batchDiscount)
        ) ?? flagship;
      const base = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 4000,
            outputTokensPerCall: 600,
            callsPerDay: 2000,
            cacheHitPercent: 0,
            batchPercent: 0,
          })
        : null;
      const optimized = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 4000,
            outputTokensPerCall: 600,
            callsPerDay: 2000,
            cacheHitPercent: isNonNeg(m.cachedInputPer1M) ? 70 : 0,
            batchPercent: isPos(m.batchDiscount) ? 100 : 0,
          })
        : null;
      return {
        toolId,
        heading: 'Prompt Caching & Batch API Discount Formulas',
        howToUse: [
          'Select a model that lists a cached input read rate and/or asynchronous batch discount.',
          'Enter realistic cache-hit share (repeated system prompts/RAG context) and batchable offline share.',
          'Compare baseline standard billing against cached, batched, and combined monthly bills.',
        ],
        formulas: [
          {
            label: 'Effective Input Rate (with Caching)',
            expression: '((1 − h) × Standard Input Rate) + (h × Cached Read Rate) + Write Overhead',
            note: 'h is the cache hit fraction (0–1).',
          },
          {
            label: 'Batch-Adjusted Monthly Bill',
            expression: '(1 − b) × Sync Cost + b × Sync Cost × (1 − Batch Discount)',
          },
        ],
        workedExample:
          m && base && optimized
            ? {
                title: `Worked Example: ${m.name} (4K in / 600 out, 2,000 calls/day)`,
                inputs: `In: ${fmtUsd(m.inputPer1M)} · Cached: ${fmtUsd(m.cachedInputPer1M)} · Batch off: ${isPos(m.batchDiscount) ? `${Math.round(m.batchDiscount * 100)}%` : 'N/A'}`,
                calculation: `Baseline 30d sync bill ${fmtUsd(base.monthlyTotalCost)} vs ${isNonNeg(m.cachedInputPer1M) ? '70% cache hit' : 'no cache'} + ${isPos(m.batchDiscount) ? '100% batch' : 'no batch'}`,
                result: `${fmtUsd(optimized.monthlyTotalCost)}/mo (vs ${fmtUsd(base.monthlyTotalCost)}/mo baseline)`,
                sourceNote: `Computed live from current catalog rates for ${m.name}.`,
              }
            : {
                title: 'Worked Example',
                inputs: '4,000 input / 600 output tokens at 2,000 calls/day',
                calculation: 'Applies recorded cached read rate and batch discount',
                result: 'Select a model with cache or batch pricing above.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Prompt caching delivers the biggest win on long, stable prefixes (system instructions, few-shot examples, tool schemas).',
          'Batch APIs typically trade 15–50% lower cost for asynchronous turnaround (often up to 24 hours).',
        ],
        limitations: [
          'Cache TTL expiry and separate cache-write surcharges reduce effective savings when traffic is sparse.',
          'Providers may restrict whether cache discounts and batch discounts stack on the same request—verify official billing docs.',
        ],
        relatedLinks: [
          { href: '/tools/token-counter', label: 'Token Counter' },
          { href: '/tools/agent-rag-calculator', label: 'Agent & RAG Calculator' },
          { href: '/pricing', label: 'Full Pricing Table' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'budget-margin-calculator': {
      const m = flagship;
      const perUser = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 1500,
            outputTokensPerCall: 500,
            callsPerDay: 10,
            cacheHitPercent: 0,
            batchPercent: 0,
          }).monthlyTotalCost
        : null;
      const price = 20;
      const margin = perUser !== null ? ((price - perUser) / price) * 100 : null;
      return {
        toolId,
        heading: 'SaaS Unit Economics & Gross Margin Formulas',
        howToUse: [
          'Enter your monthly price per seat/customer, expected active users, and average requests per user per day.',
          'Pick a target API model and toggle optional safety buffer for power-user skew.',
          'Check break-even call allowance and gross margin before finalizing subscription tiers.',
        ],
        formulas: [
          {
            label: 'AI Gross Margin %',
            expression: '((Monthly Price per User − Monthly API Cost per User) ÷ Monthly Price per User) × 100',
          },
          {
            label: 'Break-Even Requests / User',
            expression: 'Monthly Subscription Price ÷ Cost per Request',
          },
        ],
        workedExample:
          m && perUser !== null && margin !== null
            ? {
                title: `Worked Example: $20/mo Seat on ${m.name}`,
                inputs: `10 calls/day per user (300/mo) · 1,500 in / 500 out`,
                calculation: `($20.00 − ${fmtUsd(perUser)}) ÷ $20.00 × 100`,
                result: `${fmtUsd(perUser)}/user API cost → ${margin.toFixed(1)}% gross margin (before non-AI COGS)`,
                sourceNote: `Computed live from current catalog pricing for ${m.name}.`,
              }
            : {
                title: 'Worked Example',
                inputs: '$20/mo seat at 300 calls/user/month',
                calculation: '(Price − API Cost) ÷ Price × 100',
                result: 'Select a model above to inspect unit margin.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Healthy software-like gross margins typically require budgeting for your 90th-percentile heavy user, not just average usage.',
          'Consider soft rate caps, credit packs, or tiered model routing to protect margins on unlimited plans.',
        ],
        limitations: [
          'Excludes payment processing fees, hosting, vector database storage, observability, and customer support costs.',
          'Assumes uniform token sizes per user; real agentic apps exhibit heavy-tail consumption.',
        ],
        relatedLinks: [
          { href: '/tools/routing-simulator', label: 'Routing Simulator' },
          { href: '/tools/agent-rag-calculator', label: 'Agent & RAG Calculator' },
          { href: '/tools/token-counter', label: 'Token Counter' },
          { href: '/pricing', label: 'Full Pricing Table' },
        ],
      };
    }

    case 'agent-rag-calculator': {
      const m = flagship;
      const steps = 4;
      const singleStep = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 3500,
            outputTokensPerCall: 500,
            callsPerDay: 1,
            cacheHitPercent: 0,
            batchPercent: 0,
          }).costPerRequest
        : null;
      const sessionCost = singleStep !== null ? singleStep * steps : null;
      return {
        toolId,
        heading: 'Multi-Step Agent & RAG Cost Accumulation',
        howToUse: [
          'Define turns/tool steps per user session, retrieved context tokens, and expected retry percentage.',
          'Add embedding query token volume if your pipeline performs semantic retrieval on every turn.',
          'Compare single-turn vs multi-step compounded totals to identify context-growth bottlenecks.',
        ],
        formulas: [
          {
            label: 'Total Session Cost',
            expression: 'Σ (Step Input Tokens × Input Rate + Step Output Tokens × Output Rate) × (1 + Retry Rate) + Embedding Cost',
          },
          {
            label: 'Context Carryover Effect',
            expression: 'Repeated conversation history re-billed on every turn unless prompt caching is active.',
          },
        ],
        workedExample:
          m && singleStep !== null && sessionCost !== null
            ? {
                title: `Worked Example: 4-Step Session on ${m.name}`,
                inputs: `4 LLM calls/session · avg 3,500 in / 500 out per call · 0% retries`,
                calculation: `4 × ${fmtUsd(singleStep)} per step`,
                result: `${fmtUsd(sessionCost)}/session (${fmtUsd(sessionCost * 1000)} per 1,000 sessions)`,
                sourceNote: `Computed live from current catalog pricing for ${m.name}.`,
              }
            : {
                title: 'Worked Example',
                inputs: '4 LLM calls/session at 3,500 in / 500 out',
                calculation: 'Sum of step costs plus retry & retrieval overhead',
                result: 'Select a model above to run session economics.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Multi-step agents multiply input costs rapidly because prior tool outputs remain inside the context window for subsequent turns.',
          'Summarizing tool payloads or enabling prompt caching cuts recurring session spend far more than trimming the initial user prompt.',
        ],
        limitations: [
          'Assumes constant average tokens per step; runaway agent loops or tool errors can exceed modeled budgets significantly.',
          'Does not include external API fees, headless browser compute, or managed vector DB hosting.',
        ],
        relatedLinks: [
          { href: '/tools/embeddings-calculator', label: 'Embeddings Calculator' },
          { href: '/tools/cache-batch-calculator', label: 'Cache & Batch Calculator' },
          { href: '/tools/rate-limit-calculator', label: 'Rate-Limit Calculator' },
          { href: '/pricing', label: 'Full Pricing Table' },
        ],
      };
    }

    case 'rate-limit-calculator': {
      const m =
        models.find((x) => x.rpmLimit != null && x.tpmLimit != null) ?? flagship;
      const tpmNum = m?.tpmLimit != null ? Number(String(m.tpmLimit).replace(/,/g, '')) : NaN;
      const hasTpm = Number.isFinite(tpmNum) && tpmNum > 0;
      return {
        toolId,
        heading: 'RPM, TPM & Concurrency Capacity Formulas',
        howToUse: [
          'Select a provider tier or enter your documented Requests Per Minute (RPM) and Tokens Per Minute (TPM) quotas.',
          'Enter peak concurrent users, average tokens per request, and expected burst factor.',
          'Review which quota (RPM, TPM, or daily limit) saturates first and whether queue backpressure is required.',
        ],
        formulas: [
          {
            label: 'Required TPM',
            expression: 'Peak RPM × (Avg Input Tokens + Avg Output Tokens)',
          },
          {
            label: 'Safe Sustained RPM (with Headroom)',
            expression: 'min(RPM Limit, TPM Limit ÷ Avg Tokens per Request) × (1 − Safety Buffer)',
          },
        ],
        workedExample: m
          ? {
              title: `Worked Example: Capacity Check (${m.name})`,
              inputs: `4,000 tokens/req · 60 peak RPM (burst demand = 240,000 TPM)`,
              calculation: `60 RPM × (3,500 in + 500 out) = 240,000 TPM; compare against account quota (${hasTpm ? `${tpmNum.toLocaleString('en-US')} TPM` : 'verify tier quota'})`,
              result: hasTpm
                ? `Headroom factor: ${(tpmNum / 240_000).toFixed(2)}× before hitting TPM cap`
                : 'Enter your provider tier TPM/RPM limits above to compute headroom.',
              sourceNote: `Uses catalog metadata for ${m.name}; verify account-specific tier quotas in provider console.`,
            }
          : {
              title: 'Worked Example',
              inputs: '60 RPM × 4,000 tokens/request',
              calculation: 'Required TPM = 240,000 TPM',
              result: 'Compare required TPM/RPM against your provider tier limits.',
              sourceNote: 'Verify account-specific quotas with provider.',
            },
        interpretation: [
          'Long-context RAG workloads almost always hit TPM limits long before RPM limits.',
          'Keep a 20–30% burst buffer and implement exponential backoff with jitter for HTTP 429 responses.',
        ],
        limitations: [
          'Provider quotas vary by billing tier, region, and organization age; catalog rate limits reflect documented baseline tiers only.',
          'Separate input/output TPM buckets (used by some providers) are stricter than combined token quotas.',
        ],
        relatedLinks: [
          { href: '/tools/agent-rag-calculator', label: 'Agent & RAG Calculator' },
          { href: '/tools/self-hosting-calculator', label: 'Self-Hosting Calculator' },
          { href: '/tools/routing-simulator', label: 'Routing Simulator' },
          { href: '/methodology', label: 'Data Provenance' },
        ],
      };
    }

    case 'self-hosting-calculator': {
      const m =
        models.find((x) => x.capabilities?.openWeight && isPos(x.inputPer1M) && isPos(x.outputPer1M)) ??
        flagship;
      const monthlyApi = m
        ? calculateModelCost(m, {
            inputTokensPerCall: 1500,
            outputTokensPerCall: 500,
            callsPerDay: 10_000,
            cacheHitPercent: 0,
            batchPercent: 0,
          }).monthlyTotalCost
        : null;
      return {
        toolId,
        heading: 'API vs. Self-Hosted GPU Break-Even Formulas',
        howToUse: [
          'Choose an open-weight or benchmark API model and set your monthly token volume.',
          'Configure GPU hourly rental rate, replica count, target utilization, and engineering ops overhead.',
          'Compare effective cost per 1M tokens and identify the monthly volume where self-hosting breaks even.',
        ],
        formulas: [
          {
            label: 'Monthly Self-Hosting Cost',
            expression: '(GPU Count × Hourly Rate × 730 hrs) + Monthly Ops & Storage Overhead',
          },
          {
            label: 'Break-Even Volume',
            expression: 'Monthly Fixed Infra Cost ÷ API Cost per 1M Blended Tokens',
          },
        ],
        workedExample:
          m && monthlyApi !== null
            ? {
                title: `Worked Example: ${m.name} at 10,000 calls/day`,
                inputs: `10,000 calls/day × 30d = 300K calls (450M in + 150M out = 600M tokens/mo)`,
                calculation: `API baseline = ${fmtUsd(monthlyApi)}/mo (compare against fixed 730-hour GPU cluster bill)`,
                result: `Any dedicated cluster under ${fmtUsd(monthlyApi)}/mo all-in (including ops) beats API list pricing at this volume.`,
                sourceNote: `API baseline computed live from ${m.name} catalog rates.`,
              }
            : {
                title: 'Worked Example',
                inputs: '600M tokens/month vs 730-hour GPU instance',
                calculation: 'Fixed GPU monthly bill ÷ API blended rate per 1M tokens',
                result: 'Adjust GPU pricing and utilization above to locate break-even.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'Bursty or low-utilization traffic favors pay-per-token APIs because idle GPUs still bill every hour.',
          'Self-hosting wins financially when steady utilization stays high or strict data residency/custom weights are mandatory.',
        ],
        limitations: [
          'Engineering maintenance, failover redundancy (2+ replicas), quantization quality loss, and autoscaling warm-up times are easy to underestimate.',
          'GPU spot/reserved pricing changes frequently across cloud providers.',
        ],
        relatedLinks: [
          { href: '/best-open-weight-llms', label: 'Best Open-Weight LLMs' },
          { href: '/tools/fine-tuning-calculator', label: 'Fine-Tuning Calculator' },
          { href: '/tools/budget-margin-calculator', label: 'Budget & Margin Calculator' },
          { href: '/pricing', label: 'API Pricing Table' },
        ],
      };
    }

    case 'embeddings-calculator': {
      const m =
        models.find((x) => x.slug === 'text-embedding-3-small' && isPos(x.inputPer1M)) ??
        models.find((x) => x.isNonGenerative && isPos(x.inputPer1M));
      const rate = m?.inputPer1M ?? null;
      const cost100M = rate !== null ? rate * 100 : null;
      const cost100MBatch = rate !== null && isPos(m?.batchDiscount) ? cost100M! * (1 - m!.batchDiscount!) : null;
      return {
        toolId,
        heading: 'Embedding Indexing & Query Cost Formulas',
        howToUse: [
          'Select an embedding model with a verified single-pass input token rate.',
          'Enter total corpus size for one-time initial indexing, monthly document churn, and daily query volume.',
          'Toggle Batch API indexing when supported to compare synchronous vs asynchronous re-index spend.',
        ],
        formulas: [
          {
            label: 'One-Time Indexing Cost',
            expression: '(Corpus Tokens ÷ 1,000,000) × Input Rate × (1 − Batch Discount)',
          },
          {
            label: 'Monthly Ongoing Cost',
            expression: '((Monthly Re-indexed Tokens + Monthly Query Tokens) ÷ 1,000,000) × Input Rate',
          },
        ],
        workedExample:
          m && rate !== null && cost100M !== null
            ? {
                title: `Worked Example: Indexing 100M Tokens with ${m.name}`,
                inputs: `${fmtUsd(rate)} / 1M input tokens · 100M token document corpus`,
                calculation: `(100,000,000 ÷ 1,000,000) × ${fmtUsd(rate)}`,
                result: `${fmtUsd(cost100M)} standard${cost100MBatch !== null ? ` (${fmtUsd(cost100MBatch)} with ${Math.round((m.batchDiscount ?? 0) * 100)}% batch discount)` : ''}`,
                sourceNote: `Computed live from current catalog pricing for ${m.name}.`,
              }
            : {
                title: 'Worked Example',
                inputs: '100M token corpus × single-pass input rate',
                calculation: '100 × Input Rate per 1M tokens',
                result: 'Select an embedding model above.',
                sourceNote: 'Live catalog example unavailable.',
              },
        interpretation: [
          'One-time embedding API costs are usually modest compared with ongoing vector database RAM/storage and retrieval latency infrastructure.',
          'Re-chunking or changing embedding models requires re-indexing the entire corpus.',
        ],
        limitations: [
          'Excludes vector DB storage, index build compute, and hybrid BM25/reranking API costs.',
          'Token count depends on document tokenizer and chunk overlap ratio.',
        ],
        relatedLinks: [
          { href: '/tools/agent-rag-calculator', label: 'Agent & RAG Calculator' },
          { href: '/tools/token-counter', label: 'Token Counter' },
          { href: '/pricing', label: 'Full Pricing Table' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'image-cost-calculator': {
      const hit = findStructuredRate(models, ['image']);
      return {
        toolId,
        heading: 'Image Generation Billing Formulas',
        howToUse: [
          'Select an image model with structured per-image, per-megapixel, or token-based rates.',
          'Pick output resolution/quality tier and expected monthly generation volume.',
          'Compare cost per 100 and 1,000 final accepted images (accounting for retries/rejections).',
        ],
        formulas: [
          {
            label: 'Per-Image / Unit Spend',
            expression: 'Requested Images × (1 + Retry Overhead) × Unit Rate (by resolution & quality tier)',
          },
          {
            label: 'Megapixel Pricing',
            expression: '(Width × Height ÷ 1,000,000) × Rate per Megapixel × Image Count',
          },
        ],
        workedExample: hit
          ? {
              title: `Worked Example: 1,000 Units on ${hit.model.name}`,
              inputs: `${hit.rate.metric} (${hit.rate.pricingTier}) at ${fmtUsd(hit.rate.amountUsd)} ${hit.rate.unit}`,
              calculation: `1,000 × ${fmtUsd(hit.rate.amountUsd)}`,
              result: `${fmtUsd(hit.rate.amountUsd * 1000)} per 1,000 units (${fmtUsd(hit.rate.amountUsd * 100)} per 100 units)`,
              sourceNote: `Computed live from recorded structured rate for ${hit.model.name}.`,
            }
          : {
              title: 'Worked Example',
              inputs: '1,000 images × recorded resolution tier rate',
              calculation: 'Unit rate × generation volume',
              result: 'Select an image model above to view live unit costs.',
              sourceNote: 'No priced image unit rate found in current snapshot.',
            },
        interpretation: [
          'High-resolution or multi-step editing modes can cost 2×–5× more than draft/standard tiers.',
          'Always factor in rejection/re-roll rates when budgeting production creative workflows.',
        ],
        limitations: [
          'Some image APIs bill by output token count rather than flat per-image fees; check each rate condition row carefully.',
          'Excludes CDN storage, watermarking, and moderation API charges.',
        ],
        relatedLinks: [
          { href: '/tools/video-cost-calculator', label: 'Video Cost Calculator' },
          { href: '/tools/audio-voice-calculator', label: 'Audio & Voice Calculator' },
          { href: '/models', label: 'Model Directory' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'video-cost-calculator': {
      const hit = findStructuredRate(models, ['video']);
      return {
        toolId,
        heading: 'Video Generation Billing Formulas',
        howToUse: [
          'Select a video model, output resolution, and audio policy (silent vs synchronized audio).',
          'Enter clip duration in seconds, clips per day, and expected re-roll multiplier.',
          'Review cost per finished clip and monthly production budget.',
        ],
        formulas: [
          {
            label: 'Per-Second Video Spend',
            expression: 'Clip Duration (s) × Rate per Second (resolution + audio tier) × Clips × Re-roll Factor',
          },
          {
            label: 'Effective Cost per Kept Clip',
            expression: 'Total Generation Spend ÷ Accepted Final Clips',
          },
        ],
        workedExample: hit
          ? {
              title: `Worked Example: 100 Units on ${hit.model.name}`,
              inputs: `${hit.rate.metric} (${hit.rate.pricingTier}) at ${fmtUsd(hit.rate.amountUsd)} ${hit.rate.unit}`,
              calculation: `100 × ${fmtUsd(hit.rate.amountUsd)}`,
              result: `${fmtUsd(hit.rate.amountUsd * 100)} per 100 units (${fmtUsd(hit.rate.amountUsd * 1000)} per 1,000 units)`,
              sourceNote: `Computed live from recorded structured rate for ${hit.model.name}.`,
            }
          : {
              title: 'Worked Example',
              inputs: 'Clip seconds × per-second rate × clip count',
              calculation: 'Duration × rate × re-roll factor',
              result: 'Select a video model above to view live unit costs.',
              sourceNote: 'No priced video unit rate found in current snapshot.',
            },
        interpretation: [
          'Video generation budgets are dominated by re-roll ratios; generating 4 takes per final clip quadruples effective unit cost.',
          'Drafting at lower resolution before final 1080p/4K renders reduces iteration spend substantially.',
        ],
        limitations: [
          'Audio tracks, aspect ratios, and provider minimum clip durations can add step-function surcharges.',
          'Check provider-specific commercial licensing and content moderation rules.',
        ],
        relatedLinks: [
          { href: '/tools/image-cost-calculator', label: 'Image Cost Calculator' },
          { href: '/tools/audio-voice-calculator', label: 'Audio & Voice Calculator' },
          { href: '/models', label: 'Model Directory' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'audio-voice-calculator': {
      const hit = findStructuredRate(models, ['audio', 'speech', 'voice', 'music']);
      return {
        toolId,
        heading: 'Audio, Speech-to-Text & Voice Billing Formulas',
        howToUse: [
          'Switch between STT (transcription), TTS (synthesis), music, or realtime audio modes.',
          'Enter expected minutes, characters, or generated tracks per month.',
          'Compare cost per hour of audio or per 1,000 spoken requests across tracked models.',
        ],
        formulas: [
          {
            label: 'Per-Minute / Per-Unit Audio Cost',
            expression: 'Audio Volume (minutes, characters, or tracks) × Recorded Tier Unit Rate',
          },
          {
            label: 'Hourly Equivalent Rate',
            expression: 'Per-Minute Rate × 60',
          },
        ],
        workedExample: hit
          ? {
              title: `Worked Example: 100 Units on ${hit.model.name}`,
              inputs: `${hit.rate.metric} (${hit.rate.pricingTier}) at ${fmtUsd(hit.rate.amountUsd)} ${hit.rate.unit}`,
              calculation: `100 × ${fmtUsd(hit.rate.amountUsd)}`,
              result: `${fmtUsd(hit.rate.amountUsd * 100)} per 100 units`,
              sourceNote: `Computed live from recorded structured rate for ${hit.model.name}.`,
            }
          : {
              title: 'Worked Example',
              inputs: 'Audio minutes or character count × unit rate',
              calculation: 'Volume × recorded tier rate',
              result: 'Select an audio model above to view live unit costs.',
              sourceNote: 'No priced audio unit rate found in current snapshot.',
            },
        interpretation: [
          'Realtime bidirectional voice sessions generally bill significantly more per minute than turn-based STT → LLM → TTS pipelines.',
          'For long meetings or podcasts, check whether providers bill partial minutes rounded up.',
        ],
        limitations: [
          'Telephony/SIP carrier fees, noise suppression, and storage costs are excluded.',
          'Character-based TTS rates vary slightly by language verbosity.',
        ],
        relatedLinks: [
          { href: '/tools/token-counter', label: 'Token Counter' },
          { href: '/tools/video-cost-calculator', label: 'Video Cost Calculator' },
          { href: '/models', label: 'Model Directory' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }

    case 'fine-tuning-calculator': {
      const hit = findStructuredRate(models, ['fine_tun', 'training']);
      const baseBlend = flagship ? computeBlendedPrice(flagship.inputPer1M, flagship.outputPer1M, 3, 1) : null;
      return {
        toolId,
        heading: 'Fine-Tuning Training & Break-Even Formulas',
        howToUse: [
          'Select a model with recorded fine-tuning training and hosted inference rates.',
          'Enter training dataset tokens, number of epochs, and expected monthly inference volume.',
          'Inspect one-time training cost alongside ongoing inference uplift vs prompting a base model.',
        ],
        formulas: [
          {
            label: 'One-Time Training Cost',
            expression: '(Training Dataset Tokens × Epochs ÷ 1,000,000) × Training Rate per 1M',
          },
          {
            label: 'Total Cost of Ownership (N months)',
            expression: 'Training Cost + N × (Fine-Tuned Inference Cost + Hosting Fee)',
          },
        ],
        workedExample: hit
          ? {
              title: `Worked Example: ${hit.model.name} Fine-Tuning Rate`,
              inputs: `${hit.rate.metric} (${hit.rate.pricingTier}) at ${fmtUsd(hit.rate.amountUsd)} ${hit.rate.unit}`,
              calculation: `10 units × ${fmtUsd(hit.rate.amountUsd)} (compare with prompt engineering baseline${baseBlend !== null ? ` ~${fmtUsd(baseBlend)}/1M 3:1 blended` : ''})`,
              result: `${fmtUsd(hit.rate.amountUsd * 10)} per 10 billed training units`,
              sourceNote: `Computed live from recorded structured rate for ${hit.model.name}.`,
            }
          : {
              title: 'Worked Example',
              inputs: 'Training tokens × epochs × training rate',
              calculation: '(Tokens × Epochs / 1M) × Rate',
              result: 'Select a fine-tunable model above to calculate TCO.',
              sourceNote: 'No priced fine-tuning unit rate found in current snapshot.',
            },
        interpretation: [
          'Fine-tuning pays off fastest when it lets you replace a large flagship prompt with a shorter, cheaper fine-tuned model at high volume.',
          'Always test few-shot prompting and prompt caching first before committing to dataset curation and retraining cycles.',
        ],
        limitations: [
          'Dataset labeling, evaluation harnesses, and periodic retraining costs are excluded.',
          'Some providers charge dedicated hourly hosting fees for fine-tuned endpoints even during idle periods.',
        ],
        relatedLinks: [
          { href: '/tools/self-hosting-calculator', label: 'Self-Hosting Calculator' },
          { href: '/tools/cache-batch-calculator', label: 'Cache & Batch Calculator' },
          { href: '/best-open-weight-llms', label: 'Open-Weight Models' },
          { href: '/methodology', label: 'Pricing Methodology' },
        ],
      };
    }
  }
}
