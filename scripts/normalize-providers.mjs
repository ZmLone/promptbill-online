import fs from "node:fs";
import path from "node:path";
import {
  extractGatewayEndpoint,
  normalizeModelIdentity,
  resolveCreatorLab,
} from "../src/lib/labResolver.ts";

const ALIAS_MAP = {
  qwen: { name: "Qwen", slug: "qwen" },
  "alibaba / qwen": { name: "Qwen", slug: "qwen" },
  "qwen / alibaba": { name: "Qwen", slug: "qwen" },
  "alibaba-qwen": { name: "Qwen", slug: "qwen" },
  "qwen-alibaba": { name: "Qwen", slug: "qwen" },
  alibaba: { name: "Qwen", slug: "qwen" },
  "alibaba cloud": { name: "Qwen", slug: "qwen" },

  google: { name: "Google", slug: "google" },
  "google gemini": { name: "Google", slug: "google" },
  "google-gemini": { name: "Google", slug: "google" },
  "google deepmind": { name: "Google", slug: "google" },
  gemini: { name: "Google", slug: "google" },

  mistral: { name: "Mistral AI", slug: "mistral-ai" },
  "mistral ai": { name: "Mistral AI", slug: "mistral-ai" },
  "mistral-ai": { name: "Mistral AI", slug: "mistral-ai" },

  meta: { name: "Meta", slug: "meta" },
  "meta ai": { name: "Meta", slug: "meta" },
  "meta llama": { name: "Meta", slug: "meta" },

  deepseek: { name: "DeepSeek", slug: "deepseek" },
  "deepseek ai": { name: "DeepSeek", slug: "deepseek" },

  openai: { name: "OpenAI", slug: "openai" },
  anthropic: { name: "Anthropic", slug: "anthropic" },
  xai: { name: "xAI", slug: "xai" },
  cohere: { name: "Cohere", slug: "cohere" },
  "moonshot ai": { name: "Moonshot AI", slug: "moonshot-ai" },
  moonshot: { name: "Moonshot AI", slug: "moonshot-ai" },
  "liquid ai": { name: "Liquid AI", slug: "liquid-ai" },
};

function canonicalize(raw) {
  const cleaned = String(raw || "").trim();
  const lower = cleaned.toLowerCase().replace(/\s+/g, " ");
  if (ALIAS_MAP[lower]) return ALIAS_MAP[lower];
  for (const part of lower.split(/[\/|+,]+/).map((s) => s.trim())) {
    if (ALIAS_MAP[part]) return ALIAS_MAP[part];
  }
  return {
    name: cleaned || "Unknown Provider",
    slug: (cleaned || "unknown-provider").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
  };
}

const targetPath = path.resolve(process.cwd(), "src/data/models.json");
if (!fs.existsSync(targetPath)) {
  console.error("Could not find src/data/models.json");
  process.exit(1);
}

const rawData = JSON.parse(fs.readFileSync(targetPath, "utf8"));
const list = Array.isArray(rawData) ? rawData : Array.isArray(rawData.models) ? rawData.models : null;
if (!list) {
  console.error("Unsupported models.json structure");
  process.exit(1);
}

let updatedCount = 0;
for (const item of list) {
  const creatorLab = resolveCreatorLab(item);
  const gatewayEndpoint = extractGatewayEndpoint(item);
  const fallback = canonicalize(item.provider);
  const provider = creatorLab?.provider || (gatewayEndpoint ? "Independent / Stealth" : fallback.name);
  const providerSlug =
    creatorLab?.providersSlug ||
    (gatewayEndpoint ? "independent-stealth" : fallback.slug);
  let changed = item.provider !== provider || item.providerSlug !== providerSlug;

  item.provider = provider;
  item.providerSlug = providerSlug;

  if (gatewayEndpoint) {
    item.hostingEndpoints = Array.isArray(item.hostingEndpoints) ? item.hostingEndpoints : [];
    const gatewayHostKey = gatewayEndpoint.host.toLowerCase().replace(/[^a-z0-9]/g, "");
    const existingIndex = item.hostingEndpoints.findIndex(
      (endpoint) =>
        endpoint &&
        String(endpoint.host || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "") ===
          gatewayHostKey
    );
    if (existingIndex >= 0) {
      const endpoint = item.hostingEndpoints[existingIndex];
      if (endpoint.providerType !== "Router" || !endpoint.modelId) changed = true;
      item.hostingEndpoints[existingIndex] = {
        ...endpoint,
        providerType: "Router",
        modelId: endpoint.modelId || gatewayEndpoint.modelId || normalizeModelIdentity(item),
      };
    } else {
      item.hostingEndpoints.push({
        ...gatewayEndpoint,
        modelId: gatewayEndpoint.modelId || normalizeModelIdentity(item),
        latencyMs: null,
        notes: `Gateway listing for ${gatewayEndpoint.modelId || item.id || item.slug}`,
        currency: "USD",
        pricingUnit: "per 1M tokens",
        sourceUrl: item.sourceUrl || null,
        lastVerified: new Date().toISOString(),
        evidenceStatus: "Estimated",
      });
      changed = true;
    }
  }
  if (changed) updatedCount += 1;
}

fs.writeFileSync(targetPath, JSON.stringify(rawData, null, 2) + "\n", "utf8");
console.log(`Normalized ${updatedCount} model entries in src/data/models.json`);
