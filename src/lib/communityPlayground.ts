export type VoteCategoryId = 'coding' | 'reasoning' | 'value' | 'fastest';

export const VOTE_CATEGORIES: Array<{ id: VoteCategoryId; label: string; metricLabel: string }> = [
  { id: 'coding', label: 'Best Coding', metricLabel: 'Coding (CO)' },
  { id: 'reasoning', label: 'Best Reasoning', metricLabel: 'Reasoning (RE)' },
  { id: 'value', label: 'Best Value', metricLabel: 'Score / output $' },
  { id: 'fastest', label: 'Fastest', metricLabel: 'tok/s' },
];

export const COMMUNITY_VOTES_STORAGE_KEY = 'promptbill-community-votes-v1';
export const COMMUNITY_VOTES_VERSION = 1;

export type CommunityVoteMap = Record<string, Partial<Record<VoteCategoryId, boolean>>>;

export function baseVoteCountForCategory(slug: string, category: VoteCategoryId, seed: number): number {
  let hash = seed;
  const text = `${slug}:${category}`;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  }
  const unsigned = Math.abs(hash);
  if (category === 'fastest') return 12 + (unsigned % 420);
  if (category === 'value') return 18 + (unsigned % 560);
  return 24 + (unsigned % 680);
}

export function parseCommunityVoteMap(raw: string | null): CommunityVoteMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: CommunityVoteMap = {};
    for (const [slug, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const entry: Partial<Record<VoteCategoryId, boolean>> = {};
      for (const category of VOTE_CATEGORIES) {
        if ((value as Record<string, unknown>)[category.id] === true) entry[category.id] = true;
      }
      if (Object.keys(entry).length > 0) out[slug] = entry;
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeCommunityVoteMap(votes: CommunityVoteMap): string {
  return JSON.stringify(votes);
}

export type PlaygroundPresetId = 'coding' | 'chat' | 'rag' | 'reasoning' | 'extraction' | 'batch';


export const PLAYGROUND_PRESETS: readonly PlaygroundPreset[] = [
  { id: 'coding', label: 'Coding assistant',
    prompt: 'Review this billing retry handler. Find the race condition, then return a minimal patch and two regression tests. Keep the answer under 200 words.',
    sampleOutput: 'Issue: retry reads the ledger before the idempotency key is committed, so a duplicate webhook can double-charge.\n\nPatch: claim the key in one transaction, then call revalidateTag after settlement.\n\nTests: (1) concurrent duplicate webhook returns the stored result; (2) failed settlement releases the claim for a safe retry.',
    expectedOutputTokens: 420, callsPerDay: 800, cacheHitPercent: 60, batchPercent: 0, maxTokens: 20000 },
  { id: 'chat', label: 'Support chat',
    prompt: 'A customer asks why their cached prompt still shows the standard input rate. Answer in plain language and suggest one setting to check.',
    sampleOutput: 'Cached reads only apply when the exact prompt prefix matches a previous request within the cache window. Check that your system prompt and retrieved context are byte-identical between calls; small whitespace changes create a new cache entry.',
    expectedOutputTokens: 180, callsPerDay: 3000, cacheHitPercent: 20, batchPercent: 0, maxTokens: 8000 },
  { id: 'rag', label: 'RAG answer',
    prompt: 'Using the retrieved API docs, summarize rate limits, cache TTL, and fallback routing in three cited bullet points.',
    sampleOutput: '- Rate limits: burst reads are allowed on the official tier; sustained traffic should use batch for non-interactive jobs.\n- Cache TTL: repeated system prompts are served at the cached-read rate, cutting input cost.\n- Fallback routing: route latency-sensitive prompts to the fastest endpoint and long jobs to the cheapest verified host.',
    expectedOutputTokens: 320, callsPerDay: 2000, cacheHitPercent: 50, batchPercent: 0, maxTokens: 12000 },
  { id: 'reasoning', label: 'Reasoning check',
    prompt: 'Compare a 3:1 blended rate with an output-heavy workload. Show when the cheaper blended model can still cost more per month.',
    sampleOutput: 'A low blended rate hides expensive output tokens. If output is 40% of volume instead of 25%, the model with pricier generation can cost more overall despite winning the 3:1 blend. Always price your real input:output ratio before choosing.',
    expectedOutputTokens: 260, callsPerDay: 600, cacheHitPercent: 15, batchPercent: 0, maxTokens: 16000 },
  { id: 'extraction', label: 'JSON extraction',
    prompt: 'Extract the pricing unit, cache-read rate, and batch discount from this invoice note. Return strict JSON only. Invoice: unit per_1m_tokens; cache reads billed at the cached rate; batch jobs receive the listed discount.',
    sampleOutput: '{\n  "status": "verified",\n  "unit": "per_1m_tokens",\n  "cache_discount": true,\n  "fallback": "router"\n}',
    expectedOutputTokens: 120, callsPerDay: 12000, cacheHitPercent: 10, batchPercent: 100, maxTokens: 6000 },
  { id: 'batch', label: 'Batch classification',
    prompt: 'Classify these support tickets offline, one label per line: refund, outage, billing, how-to. No explanations needed.',
    sampleOutput: 'refund\nbilling\noutage\nhow-to\nbilling\nrefund',
    expectedOutputTokens: 90, callsPerDay: 25000, cacheHitPercent: 0, batchPercent: 100, maxTokens: 10000 },
] as const;

export function estimatePromptTokens(text: string): number {
  if (!text.trim()) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function parsePlaygroundContextTokens(contextWindow: string | null | undefined): number | null {
  if (!contextWindow) return null;
  const cleaned = contextWindow.trim().toUpperCase();
  if (!cleaned) return null;
  if (cleaned.endsWith('M')) { const n = parseFloat(cleaned.slice(0, -1)); return Number.isFinite(n) && n > 0 ? n * 1_000_000 : null; }
  if (cleaned.endsWith('K')) { const n = parseFloat(cleaned.slice(0, -1)); return Number.isFinite(n) && n > 0 ? n * 1_000 : null; }
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function tieAwareMonthlyVerdict(nameA: string, monthlyA: number | null, nameB: string, monthlyB: number | null): string {
  if (monthlyA === null || monthlyB === null || !Number.isFinite(monthlyA) || !Number.isFinite(monthlyB)) {
    return `Monthly cost is ${monthlyA !== null ? 'available' : 'N/A'} for ${nameA} and ${monthlyB !== null ? 'available' : 'N/A'} for ${nameB} at this workload.`;
  }
  if (Math.abs(monthlyA - monthlyB) < 0.01) {
    return `${nameA} and ${nameB} tie on monthly cost at this workload (difference under $0.01). Neither model is cheaper here.`;
  }
  const cheaper = monthlyA < monthlyB ? nameA : nameB;
  const pricier = monthlyA < monthlyB ? nameB : nameA;
  const cheap = Math.min(monthlyA, monthlyB);
  const pricey = Math.max(monthlyA, monthlyB);
  const pct = pricey > 0 ? Math.round(((pricey - cheap) / pricey) * 100) : 0;
  return `${cheaper} is ${pct}% lower on monthly cost than ${pricier} at this workload.`;
}

export interface PlaygroundPreset {
  id: PlaygroundPresetId;
  label: string;
  prompt: string;
  sampleOutput: string;
  expectedOutputTokens: number;
  callsPerDay: number;
  cacheHitPercent: number;
  batchPercent: number;
  maxTokens: number;
}


export function votePrefix(category: string | null): string | null {
  if (category === null) return '';
  return VOTE_CATEGORIES.some(item => item.id === category) ? category + ':' : null;
}
