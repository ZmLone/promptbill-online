import fs from "node:fs/promises";
import path from "node:path";

const MODELS_CANDIDATES = ["src/data/models.json", "models.json"];
const OFFICIAL_PRICING_PATH = path.resolve("src/data/official-pricing.json");
const PENDING_PATH = path.resolve("src/data/pending-registry.json");

const MAX_MODELS_PER_RUN = Number(process.env.MAX_MODELS_PER_RUN || 50);
const PUBLIC_BENCHMARK_JSON_URL = process.env.PUBLIC_BENCHMARK_JSON_URL || "";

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

async function fetchPublicBenchmarkJson() {
  if (!PUBLIC_BENCHMARK_JSON_URL) return [];
  try {
    const res = await fetch(PUBLIC_BENCHMARK_JSON_URL);
    if (!res.ok) {
      console.warn(`Public benchmark JSON returned ${res.status}`);
      return [];
    }
    const json = await res.json();
    if (Array.isArray(json)) return json;
    if (Array.isArray(json?.data)) return json.data;
    if (Array.isArray(json?.models)) return json.models;
    return [];
  } catch (err) {
    console.warn("Public benchmark JSON fetch skipped:", err.message);
    return [];
  }
}

async function fetchHuggingFaceModelPublic(query) {
  try {
    const q = encodeURIComponent(query);
    const res = await fetch(`https://huggingface.co/api/models?search=${q}&limit=1`);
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
  const externalBenchmarks = await fetchPublicBenchmarkJson();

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

    // 1. Official provider pricing from src/data/official-pricing.json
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

    // 2. Optional public JSON benchmark feed (no API key needed)
    const extMatch = externalBenchmarks.find((entry) => {
      const entrySlug = norm(entry?.slug || entry?.id || entry?.model_id || "");
      const entryName = norm(entry?.name || "");
      return entrySlug === slugNorm || (nameNorm.length > 2 && entryName === nameNorm);
    });

    if (extMatch) {
      const score =
        extMatch.benchmarkScore ??
        extMatch.benchmark_score ??
        extMatch.intelligence_index ??
        extMatch.score ??
        null;
      const speed =
        extMatch.speedTokPerSec ??
        extMatch.speed_tokens_per_sec ??
        extMatch.tokPerSec ??
        null;

      if (typeof score === "number" && score !== model.benchmarkScore) {
        currentValues.benchmarkScore = model.benchmarkScore ?? null;
        proposedValues.benchmarkScore = score;
        changes.push(`benchmark ${score}`);
      }
      if (typeof speed === "number" && speed !== model.speedTokPerSec) {
        currentValues.speedTokPerSec = model.speedTokPerSec ?? null;
        proposedValues.speedTokPerSec = speed;
        changes.push(`speed ${speed} tok/s`);
      }
      if (extMatch.sourceUrl) sourceUrl = extMatch.sourceUrl;
    }

    // 3. Public Hugging Face search when benchmarkScore is still missing
    if (model.benchmarkScore == null && proposedValues.benchmarkScore == null) {
      const hfModel = await fetchHuggingFaceModelPublic(modelName);
      if (hfModel?.id && typeof hfModel.downloads === "number") {
        proposedValues.hfModelId = hfModel.id;
        proposedValues.hfDownloads = hfModel.downloads;
        proposedValues.hfLikes = hfModel.likes ?? 0;
        sourceUrl = `https://huggingface.co/${hfModel.id}`;
        changes.push(`HF ${hfModel.id} (${hfModel.downloads.toLocaleString()} downloads)`);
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
    `Scanned ${catalog.length} models; checked ${slice.length} without API keys; staged ${stagedCount} items.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
