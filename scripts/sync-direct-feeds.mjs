import fs from "node:fs/promises";
import path from "node:path";

const MODELS_CANDIDATES = ["src/data/models.json", "models.json"];
const OFFICIAL_PRICING_PATH = path.resolve("src/data/official-pricing.json");
const PENDING_PATH = path.resolve("src/data/pending-registry.json");

const AA_API_KEY = process.env.AA_API_KEY || "";
const HF_TOKEN = process.env.HF_TOKEN || "";
const HF_LEADERBOARD_DATASET =
  process.env.HF_LEADERBOARD_DATASET || "SWE-bench/SWE-bench_Verified";
const MAX_MODELS_PER_RUN = Number(process.env.MAX_MODELS_PER_RUN || 50);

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

function extractCatalogArray(rawModels) {
  if (Array.isArray(rawModels)) return rawModels;
  if (Array.isArray(rawModels?.models)) return rawModels.models;
  if (Array.isArray(rawModels?.items)) return rawModels.items;
  return [];
}

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function fetchArtificialAnalysisModels() {
  if (!AA_API_KEY) return [];
  try {
    const res = await fetch("https://artificialanalysis.ai/api/v2/language/models", {
      headers: { "x-api-key": AA_API_KEY }
    });
    if (!res.ok) {
      console.warn(`Artificial Analysis v2 returned ${res.status}`);
      return [];
    }
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
  } catch (err) {
    console.warn("Artificial Analysis fetch failed:", err.message);
    return [];
  }
}

async function fetchHuggingFaceLeaderboard(datasetId) {
  if (!datasetId) return [];
  try {
    const headers = HF_TOKEN ? { Authorization: `Bearer ${HF_TOKEN}` } : {};
    const res = await fetch(
      `https://huggingface.co/api/datasets/${encodeURIComponent(datasetId)}/leaderboard`,
      { headers }
    );
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.entries) ? json.entries : Array.isArray(json) ? json : [];
  } catch {
    return [];
  }
}

async function fetchHuggingFaceModelSearch(query) {
  try {
    const headers = HF_TOKEN ? { Authorization: `Bearer ${HF_TOKEN}` } : {};
    const res = await fetch(
      `https://huggingface.co/api/models?search=${encodeURIComponent(query)}&limit=1`,
      { headers }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  } catch {
    return null;
  }
}

async function main() {
  const modelsPath = await resolveModelsPath();
  const rawModels = await readJsonSafe(modelsPath, []);
  const catalog = extractCatalogArray(rawModels);
  const officialPricing = await readJsonSafe(OFFICIAL_PRICING_PATH, {});
  const pending = await readJsonSafe(PENDING_PATH, {
    updatedAt: new Date().toISOString(),
    items: []
  });

  const items = Array.isArray(pending.items) ? pending.items : [];

  // Prioritize models missing benchmarks or with official pricing entries first
  const prioritized = [...catalog].sort((a, b) => {
    const aSlug = norm(a.slug || a.id || "");
    const bSlug = norm(b.slug || b.id || "");
    const aOfficial = officialPricing[a.slug || a.id] || officialPricing[aSlug] ? 0 : 1;
    const bOfficial = officialPricing[b.slug || b.id] || officialPricing[bSlug] ? 0 : 1;
    if (aOfficial !== bOfficial) return aOfficial - bOfficial;

    const aMissingBench = a.benchmarkScore == null ? 0 : 1;
    const bMissingBench = b.benchmarkScore == null ? 0 : 1;
    return aMissingBench - bMissingBench;
  });

  const slice = prioritized.slice(0, MAX_MODELS_PER_RUN);
  const [aaModels, hfLeaderboard] = await Promise.all([
    fetchArtificialAnalysisModels(),
    fetchHuggingFaceLeaderboard(HF_LEADERBOARD_DATASET)
  ]);

  const now = new Date().toISOString();
  let stagedCount = 0;

  for (const model of slice) {
    const slug = model.slug || model.id;
    if (!slug) continue;

    const modelId = model.id || slug;
    const modelName = model.name || slug;
    const provider = model.provider || "unknown";
    const slugNorm = norm(slug);
    const nameNorm = norm(modelName);

    const currentValues = {};
    const proposedValues = {};
    const changes = [];
    let sourceUrl = model.sourceUrl || "https://huggingface.co/models";

    // 1. Official provider pricing comparison
    const official = officialPricing[slug] || officialPricing[slugNorm];
    if (official) {
      if (
        typeof official.officialInputPer1M === "number" &&
        official.officialInputPer1M !== model.officialInputPer1M
      ) {
        currentValues.officialInputPer1M = model.officialInputPer1M ?? null;
        proposedValues.officialInputPer1M = official.officialInputPer1M;
        changes.push(`official in $${official.officialInputPer1M}`);
      }
      if (
        typeof official.officialOutputPer1M === "number" &&
        official.officialOutputPer1M !== model.officialOutputPer1M
      ) {
        currentValues.officialOutputPer1M = model.officialOutputPer1M ?? null;
        proposedValues.officialOutputPer1M = official.officialOutputPer1M;
        changes.push(`official out $${official.officialOutputPer1M}`);
      }
      if (official.sourceUrl) sourceUrl = official.sourceUrl;
    }

    // 2. Artificial Analysis v2 benchmark & speed check
    const aaMatch = aaModels.find((m) => {
      const mSlug = norm(m?.slug || m?.id || "");
      const mName = norm(m?.name || "");
      return mSlug === slugNorm || mName === nameNorm;
    });

    if (aaMatch) {
      const aaScore =
        aaMatch.evaluations?.artificial_analysis_intelligence_index ??
        aaMatch.intelligence_index ??
        null;
      const aaSpeed =
        aaMatch.performance?.median_output_tokens_per_second ??
        aaMatch.median_output_tokens_per_second ??
        null;

      if (typeof aaScore === "number" && aaScore !== model.benchmarkScore) {
        currentValues.benchmarkScore = model.benchmarkScore ?? null;
        proposedValues.benchmarkScore = aaScore;
        changes.push(`AA index ${aaScore}`);
      }
      if (typeof aaSpeed === "number" && aaSpeed !== model.speedTokPerSec) {
        currentValues.speedTokPerSec = model.speedTokPerSec ?? null;
        proposedValues.speedTokPerSec = aaSpeed;
        changes.push(`speed ${aaSpeed} tok/s`);
      }
      sourceUrl = "https://artificialanalysis.ai/";
    }

    // 3. Hugging Face leaderboard & model fallback when benchmark is missing
    if (model.benchmarkScore == null && proposedValues.benchmarkScore == null) {
      const lbMatch = hfLeaderboard.find((entry) => {
        const entryId = norm(entry?.model_id || entry?.modelId || "");
        return entryId.includes(slugNorm) || (nameNorm.length > 3 && entryId.includes(nameNorm));
      });

      if (lbMatch && typeof lbMatch.value === "number") {
        currentValues.benchmarkScore = model.benchmarkScore ?? null;
        proposedValues.benchmarkScore = lbMatch.value;
        sourceUrl = `https://huggingface.co/datasets/${HF_LEADERBOARD_DATASET}`;
        changes.push(`${HF_LEADERBOARD_DATASET}: ${lbMatch.value}`);
      } else {
        const hfModel = await fetchHuggingFaceModelSearch(modelName);
        if (hfModel?.id && typeof hfModel.downloads === "number") {
          proposedValues.hfModelId = hfModel.id;
          proposedValues.hfDownloads = hfModel.downloads;
          proposedValues.hfLikes = hfModel.likes ?? 0;
          sourceUrl = `https://huggingface.co/${hfModel.id}`;
          changes.push(`HF ${hfModel.id} (${hfModel.downloads.toLocaleString()} downloads)`);
        }
      }
    }

    if (changes.length > 0) {
      proposedValues.lastVerified = now;
      const queueId = `direct-feed:${slug}`;
      const entry = {
        queueId,
        type: "benchmark_and_official_price_update",
        detectedAt: now,
        modelId,
        modelSlug: slug,
        modelName,
        provider,
        sourceUrl,
        summary: `${modelName}: ${changes.join(", ")}`,
        currentValues,
        proposedValues
      };

      const existingIdx = items.findIndex((it) => it.queueId === queueId);
      if (existingIdx >= 0) items[existingIdx] = entry;
      else items.push(entry);
      stagedCount++;
    }
  }

  await fs.mkdir(path.dirname(PENDING_PATH), { recursive: true });
  await fs.writeFile(
    PENDING_PATH,
    JSON.stringify({ updatedAt: now, items }, null, 2) + "\n",
    "utf8"
  );
  console.log(
    `Scanned ${catalog.length} catalog models; checked ${slice.length} via direct feeds; staged ${stagedCount} items.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
