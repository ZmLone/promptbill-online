import fs from "node:fs/promises";
import path from "node:path";

const MODELS_CANDIDATES = ["src/data/models.json", "models.json"];
const PENDING_PATH = path.resolve("src/data/pending-registry.json");
const HF_MODELS_URL =
  (process.env.HF_DISCOVERY_URL || "").trim() ||
  "https://huggingface.co/api/models?sort=trending&direction=-1&limit=40";
const MAX_NEW_MODELS = Number(process.env.MAX_NEW_MODELS || 15);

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

function toSlug(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeModelKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(
      /^(huggingface|hf|openrouter|openai|anthropic|google|meta-llama|mistralai|qwen|deepseek-ai|deepseek|xai|cohere|z-ai|moonshotai)[/:_-]+/g,
      ""
    )
    .replace(
      /\b(instruct|chat|base|gguf|awq|gptq|fp8|fp16|bf16|int4|int8|exl2|v1|v2|v3|preview|exp|latest)\b/g,
      " "
    )
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function inferProvider(repoId) {
  const author = String(repoId || "").split("/")[0]?.toLowerCase() || "";
  const map = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    google: "Google",
    "meta-llama": "Meta",
    mistralai: "Mistral",
    qwen: "Qwen",
    deepseek: "DeepSeek",
    "deepseek-ai": "DeepSeek",
    xai: "xAI",
    cohere: "Cohere",
    "z-ai": "Zhipu",
    moonshotai: "Moonshot",
  };
  return map[author] || author || "HuggingFace";
}

function formatName(repoId) {
  const rawName = String(repoId || "").split("/").pop() || repoId || "Model";
  return rawName.replace(/[-_]+/g, " ").trim();
}

function isAlreadyKnown(candidateKeys, knownExact, knownNormalized, knownList) {
  for (const rawKey of candidateKeys) {
    const exact = toSlug(rawKey);
    const norm = normalizeModelKey(rawKey);
    if (!exact && !norm) continue;
    if (knownExact.has(exact) || (norm && knownNormalized.has(norm))) {
      return true;
    }
    if (norm && norm.length >= 6) {
      for (const existingNorm of knownList) {
        if (
          existingNorm.length >= 6 &&
          (existingNorm.includes(norm) || norm.includes(existingNorm))
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

async function main() {
  const modelsPath = await resolveModelsPath();
  const rawModels = await readJsonSafe(modelsPath, []);
  const catalog = extractCatalogArray(rawModels);
  const pending = await readJsonSafe(PENDING_PATH, {
    updatedAt: new Date().toISOString(),
    items: [],
  });

  const knownExact = new Set();
  const knownNormalized = new Set();

  const registerKnown = (values) => {
    for (const v of values) {
      const exact = toSlug(v);
      const norm = normalizeModelKey(v);
      if (exact) knownExact.add(exact);
      if (norm) knownNormalized.add(norm);
    }
  };

  for (const m of catalog) {
    registerKnown([m?.slug, m?.id, m?.name, m?.hfModelId, m?.modelId, m?.modelSlug]);
  }

  const items = Array.isArray(pending.items) ? [...pending.items] : [];
  for (const it of items) {
    registerKnown([
      it?.modelSlug,
      it?.modelId,
      it?.modelName,
      it?.draftModel?.slug,
      it?.draftModel?.id,
      it?.draftModel?.name,
    ]);
  }

  let discovered = [];
  try {
    const res = await fetch(HF_MODELS_URL);
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json)) discovered = json;
    }
  } catch (err) {
    console.warn("Extra model feed skipped:", err.message);
  }

  const now = new Date().toISOString();
  let added = 0;

  for (const entry of discovered) {
    if (added >= MAX_NEW_MODELS) break;
    const repoId = String(entry?.id || entry?.modelId || "").trim();
    if (!repoId) continue;

    const modelName = formatName(repoId);
    const slug = toSlug(repoId);
    if (!slug) continue;

    const knownList = Array.from(knownNormalized);
    if (isAlreadyKnown([repoId, slug, modelName], knownExact, knownNormalized, knownList)) {
      continue;
    }

    const provider = inferProvider(repoId);
    const queueId = `new:${slug}`;

    items.push({
      queueId,
      type: "new_model",
      detectedAt: now,
      modelId: slug,
      modelSlug: slug,
      modelName,
      provider,
      sourceUrl: `https://huggingface.co/${repoId}`,
      summary: `New model discovered: ${modelName} (${provider})`,
      currentValues: {},
      proposedValues: {
        lastVerified: now,
      },
      draftModel: {
        id: slug,
        slug,
        name: modelName,
        provider,
        inputPer1M: null,
        outputPer1M: null,
        contextWindow: null,
        score: null,
        tokPerSec: null,
        sourceUrl: `https://huggingface.co/${repoId}`,
      },
    });

    registerKnown([repoId, slug, modelName]);
    added++;
  }

  await fs.mkdir(path.dirname(PENDING_PATH), { recursive: true });
  await fs.writeFile(
    PENDING_PATH,
    JSON.stringify({ updatedAt: now, items }, null, 2) + "\n",
    "utf8"
  );
  console.log(`Added ${added} new non-OpenRouter candidate models to pending queue.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
