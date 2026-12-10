import { BlogPost, AuthorProfile } from "@/types/blog";

export const EDITORIAL_AUTHOR: AuthorProfile = {
  name: "PromptBill Editorial & Economics Desk",
  role: "LLM Cost & Token Architecture Team",
  credentials:
    "Auditing multi-provider LLM API token math, prompt caching economics, and production billing telemetry for promptbill.online.",
  avatarUrl: "/images/blog/author-promptbill-desk.svg",
  avatarAlt: "PromptBill Editorial & Economics Desk emblem",
  profileUrl: "https://promptbill.online/blog",
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "output-token-math-why-completions-drain-api-budgets",
    title:
      "Output Token Math: Why Completion Tokens Drain LLM Budgets Faster Than Input Tokens",
    subtitle:
      "How autoregressive decoding multipliers, verbose JSON schemas, and hidden reasoning tokens inflate monthly API invoices—and how to cap them.",
    metaTitle:
      "Output Token Math: Why Completion Tokens Cost More in LLM APIs | PromptBill",
    metaDescription:
      "Output tokens cost 3x to 5x more than input tokens across major LLM APIs. Learn token cost formulas, schema compression, and max_tokens guardrails.",
    canonicalUrl:
      "https://promptbill.online/blog/output-token-math-why-completions-drain-api-budgets",
    ogImage: "https://promptbill.online/images/blog/hero-output-tokens.svg",
    category: "Invoicing & Billing",
    tags: ["token economics", "output tokens", "api billing", "cost optimization"],
    publishedAt: "2026-12-10",
    updatedAt: "2026-12-10",
    readTimeMinutes: 7,
    featured: true,
    heroImage: {
      src: "/images/blog/hero-output-tokens.svg",
      alt: "Diagram comparing parallel prompt prefill against sequential autoregressive output token generation",
      width: 1200,
      height: 675,
      caption:
        "Input prompts prefill in parallel while output tokens generate sequentially, driving higher per-token completion rates.",
    },
    author: EDITORIAL_AUTHOR,
    keyTakeaways: [
      "Output tokens routinely cost 3x to 5x more per million tokens than input tokens because sequential decoding is memory-bandwidth bound.",
      "Even a balanced 1:1 token volume can push 75% to 83% of your invoice onto completion tokens when output rates are 3x to 5x higher.",
      "Compact JSON keys, zero-preamble system instructions, and p95-calibrated max_tokens ceilings curb runaway billing spikes.",
      "Always model blended cost per request using actual production output ratios in the PromptBill Calculator before locking in a model.",
    ],
    sections: [
      {
        id: "why-completion-tokens-cost-more",
        heading: "Why Completion Tokens Cost More Per Million",
        level: 2,
        paragraphs: [
          "When an application sends a long prompt or retrieved document set, the inference engine processes input tokens in parallel during prefill. Matrix operations utilize accelerator compute efficiently, keeping input token unit economics comparatively lean.",
          "Completion generation operates step by step. Each new token depends on prior tokens and updates the key-value cache, shifting pressure onto memory bandwidth and latency budgets. Providers reflect that per-step resource profile in higher completion rates.",
        ],
        blockquote: {
          quote:
            "Teams frequently optimize prompt length first while ignoring a 4x output price multiplier—only to discover completion tokens dominate their monthly bill.",
          attribution: "PromptBill Token Economics Notes",
        },
        table: {
          caption:
            "Illustrative Blended Spend Share Across Workload Profiles (4x Output-to-Input Multiplier)",
          headers: [
            "Workload Type",
            "Avg Input Tokens",
            "Avg Output Tokens",
            "Output Share of Cost",
          ],
          rows: [
            ["Intent Classification", "1,400", "20", "5.4%"],
            ["Support Copilot", "2,200", "420", "43.3%"],
            ["Code & Schema Synthesis", "1,800", "950", "67.8%"],
            ["Multi-Step Reasoning", "2,600", "2,400", "78.7%"],
          ],
        },
      },
      {
        id: "hidden-completion-multipliers",
        heading: "Three Hidden Multipliers in Production Billing",
        level: 2,
        paragraphs: [
          "Raw user-visible text often understates billed completion tokens. Three recurring patterns quietly inflate output volume across production endpoints:",
        ],
        bullets: [
          "Repetitive JSON field names and verbose enum labels repeated across array items.",
          "Conversational framing ('Here is the updated response...') when system instructions omit strict output rules.",
          "Internal reasoning or thinking tokens billed at completion rates on reasoning-enabled models.",
        ],
        callout: {
          variant: "tip",
          title: "AdSense & Editorial Verification Rule",
          body: "Whenever you publish a cost guide on promptbill.online, include your own measured p50/p95 token ratios and verify current provider rates in the live registry before publishing.",
        },
      },
      {
        id: "prompt-guardrail-for-concise-output",
        heading: "Compact Output Guardrail Prompt & Schema Pattern",
        level: 2,
        paragraphs: [
          "Pairing concise field keys with explicit no-filler instructions lowers completion token counts while keeping downstream parsers deterministic.",
        ],
        codeBlock: {
          id: "compact-output-prompt",
          title: "Deterministic Low-Token Output Directive",
          language: "text",
          code: `Return strictly valid JSON with no markdown fences, preamble, or commentary.
Use short keys: {"ok": boolean, "code": string, "summary": string (<=25 words)}.
Cap max_tokens to the p95 response length observed in staging logs.`,
        },
        callout: {
          variant: "info",
          title: "Watch for Truncation",
          body: "Setting max_tokens too low causes mid-JSON truncation and retry loops, which can cost more than a well-calibrated ceiling.",
        },
      },
    ],
    faqs: [
      {
        question: "Why do output tokens cost more than input tokens on LLM APIs?",
        answer:
          "Input tokens are processed largely in parallel during prompt prefill, whereas output tokens are generated sequentially token-by-token, creating higher per-token memory-bandwidth and latency costs.",
      },
      {
        question: "Does max_tokens bill me for unused tokens?",
        answer:
          "No. API billing charges for tokens actually generated, not the maximum cap parameter—though setting a sensible cap prevents runaway loops from generating excessive tokens.",
      },
      {
        question: "How can I reduce output tokens without hurting answer quality?",
        answer:
          "Remove conversational filler, shorten verbose JSON keys, enforce concise length limits in system prompts, and route simple tasks to models sized for the job.",
      },
    ],
    citations: [
      {
        title: "PromptBill LLM API Cost Calculator",
        url: "https://promptbill.online/calculator",
        publisher: "PromptBill",
        verifiedDate: "2026-12-10",
      },
      {
        title: "PromptBill Model Comparison Engine",
        url: "https://promptbill.online/compare",
        publisher: "PromptBill",
        verifiedDate: "2026-12-10",
      },
    ],
    relatedSlugs: [
      "prompt-caching-break-even-math-for-long-system-prompts",
      "hybrid-model-routing-cutting-inference-spend-safely",
      "auditing-llm-invoices-catching-retry-storms-early",
    ],
  },
  {
    slug: "prompt-caching-break-even-math-for-long-system-prompts",
    title:
      "Prompt Caching Break-Even Math: When Cached Prefixes Save Money vs. Add Overhead",
    subtitle:
      "A clear break-even framework for static system instructions, few-shot examples, and cache TTL windows.",
    metaTitle:
      "Prompt Caching Break-Even Math for LLM APIs | PromptBill",
    metaDescription:
      "Calculate when prompt caching lowers LLM API costs and when cache write overhead or low hit rates erase savings.",
    canonicalUrl:
      "https://promptbill.online/blog/prompt-caching-break-even-math-for-long-system-prompts",
    ogImage: "https://promptbill.online/images/blog/hero-prompt-caching.svg",
    category: "Automation",
    tags: ["prompt caching", "cache hit rate", "token math", "automation"],
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    readTimeMinutes: 6,
    featured: false,
    heroImage: {
      src: "/images/blog/hero-prompt-caching.svg",
      alt: "Workflow chart illustrating static prefix placement ahead of dynamic user variables for prompt caching",
      width: 1200,
      height: 675,
    },
    author: EDITORIAL_AUTHOR,
    keyTakeaways: [
      "Prompt caching only delivers net savings when repeated prefix hits outweigh any cache write or storage premiums over your traffic cadence.",
      "Dynamic timestamps, user IDs, or mutable tool definitions placed at the top of a prompt invalidate prefix reuse.",
      "Keep immutable instructions and reference context at the very beginning of the prompt and append volatile inputs at the end.",
    ],
    sections: [
      {
        id: "prefix-ordering-rules",
        heading: "Keep Static Prefixes First and Volatile Inputs Last",
        level: 2,
        paragraphs: [
          "Prefix caching relies on byte- or token-identical prefixes across consecutive requests. Putting per-request metadata such as timestamps or session IDs at the start breaks cache alignment before the shared instructions are even read.",
        ],
        codeBlock: {
          id: "prefix-order-example",
          title: "Cache-Friendly Prompt Layout",
          language: "text",
          code: `[1. Static System Policy + Stable Few-Shot Examples]  <-- Cacheable prefix
[2. Static Reference Rubric / Policy Manual]          <-- Cacheable prefix
[3. Dynamic User Query + Request-Specific Context]    <-- Appended at tail`,
        },
        callout: {
          variant: "warning",
          title: "Avoid Volatile Timestamps in System Prompts",
          body: "Injecting current_time or random request IDs into the static prefix forces cache misses even when your instructions are unchanged.",
        },
      },
      {
        id: "measuring-hit-rate",
        heading: "Tracking Real Hit Rates Instead of Assumed Savings",
        level: 2,
        paragraphs: [
          "Low-traffic endpoints with long idle gaps between calls may experience cache expiration before the next request arrives. Always measure actual cached token counts in API usage logs rather than assuming 100% hit rates.",
        ],
      },
    ],
    faqs: [
      {
        question: "Why does prompt caching sometimes not lower my bill?",
        answer:
          "If requests arrive too infrequently for the cache TTL window, or if dynamic variables sit ahead of static text, cache hit rates stay low and cache creation overhead can offset savings.",
      },
      {
        question: "Where should dynamic user messages go in a cached prompt?",
        answer:
          "Place static rules and reference text at the start of the prompt and append dynamic user queries or variable data at the end.",
      },
    ],
    citations: [
      {
        title: "PromptBill Live Model Leaderboard",
        url: "https://promptbill.online/leaderboard",
        publisher: "PromptBill",
        verifiedDate: "2026-12-08",
      },
    ],
    relatedSlugs: [
      "output-token-math-why-completions-drain-api-budgets",
      "hybrid-model-routing-cutting-inference-spend-safely",
      "auditing-llm-invoices-catching-retry-storms-early",
    ],
  },
  {
    slug: "hybrid-model-routing-cutting-inference-spend-safely",
    title:
      "Hybrid Model Routing: Sending Routine Requests to Fast Models Without Losing Quality",
    subtitle:
      "How to split classification, extraction, and drafting across tiered models with confidence checks and clean fallbacks.",
    metaTitle:
      "Hybrid Model Routing for Lower LLM API Costs | PromptBill",
    metaDescription:
      "Learn how hybrid model routing pairs compact models for routine traffic with stronger models for complex or high-stakes prompts.",
    canonicalUrl:
      "https://promptbill.online/blog/hybrid-model-routing-cutting-inference-spend-safely",
    ogImage: "https://promptbill.online/images/blog/hero-model-routing.svg",
    category: "AI Prompts",
    tags: ["model routing", "ai prompts", "cost optimization", "fallbacks"],
    publishedAt: "2026-12-06",
    updatedAt: "2026-12-06",
    readTimeMinutes: 6,
    featured: false,
    heroImage: {
      src: "/images/blog/hero-model-routing.svg",
      alt: "Routing diagram directing simple prompts to compact models and escalated prompts to flagship models",
      width: 1200,
      height: 675,
    },
    author: EDITORIAL_AUTHOR,
    keyTakeaways: [
      "Not every prompt requires your highest-cost model; simple formatting, routing, and extraction often succeed on smaller models.",
      "Use explicit escalation criteria—such as low confidence, schema validation failure, or complex multi-step constraints—to promote harder tasks.",
      "Benchmark quality and latency on your real task distribution before shifting production traffic.",
    ],
    sections: [
      {
        id: "tiered-routing-design",
        heading: "Designing Tiered Routes With Explicit Escalation",
        level: 2,
        paragraphs: [
          "A practical routing layer evaluates incoming task complexity or validates the initial response schema. If validation passes, you keep the lower-cost completion; if confidence is low or schema checks fail, you escalate to a stronger model.",
        ],
        table: {
          caption: "Example Tiered Routing Decision Matrix",
          headers: ["Task Profile", "Primary Route", "Escalation Trigger"],
          rows: [
            ["Tagging & Short Extraction", "Compact / Mini Model", "Invalid JSON or ambiguous label"],
            ["Standard User Q&A", "Mid-Tier / Fast Model", "Missing grounded evidence"],
            ["Complex Synthesis & Code", "Flagship / Reasoning Model", "Multi-file or high-risk output"],
          ],
        },
      },
    ],
    faqs: [
      {
        question: "What is hybrid model routing in LLM applications?",
        answer:
          "It is the practice of sending straightforward requests to lower-cost models while escalating complex, ambiguous, or high-stakes requests to more capable models.",
      },
      {
        question: "How do I prevent quality drops when routing to cheaper models?",
        answer:
          "Enforce strict output schemas, test on representative evaluation sets, and configure automatic escalation when validation checks fail.",
      },
    ],
    citations: [
      {
        title: "PromptBill Model Comparison Directory",
        url: "https://promptbill.online/compare",
        publisher: "PromptBill",
        verifiedDate: "2026-12-06",
      },
    ],
    relatedSlugs: [
      "output-token-math-why-completions-drain-api-budgets",
      "prompt-caching-break-even-math-for-long-system-prompts",
      "auditing-llm-invoices-catching-retry-storms-early",
    ],
  },
  {
    slug: "auditing-llm-invoices-catching-retry-storms-early",
    title:
      "Auditing LLM Invoices: Catching Retry Storms, Loops, and Silent Token Drift",
    subtitle:
      "A practical billing audit checklist to reconcile provider invoices against application metrics and user growth.",
    metaTitle:
      "Auditing LLM Invoices & Catching Token Drift | PromptBill",
    metaDescription:
      "Spot runaway retries, unbounded context growth, and unexpected token spikes before your monthly LLM bill surprises you.",
    canonicalUrl:
      "https://promptbill.online/blog/auditing-llm-invoices-catching-retry-storms-early",
    ogImage: "https://promptbill.online/images/blog/hero-invoice-audit.svg",
    category: "Case Studies",
    tags: ["billing audit", "retries", "observability", "case studies"],
    publishedAt: "2026-12-04",
    updatedAt: "2026-12-04",
    readTimeMinutes: 5,
    featured: false,
    heroImage: {
      src: "/images/blog/hero-invoice-audit.svg",
      alt: "Minimalist audit dashboard illustration showing request volume versus billed tokens",
      width: 1200,
      height: 675,
    },
    author: EDITORIAL_AUTHOR,
    keyTakeaways: [
      "A sudden jump in billed tokens without a matching spike in active users often points to retry loops or expanding conversation histories.",
      "Always cap retries with exponential backoff and a strict per-request attempt budget.",
      "Compare estimated calculator baselines against actual usage logs weekly.",
    ],
    sections: [
      {
        id: "common-billing-anomalies",
        heading: "Spotting Anomalies Between Traffic and Billed Tokens",
        level: 2,
        paragraphs: [
          "When upstream rate limits or transient timeouts occur, aggressive client retries can multiply billed requests several times over. Pair bounded retry budgets with per-feature token tracking so spikes are isolated quickly.",
        ],
        bullets: [
          "Track tokens per successful user action rather than raw API call counts alone.",
          "Trim or summarize long chat histories instead of appending unbounded turns.",
          "Alert on sudden jumps in average output tokens per request.",
        ],
      },
    ],
    faqs: [
      {
        question: "Why is my LLM bill higher than my cost calculator estimate?",
        answer:
          "Differences usually stem from higher-than-estimated output token lengths, uncached prompts, retry loops on errors, or hidden reasoning tokens.",
      },
    ],
    citations: [
      {
        title: "PromptBill Cost Calculator",
        url: "https://promptbill.online/calculator",
        publisher: "PromptBill",
        verifiedDate: "2026-12-04",
      },
    ],
    relatedSlugs: [
      "output-token-math-why-completions-drain-api-budgets",
      "prompt-caching-break-even-math-for-long-system-prompts",
      "hybrid-model-routing-cutting-inference-spend-safely",
    ],
  },
];

export function getSortedPosts(): BlogPost[] {
  return [...BLOG_POSTS].sort(
    (a, b) =>
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
}

export function getFeaturedPost(): BlogPost {
  const sorted = getSortedPosts();
  return sorted.find((p) => p.featured) ?? sorted[0];
}

export function getPostBySlug(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

export function getRelatedPosts(post: BlogPost): BlogPost[] {
  const bySlug = post.relatedSlugs
    .map((s) => getPostBySlug(s))
    .filter((p): p is BlogPost => Boolean(p))
    .filter((p) => p.slug !== post.slug);

  if (bySlug.length >= 3) {
    return bySlug.slice(0, 3);
  }

  const fallback = getSortedPosts().filter(
    (p) => p.slug !== post.slug && !bySlug.some((item) => item.slug === p.slug)
  );
  return [...bySlug, ...fallback].slice(0, 3);
}
