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
// Included = every model in src/data/models.json, across all lifecycle
// statuses (Active, Preview, Deprecated, Retired, Superseded, Legacy), so
// each model has a public detail page and appears in directories/search.
//
// Canonical aliases: a non-actively-tracked record (archived flag, or
// Archived/Deprecated/Retired/Superseded status — the same rule as
// isActivelyTrackedModel in src/lib/catalogClient.ts) whose successorSlug
// chain resolves to an actively-tracked "keeper" is attached to that keeper
// as a compact `aliases` entry ({ slug, name, provider, inputPrice,
// outputPrice, openrouterId }). Aliases ride along on the keeper's slim
// index entry (models-index.json + modality/category slices), its detail
// slice (public/data/models/[slug].json) and models-full.json, so searching
// an alias name/slug surfaces the keeper without duplicate cards. Alias
// records themselves stay published (own detail pages, index entries,
// sitemap) — they are only deduplicated *within* alias-matched searches.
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

// Every record is published, whatever its lifecycle status. Status is
// carried on each entry so surfaces can label Preview / Deprecated /
// Retired / Superseded / Legacy models with a badge.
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
  return Boolean(model) && typeof model === 'object';
}

// Mirrors EXCLUDED_LIFECYCLE_STATUSES + isActivelyTrackedModel in
// src/lib/catalogClient.ts (Preview and Legacy stay actively tracked).
const EXCLUDED_LIFECYCLE_STATUSES = new Set(['archived', 'deprecated', 'retired', 'superseded']);

function isActivelyTrackedRecord(model) {
  if (!model || typeof model !== 'object') return false;
  if (model.archived === true) return false;
  if (model.active === false) return false;
  if (model.deprecated === true) return false;
  const status = modelLifecycleStatus(model);
  return !(status && EXCLUDED_LIFECYCLE_STATUSES.has(status.trim().toLowerCase()));
}

// No top-level openrouterId field exists in the source data, so derive the
// OpenRouter variant id from (in order): an explicit field, an OpenRouter
// hosting endpoint's modelId, or the "Discovered via OpenRouter (vendor/id)"
// provenance embedded in notes. Returns null when none is recorded.
function deriveOpenrouterId(model) {
  for (const key of ['openrouterId', 'openRouterId', 'endpointId']) {
    const value = stringOrNull(model[key]);
    if (value) return value;
  }
  const endpoints = Array.isArray(model.hostingEndpoints) ? model.hostingEndpoints : [];
  for (const endpoint of endpoints) {
    if (endpoint && typeof endpoint === 'object' && /openrouter/i.test(String(endpoint.host ?? ''))) {
      const value = stringOrNull(endpoint.modelId);
      if (value) return value;
    }
  }
  const match = /Discovered via OpenRouter \(([^)]+)\)/.exec(String(model.notes ?? ''));
  return match ? match[1].trim() || null : null;
}

function toAliasEntry(model) {
  const inputPrice = numberOrNull(firstDefinedLike(model, ['inputPrice', 'inputPer1M']));
  const outputPrice = numberOrNull(firstDefinedLike(model, ['outputPrice', 'outputPer1M']));
  return {
    slug: String(model.slug ?? model.id ?? '').trim(),
    name: stringOrNull(model.name),
    provider: stringOrNull(model.provider),
    inputPrice,
    outputPrice,
    openrouterId: deriveOpenrouterId(model),
  };
}

function firstDefinedLike(model, keys) {
  for (const key of keys) {
    if (model[key] !== undefined && model[key] !== null) return model[key];
  }
  return null;
}

// Follow successorSlug from a candidate record until an actively-tracked
// keeper is reached. Returns the keeper slug, or null when the chain ends
// without one (missing/cyclic slugs, or a terminal non-active model such as
// a Deprecated keeper target). Cycle-safe.
function resolveKeeperSlug(record, bySlug) {
  let current = record;
  const visited = new Set();
  while (current) {
    const currentSlug = String(current.slug ?? current.id ?? '').trim();
    if (currentSlug) {
      if (visited.has(currentSlug)) return null;
      visited.add(currentSlug);
    }
    const next = stringOrNull(current.successorSlug);
    if (!next) return null;
    const successor = bySlug.get(next);
    if (!successor) return null;
    if (isActivelyTrackedRecord(successor)) return String(successor.slug ?? successor.id ?? '').trim() || null;
    current = successor;
  }
  return null;
}

// keeper slug -> compact alias entries, for every non-actively-tracked
// record whose successorSlug chain resolves to an actively-tracked keeper.
function buildAliasMap(models) {
  const bySlug = new Map();
  for (const model of models) {
    const slug = String(model?.slug ?? model?.id ?? '').trim();
    if (slug && !bySlug.has(slug)) bySlug.set(slug, model);
  }
  const aliasMap = new Map();
  for (const model of models) {
    if (!model || typeof model !== 'object') continue;
    if (isActivelyTrackedRecord(model)) continue;
    const keeperSlug = resolveKeeperSlug(model, bySlug);
    if (!keeperSlug) continue;
    const alias = toAliasEntry(model);
    if (!alias.slug || alias.slug === keeperSlug) continue;
    const list = aliasMap.get(keeperSlug) ?? [];
    list.push(alias);
    aliasMap.set(keeperSlug, list);
  }
  for (const [keeperSlug, list] of aliasMap) {
    const seen = new Set();
    const deduped = [];
    for (const alias of list) {
      if (seen.has(alias.slug)) continue;
      seen.add(alias.slug);
      deduped.push(alias);
    }
    deduped.sort((a, b) => a.slug.localeCompare(b.slug) || String(a.name ?? '').localeCompare(String(b.name ?? '')));
    aliasMap.set(keeperSlug, deduped);
  }
  return aliasMap;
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

function toSlimEntry(model, aliasMap) {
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
    successorSlug: stringOrNull(model.successorSlug),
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
    // Canonical aliases resolved through successorSlug (keeper models only).
    aliases: aliasMap?.get(slug) ?? [],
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

  const aliasMap = buildAliasMap(models);

  const indexEntries = uniqueIncluded.map((model) => toSlimEntry(model, aliasMap));
  writeJsonMinified(INDEX_PATH, indexEntries);

  // Server-side catalog source: every source record, plus the computed
  // canonical `aliases` on keeper records, so the synchronous fs loader in
  // src/lib/catalog.ts preserves ALL_MODELS behavior (and can also recompute
  // aliases itself as a fallback for stale slices).
  const fullRecords = models.map((model) => {
    const slug = String(model?.slug ?? model?.id ?? '').trim();
    const aliases = slug ? aliasMap.get(slug) : undefined;
    return aliases ? { ...model, aliases } : model;
  });
  writeJsonMinified(FULL_PATH, fullRecords);

  if (fs.existsSync(FEATURED_PAIRS_SOURCE)) {
    writeJsonMinified(FEATURED_PAIRS_PATH, JSON.parse(fs.readFileSync(FEATURED_PAIRS_SOURCE, 'utf8')));
  }

  for (const model of uniqueIncluded) {
    const slug = String(model.slug ?? model.id).trim();
    const fileSlug = slug.replace(/[/\\]+/g, '-');
    const aliases = aliasMap.get(slug);
    writeJsonMinified(
      path.join(MODELS_DIR, `${fileSlug}.json`),
      aliases ? { ...model, aliases } : model,
    );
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
  const aliasCount = [...aliasMap.values()].reduce((sum, list) => sum + list.length, 0);
  console.log(`Attached ${aliasCount} canonical aliases across ${aliasMap.size} keeper models`);
}

main();

