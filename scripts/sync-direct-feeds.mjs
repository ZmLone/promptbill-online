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

function toFiniteNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value.replace(/[$,%]/g, "").trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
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

  // Map existing catalog models by normalized slug/id so we only stage updates for live models
  const liveBySlug = new Map();
  for (const m of catalog) {
    const slug = String(m?.slug || m?.id || "").trim();
    if (!slug) continue;
    liveBySlug.set(slug, m);
    liveBySlug.set(norm(slug), m);
  }

  const items = Array.isArray(pending.items) ? [...pending.items] : [];
  const externalBenchmarks = await fetchPublicBenchmarkJson();

  const prioritized = [...catalog].sort((a, b) => {
    const aSlug = norm(a.slug || a.id || "");
    const bSlug = norm(b.slug || b.id || "");
    const aOfficial = officialPricing[a.slug || a.id] || officialPricing[aSlug] ? 0 : 1;
    const bOfficial = officialPricing[b.slug || b.id] || officialPricing[bSlug] ? 0 : 1;
    if (aOfficial !== bOfficial) return aOfficial - bOfficial;

    const aScore = toFiniteNumber(a.score ?? a.benchmarkScore);
    const bScore = toFiniteNumber(b.score ?? b.benchmarkScore);
    const aMissing = aScore === null ? 0 : 1;
    const bMissing = bScore === null ? 0 : 1;
    return aMissing - bMissing;
  });

  const slice = prioritized.slice(0, MAX_MODELS_PER_RUN);
  const now = new Date().toISOString();
  let stagedCount = 0;

  for (const model of slice) {
    const slug = String(model.slug || model.id || "").trim();
    if (!slug || !liveBySlug.has(slug) && !liveBySlug.has(norm(slug))) continue;

    const modelId = String(model.id || slug);
    const modelName = String(model.name || slug);
    const provider = String(model.provider || "unknown");
    const slugNorm = norm(slug);
    const nameNorm = norm(modelName);

    const currentScore = toFiniteNumber(model.score ?? model.benchmarkScore);
    const currentSpeed = toFiniteNumber(model.tokPerSec ?? model.speedTokPerSec);
    const currentOfficialIn = toFiniteNumber(model.officialInputPer1M ?? model.inputPer1M);
    const currentOfficialOut = toFiniteNumber(model.officialOutputPer1M ?? model.outputPer1M);

    const currentValues = {};
    const proposedValues = {};
    const changes = [];
    let sourceUrl = model.sourceUrl || "https://huggingface.co/models";
    let hasBenchmarkUpdate = false;

    // 1. Official provider pricing from src/data/official-pricing.json
    const official = officialPricing[slug] || officialPricing[slugNorm];
    if (official) {
      const offIn = toFiniteNumber(official.officialInputPer1M);
      const offOut = toFiniteNumber(official.officialOutputPer1M);

      if (offIn !== null && offIn !== currentOfficialIn) {
        currentValues.officialInputPer1M = currentOfficialIn;
        proposedValues.officialInputPer1M = offIn;
        changes.push(`official in $${offIn}`);
      }
      if (offOut !== null && offOut !== currentOfficialOut) {
        currentValues.officialOutputPer1M = currentOfficialOut;
        proposedValues.officialOutputPer1M = offOut;
        changes.push(`official out $${offOut}`);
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
      const extScore = toFiniteNumber(
        extMatch.score ??
          extMatch.benchmarkScore ??
          extMatch.benchmark_score ??
          extMatch.intelligence_index ??
          extMatch.qualityScore
      );
      const extSpeed = toFiniteNumber(
        extMatch.tokPerSec ??
          extMatch.speedTokPerSec ??
          extMatch.speed_tokens_per_sec ??
          extMatch.tokPerSec
      );

      if (extScore !== null && extScore !== currentScore) {
        currentValues.score = currentScore;
        proposedValues.score = extScore;
        hasBenchmarkUpdate = true;
        changes.push(`benchmark ${extScore}`);
      }
      if (extSpeed !== null && extSpeed !== currentSpeed) {
        currentValues.tokPerSec = currentSpeed;
        proposedValues.tokPerSec = extSpeed;
        hasBenchmarkUpdate = true;
        changes.push(`speed ${extSpeed} tok/s`);
      }
      if (extMatch.sourceUrl) sourceUrl = extMatch.sourceUrl;
    }

    // 3. Public Hugging Face lookup when benchmark score is still missing
    if (currentScore === null && proposedValues.score === undefined) {
      const hfModel = await fetchHuggingFaceModelPublic(modelName);
      const downloads = toFiniteNumber(hfModel?.downloads);
      if (hfModel?.id && downloads !== null) {
        proposedValues.hfModelId = hfModel.id;
        proposedValues.hfDownloads = downloads;
        proposedValues.hfLikes = toFiniteNumber(hfModel.likes) ?? 0;
        sourceUrl = `https://huggingface.co/${hfModel.id}`;
        hasBenchmarkUpdate = true;
        changes.push(`HF ${hfModel.id} (${downloads.toLocaleString()} downloads)`);
      }
    }

    if (changes.length > 0) {
      proposedValues.lastVerified = now;
      const type = hasBenchmarkUpdate ? "benchmark_update" : "price_update";
      const queueId = `${hasBenchmarkUpdate ? "bench" : "price"}:${slug}`;

      const entry = {
        queueId,
        type,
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
    `Scanned ${catalog.length} catalog models; checked ${slice.length}; staged ${stagedCount} items.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
