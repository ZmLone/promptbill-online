import fs from "node:fs/promises";
import path from "node:path";
import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from "../src/lib/labResolver.ts";

const MODELS_CANDIDATES = ["src/data/models.json", "models.json"];
const PENDING_PATH = path.resolve("src/data/pending-registry.json");

const MODELS_DEV_URL = "https://models.dev/api.json";
const LITELLM_PRICES_URL =
  "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";

const OFFICIAL_HF_ORGS = [
  "openai",
  "anthropic",
  "google",
  "meta-llama",
  "mistralai",
  "Qwen",
  "deepseek-ai",
  "xai-org",
  "CohereLabs",
  "zai-org",
  "moonshotai",
];

const GATEWAY_PROVIDERS = new Map([
  ["vercel", "Vercel AI Gateway"],
  ["vercel-ai-gateway", "Vercel AI Gateway"],
  ["nanogpt", "NanoGPT"],
  ["nano-gpt", "NanoGPT"],
  ["openrouter", "OpenRouter"],
  ["together", "Together AI"],
  ["together-ai", "Together AI"],
  ["togetherai", "Together AI"],
  ["fireworks", "Fireworks AI"],
  ["fireworks-ai", "Fireworks AI"],
  ["deepinfra", "DeepInfra"],
  ["groq", "Groq"],
  ["chutes", "Chutes"],
  ["morph", "Morph"],
  ["llmgateway", "LLM Gateway"],
  ["llm-gateway", "LLM Gateway"],
  ["astorias", "Astorias"],
  ["opencode", "OpenCode"],
  ["opencode-go", "OpenCode Go"],
  ["providers", "Router"],
  ["huggingface", "Hugging Face"],
  ["hf", "Hugging Face"],
  ["novita", "Novita AI"],
  ["hyperbolic", "Hyperbolic"],
  ["nebius", "Nebius"],
  ["sambanova", "SambaNova"],
  ["cerebras", "Cerebras"],
  ["baseten", "Baseten"],
  ["vertex-ai", "Google Vertex AI"],
  ["vertex_ai", "Google Vertex AI"],
  ["bedrock", "AWS Bedrock"],
  ["azure", "Azure AI"],
]);

const WRAPPER_TOKENS = new Set([
  "abliterated",
  "uncensored",
  "non",
  "zdr",
  "tee",
  "free",
  "stealth",
  "preview",
  "latest",
  "instruct",
  "chat",
  "base",
  "gguf",
  "awq",
  "gptq",
  "fp8",
  "fp16",
  "bf16",
  "int4",
  "int8",
  "exp",
  "experimental",
  "beta",
  "alpha",
  "online",
  "nitro",
  "floor",
  "exacto",
  "extended",
  "thinking",
  "reasoner",
  "reasoning",
  "fast",
]);

const MAX_NEW_MODELS = Number(process.env.MAX_NEW_MODELS || 25);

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

function toCanonicalKey(value) {
  const withoutParens = String(value || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/:[^:]+$/, "");

  const strippedPrefixes = withoutParens.replace(
    /^(llmgateway|providers|morph|alibaba|nano-gpt|nanogpt|astorias|vercel-ai-gateway|vercel|chutes|opencode|huggingface|hf|openrouter|together-ai|togetherai|together|fireworks-ai|fireworks|deepinfra|groq|novita|hyperbolic|nebius|sambanova|cerebras|baseten|vertex-ai|vertex_ai|bedrock|azure|openai|anthropic|google|meta-llama|mistralai|qwen|deepseek-ai|deepseek|xai-org|x-ai|xai|cohere|coherelabs|zai-org|z-ai|moonshotai|minimax)[/:_-]+/g,
    ""
  );

  const tokens = strippedPrefixes
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !WRAPPER_TOKENS.has(t));

  return tokens
    .join("-")
    .replace(
      /^(llmgateway|providers|morph|alibaba|nano-gpt|nanogpt|astorias|vercel-ai-gateway|vercel|chutes|opencode)-+/,
      ""
    );
}

function inferRealCreatorFromName(text) {
  const s = String(text || "").toLowerCase();
  if (/\b(gpt|o1|o3|o4|codex|chatgpt|sora|dall-e)\b/.test(s)) return "OpenAI";
  if (/\b(claude|haiku|sonnet|opus)\b/.test(s)) return "Anthropic";
  if (/\b(gemini|gemma|imagen|veo|palm)\b/.test(s)) return "Google";
  if (/\b(deepseek)\b/.test(s)) return "DeepSeek";
  if (/\b(qwen|qwq|qvq|wan)\b/.test(s)) return "Qwen";
  if (/\b(llama|code-llama)\b/.test(s)) return "Meta";
  if (/\b(mistral|mixtral|codestral|pixtral|ministral|devstral|magistral)\b/.test(s)) return "Mistral";
  if (/\b(grok)\b/.test(s)) return "xAI";
  if (/\b(command-r|command-a|aya|cohere)\b/.test(s)) return "Cohere";
  if (/\b(glm|chatglm|cogview)\b/.test(s)) return "Z.ai";
  if (/\b(kimi|moonshot)\b/.test(s)) return "Moonshot AI";
  if (/\b(minimax|abab)\b/.test(s)) return "MiniMax";
  if (/\b(ling|bailing|inclusionai)\b/.test(s)) return "InclusionAI";
  if (/\b(yi-)\b/.test(s)) return "01.AI";
  if (/\b(nemotron)\b/.test(s)) return "NVIDIA";
  if (/\b(phi-)\b/.test(s)) return "Microsoft";
  if (/\b(nova-|titan)\b/.test(s)) return "Amazon";
  if (/\b(solar-)\b/.test(s)) return "Upstage";
  if (/\b(jamba)\b/.test(s)) return "AI21 Labs";
  if (/\b(ernie)\b/.test(s)) return "Baidu";
  if (/\b(hunyuan)\b/.test(s)) return "Tencent";
  if (/\b(seed|doubao)\b/.test(s)) return "ByteDance";
  return null;
}

function inferProviderAndGateway(rawProvider, rawModelNameOrId = "", identity = {}) {
  const key = String(rawProvider || "").toLowerCase().trim();
  const slugKey = toSlug(key);
  const resolverInput = {
    provider: rawProvider,
    providerSlug: identity.providerSlug,
    id: identity.id || identity.modelId || rawModelNameOrId,
    modelId: identity.modelId || rawModelNameOrId,
    name: identity.name || rawModelNameOrId,
    family: identity.family,
    canonical_model_id: identity.canonicalModelId || identity.canonical_model_id,
  };
  const creatorLab = resolveCreatorLab(resolverInput);
  const gatewayEndpoint = extractGatewayEndpoint(resolverInput);
  const map = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    google: "Google",
    gemini: "Google",
    "meta-llama": "Meta",
    meta: "Meta",
    mistralai: "Mistral",
    mistral: "Mistral",
    qwen: "Alibaba",
    alibaba: "Alibaba",
    deepseek: "DeepSeek",
    "deepseek-ai": "DeepSeek",
    xai: "xAI",
    "x-ai": "xAI",
    "xai-org": "xAI",
    cohere: "Cohere",
    coherelabs: "Cohere",
    "z-ai": "Z.ai",
    zai: "Z.ai",
    "zai-org": "Z.ai",
    zhipuai: "Z.ai",
    zhipu: "Z.ai",
    moonshotai: "Moonshot AI",
    moonshot: "Moonshot AI",
    minimax: "MiniMax",
    inclusionai: "InclusionAI",
    nvidia: "NVIDIA",
    microsoft: "Microsoft",
    amazon: "Amazon",
  };

  const gatewayHost =
    GATEWAY_PROVIDERS.get(key) ||
    GATEWAY_PROVIDERS.get(slugKey) ||
    GATEWAY_PROVIDERS.get(toSlug(identity.providerSlug)) ||
    gatewayEndpoint?.host ||
    null;
  if (gatewayHost) {
    const inferred =
      creatorLab?.provider || inferRealCreatorFromName(rawModelNameOrId) || "Independent / Stealth";
    return { provider: inferred, gatewayHost };
  }

  const provider =
    creatorLab?.provider ||
    map[key] ||
    map[slugKey] ||
    inferRealCreatorFromName(`${rawProvider} ${rawModelNameOrId}`) ||
    rawProvider ||
    "Unknown";

  return { provider, gatewayHost: null };
}

function formatName(rawId) {
  const base = String(rawId || "").split("/").pop() || rawId || "Model";
  return base
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

function isAlreadyKnown(candidateKeys, knownExact, knownCanonical) {
  for (const rawKey of candidateKeys) {
    const exact = toSlug(rawKey);
    const identity = normalizeModelIdentity(rawKey);
    const canon = toCanonicalKey(rawKey);
    if (!exact && !identity && !canon) continue;
    if (
      knownExact.has(exact) ||
      (identity && knownExact.has(identity)) ||
      (canon && knownCanonical.has(canon))
    ) {
      return true;
    }
  }
  return false;
}

async function fetchModelsDevCandidates() {
  const candidates = [];
  try {
    const res = await fetch(MODELS_DEV_URL);
    if (!res.ok) return candidates;
    const data = await res.json();
    if (!data || typeof data !== "object") return candidates;

    for (const [providerKey, providerObj] of Object.entries(data)) {
      const models = providerObj?.models;
      if (!models || typeof models !== "object") continue;

      for (const [modelKey, info] of Object.entries(models)) {
        const releaseDate = String(info?.release_date || "");
        if (releaseDate && releaseDate < "2026-10-01") continue;

        const inputCost = Number(info?.cost?.input);
        const outputCost = Number(info?.cost?.output);
        const contextWindow = Number(info?.limit?.context);
        const cleanModelName = String(info?.name || formatName(modelKey))
          .replace(/\s*\([^)]*\)\s*$/g, "")
          .trim();

        const { provider, gatewayHost } = inferProviderAndGateway(
          providerObj?.name || providerKey,
          `${modelKey} ${cleanModelName}`,
          {
            id: `${providerKey}/${modelKey}`,
            modelId: modelKey,
            providerSlug: providerKey,
            name: cleanModelName,
            family: info?.family,
            canonicalModelId: info?.canonical_model_id,
          }
        );

        candidates.push({
          rawId: `${providerKey}/${modelKey}`,
          canonicalModelId: info?.canonical_model_id || null,
          name: cleanModelName,
          provider,
          gatewayHost,
          inputPer1M: Number.isFinite(inputCost) ? inputCost : null,
          outputPer1M: Number.isFinite(outputCost) ? outputCost : null,
          contextWindow: Number.isFinite(contextWindow) ? contextWindow : null,
          sourceUrl: "https://models.dev/",
          releaseDate,
        });
      }
    }
  } catch (err) {
    console.warn("Models.dev fetch skipped:", err.message);
  }
  return candidates.sort((a, b) => (b.releaseDate || "").localeCompare(a.releaseDate || ""));
}

async function fetchLiteLLMCandidates() {
  const candidates = [];
  try {
    const res = await fetch(LITELLM_PRICES_URL);
    if (!res.ok) return candidates;
    const data = await res.json();
    if (!data || typeof data !== "object") return candidates;

    const allowedPrefixes = [
      "openai/",
      "anthropic/",
      "gemini/",
      "vertex_ai/",
      "deepseek/",
      "xai/",
      "mistral/",
      "cohere/",
      "moonshot/",
      "zai/",
    ];

    for (const [key, info] of Object.entries(data)) {
      if (key === "sample_spec") continue;
      if (info?.mode && info.mode !== "chat") continue;
      if (!allowedPrefixes.some((p) => key.startsWith(p))) continue;

      const providerPart = key.split("/")[0];
      const modelPart = key.split("/").slice(1).join("/");
      const inPerToken = Number(info?.input_cost_per_token);
      const outPerToken = Number(info?.output_cost_per_token);
      const maxTokens = Number(info?.max_input_tokens || info?.max_tokens);
      const cleanModelName = formatName(modelPart);
      const { provider, gatewayHost } = inferProviderAndGateway(
        providerPart === "gemini" ? "google" : providerPart,
        `${modelPart} ${cleanModelName}`,
        { id: key, modelId: modelPart, providerSlug: providerPart, name: cleanModelName }
      );

      candidates.push({
        rawId: `${providerPart}/${modelPart}`,
        name: cleanModelName,
        provider,
        gatewayHost,
        inputPer1M: Number.isFinite(inPerToken) ? Number((inPerToken * 1_000_000).toFixed(4)) : null,
        outputPer1M: Number.isFinite(outPerToken) ? Number((outPerToken * 1_000_000).toFixed(4)) : null,
        contextWindow: Number.isFinite(maxTokens) ? maxTokens : null,
        sourceUrl: "https://models.litellm.ai/",
        releaseDate: "",
      });
    }
  } catch (err) {
    console.warn("LiteLLM fetch skipped:", err.message);
  }
  return candidates;
}

async function fetchLatestOfficialHFModels() {
  const candidates = [];
  const results = await Promise.all(
    OFFICIAL_HF_ORGS.map(async (org) => {
      try {
        const url = `https://huggingface.co/api/models?author=${encodeURIComponent(
          org
        )}&sort=createdAt&direction=-1&limit=8`;
        const res = await fetch(url);
        if (!res.ok) return [];
        const list = await res.json();
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    })
  );

  for (const list of results) {
    for (const entry of list) {
      if (entry?.pipeline_tag && !["text-generation", "image-text-to-text"].includes(entry.pipeline_tag)) {
        continue;
      }
      const repoId = String(entry?.id || "").trim();
      if (!repoId) continue;

      const org = repoId.split("/")[0];
      const cleanModelName = formatName(repoId);
      const { provider, gatewayHost } = inferProviderAndGateway(org, repoId, {
        id: repoId,
        modelId: repoId,
        providerSlug: org,
        name: cleanModelName,
      });
      candidates.push({
        rawId: repoId,
        name: cleanModelName,
        provider,
        gatewayHost,
        inputPer1M: null,
        outputPer1M: null,
        contextWindow: null,
        sourceUrl: `https://huggingface.co/${repoId}`,
        releaseDate: String(entry?.createdAt || ""),
      });
    }
  }

  return candidates.sort((a, b) => (b.releaseDate || "").localeCompare(a.releaseDate || ""));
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
  const knownCanonical = new Set();

  const registerKnown = (values) => {
    for (const v of values) {
      const exact = toSlug(v);
      const identity = normalizeModelIdentity(v);
      const canon = toCanonicalKey(v);
      if (exact) knownExact.add(exact);
      if (identity) knownExact.add(identity);
      if (canon) knownCanonical.add(canon);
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

  const [modelsDev, hfNewest, litellm] = await Promise.all([
    fetchModelsDevCandidates(),
    fetchLatestOfficialHFModels(),
    fetchLiteLLMCandidates(),
  ]);

  const allCandidates = [...modelsDev, ...hfNewest, ...litellm];
  const now = new Date().toISOString();
  let added = 0;
  let skippedDupes = 0;

  for (const cand of allCandidates) {
    if (added >= MAX_NEW_MODELS) break;

    const slug = toSlug(cand.rawId);
    if (!slug) continue;

    if (
      isAlreadyKnown(
        [cand.rawId, slug, cand.name, cand.canonicalModelId],
        knownExact,
        knownCanonical
      )
    ) {
      skippedDupes++;
      continue;
    }

    const queueId = `new:${slug}`;
    const priceNote =
      cand.inputPer1M !== null && cand.outputPer1M !== null
        ? ` ($${cand.inputPer1M}/$${cand.outputPer1M} per 1M)`
        : "";

    const hostingEndpoints = cand.gatewayHost
      ? [
            {
              host: cand.gatewayHost,
              providerType: "Router",
              modelId: cand.rawId,
              inputPer1M: cand.inputPer1M,
              cachedInputPer1M: null,
              cacheWritePer1M: null,
              outputPer1M: cand.outputPer1M,
              batchDiscount: null,
              latencyMs: null,
              notes: `Discovered via ${cand.gatewayHost} (${cand.rawId})`,
              currency: "USD",
              pricingUnit: "per 1M tokens",
              sourceUrl: cand.sourceUrl,
              lastVerified: now,
              evidenceStatus: "Estimated",
            },
          ]
      : [];

    items.push({
      queueId,
      type: "new_model",
      detectedAt: now,
      modelId: slug,
      modelSlug: slug,
      modelName: cand.name,
      provider: cand.provider,
      sourceUrl: cand.sourceUrl,
      summary: `Early-bird release: ${cand.name} (${cand.provider})${
        cand.gatewayHost ? ` [via ${cand.gatewayHost}]` : ""
      }${priceNote}`,
      currentValues: {},
      proposedValues: {
        inputPer1M: cand.inputPer1M,
        outputPer1M: cand.outputPer1M,
        contextWindow: cand.contextWindow,
        lastVerified: now,
      },
      draftModel: {
        id: slug,
        slug,
        name: cand.name,
        provider: cand.provider,
        providerSlug: toSlug(cand.provider),
        inputPer1M: cand.inputPer1M,
        outputPer1M: cand.outputPer1M,
        contextWindow: cand.contextWindow,
        score: null,
        tokPerSec: null,
        sourceUrl: cand.sourceUrl,
        hostingEndpoints,
      },
    });

    registerKnown([cand.rawId, slug, cand.name, cand.canonicalModelId]);
    added++;
  }

  await fs.mkdir(path.dirname(PENDING_PATH), { recursive: true });
  await fs.writeFile(
    PENDING_PATH,
    JSON.stringify({ updatedAt: now, items }, null, 2) + "\n",
    "utf8"
  );
  console.log(
    `Added ${added} new non-OpenRouter candidate models to pending queue, skipped ${skippedDupes} duplicates/variants (scanned Models.dev: ${modelsDev.length}, HF official newest: ${hfNewest.length}, LiteLLM: ${litellm.length}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
