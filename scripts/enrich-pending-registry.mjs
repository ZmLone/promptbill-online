import fs from "node:fs/promises";
import path from "node:path";

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  throw new Error("Missing GEMINI_API_KEY in GitHub repository secrets.");
}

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

async function lookupOfficialAndBenchmarks(model) {
  const modelName = model.name || model.modelName || model.slug || model.id;
  const provider = model.provider || model.organization || "unknown";

  const prompt = `
You are updating the PromptBill LLM registry for model "${modelName}" (provider: "${provider}").

Follow these exact rules:
1. BENCHMARKS: First search benchlm.ai, artificialanalysis.ai, livebench.ai, and huggingface.co.
   FALLBACK RULE: If benchmark scores, sub-metrics (AG, CO, RE, MM, KN, ML, IF, MA), or speed (tok/s) are NOT available on those sites for this model, search other reliable sites across the internet (lmarena.ai, scale.com/leaderboard, vals.ai, vellum.ai/llm-leaderboard, epoch.ai, official provider release notes/system cards, arXiv).
2. OFFICIAL PROVIDER PRICING: Look up direct official provider pricing per 1M tokens (OpenAI, Anthropic, Google AI, DeepSeek, Mistral, xAI, Cohere, Meta/Groq/Together official docs)—NOT OpenRouter marketplace prices. Also check cachedReadPer1M, cacheWritePer1M, batchDiscount, contextWindow, license, lifecycleStatus, and successorSlug if publicly listed.

Return ONLY valid JSON (no markdown code fences). Use null for any field not found:
{
  "officialInputPer1M": number | null,
  "officialOutputPer1M": number | null,
  "cachedReadPer1M": number | null,
  "cacheWritePer1M": number | null,
  "batchDiscount": number | null,
  "benchmarkScore": number | null,
  "speedTokPerSec": number | null,
  "contextWindow": number | null,
  "license": string | null,
  "lifecycleStatus": string | null,
  "successorSlug": string | null,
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
  "primarySourceUrl": string | null,
  "sourcesUsed": ["array of domains checked, including fallback domains if used"]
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

  const pending = await readJsonSafe(PENDING_PATH, {
    updatedAt: new Date().toISOString(),
    items: []
  });
  const items = Array.isArray(pending.items) ? pending.items : [];

  // Also include any newly added models already sitting in pending-registry.json
  const pendingNewModels = items
    .filter((it) => it.type === "new_model" && (it.modelSlug || it.modelId))
    .map((it) => ({
      id: it.modelId || it.modelSlug,
      slug: it.modelSlug || it.modelId,
      name: it.modelName || it.modelSlug,
      provider: it.provider || "unknown",
      benchmarkScore: null
    }));

  const combinedPool = [...catalog];
  for (const nm of pendingNewModels) {
    if (!combinedPool.some((m) => (m.slug || m.id) === nm.slug)) {
      combinedPool.push(nm);
    }
  }

  // Prioritize models missing benchmark scores or audited least recently
  const sorted = combinedPool.sort((a, b) => {
    const aMissing = a.benchmarkScore == null ? 0 : 1;
    const bMissing = b.benchmarkScore == null ? 0 : 1;
    if (aMissing !== bMissing) return aMissing - bMissing;
    return String(a.lastAuditedAt || "").localeCompare(String(b.lastAuditedAt || ""));
  });

  const batch = sorted.slice(0, BATCH_SIZE);
  const now = new Date().toISOString();
  let addedOrUpdated = 0;

  for (const model of batch) {
    const slug = model.slug || model.id;
    const modelId = model.id || slug;
    const modelName = model.name || slug;
    const provider = model.provider || "unknown";

    try {
      const resData = await lookupOfficialAndBenchmarks(model);
      const proposedValues = { lastVerified: now };
      const currentValues = {};
      const changes = [];

      if (typeof resData.officialInputPer1M === "number" && resData.officialInputPer1M !== model.officialInputPer1M) {
        currentValues.officialInputPer1M = model.officialInputPer1M ?? null;
        proposedValues.officialInputPer1M = resData.officialInputPer1M;
        changes.push(`official in $${resData.officialInputPer1M}`);
      }
      if (typeof resData.officialOutputPer1M === "number" && resData.officialOutputPer1M !== model.officialOutputPer1M) {
        currentValues.officialOutputPer1M = model.officialOutputPer1M ?? null;
        proposedValues.officialOutputPer1M = resData.officialOutputPer1M;
        changes.push(`official out $${resData.officialOutputPer1M}`);
      }
      if (typeof resData.cachedReadPer1M === "number" && resData.cachedReadPer1M !== model.cachedReadPer1M) {
        currentValues.cachedReadPer1M = model.cachedReadPer1M ?? null;
        proposedValues.cachedReadPer1M = resData.cachedReadPer1M;
      }
      if (typeof resData.cacheWritePer1M === "number" && resData.cacheWritePer1M !== model.cacheWritePer1M) {
        currentValues.cacheWritePer1M = model.cacheWritePer1M ?? null;
        proposedValues.cacheWritePer1M = resData.cacheWritePer1M;
      }
      if (typeof resData.batchDiscount === "number" && resData.batchDiscount !== model.batchDiscount) {
        currentValues.batchDiscount = model.batchDiscount ?? null;
        proposedValues.batchDiscount = resData.batchDiscount;
      }
      if (typeof resData.benchmarkScore === "number" && resData.benchmarkScore !== model.benchmarkScore) {
        currentValues.benchmarkScore = model.benchmarkScore ?? null;
        proposedValues.benchmarkScore = resData.benchmarkScore;
        changes.push(`benchmark ${resData.benchmarkScore}`);
      }
      if (typeof resData.speedTokPerSec === "number" && resData.speedTokPerSec !== model.speedTokPerSec) {
        currentValues.speedTokPerSec = model.speedTokPerSec ?? null;
        proposedValues.speedTokPerSec = resData.speedTokPerSec;
        changes.push(`speed ${resData.speedTokPerSec} tok/s`);
      }
      if (typeof resData.contextWindow === "number" && resData.contextWindow !== model.contextWindow) {
        currentValues.contextWindow = model.contextWindow ?? null;
        proposedValues.contextWindow = resData.contextWindow;
      }
      if (resData.license && resData.license !== model.license) {
        currentValues.license = model.license ?? null;
        proposedValues.license = resData.license;
      }
      if (resData.lifecycleStatus && resData.lifecycleStatus !== model.lifecycleStatus) {
        currentValues.lifecycleStatus = model.lifecycleStatus ?? null;
        proposedValues.lifecycleStatus = resData.lifecycleStatus;
      }
      if (resData.successorSlug && resData.successorSlug !== model.successorSlug) {
        currentValues.successorSlug = model.successorSlug ?? null;
        proposedValues.successorSlug = resData.successorSlug;
      }

      if (resData.subMetrics && typeof resData.subMetrics === "object") {
        const cleanSubs = {};
        for (const [k, v] of Object.entries(resData.subMetrics)) {
          if (typeof v === "number") cleanSubs[k] = v;
        }
        if (Object.keys(cleanSubs).length > 0) {
          proposedValues.subMetrics = cleanSubs;
          if (!changes.length) changes.push("sub-benchmarks updated");
        }
      }

      if (changes.length > 0) {
        const queueId = `official-bench:${slug}`;
        const entry = {
          queueId,
          type: "benchmark_and_official_price_update",
          detectedAt: now,
          modelId,
          modelSlug: slug,
          modelName,
          provider,
          sourceUrl:
            resData.primarySourceUrl ||
            (Array.isArray(resData.sourcesUsed) && resData.sourcesUsed[0]) ||
            "https://artificialanalysis.ai",
          summary: `${modelName}: ${changes.join(", ")}`,
          currentValues,
          proposedValues
        };

        const existingIndex = items.findIndex((x) => x.queueId === queueId);
        if (existingIndex >= 0) {
          items[existingIndex] = entry;
        } else {
          items.push(entry);
        }
        addedOrUpdated++;
      }
    } catch (err) {
      console.error(`Error auditing ${slug}:`, err.message);
    }
  }

  const nextPending = {
    updatedAt: now,
    items
  };

  await fs.mkdir(path.dirname(PENDING_PATH), { recursive: true });
  await fs.writeFile(PENDING_PATH, JSON.stringify(nextPending, null, 2) + "\n", "utf8");
  console.log(`Audited ${batch.length} models; staged ${addedOrUpdated} items in pending-registry.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
