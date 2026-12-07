import fs from 'node:fs';

const MODELS_PATH = 'src/data/models.json';
const PENDING_PATH = 'src/data/pending-registry.json';

const GATEWAY_PROVIDERS = new Map([
  ['vercel', 'Vercel AI Gateway'],
  ['vercel-ai-gateway', 'Vercel AI Gateway'],
  ['nanogpt', 'NanoGPT'],
  ['nano-gpt', 'NanoGPT'],
  ['openrouter', 'OpenRouter'],
  ['together', 'Together AI'],
  ['together-ai', 'Together AI'],
  ['fireworks', 'Fireworks AI'],
  ['fireworks-ai', 'Fireworks AI'],
  ['deepinfra', 'DeepInfra'],
  ['groq', 'Groq'],
  ['chutes', 'Chutes'],
  ['morph', 'Morph'],
  ['llmgateway', 'LLMGateway'],
  ['astorias', 'Astorias'],
  ['opencode', 'OpenCode'],
]);

function slugify(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function inferRealCreatorFromName(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(gpt|o1|o3|o4|codex|chatgpt|sora|dall-e)\b/.test(s)) return 'OpenAI';
  if (/\b(claude|haiku|sonnet|opus)\b/.test(s)) return 'Anthropic';
  if (/\b(gemini|gemma|imagen|veo|palm)\b/.test(s)) return 'Google';
  if (/\b(deepseek)\b/.test(s)) return 'DeepSeek';
  if (/\b(qwen|qwq|qvq|wan)\b/.test(s)) return 'Qwen';
  if (/\b(llama|code-llama)\b/.test(s)) return 'Meta';
  if (/\b(mistral|mixtral|codestral|pixtral|ministral|devstral|magistral)\b/.test(s)) return 'Mistral';
  if (/\b(grok)\b/.test(s)) return 'xAI';
  if (/\b(command-r|command-a|aya|cohere)\b/.test(s)) return 'Cohere';
  if (/\b(glm|chatglm|cogview)\b/.test(s)) return 'Z.ai';
  if (/\b(kimi|moonshot)\b/.test(s)) return 'Moonshot AI';
  if (/\b(minimax|abab)\b/.test(s)) return 'MiniMax';
  if (/\b(ling|bailing|inclusionai)\b/.test(s)) return 'InclusionAI';
  if (/\b(yi-)\b/.test(s)) return '01.AI';
  if (/\b(nemotron)\b/.test(s)) return 'NVIDIA';
  if (/\b(phi-)\b/.test(s)) return 'Microsoft';
  if (/\b(nova-|titan)\b/.test(s)) return 'Amazon';
  return null;
}

function fixRecord(record) {
  if (!record || typeof record !== 'object') return false;
  const provSlug = slugify(record.provider);
  const gatewayHost = GATEWAY_PROVIDERS.get(provSlug);
  if (!gatewayHost) return false;

  const realCreator =
    inferRealCreatorFromName(`${record.slug || ''} ${record.name || ''}`) || 'Independent / Stealth';
  record.provider = realCreator;
  record.providerSlug = slugify(realCreator);

  if (Array.isArray(record.hostingEndpoints)) {
    const hasGatewayEp = record.hostingEndpoints.some(
      (ep) => ep && slugify(ep.host) === slugify(gatewayHost)
    );
    if (!hasGatewayEp && record.inputPer1M != null && record.outputPer1M != null) {
      record.hostingEndpoints.push({
        host: gatewayHost,
        providerType: 'Router',
        inputPer1M: record.inputPer1M,
        cachedInputPer1M: record.cachedInputPer1M ?? null,
        cacheWritePer1M: record.cacheWritePer1M ?? null,
        outputPer1M: record.outputPer1M,
        batchDiscount: record.batchDiscount ?? null,
        latencyMs: null,
        notes: `Routed via ${gatewayHost}`,
        currency: 'USD',
        pricingUnit: 'per 1M tokens',
        sourceUrl: null,
        lastVerified: new Date().toISOString(),
        evidenceStatus: 'Estimated',
      });
    }
  }
  return true;
}

const models = JSON.parse(fs.readFileSync(MODELS_PATH, 'utf8'));
let fixedModels = 0;
for (const m of models) {
  if (fixRecord(m)) fixedModels++;
}
if (fixedModels > 0) {
  fs.writeFileSync(MODELS_PATH, JSON.stringify(models, null, 2) + '\n', 'utf8');
}

let fixedPending = 0;
if (fs.existsSync(PENDING_PATH)) {
  const pending = JSON.parse(fs.readFileSync(PENDING_PATH, 'utf8'));
  const items = Array.isArray(pending) ? pending : Array.isArray(pending?.items) ? pending.items : [];
  for (const item of items) {
    const provSlug = slugify(item.provider);
    const gatewayHost = GATEWAY_PROVIDERS.get(provSlug);
    if (gatewayHost) {
      item.provider =
        inferRealCreatorFromName(`${item.modelSlug || ''} ${item.modelName || ''}`) ||
        'Independent / Stealth';
      fixedPending++;
    }
    if (item.draftModel && fixRecord(item.draftModel)) {
      fixedPending++;
    }
  }
  fs.writeFileSync(PENDING_PATH, JSON.stringify(pending, null, 2) + '\n', 'utf8');
}

console.log(`Cleaned ${fixedModels} live model(s) in models.json and ${fixedPending} entry/entries in pending-registry.json.`);
