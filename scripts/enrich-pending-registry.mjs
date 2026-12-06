import fs from "node:fs/promises";
import path from "node:path";

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  throw new Error("Missing GEMINI_API_KEY in repository secrets.");
}

// Adjust paths if your catalog file lives in src/data/models.json instead of root models.json
const MODELS_CANDIDATES = ["src/data/models.json", "models.json"];
const PENDING_PATH = path.resolve("src/data/pending-registry.json");
const BATCH_SIZE = Number(process.env.AUDIT_BATCH_SIZE || 20);

async function resolveModelsPath() {
  for (const rel of MODELS_CANDIDATES) {
    try {
      await fs.access(path.resolve(rel));
      return path.resolve(rel);
    } catch {}
  }
  throw new Error("Could not find models.json or src/data/models.json");
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function verifyModelWithFallback(model) {
  const modelName = model.name || model.modelName || model.slug || model.id;
  const provider = model.provider || model.organization || "unknown";

  const prompt = `
Audit the LLM "${modelName}" (provider: "${provider}") for PromptBill's registry.

STRICT SEARCH ORDER FOR BENCHMARKS:
1. First check benchlm.ai, artificialanalysis.ai, livebench.ai, and huggingface.co.
2. FALLBACK RULE: If ANY benchmark score, sub-metric, or speed (tok/s) is NOT available on those 4 sites, you MUST search other reliable sites across the internet—including lmarena.ai (Chatbot Arena), scale.com/leaderboard (SEAL), vals.ai, vellum.ai/llm-leaderboard, epoch.ai, official provider release announcements/system cards, and arXiv technical reports.
3. For pricing, check ONLY the official provider API pricing page (OpenAI, Anthropic, Google AI, DeepSeek, Mistral, xAI, Cohere, Meta/Groq/Together official docs)—NEVER OpenRouter or third-party reseller markups.

Return ONLY valid JSON (no markdown fences). Use null for any field truly unavailable anywhere online:
{
  "officialInPer1M": number | null,
  "officialOutPer1M": number | null,
  "cachedReadPer1M": number | null,
  "cacheWritePer1M": number | null,
  "batchDiscount": number | null,
  "benchmarkScore": number | null,
  "speedTokPerSec": number | null,
  "contextWindow": number | null,
  "license": string | null,
  "lifecycleStatus": string | null,
  "subMetrics": {
    "AG": number | null,
    "CO": number | null,
    "RE": number | null,
    "MM": number | null,
    "KN": number | null,
    "ML": number | null,
    "IF": number | null,
    "MA": number | null
  },
  "sourcesUsed": ["list exact domains used, including fallback sites if primary sites lacked data"]
}
`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1 }
      })
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || "{}";

  const clean = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  return JSON.parse(clean);
}

async function main() {
  const modelsPath = await resolveModelsPath();
  const rawModels = await readJsonSafe(modelsPath, []);
  const catalog = Array.isArray(rawModels) ? rawModels : rawModels.models || [];

  const pending = await readJsonSafe(PENDING_PATH, { items: [] });
  const queue = Array.isArray(pending) ? pending : pending.items || pending.updates || [];

  // Prioritize models missing benchmarks or oldest-checked models
  const sorted = [...catalog].sort((a, b) => {
    const aMissing = a.benchmarkScore == null ? 0 : 1;
    const bMissing = b.benchmarkScore == null ? 0 : 1;
    if (aMissing !== bMissing) return aMissing - bMissing;
    return String(a.lastAuditedAt || "").localeCompare(String(b.lastAuditedAt || ""));
  });

  const batch = sorted.slice(0, BATCH_SIZE);
  let stagedCount = 0;

  for (const model of batch) {
    const slug = model.slug || model.id;
    try {
      const verified = await verifyModelWithFallback(model);
      const hasChange =
        (verified.benchmarkScore != null && verified.benchmarkScore !== model.benchmarkScore) ||
        (verified.officialInPer1M != null && verified.officialInPer1M !== model.officialInPer1M) ||
        (verified.officialOutPer1M != null && verified.officialOutPer1M !== model.officialOutPer1M) ||
        (verified.speedTokPerSec != null && verified.speedTokPerSec !== model.speedTokPerSec);

      if (hasChange) {
        const entry = {
          id: `audit-${slug}-${Date.now()}`,
          type: "benchmark_and_official_price_update",
          slug,
          name: model.name || slug,
          provider: model.provider || "unknown",
          proposed: verified,
          sources: verified.sourcesUsed || [],
          createdAt: new Date().toISOString(),
          status: "pending"
        };

        const existingIdx = queue.findIndex((q) => q.slug === slug && q.status === "pending");
        if (existingIdx >= 0) {
          queue[existingIdx] = entry;
        } else {
          queue.push(entry);
        }
        stagedCount++;
      }
    } catch (err) {
      console.error(`Skipped ${slug}:`, err.message);
    }
  }

  const output = Array.isArray(pending)
    ? queue
    : { ...pending, items: queue, updatedAt: new Date().toISOString() };

  await fs.mkdir(path.dirname(PENDING_PATH), { recursive: true });
  await fs.writeFile(PENDING_PATH, JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(`Audited ${batch.length} models; staged ${stagedCount} updates into pending-registry.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
