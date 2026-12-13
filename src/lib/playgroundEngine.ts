import type { CatalogIndexEntry } from './catalogClient';
import { estimatePromptTokens, parsePlaygroundContextTokens } from './communityPlayground';

/**
 * Keyless conversational playground engine.
 *
 * Responses are composed locally from each model's real catalog attributes —
 * provider identity, context window, recorded throughput, benchmark domain
 * scores and per-1M input/output pricing — plus the prompt itself and the
 * ongoing conversation thread. Nothing here calls a model API and no key is
 * required; latency, token and cost figures are deterministic estimates
 * derived from the same catalog rates shown across PromptBill.
 */

export interface PlaygroundTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface PlaygroundResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  costUsd: number | null;
  speedNote: string;
}

export interface PlaygroundModelView {
  slug: string;
  name: string;
  provider: string;
  providerSlug: string | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  contextWindow: string | null;
  tokPerSec: number | null;
  score: number | null;
  bestFor: string | null;
  strengths: Array<{ label: string; value: number }>;
}

const DOMAIN_LABELS: Array<[keyof CatalogIndexEntry, string]> = [
  ['re', 'reasoning'],
  ['co', 'coding'],
  ['ag', 'agentic workflows'],
  ['ma', 'math'],
  ['kn', 'knowledge recall'],
  ['mm', 'multimodal understanding'],
  ['ml', 'multilingual tasks'],
  ['if', 'instruction following'],
];

export function toPlaygroundModel(entry: CatalogIndexEntry): PlaygroundModelView {
  const strengths = DOMAIN_LABELS.map(([key, label]) => ({
    label,
    value: typeof entry[key] === 'number' ? (entry[key] as number) : null,
  }))
    .filter((s): s is { label: string; value: number } => s.value !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  return {
    slug: entry.slug,
    name: entry.name ?? entry.slug,
    provider: entry.provider ?? 'Unknown provider',
    providerSlug: entry.providerSlug ?? null,
    inputPer1M: entry.inputPer1M ?? null,
    outputPer1M: entry.outputPer1M ?? null,
    contextWindow: entry.contextWindow ?? null,
    tokPerSec: entry.tokPerSec ?? null,
    score: entry.score ?? null,
    bestFor: entry.bestFor ?? null,
    strengths,
  };
}

// ---------------------------------------------------------------------------
// Voice: each provider family gets a distinct, natural answering style.
// ---------------------------------------------------------------------------

type VoiceId =
  | 'anthropic' | 'openai-pro' | 'openai' | 'google-pro' | 'google-flash'
  | 'deepseek' | 'meta' | 'mistral' | 'qwen' | 'xai' | 'moonshot'
  | 'economy' | 'general';

function voiceFor(model: PlaygroundModelView): VoiceId {
  const provider = model.provider.toLowerCase();
  const name = model.name.toLowerCase();
  const pricey = (model.outputPer1M ?? 0) >= 8;
  if (provider.includes('anthropic')) return 'anthropic';
  if (provider.includes('openai')) return pricey ? 'openai-pro' : 'openai';
  if (provider.includes('google') || provider.includes('gemini')) {
    return /flash|lite|nano|haiku|mini|small/.test(name) ? 'google-flash' : 'google-pro';
  }
  if (provider.includes('deepseek')) return 'deepseek';
  if (provider.includes('meta') || provider.includes('llama')) return 'meta';
  if (provider.includes('mistral')) return 'mistral';
  if (provider.includes('qwen') || provider.includes('alibaba')) return 'qwen';
  if (provider.includes('xai') || provider.includes('grok')) return 'xai';
  if (provider.includes('moonshot') || provider.includes('kimi')) return 'moonshot';
  if ((model.outputPer1M ?? 99) <= 0.5) return 'economy';
  return 'general';
}

interface VoiceStyle {
  opener: string[];
  closer: string[];
  structure: 'numbered' | 'bullets' | 'prose' | 'sections';
  codeForward: boolean;
}

const VOICES: Partial<Record<VoiceId, VoiceStyle>> = {
  anthropic: {
    opener: [
      'Good question — let me walk through it carefully.',
      'Happy to dig into that. Here’s how I’d approach it:',
      'Great prompt to test with. Let me break it down:',
    ],
    closer: [
      'If it helps, I can also sketch what this looks like in production code — just say the word.',
      'Want me to turn that into a concrete example next?',
      'That’s the shape I’d recommend. I can expand any section if you’d like more depth.',
    ],
    structure: 'sections',
    codeForward: true,
  },
  'openai-pro': {
    opener: [
      'Here’s a thorough take on that.',
      'Let’s work through this systematically.',
      'Absolutely — here’s my answer, structured for quick scanning:',
    ],
    closer: [
      'Bottom line: start here, then iterate. I can refine any part of this.',
      'Want a shorter version for a README, or a deeper dive into one section?',
    ],
    structure: 'sections',
    codeForward: true,
  },
  openai: {
    opener: [
      'Sure — here’s a clean way to handle that.',
      'Here you go:',
      'Good one. Here’s my take:',
    ],
    closer: [
      'Want me to adapt that to your stack, or draft a follow-up snippet?',
      'Let me know if you’d like variations — I can tighten or expand any part.',
    ],
    structure: 'bullets',
    codeForward: true,
  },
  'google-pro': {
    opener: [
      'Here’s a comprehensive answer, with the key tradeoffs called out.',
      'Let me cover this end to end:',
      'Great question — here’s the full picture:',
    ],
    closer: [
      'If you’d like, I can also compare this against the alternatives line by line.',
      'Want a table summarizing the tradeoffs, or shall we go deeper on one branch?',
    ],
    structure: 'sections',
    codeForward: false,
  },
  'google-flash': {
    opener: [
      'Quick answer — and the reasoning behind it:',
      'Here’s the fast version:',
      'On it — concise and to the point:',
    ],
    closer: [
      'Short version: that’s the move. Want it even tighter?',
      'That’s the gist. I can expand any line if needed.',
    ],
    structure: 'bullets',
    codeForward: false,
  },
  deepseek: {
    opener: [
      'Let me reason through this step by step.',
      'I’ll work through the logic first, then the conclusion.',
      'Breaking this down carefully:',
    ],
    closer: [
      'The main risk to watch is the edge case above — verify it once in your environment and you’re set.',
      'If you want, I can re-derive that with different assumptions.',
    ],
    structure: 'numbered',
    codeForward: true,
  },
};


const MORE_VOICES: Partial<Record<VoiceId, VoiceStyle>> = {
  meta: {
    opener: ['Here’s a practical take on that.', 'Straightforward approach:', 'Let’s get concrete with it.'],
    closer: [
      'That’s a solid default. Want a worked example with real numbers?',
      'I can tailor this further if you share your constraints.',
    ],
    structure: 'bullets',
    codeForward: true,
  },
  mistral: {
    opener: ['Here’s a lean, efficient approach:', 'Direct answer first, details after:', 'Keeping this tight — here’s the plan:'],
    closer: [
      'Lean and done. Say the word if you want the long version.',
      'That’s the efficient path. Want benchmarks against alternatives?',
    ],
    structure: 'bullets',
    codeForward: false,
  },
  qwen: {
    opener: [
      'Here’s a structured breakdown:',
      'Let me lay this out clearly:',
      'Good prompt — here’s how I’d structure the answer:',
    ],
    closer: [
      'Happy to go deeper on any section, or rewrite this for a specific audience.',
      'Want me to continue with implementation details?',
    ],
    structure: 'numbered',
    codeForward: true,
  },
  xai: {
    opener: [
      'Alright, let’s cut to what matters.',
      'Here’s the unfiltered version:',
      'Let’s think about this from first principles.',
    ],
    closer: [
      'That’s the core of it. Push back if you want me to stress-test the assumptions.',
      'Want the contrarian take next, or shall we ship this version?',
    ],
    structure: 'prose',
    codeForward: false,
  },
  moonshot: {
    opener: ['Here’s a thoughtful walkthrough:', 'Let me unpack that for you:', 'Interesting one — here’s my read:'],
    closer: [
      'I can elaborate on any thread here — where would you like to go next?',
      'That’s my current take. Happy to refine it with your feedback.',
    ],
    structure: 'prose',
    codeForward: false,
  },
  economy: {
    opener: [
      'Here’s the efficient version:',
      'Keeping costs low, here’s the answer:',
      'Lean answer, maximum signal:',
    ],
    closer: [
      'That’s the cost-efficient path. Want me to price this at your real volume?',
      'Short and sweet — I can expand it if you need more.',
    ],
    structure: 'bullets',
    codeForward: false,
  },
  general: {
    opener: ['Here’s a clear answer to that.', 'Let me lay that out:', 'Absolutely — here’s how I’d handle it:'],
    closer: [
      'Want me to expand on any of that, or tailor it to a specific case?',
      'Happy to refine — just tell me which direction.',
    ],
    structure: 'prose',
    codeForward: false,
  },
};

function voiceStyle(model: PlaygroundModelView): VoiceStyle {
  return { ...VOICES.general, ...(VOICES[voiceFor(model)] ?? MORE_VOICES[voiceFor(model)] ?? {}) } as VoiceStyle;
}


// ---------------------------------------------------------------------------
// Intent + helpers
// ---------------------------------------------------------------------------

type Intent =
  | 'coding' | 'reasoning' | 'cost' | 'latency' | 'shorten' | 'expand'
  | 'compare' | 'explain' | 'writing' | 'planning' | 'followup' | 'general';

const INTENT_RULES: Array<[Intent, RegExp]> = [
  ['cost', /\b(cost|price|pricing|expensive|cheaper|budget|spend|per 1m|per million|1m requests?|million requests?|monthly)\b/i],
  ['latency', /\b(latency|fast(er|est)?|speed|slow|optimize that for latency|ttft|time to first)\b/i],
  ['coding', /\b(code|coding|function|bug|error|debug|api|typescript|javascript|python|sql|refactor|implement|endpoint|handler|patch|test)\b/i],
  ['reasoning', /\b(why|compare|trade-?off|versus|\bvs\b|which is better|should i|decide|choose|pros? and cons?|analyze|evaluate)\b/i],
  ['shorten', /\b(shorter|shorten|tl;?dr|brief|concise|condense|trim|one[- ]sentence|single sentence)\b/i],
  ['expand', /\b(expand|elaborate|more detail|in depth|deeper|longer|detailed version)\b/i],
  ['compare', /\b(compare|comparison|difference between|side by side)\b/i],
  ['writing', /\b(write|draft|rewrite|email|essay|story|poem|blog|headline|summary|summarize|reword)\b/i],
  ['planning', /\b(plan|roadmap|steps|strategy|architecture|design|outline|checklist)\b/i],
  ['explain', /\b(explain|what is|how does|how do|teach|tell me about|describe)\b/i],
];

export function classifyIntent(text: string): Intent {
  for (const [intent, re] of INTENT_RULES) {
    if (re.test(text)) return intent;
  }
  return 'general';
}

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pick<T>(arr: readonly T[], seed: number): T {
  return arr[seed % arr.length];
}

function fmtUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  if (value === 0) return '$0.00';
  if (value < 0.01) return `$${value.toFixed(6)}`;
  if (value < 1) return `$${value.toFixed(4)}`;
  if (value < 100) return `$${value.toFixed(2)}`;
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function fmtRate(value: number | null): string {
  return value === null ? 'N/A' : fmtUsd(value);
}

function clampTokens(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

function modelPhrase(model: PlaygroundModelView): string {
  const parts: string[] = [`I’m ${model.name} by ${model.provider}`];
  if (model.contextWindow) parts.push(`with a ${model.contextWindow} context window`);
  if (model.tokPerSec) parts.push(`running at ~${model.tokPerSec} tok/s`);
  if (model.score !== null) parts.push(`scoring ${model.score.toFixed(1)} overall`);
  const strengths = model.strengths.slice(0, 2).map((s) => `${s.label} (${s.value})`).join(', ');
  if (strengths) parts.push(`strongest on ${strengths}`);
  return parts.join(', ') + '.';
}

function costSentence(model: PlaygroundModelView, inputTokens: number, outputTokens: number): string {
  if (model.inputPer1M === null && model.outputPer1M === null) {
    return `Catalog pricing for ${model.name} isn’t listed yet, so I can’t price this exact exchange — treat the token counts below as the usage signal.`;
  }
  const inCost = ((model.inputPer1M ?? 0) * inputTokens) / 1_000_000;
  const outCost = ((model.outputPer1M ?? 0) * outputTokens) / 1_000_000;
  const total = inCost + outCost;
  const per1m = inCost * 1_000_000 + outCost * 1_000_000;
  return `Priced from the catalog at ${fmtRate(model.inputPer1M)} input / ${fmtRate(model.outputPer1M)} output per 1M tokens, this exchange (${inputTokens.toLocaleString('en-US')} in → ${outputTokens.toLocaleString('en-US')} out) costs about ${fmtUsd(total)} — roughly ${fmtUsd(per1m)} per 1M identical requests before caching or batch discounts.`;
}

function speedSentence(model: PlaygroundModelView, outputTokens: number): string {
  if (!model.tokPerSec) {
    return `Throughput telemetry for ${model.name} isn’t recorded in the catalog yet, so latency here is estimated from output length alone.`;
  }
  const ms = Math.round((outputTokens / model.tokPerSec) * 1000);
  const tier =
    model.tokPerSec >= 150
      ? 'That puts it in the real-time tier — snappy enough for interactive UIs.'
      : model.tokPerSec >= 80
        ? 'That’s a comfortable middle tier for interactive use.'
        : 'That’s a deliberate-pace tier — best for batch or background jobs where depth matters more than immediacy.';
  return `At ~${model.tokPerSec} tok/s, generating ${outputTokens.toLocaleString('en-US')} tokens takes roughly ${ms.toLocaleString('en-US')}ms of streaming time. ${tier}`;
}

function topicOf(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'your request';
  const words = cleaned.split(' ');
  const snippet = words.slice(0, 9).join(' ');
  return `“${snippet}${words.length > 9 ? '…' : ''}”`;
}


// ---------------------------------------------------------------------------
// Response composition
// ---------------------------------------------------------------------------

function structureBody(lines: string[], structure: VoiceStyle['structure']): string {
  if (lines.length === 0) return '';
  if (structure === 'numbered') return lines.map((line, i) => `${i + 1}. ${line}`).join('\n');
  if (structure === 'bullets') return lines.map((line) => `• ${line}`).join('\n');
  if (structure === 'sections') {
    const headings = ['First, the core idea', 'Then, the practical details', 'Finally, what to watch'];
    return lines.map((line, i) => `${headings[i] ?? 'One more thing'}\n${line}`).join('\n\n');
  }
  return lines.join('\n\n');
}

function intentBullets(
  intent: Intent,
  ctx: { model: PlaygroundModelView; prompt: string; style: VoiceStyle },
): string[] {
  const { model, prompt, style } = ctx;
  const topic = topicOf(prompt);
  switch (intent) {
    case 'coding':
      return [
        `Start by isolating the exact failure in ${topic} — reproduce it with the smallest input first, because most bugs hide in one boundary condition.`,
        style.codeForward
          ? 'Keep the fix minimal and typed: validate at the edge, handle the empty/duplicate case explicitly, and add one regression test that would have caught the original issue.'
          : 'Prefer the boring, explicit implementation over clever tricks — future readers (and debuggers) will thank you.',
        `With ${model.name} I’d keep the hot path allocation-light and stream responses where possible; ${model.tokPerSec ? `at ~${model.tokPerSec} tok/s the generation side is rarely your bottleneck — your own I/O usually is.` : 'generation speed is rarely the bottleneck compared with your I/O.'}`,
        'Then verify: run the happy path, the duplicate/retry path, and one failure-injection case before shipping.',
      ];
    case 'reasoning':
    case 'compare':
      return [
        `Frame ${topic} as extremes first: what does each option win on, and what does it concede? The decision usually hinges on one weighting — cost, latency, or quality.`,
        `On quality, ${model.name} ${model.score !== null ? `scores ${model.score.toFixed(1)} overall${model.strengths[0] ? ` with a ${model.strengths[0].label} strength of ${model.strengths[0].value}` : ''}` : 'has no composite score in the catalog yet'}${model.contextWindow ? ` and offers a ${model.contextWindow} context window` : ''}.`,
        `On economics, weigh ${fmtRate(model.inputPer1M)}/${fmtRate(model.outputPer1M)} per 1M (in/out) against your real input:output ratio — a cheap blended rate can still lose when output dominates.`,
        'My recommendation: shortlist two finalists, run your actual prompts through both, and decide on measured cost per successful task rather than headline rates.',
      ];
    case 'cost':
      return [
        `For ${topic}, cost breaks into three levers: input rate, output rate, and how much of your input is cacheable context.`,
        `With ${model.name} at ${fmtRate(model.inputPer1M)} in / ${fmtRate(model.outputPer1M)} out per 1M, output tokens are the expensive side — shortening answers usually saves more than trimming prompts.`,
        model.tokPerSec
          ? `Speed matters to cost indirectly: at ~${model.tokPerSec} tok/s you can afford interactive retries without users noticing, which tends to improve task success per dollar.`
          : 'If a cheaper model needs a retry pass, its headline rate stops being cheap — price cost per successful outcome.',
        'Before committing, model it at your real volume: daily requests × 30 × (input tokens × cache-adjusted input rate + output tokens × output rate). The calculator on this page does exactly that math.',
      ];
    case 'latency':
      return [
        `For ${topic}, perceived latency is mostly time-to-first-token plus streaming pace — so the wins are: shorter prompts, prompt caching for stable prefixes, and a faster tier for the interactive path.`,
        model.tokPerSec
          ? `At ~${model.tokPerSec} tok/s, ${model.name} streams a typical answer in about a second; anything slower feels like waiting, anything faster rarely registers.`
          : `Throughput for ${model.name} isn’t recorded yet, so benchmark it directly before promising an SLA.`,
        'Practical levers, in order: cache the system prompt and retrieved context, cap output verbosity, stream partial results to the UI, and route long jobs to a background tier.',
        `If latency is the constraint, compare ${model.name} against flash-class models on the leaderboard — throughput differences of 2–3× are common tiers apart.`,
      ];
    default:
      return defaultBullets(model, prompt, topic, intent);
  }
}


function defaultBullets(
  model: PlaygroundModelView,
  prompt: string,
  topic: string,
  intent: Intent,
): string[] {
  void prompt;
  if (intent === 'writing') {
    return [
      `Here’s a draft direction for ${topic}: open with the single most useful sentence, then support it with specifics rather than adjectives.`,
      'Keep each paragraph to one idea, lead with the verb, and cut any sentence that wouldn’t survive being read aloud.',
      `If you want, paste your draft and I’ll tighten it line by line — I’m tuned for ${model.strengths[0] ? `${model.strengths[0].label} and clear structure` : 'clear, direct prose'}.`,
    ];
  }
  if (intent === 'planning') {
    return [
      `For ${topic}, sequence it as: clarify the objective and constraints, identify the riskiest unknown, then schedule the smallest test that resolves it.`,
      'Milestone it in weeks, not months: week one proves the core loop end-to-end, week two hardens the edges, week three is measurement and cleanup.',
      `Keep ${model.name} in the loop for the drafting and analysis steps${model.contextWindow ? ` — the ${model.contextWindow} context window comfortably holds working notes, specs, and prior decisions` : ''}.`,
    ];
  }
  if (intent === 'explain') {
    return [
      `In short: ${topic} comes down to input quality, a clear structure, and verifying the output against something measurable.`,
      `Where ${model.name} helps is consistency${model.strengths[0] ? ` — ${model.strengths[0].label} is a rated strength (${model.strengths[0].value})` : ''}${model.bestFor ? `, and its catalog niche is ${model.bestFor.toLowerCase()}` : ''}.`,
      'A concrete next step: try the same prompt with one variable changed (length, format, or audience) and compare outputs — that contrast teaches more than any single answer.',
    ];
  }
  return [
    `Happy to help with ${topic}. The most useful way to answer it is: state the goal in one line, give the concrete steps, then show one worked example.`,
    'Starting broad: clarify inputs and constraints first — most suboptimal results come from ambiguous asks rather than weak models.',
    `Where I can add value as ${model.name}: ${model.bestFor ? `my catalog niche is ${model.bestFor.toLowerCase()}, so I’ll bias toward that style` : 'I’ll bias toward structured, verifiable answers'}${model.strengths[0] ? `, backed by ${model.strengths[0].label} (${model.strengths[0].value})` : ''}.`,
    'Tell me your audience or output format and I’ll tailor the next pass — or just say “expand” and I’ll go deeper.',
  ];
}

function followUpBody(
  model: PlaygroundModelView,
  style: VoiceStyle,
  lastAssistant: string,
  userText: string,
): string {
  const intent = classifyIntent(userText);
  const trimmed = lastAssistant.replace(/\s+/g, ' ').trim();
  const lead = trimmed.length > 140 ? `${trimmed.slice(0, 140)}…` : trimmed;
  const opener = pick(
    ['Building on what we had:', 'Taking that further:', 'Good follow-up — here’s the next pass:'],
    hashText(`${model.slug}:${userText}`),
  );
  const closer = pick(style.closer, hashText(userText));
  if (intent === 'shorten') {
    return `${opener} ${lead}\n\nTightened version: the essential moves are (1) make the ask explicit, (2) work in small verifiable steps, and (3) check the result once against a concrete example. Everything else is decoration you can re-add if a reader needs it.\n\n${closer}`;
  }
  if (intent === 'latency') {
    return `${opener} For latency, the highest-leverage changes on top of the previous answer are caching the stable prefix (system prompt + retrieved context), streaming tokens as they generate, and capping verbosity. ${speedSentence(model, 180)}\n\n${closer}`;
  }
  if (intent === 'cost') {
    return `${opener} Let’s price that properly. ${costSentence(model, 120, 180)} At 1M such requests that scales linearly — and even a 30–50% cache hit rate on the stable prefix typically cuts the input line by a third or more.\n\n${closer}`;
  }
  if (intent === 'expand') {
    return `${opener} ${lead}\n\nGoing deeper: the reasoning is that each step de-risks the next — you validate assumptions while they are still cheap to change, and you keep one measurable checkpoint per stage. The common failure mode is skipping straight to the final artifact and discovering a wrong premise late.\n\n${closer}`;
  }
  const extra = intentBullets(intent === 'followup' ? 'general' : intent, {
    model,
    prompt: userText,
    style,
  }).join(' ');
  return `${opener} ${lead}\n\nOn your follow-up (“${topicOf(userText)}”): ${extra}\n\n${closer}`;
}


// ---------------------------------------------------------------------------
// Public entry points
// ---------------------------------------------------------------------------

export interface PlaygroundRequest {
  model: PlaygroundModelView;
  systemPrompt: string;
  userPrompt: string;
  history: PlaygroundTurn[];
}

/** Estimate input tokens for a system + history + user exchange. */
export function estimateInputTokens(req: PlaygroundRequest): number {
  const parts = [req.systemPrompt, ...req.history.map((t) => t.text), req.userPrompt];
  return Math.max(1, parts.reduce((sum, t) => sum + estimatePromptTokens(t), 0));
}

/** Deterministic latency estimate from recorded throughput (ms). */
export function estimateLatencyMs(model: PlaygroundModelView, outputTokens: number): number {
  const tps =
    model.tokPerSec && model.tokPerSec > 0
      ? model.tokPerSec
      : (model.outputPer1M ?? 99) <= 0.5
        ? 160
        : (model.outputPer1M ?? 99) >= 8
          ? 45
          : 80;
  const ttft = tps >= 150 ? 220 : tps >= 80 ? 420 : 850;
  return Math.max(180, Math.round(ttft + (outputTokens / tps) * 1000));
}

export function speedLabel(model: PlaygroundModelView): string {
  if (model.tokPerSec && model.tokPerSec > 0) return `~${model.tokPerSec} tok/s`;
  return 'throughput not recorded';
}

/**
 * Generate one conversational response for a model, in context of the
 * ongoing thread. Follow-up turns (shorten / latency / cost / expand /
 * generic) rewrite or extend the previous answer instead of restarting.
 */
export function generatePlaygroundResponse(req: PlaygroundRequest): PlaygroundResult {
  const { model, userPrompt, history } = req;
  const style = voiceStyle(model);
  const seed = hashText(`${model.slug}:${userPrompt.slice(0, 120)}:${history.length}`);
  const isFollowUp = history.length > 0;
  const lastAssistant =
    [...history].reverse().find((t) => t.role === 'assistant')?.text ?? '';

  let text: string;
  let outputTokens: number;
  if (isFollowUp && lastAssistant) {
    text = followUpBody(model, style, lastAssistant, userPrompt);
    const intent = classifyIntent(userPrompt);
    outputTokens =
      intent === 'shorten'
        ? clampTokens(text.length / 5.2, 90, 320)
        : intent === 'expand'
          ? clampTokens(text.length / 4, 380, 900)
          : clampTokens(text.length / 4, 160, 720);
  } else {
    const intent = classifyIntent(userPrompt);
    const bullets = intentBullets(intent, { model, prompt: userPrompt, style });
    const opener = pick(style.opener, seed);
    const closer = pick(style.closer, seed + 7);
    const body = structureBody(bullets, style.structure);
    const identity = seed % 3 === 0 ? `${modelPhrase(model)}\n\n` : '';
    text = `${identity}${opener}\n\n${body}\n\n${closer}`;
    outputTokens = clampTokens(
      text.length / (style.structure === 'prose' ? 4.2 : 4),
      140,
      950,
    );
  }

  const inputTokens = estimateInputTokens(req);
  const latencyMs = estimateLatencyMs(model, outputTokens);
  const costUsd =
    model.inputPer1M === null && model.outputPer1M === null
      ? null
      : ((model.inputPer1M ?? 0) * inputTokens + (model.outputPer1M ?? 0) * outputTokens) /
        1_000_000;
  const contextLimit = parsePlaygroundContextTokens(model.contextWindow);
  const contextNote =
    contextLimit !== null && inputTokens + outputTokens > contextLimit
      ? ` Note: this exchange (${(inputTokens + outputTokens).toLocaleString('en-US')} tokens) exceeds the ${model.contextWindow} context window — in production you’d need to trim context or pick a longer-window model.`
      : '';
  return {
    text: text + contextNote,
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    latencyMs,
    costUsd,
    speedNote: speedLabel(model),
  };
}

/**
 * Quick-toggle pills, resolved against the actively-tracked catalog.
 * Each pattern is an ordered preference list; the first ACTIVE text-model
 * match wins (GPT-4.1 and Claude Sonnet 4.5, for example, are retired from
 * the public catalog, so their pills resolve to the nearest active
 * successor instead of rendering disabled).
 */
export const QUICK_MODEL_PATTERNS: Array<{ label: string; patterns: RegExp[] }> = [
  {
    label: 'Gemini 2.5 Flash',
    patterns: [/^gemini-2-5-flash$/i, /gemini.*2\.5.*flash/i, /gemini.*flash/i],
  },
  {
    label: 'Claude Sonnet 4.5',
    patterns: [/^claude-sonnet-4-5$/i, /claude-sonnet/i],
  },
  {
    label: 'GPT-4.1',
    patterns: [/^gpt-4-1$/i, /gpt-5/i, /gpt-[45]/i],
  },
  {
    label: 'DeepSeek R1',
    patterns: [/deepseek.*\br1\b/i, /^deepseek-v4-pro/i, /deepseek/i],
  },
  {
    label: 'Llama 4',
    patterns: [/llama-4-maverick/i, /llama-4/i],
  },
  {
    label: 'Qwen3',
    patterns: [/qwen3/i],
  },
];

const QUICK_EXCLUDED = /image|vision|embedding|audio|video|nano-banana/i;

function isQuickCandidate(e: CatalogIndexEntry): boolean {
  if (QUICK_EXCLUDED.test(e.slug) || QUICK_EXCLUDED.test(e.name ?? '')) return false;
  const modality = String(e.modality ?? 'text').toLowerCase();
  if (modality && modality !== 'text') return false;
  return true;
}

export function resolveQuickModels(
  entries: CatalogIndexEntry[],
): Array<{ label: string; slug: string | null }> {
  const candidates = entries.filter(isQuickCandidate);
  const used = new Set<string>();
  return QUICK_MODEL_PATTERNS.map(({ label, patterns }) => {
    let hit: CatalogIndexEntry | undefined;
    for (const pattern of patterns) {
      hit =
        candidates.find((e) => !used.has(e.slug) && pattern.test(e.slug)) ??
        candidates.find((e) => !used.has(e.slug) && pattern.test(e.name ?? ''));
      if (hit) break;
    }
    if (hit) used.add(hit.slug);
    return { label, slug: hit?.slug ?? null };
  });
}

export const SAMPLE_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Coding review',
    prompt:
      'Review this billing retry handler you’d ship in TypeScript. Find the race condition, then return a minimal patch and two regression tests. Keep it under 200 words.',
  },
  {
    label: 'Latency check',
    prompt:
      'Our support chat feels slow. How would you cut perceived latency without changing the model, and when is it worth switching to a faster tier?',
  },
  {
    label: 'Cost at scale',
    prompt:
      'Estimate the monthly cost of running this prompt 30,000 times a day and tell me which lever — caching, batch, or a cheaper model — saves the most.',
  },
  {
    label: 'Shorten this',
    prompt:
      'Give me a shorter, punchier version of a two-paragraph product announcement while keeping the pricing details intact.',
  },
];
