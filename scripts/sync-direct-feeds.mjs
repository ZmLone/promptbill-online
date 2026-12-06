import fs from "node:fs/promises";
import path from "node:path";

const MODELS_CANDIDATES = ["src/data/models.json", "models.json"];
const OFFICIAL_PRICING_PATH = path.resolve("src/data/official-pricing.json");
const PENDING_PATH = path.resolve("src/data/pending-registry.json");

const MAX_MODELS_PER_RUN = Number(process.env.MAX_MODELS_PER_RUN || 50);
const BENCHLM_JSON_URL = (
  process.env.BENCHLM_JSON_URL ||
  process.env.PUBLIC_BENCHMARK_JSON_URL ||
  ""
).trim();
const EXTRA_SOURCE_URLS = (process.env.EXTRA_SOURCE_URLS || "")
  .split(",")
  .map((u) => u.trim())
  .filter(Boolean);

const CATEGORY_KEYS = ["ag", "co", "re", "mm", "kn", "ml", "if", "ma"];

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
  if (Array.isArray(rawModels?.data)) return rawModels.data;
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
    const cleaned = value.replace(/[$,%]/g, "").trim();
    if (/^(n\/?a|null|none|-|—)$/i.test(cleaned)) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

async function fetchJsonFeed(url, fallbackSourceUrl) {
  if (!url) return { rows: [], defaultSourceUrl: fallbackSourceUrl || null };
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`Feed ${url} returned ${res.status}`);
      return { rows: [], defaultSourceUrl: fallbackSourceUrl || url };
    }
    const json = await res.json();
    const rows = Array.isArray(json)
      ? json
      : Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.models)
      ? json.models
      : Array.isArray(json?.entries)
      ? json.entries
      : [];
    return { rows, defaultSourceUrl: fallbackSourceUrl || url };
  } catch (err) {
    console.warn(`Feed fetch skipped for ${url}:`, err.message);
    return { rows: [], defaultSourceUrl: fallbackSourceUrl || url };
  }
}

function matchEntry(rows, slugNorm, nameNorm) {
  return (
    rows.find((entry) => {
      const entrySlug = norm(
        entry?.slug || entry?.id || entry?.model_id || entry?.modelSlug || ""
      );
      const entryName = norm(entry?.name || entry?.modelName || "");
      return (
        (slugNorm && entrySlug === slugNorm) ||
        (nameNorm.length > 2 && entryName === nameNorm)
      );
    }) || null
  );
}

function extractBenchmarkMetrics(entry) {
  if (!entry || typeof entry !== "object") {
    return { score: null, tokPerSec: null, categories: {}, sourceUrl: null };
  }

  const score = toFiniteNumber(
    entry.score ??
      entry.benchmarkScore ??
      entry.benchmark_score ??
      entry.intelligence_index ??
      entry.qualityScore
  );

  const tokPerSec = toFiniteNumber(
    entry.tokPerSec ??
      entry.speedTokPerSec ??
      entry.speed_tokens_per_sec ??
      entry.tokensPerSecond
  );

  const categories = {};
  for (const key of CATEGORY_KEYS) {
    const val = toFiniteNumber(
      entry[key] ??
        entry.categories?.[key] ??
        entry.subBenchmarks?.[key] ??
        entry.capabilities?.[key]
    );
    if (val !== null) categories[key] = val;
  }

  const sourceUrl =
    typeof entry.sourceUrl === "string" && entry.sourceUrl.trim()
      ? entry.sourceUrl.trim()
      : typeof entry.url === "string" && entry.url.trim()
      ? entry.url.trim()
      : null;

  return { score, tokPerSec, categories, sourceUrl };
}

async function main() {
  const modelsPath = await resolveModelsPath();
  const rawModels = await readJsonSafe(modelsPath, []);
  const catalog = extractCatalogArray(rawModels);
  const officialPricing = await readJsonSafe(OFFICIAL_PRICING_PATH, {});
  const pending = await readJsonSafe(PENDING_PATH, {
    updatedAt: new Date().toISOString(),
    items: [],
  });

  const liveBySlug = new Map();
  for (const m of catalog) {
    const slug = String(m?.slug || m?.id || "").trim();
    if (!slug) continue;
    liveBySlug.set(slug, m);
    liveBySlug.set(norm(slug), m);
  }

  // Filter out any stale "N/A" benchmark cards from earlier runs
  const items = (Array.isArray(pending.items) ? pending.items : []).filter((it) => {
    if (it?.type !== "benchmark_update") return true;
    const prop = it?.proposedValues || {};
    const hasNumeric =
      toFiniteNumber(prop.score ?? prop.benchmarkScore) !== null ||
      toFiniteNumber(prop.tokPerSec ?? prop.speedTokPerSec) !== null ||
      CATEGORY_KEYS.some((k) => toFiniteNumber(prop[k]) !== null);
    return hasNumeric;
  });

  // 1. Load BenchLM primary source + secondary public sources in priority order
  const benchlmFeed = await fetchJsonFeed(BENCHLM_JSON_URL, "https://benchlm.ai/");
  const extraFeeds = await Promise.all(
    EXTRA_SOURCE_URLS.map((url) => fetchJsonFeed(url, url))
  );

  // Prioritize catalog models that have official pricing entries or missing benchmark scores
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
    if (!slug || (!liveBySlug.has(slug) && !liveBySlug.has(norm(slug)))) continue;

    const modelId = String(model.id || slug);
    const modelName = String(model.name || slug);
    const provider = String(model.provider || "unknown");
    const slugNorm = norm(slug);
    const nameNorm = norm(modelName);

    // Step A: Inspect existing catalog benchmarks & official pricing first
    const currentScore = toFiniteNumber(model.score ?? model.benchmarkScore);
    const currentSpeed = toFiniteNumber(model.tokPerSec ?? model.speedTokPerSec);
    const currentOfficialIn = toFiniteNumber(model.officialInputPer1M ?? model.inputPer1M);
    const currentOfficialOut = toFiniteNumber(model.officialOutputPer1M ?? model.outputPer1M);

    const currentValues = {};
    const proposedValues = {};
    const priceChanges = [];
    const benchChanges = [];
    let benchSourceUrl = null;
    let priceSourceUrl = model.sourceUrl || null;

    // Step B: Official provider pricing check against src/data/official-pricing.json
    const official = officialPricing[slug] || officialPricing[slugNorm];
    if (official) {
      const offIn = toFiniteNumber(official.officialInputPer1M);
      const offOut = toFiniteNumber(official.officialOutputPer1M);

      if (offIn !== null && offIn !== currentOfficialIn) {
        currentValues.officialInputPer1M = currentOfficialIn;
        proposedValues.officialInputPer1M = offIn;
        priceChanges.push(`official in $${offIn}`);
      }
      if (offOut !== null && offOut !== currentOfficialOut) {
        currentValues.officialOutputPer1M = currentOfficialOut;
        proposedValues.officialOutputPer1M = offOut;
        priceChanges.push(`official out $${offOut}`);
      }
      if (official.sourceUrl) priceSourceUrl = official.sourceUrl;
    }

    // Step C: Check BenchLM first, then fall back to extra public sources
    const candidateSources = [
      {
        match: matchEntry(benchlmFeed.rows, slugNorm, nameNorm),
        fallbackUrl: benchlmFeed.defaultSourceUrl,
        label: "BenchLM",
      },
      ...extraFeeds.map((feed, idx) => ({
        match: matchEntry(feed.rows, slugNorm, nameNorm),
        fallbackUrl: feed.defaultSourceUrl,
        label: `Source ${idx + 2}`,
      })),
    ];

    let resolvedScore = null;
    let resolvedSpeed = null;
    const resolvedCategories = {};

    for (const src of candidateSources) {
      if (!src.match) continue;
      const extracted = extractBenchmarkMetrics(src.match);
      const srcUrl = extracted.sourceUrl || src.fallbackUrl;

      if (resolvedScore === null && extracted.score !== null) {
        resolvedScore = extracted.score;
        if (!benchSourceUrl) benchSourceUrl = srcUrl;
      }
      if (resolvedSpeed === null && extracted.tokPerSec !== null) {
        resolvedSpeed = extracted.tokPerSec;
        if (!benchSourceUrl) benchSourceUrl = srcUrl;
      }
      for (const [k, val] of Object.entries(extracted.categories)) {
        if (resolvedCategories[k] === undefined) {
          resolvedCategories[k] = val;
          if (!benchSourceUrl) benchSourceUrl = srcUrl;
        }
      }
    }

    // Correlate & verify against existing catalog benchmark/speed/category values
    if (resolvedScore !== null && resolvedScore !== currentScore) {
      currentValues.score = currentScore;
      proposedValues.score = resolvedScore;
      benchChanges.push(
        currentScore === null
          ? `score ${resolvedScore}`
          : `score ${currentScore} -> ${resolvedScore}`
      );
    }

    if (resolvedSpeed !== null && resolvedSpeed !== currentSpeed) {
      currentValues.tokPerSec = currentSpeed;
      proposedValues.tokPerSec = resolvedSpeed;
      benchChanges.push(
        currentSpeed === null
          ? `speed ${resolvedSpeed} tok/s`
          : `speed ${currentSpeed} -> ${resolvedSpeed} tok/s`
      );
    }

    for (const key of CATEGORY_KEYS) {
      const incomingCat = resolvedCategories[key];
      if (typeof incomingCat !== "number") continue;
      const existingCat = toFiniteNumber(model[key]);
      if (incomingCat !== existingCat) {
        currentValues[key] = existingCat;
        proposedValues[key] = incomingCat;
        benchChanges.push(`${key.toUpperCase()} ${incomingCat}`);
      }
    }

    if (benchChanges.length > 0) {
      proposedValues.lastVerified = now;
      proposedValues.sourceUrl = benchSourceUrl || "https://benchlm.ai/";
      const queueId = `bench:${slug}`;
      const entry = {
        queueId,
        type: "benchmark_update",
        detectedAt: now,
        modelId,
        modelSlug: slug,
        modelName,
        provider,
        sourceUrl: benchSourceUrl || "https://benchlm.ai/",
        summary: `${modelName}: ${benchChanges.join(", ")}`,
        currentValues,
        proposedValues,
      };
      const existingIdx = items.findIndex((it) => it.queueId === queueId);
      if (existingIdx >= 0) items[existingIdx] = entry;
      else items.push(entry);
      stagedCount++;
    }

    if (priceChanges.length > 0) {
      proposedValues.lastVerified = now;
      const queueId = `price:${slug}`;
      const entry = {
        queueId,
        type: "price_update",
        detectedAt: now,
        modelId,
        modelSlug: slug,
        modelName,
        provider,
        sourceUrl: priceSourceUrl || "https://promptbill.online/methodology",
        summary: `${modelName}: ${priceChanges.join(", ")}`,
        currentValues,
        proposedValues,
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
    `Audited ${catalog.length} catalog models; checked ${slice.length}; staged ${stagedCount} verified updates.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
