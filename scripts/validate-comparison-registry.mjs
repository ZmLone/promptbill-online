#!/usr/bin/env node
/**
 * Build-time integrity validator for src/data/published-comparisons.json.
 * Fails non-zero if any published comparison pair is duplicated, reversed,
 * malformed, has an invalid date, or references a removed/renamed model slug.
 */
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const registryPath = path.join(rootDir, 'src', 'data', 'published-comparisons.json');
const modelsPath = path.join(rootDir, 'src', 'data', 'models.json');
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function canonicalPairId(a, b) {
  return [String(a || '').trim().toLowerCase(), String(b || '').trim().toLowerCase()].sort().join('::');
}

function main() {
  if (!fs.existsSync(registryPath)) {
    console.error(`ERROR: Missing registry file: ${registryPath}`);
    process.exit(1);
  }
  if (!fs.existsSync(modelsPath)) {
    console.error(`ERROR: Missing catalog file: ${modelsPath}`);
    process.exit(1);
  }

  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const rawModels = JSON.parse(fs.readFileSync(modelsPath, 'utf8'));
  const models = Array.isArray(rawModels) ? rawModels : rawModels?.models ?? rawModels?.data ?? [];
  const availableSlugs = new Set(
    models.map((m) => String(m?.slug || '').trim().toLowerCase()).filter(Boolean),
  );

  const errors = [];
  if (!registry || typeof registry !== 'object') {
    errors.push('Registry must be a JSON object');
  } else {
    if (registry.schemaVersion !== 1) {
      errors.push(`Unsupported schemaVersion: ${String(registry.schemaVersion)} (expected 1)`);
    }
    if (!Array.isArray(registry.pairs)) {
      errors.push('pairs must be an array');
    }
  }

  const seenPairIds = new Set();
  const seenSlugs = new Set();
  let publishedCount = 0;
  let retiredCount = 0;

  for (let i = 0; i < (Array.isArray(registry?.pairs) ? registry.pairs.length : 0); i += 1) {
    const entry = registry.pairs[i];
    const label = `pairs[${i}]`;
    if (!entry || typeof entry !== 'object') {
      errors.push(`${label}: entry must be an object`);
      continue;
    }

    const modelA = typeof entry.modelA === 'string' ? entry.modelA.trim().toLowerCase() : '';
    const modelB = typeof entry.modelB === 'string' ? entry.modelB.trim().toLowerCase() : '';
    const slug = typeof entry.slug === 'string' ? entry.slug.trim().toLowerCase() : '';
    const pairId = typeof entry.pairId === 'string' ? entry.pairId.trim().toLowerCase() : '';

    if (!modelA || !modelB) {
      errors.push(`${label}: modelA and modelB must be non-empty strings`);
      continue;
    }
    if (modelA === modelB) {
      errors.push(`${label}: self-comparison not allowed (${modelA})`);
    }

    const expectedPairId = canonicalPairId(modelA, modelB);
    if (pairId !== expectedPairId) {
      errors.push(`${label}: pairId "${pairId}" does not match canonical "${expectedPairId}"`);
    }

    const expectedSlug = `${modelA}-vs-${modelB}`;
    if (slug !== expectedSlug) {
      errors.push(`${label}: slug "${slug}" does not match "${expectedSlug}"`);
    }

    if (seenPairIds.has(expectedPairId)) {
      errors.push(`${label}: duplicate or reversed pairId "${expectedPairId}" (${slug})`);
    } else {
      seenPairIds.add(expectedPairId);
    }

    if (seenSlugs.has(slug)) {
      errors.push(`${label}: duplicate slug "${slug}"`);
    } else {
      seenSlugs.add(slug);
    }

    if (entry.status === 'published') {
      publishedCount += 1;
      if (!availableSlugs.has(modelA)) {
        errors.push(`${label}: published modelA "${modelA}" missing from src/data/models.json`);
      }
      if (!availableSlugs.has(modelB)) {
        errors.push(`${label}: published modelB "${modelB}" missing from src/data/models.json`);
      }
    } else if (entry.status === 'retired') {
      retiredCount += 1;
    } else {
      errors.push(`${label}: invalid status "${String(entry.status)}"`);
    }

    if (
      typeof entry.firstPublishedAt !== 'string' ||
      (entry.firstPublishedAt !== 'unknown' && !ISO_DATE_RE.test(entry.firstPublishedAt))
    ) {
      errors.push(`${label}: invalid firstPublishedAt "${String(entry.firstPublishedAt)}"`);
    }

    if (typeof entry.registeredAt !== 'string' || !ISO_DATE_RE.test(entry.registeredAt)) {
      errors.push(`${label}: invalid registeredAt "${String(entry.registeredAt)}"`);
    }
  }

  if (errors.length > 0) {
    console.error(`Comparison registry validation FAILED (${errors.length} error(s)):`);
    for (const err of errors.slice(0, 50)) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Comparison registry OK: ${publishedCount} published, ${retiredCount} retired (${publishedCount + retiredCount} total), ${availableSlugs.size} catalog models verified.`,
  );
}

main();
