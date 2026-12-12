#!/usr/bin/env node
// Build split, minified model data under public/data/ from src/data/models.json.
//
// Outputs (all JSON.stringify with no whitespace, i.e. single-line files):
//   public/data/models-index.json          slim index entries for included models
//   public/data/models/[slug].json         full source record per included model
//   public/data/modality/[modality].json   slim entries grouped by modality
//   public/data/category/[category].json   slim entries grouped by category
//   public/data/models-full.json           every source record (server-side
//                                          catalog reads this via sync fs so
//                                          ALL_MODELS keeps its full behavior)
//   public/data/featured-compare-pairs.json pinned compare pairs (server fs)
//
// Included = every model except Archived / Deprecated / Retired / Superseded
// (Preview and Legacy models remain included).
//
// Slim fields use canonical source names (inputPer1M, tokPerSec, ...); the
// legacy aliases inputPrice/outputPrice/speed/context are kept for compat.
// `category` falls back to a slugified `tier` and finally to "general".

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_PATH = path.join(rootDir, 'src', 'data', 'models.json');
const OUTPUT_DIR = path.join(rootDir, 'public', 'data');
const MODELS_DIR = path.join(OUTPUT_DIR, 'models');
const MODALITY_DIR = path.join(OUTPUT_DIR, 'modality');
const CATEGORY_DIR = path.join(OUTPUT_DIR, 'category');
const INDEX_PATH = path.join(OUTPUT_DIR, 'models-index.json');
const FULL_PATH = path.join(OUTPUT_DIR, 'models-full.json');
const FEATURED_PAIRS_SOURCE = path.join(rootDir, 'src', 'data', 'featured-compare-pairs.json');
const FEATURED_PAIRS_PATH = path.join(OUTPUT_DIR, 'featured-compare-pairs.json');


function readModels() {
  if (!fs.existsSync(SOURCE_PATH)) {
    console.error(`Could not find ${path.relative(rootDir, SOURCE_PATH)}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(SOURCE_PATH, 'utf8'));
  const list = Array.isArray(raw)
    ? raw
    : raw && Array.isArray(raw.models)
      ? raw.models
      : raw && Array.isArray(raw.data)
        ? raw.data
        : null;
  if (!list) {
    console.error('Unsupported models.json structure (expected an array or { models: [...] })');
    process.exit(1);
  }
  return list;
}

// Included = every model except Archived / Deprecated / Retired / Superseded.
// Preview (and Legacy) models stay included.
const EXCLUDED_LIFECYCLE_STATUSES = new Set(['archived', 'deprecated', 'retired', 'superseded']);

function modelLifecycleStatus(model) {
  const candidates = [
    model.lifecycleStatus,
    model.lifecycle,
    model.status,
    model.modelStatus,
    model.availability,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim()) return cand.trim();
  }
  return ((model.tier ?? '').trim() === 'Legacy' ? 'Legacy' : null);
}

function isIncludedModel(model) {
  if (model.archived === true) return false;
  if (typeof model.active === 'boolean' && model.active === false) return false;
  if (model.deprecated === true) return false;
  const status = modelLifecycleStatus(model);
  if (status && EXCLUDED_LIFECYCLE_STATUSES.has(status.trim().toLowerCase())) return false;
  return true;
}

function numberOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringOrNull(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function slugify(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deriveCategory(model) {
  if (typeof model.category === 'string' && model.category.trim()) {
    return slugify(model.category) || 'general';
  }
  if (typeof model.tier === 'string' && model.tier.trim()) {
    return slugify(model.tier) || 'general';
  }
  return 'general';
}

function deriveOpenWeight(model) {
  if (typeof model.openWeight === 'boolean') return model.openWeight;
  if (typeof model.tier === 'string' && slugify(model.tier) === 'open-weight') return true;
  if (typeof model.license === 'string' && /open[-\s]?weights?/i.test(model.license)) return true;
  return false;
}

function firstDefined(model, keys) {
  for (const key of keys) {
    if (model[key] !== undefined && model[key] !== null) return model[key];
  }
  return null;
}

function toSlimEntry(model) {
  const slug = String(model.slug ?? model.id ?? '').trim();
  const modality =
    (typeof model.modality === 'string' && model.modality.trim() ? model.modality.trim() : null) ??
    (Array.isArray(model.modalities) && typeof model.modalities[0] === 'string'
      ? model.modalities[0]
      : null) ??
    'text';
  const modalityList = Array.isArray(model.modalities)
    ? model.modalities.filter((m) => typeof m === 'string' && m.trim())
    : [];
  const inputPrice = firstDefined(model, ['inputPrice', 'inputPer1M']);
  const outputPrice = firstDefined(model, ['outputPrice', 'outputPer1M']);
  const speed = firstDefined(model, ['speed', 'tokPerSec', 'tokensPerSecond', 'speedTokensPerSec', 'speedTokensPerSecond']);
  const context = firstDefined(model, ['context', 'contextWindow']);
  return {
    id: model.id ?? slug,
    slug,
    name: model.name ?? null,
    provider: model.provider ?? null,
    providerSlug: stringOrNull(model.providerSlug) ?? (model.provider ? slugify(String(model.provider)) : null),
    modality,
    modalities: modalityList.length > 0 ? modalityList : [modality],
    pricingUnit: stringOrNull(model.pricingUnit) ?? 'per_1m_tokens',
    category: deriveCategory(model),
    tier: typeof model.tier === 'string' && model.tier.trim() ? model.tier.trim() : null,
    license: stringOrNull(model.license),
    evidence: stringOrNull(model.evidence),
    lifecycleStatus: stringOrNull(modelLifecycleStatus(model)),
    rank: numberOrNull(model.rank),
    elo: numberOrNull(model.elo),
    score: firstDefined(model, ['score', 'qualityScore']),
    inputPer1M: inputPrice,
    outputPer1M: outputPrice,
    cachedInputPer1M: numberOrNull(model.cachedInputPer1M),
    cacheWritePer1M: numberOrNull(model.cacheWritePer1M ?? model.cacheWritePer1M),
    batchDiscount: numberOrNull(model.batchDiscount),
    tokPerSec: speed,
    contextWindow: context,
    longContextMultiplierInput: numberOrNull(model.longContextMultiplierInput),
    longContextMultiplierOutput: numberOrNull(model.longContextMultiplierOutput),
    longContextThresholdTokens: numberOrNull(model.longContextThresholdTokens),
    ag: numberOrNull(model.ag),
    co: numberOrNull(model.co),
    re: numberOrNull(model.re),
    mm: numberOrNull(model.mm),
    kn: numberOrNull(model.kn),
    ml: numberOrNull(model.ml),
    if: numberOrNull(model.if),
    ma: numberOrNull(model.ma),
    bestFor: stringOrNull(model.bestFor),
    notes: stringOrNull(model.notes),
    family: stringOrNull(model.family),
    isNonGenerative: model.isNonGenerative === true,
    // Legacy alias fields (kept for backward compatibility).
    inputPrice,
    outputPrice,
    speed,
    context,
    openWeight: deriveOpenWeight(model),
    featured: model.featured === true,
  };
}

function writeJsonMinified(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data), 'utf8');
}

function main() {
  const models = readModels();
  const includedModels = models.filter((m) => m && typeof m === 'object' && isIncludedModel(m));

  // De-duplicate by slug (first record wins) and skip records with no usable slug.
  const seenSlugs = new Set();
  const uniqueIncluded = [];
  for (const model of includedModels) {
    const slug = String(model.slug ?? model.id ?? '').trim();
    if (!slug) {
      console.warn(`Skipping included model with no slug/id: ${model.name ?? '(unnamed)'}`);
      continue;
    }
    if (seenSlugs.has(slug)) {
      console.warn(`Skipping duplicate slug "${slug}"`);
      continue;
    }
    seenSlugs.add(slug);
    uniqueIncluded.push(model);
  }


  // Remove previously generated split files so stale slugs/groups cannot linger.
  for (const dir of [MODELS_DIR, MODALITY_DIR, CATEGORY_DIR]) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
  }

  const indexEntries = uniqueIncluded.map(toSlimEntry);
  writeJsonMinified(INDEX_PATH, indexEntries);

  // Server-side catalog source: every source record, verbatim, so the
  // synchronous fs loader in src/lib/catalog.ts preserves ALL_MODELS behavior.
  writeJsonMinified(FULL_PATH, models);

  if (fs.existsSync(FEATURED_PAIRS_SOURCE)) {
    writeJsonMinified(FEATURED_PAIRS_PATH, JSON.parse(fs.readFileSync(FEATURED_PAIRS_SOURCE, 'utf8')));
  }

  for (const model of uniqueIncluded) {
    const slug = String(model.slug ?? model.id).trim();
    const fileSlug = slug.replace(/[/\\]+/g, '-');
    writeJsonMinified(path.join(MODELS_DIR, `${fileSlug}.json`), model);
  }

  const byModality = new Map();
  const byCategory = new Map();
  const pushTo = (map, key, entry) => {
    const group = map.get(key) ?? [];
    group.push(entry);
    map.set(key, group);
  };
  for (const entry of indexEntries) {
    const modalities = Array.isArray(entry.modalities) && entry.modalities.length > 0
      ? entry.modalities
      : [entry.modality];
    for (const modality of modalities) {
      pushTo(byModality, slugify(modality) || 'text', entry);
    }
    pushTo(byCategory, slugify(entry.category) || 'general', entry);
  }
  for (const [modality, entries] of byModality) {
    writeJsonMinified(path.join(MODALITY_DIR, `${modality}.json`), entries);
  }
  for (const [category, entries] of byCategory) {
    writeJsonMinified(path.join(CATEGORY_DIR, `${category}.json`), entries);
  }

  const summarize = (map) =>
    [...map.entries()].map(([key, entries]) => `${key}:${entries.length}`).join(', ');
  console.log(`Read ${models.length} models from src/data/models.json (${uniqueIncluded.length} included)`);
  console.log(`Wrote ${path.relative(rootDir, INDEX_PATH)} (${indexEntries.length} entries)`);
  console.log(`Wrote ${path.relative(rootDir, FULL_PATH)} (${models.length} records)`);
  console.log(`Wrote ${uniqueIncluded.length} detail files to public/data/models/`);
  console.log(`Wrote modality files (${summarize(byModality)})`);
  console.log(`Wrote category files (${summarize(byCategory)})`);
}

main();

