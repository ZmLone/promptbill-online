#!/usr/bin/env node
/**
 * Read-only quality audit for pre-rendered /compare/[slug] pages in out/compare/.
 * Quantifies technical invariants, lifecycle pairing mix, provider diversity,
 * benchmark completeness, word-count distribution, pairwise content overlap,
 * quality tiers, and checks specific dropped comparison URLs.
 *
 * Exits non-zero ONLY on hard technical defects (missing out/compare,
 * reverse-order duplicates, broken/mismatched canonicals, or invalid HTML).
 *
 * Usage:
 *   node scripts/audit-compare-quality.mjs [--json] [outDir]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const jsonMode = args.includes('--json');
const dirArg = args.find((a) => !a.startsWith('-'));
const outDir = path.resolve(process.cwd(), dirArg || 'out');
const compareDir = path.join(outDir, 'compare');
const modelsPath = path.resolve(process.cwd(), 'src/data/models.json');

const DROPPED_SAMPLE_SLUGS = [
  'claude-haiku-5-5-vs-gemini-4-carbon',
  'gemini-4-hydrogen-vs-qwen-3-7-flash',
];

const NON_ACTIVE_STATUSES = new Set([
  'deprecated',
  'retired',
  'superseded',
  'legacy',
  'archived',
]);

function normalizeProviderSlug(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'alibaba-qwen' || s === 'qwen' || s === 'alibaba cloud' || s === 'alibaba-cloud') return 'alibaba';
  if (s === 'google deepmind' || s === 'google-deepmind' || s === 'deepmind' || s === 'gemini') return 'google';
  if (s === 'meta ai' || s === 'meta-ai' || s === 'meta llama') return 'meta';
  if (s === 'x-ai') return 'xai';
  return s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function isActiveModel(m) {
  const status = String(m.lifecycleStatus || m.status || 'active').trim().toLowerCase();
  if (m.archived === true) return false;
  return !NON_ACTIVE_STATUSES.has(status);
}

function statusLabel(m) {
  if (m.archived === true) return 'Archived';
  return String(m.lifecycleStatus || m.status || 'Active');
}

function hasScore(m) {
  return typeof m.score === 'number' && Number.isFinite(m.score);
}

function primaryModality(m) {
  const mods = Array.isArray(m.modalities)
    ? m.modalities.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)
    : typeof m.modality === 'string' && m.modality.trim()
      ? [m.modality.trim().toLowerCase()]
      : [];
  const slug = String(m.slug || '').toLowerCase();

  if (mods.includes('embedding') || slug.includes('embedding')) return 'embedding';
  if (mods.length === 1 && mods[0] === 'image') return 'image';
  if (mods.length === 1 && mods[0] === 'video') return 'video';
  if (mods.length === 1 && mods[0] === 'audio') {
    if (slug.includes('transcribe') || slug.includes('stt') || slug.includes('whisper')) return 'audio_stt';
    if (slug.includes('tts')) return 'audio_tts';
    return 'audio';
  }
  if (!mods.includes('text')) {
    if (/-image(?:-|$)/.test(slug)) return 'image';
    if (/-tts(?:-|$)/.test(slug)) return 'audio_tts';
    if (/-transcribe(?:-|$)/.test(slug)) return 'audio_stt';
    if (/-audio(?:-|$)/.test(slug)) return 'audio';
    if (/-video(?:-|$)/.test(slug)) return 'video';
  }
  return 'text';
}

function isInputOnlyModel(m) {
  const mod = primaryModality(m);
  if (mod === 'embedding') return true;
  if (m.isNonGenerative === true) return true;
  return false;
}

function hasPrice(m) {
  const inp = m.inputPer1M ?? m.inputPricePer1M;
  const out = m.outputPer1M ?? m.outputPricePer1M;
  if (typeof inp !== 'number' || !Number.isFinite(inp)) return false;
  if (isInputOnlyModel(m)) return true;
  return typeof out === 'number' && Number.isFinite(out);
}

function resolvePairFromSlug(slug, modelBySlug, allSlugsSorted) {
  for (const aSlug of allSlugsSorted) {
    const prefix = `${aSlug}-vs-`;
    if (slug.startsWith(prefix)) {
      const bSlug = slug.slice(prefix.length);
      if (modelBySlug.has(bSlug) && bSlug !== aSlug) {
        return { modelA: modelBySlug.get(aSlug), modelB: modelBySlug.get(bSlug) };
      }
    }
  }
  const parts = slug.split('-vs-');
  if (parts.length === 2 && modelBySlug.has(parts[0]) && modelBySlug.has(parts[1])) {
    return { modelA: modelBySlug.get(parts[0]), modelB: modelBySlug.get(parts[1]) };
  }
  return null;
}

function extractCanonical(html) {
  const m =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  return m ? m[1] : null;
}

function extractVisibleText(html) {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const region = mainMatch ? mainMatch[1] : html;
  return region
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
  return sorted[idx];
}

function shingleSet(text, size = 5) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i <= words.length - size; i += 1) {
    set.add(words.slice(i, i + size).join(' '));
  }
  return set;
}

function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 1;
  let intersect = 0;
  for (const item of a) {
    if (b.has(item)) intersect += 1;
  }
  const union = a.size + b.size - intersect;
  return union === 0 ? 0 : intersect / union;
}

function isSuccessorPair(a, b) {
  return (
    (a.successorSlug && a.successorSlug === b.slug) ||
    (b.successorSlug && b.successorSlug === a.slug)
  );
}

function main() {
  if (!fs.existsSync(compareDir)) {
    console.error(`ERROR: compare export directory not found: ${compareDir}`);
    process.exit(1);
  }
  if (!fs.existsSync(modelsPath)) {
    console.error(`ERROR: models catalog not found: ${modelsPath}`);
    process.exit(1);
  }

  const models = JSON.parse(fs.readFileSync(modelsPath, 'utf8'));
  const modelBySlug = new Map(models.map((m) => [m.slug, m]));
  const allSlugsSorted = [...modelBySlug.keys()].sort((a, b) => b.length - a.length);

  const htmlFiles = fs
    .readdirSync(compareDir)
    .filter((f) => f.endsWith('.html'))
    .sort();

  const seenUnordered = new Map();
  const reverseDuplicates = [];
  const canonicalMismatches = [];
  const invalidHtml = [];
  const unresolvedSlugs = [];

  const counts = {
    totalPages: htmlFiles.length,
    missingPriceAny: 0,
    crossModalityMismatches: 0,
    bothActive: 0,
    oneActiveOneNonActive: 0,
    oneActiveOneNonActiveSuccessor: 0,
    oneActiveOneNonActiveOther: 0,
    bothNonActive: 0,
    bothNonActiveSuccessor: 0,
    crossProvider: 0,
    sameProvider: 0,
    bothScored: 0,
    oneMissingScore: 0,
    bothMissingScore: 0,
    tierA: 0,
    tierB: 0,
    tierC: 0,
  };

  const tierCSubcategories = {
    crossModalityMismatch: 0,
    sameModalityNonTextUnscored: 0,
    bothActiveTextUnscored: 0,
    bothNonActiveBothScored: 0,
    bothNonActiveOneScored: 0,
    legacyOrMixedTextUnscored: 0,
  };

  const crossModalitySamples = [];
  const wordCounts = [];
  const sampleTexts = [];
  const tierSamples = { tierA: [], tierB: [], tierC: [] };
  const builtSlugSet = new Set();

  for (const file of htmlFiles) {
    const slug = file.slice(0, -'.html'.length);
    builtSlugSet.add(slug);
    const fullPath = path.join(compareDir, file);
    const html = fs.readFileSync(fullPath, 'utf8');

    if (!html.includes('</html>') || !html.includes('<title>')) {
      invalidHtml.push(slug);
    }

    const expectedCanonical = `https://promptbill.online/compare/${slug}`;
    const canonical = extractCanonical(html);
    if (canonical !== expectedCanonical) {
      canonicalMismatches.push({ slug, expected: expectedCanonical, actual: canonical });
    }

    const pair = resolvePairFromSlug(slug, modelBySlug, allSlugsSorted);
    if (!pair) {
      unresolvedSlugs.push(slug);
      continue;
    }

    const { modelA, modelB } = pair;
    const key = [modelA.slug, modelB.slug].sort().join('::');
    if (seenUnordered.has(key)) {
      reverseDuplicates.push({ slug, existing: seenUnordered.get(key) });
    } else {
      seenUnordered.set(key, slug);
    }

    const modA = primaryModality(modelA);
    const modB = primaryModality(modelB);
    const isCrossModality = modA !== modB;
    if (isCrossModality) {
      counts.crossModalityMismatches += 1;
      crossModalitySamples.push(`${slug} [${modA} vs ${modB}]`);
    }

    const aActive = isActiveModel(modelA);
    const bActive = isActiveModel(modelB);
    const successor = isSuccessorPair(modelA, modelB);

    if (aActive && bActive) {
      counts.bothActive += 1;
    } else if (aActive || bActive) {
      counts.oneActiveOneNonActive += 1;
      if (successor) counts.oneActiveOneNonActiveSuccessor += 1;
      else counts.oneActiveOneNonActiveOther += 1;
    } else {
      counts.bothNonActive += 1;
      if (successor) counts.bothNonActiveSuccessor += 1;
    }

    const provA = normalizeProviderSlug(modelA.providerSlug || modelA.provider);
    const provB = normalizeProviderSlug(modelB.providerSlug || modelB.provider);
    if (provA && provB && provA !== provB) counts.crossProvider += 1;
    else counts.sameProvider += 1;

    const aScored = hasScore(modelA);
    const bScored = hasScore(modelB);
    if (aScored && bScored) counts.bothScored += 1;
    else if (!aScored && !bScored) counts.bothMissingScore += 1;
    else counts.oneMissingScore += 1;

    if (!hasPrice(modelA) || !hasPrice(modelB)) {
      counts.missingPriceAny += 1;
    }

    const visibleText = extractVisibleText(html);
    const words = visibleText ? visibleText.split(/\s+/).length : 0;
    wordCounts.push(words);

    // Quality tier classification (diagnostic only — no automatic pruning):
    // Tier A: both Active AND both scored (or explicit Active/Legacy successor pair with prices)
    // Tier B: remaining one-Active pairs with at least one score, OR both-Active with one missing score
    // Tier C: both non-Active non-successor pairs OR both missing benchmark scores
    // Tier C is further broken down into evidence-based subcategories so
    // retired-model or non-text pairs are not assumed low quality.
    let tier = 'tierB';
    if ((aActive && bActive && aScored && bScored) || (aActive !== bActive && successor && hasPrice(modelA) && hasPrice(modelB))) {
      tier = 'tierA';
    } else if ((!aActive && !bActive && !successor) || (!aScored && !bScored)) {
      tier = 'tierC';
      if (isCrossModality) {
        tierCSubcategories.crossModalityMismatch += 1;
      } else if (!aScored && !bScored && modA !== 'text') {
        tierCSubcategories.sameModalityNonTextUnscored += 1;
      } else if (!aScored && !bScored && aActive && bActive) {
        tierCSubcategories.bothActiveTextUnscored += 1;
      } else if (!aActive && !bActive && aScored && bScored) {
        tierCSubcategories.bothNonActiveBothScored += 1;
      } else if (!aActive && !bActive && (aScored || bScored)) {
        tierCSubcategories.bothNonActiveOneScored += 1;
      } else {
        tierCSubcategories.legacyOrMixedTextUnscored += 1;
      }
    }
    counts[tier] += 1;
    if (tierSamples[tier].length < 5) {
      tierSamples[tier].push({
        slug,
        statuses: `${statusLabel(modelA)} vs ${statusLabel(modelB)}`,
        providers: `${provA} vs ${provB}`,
        scores: `${aScored ? modelA.score : 'null'} vs ${bScored ? modelB.score : 'null'}`,
        words,
      });
    }

    // Evenly sample 24 pages for pairwise 5-gram Jaccard template-overlap estimate
    if (sampleTexts.length < 24 && htmlFiles.indexOf(file) % Math.max(1, Math.floor(htmlFiles.length / 24)) === 0) {
      sampleTexts.push({ slug, shingles: shingleSet(visibleText, 5) });
    }
  }

  wordCounts.sort((a, b) => a - b);

  // Pairwise 5-gram overlap across the deterministic sample
  const overlaps = [];
  for (let i = 0; i < sampleTexts.length; i += 1) {
    for (let j = i + 1; j < sampleTexts.length; j += 1) {
      overlaps.push(jaccard(sampleTexts[i].shingles, sampleTexts[j].shingles));
    }
  }
  overlaps.sort((a, b) => a - b);

  const droppedSamples = DROPPED_SAMPLE_SLUGS.map((slug) => {
    const pair = resolvePairFromSlug(slug, modelBySlug, allSlugsSorted);
    const reverseSlug = pair ? `${pair.modelB.slug}-vs-${pair.modelA.slug}` : null;
    const inExport = builtSlugSet.has(slug) || (reverseSlug ? builtSlugSet.has(reverseSlug) : false);
    if (!pair) {
      return { slug, inExport, resolved: false };
    }
    const { modelA, modelB } = pair;
    return {
      slug,
      inExport,
      resolved: true,
      modelA: {
        slug: modelA.slug,
        provider: normalizeProviderSlug(modelA.providerSlug || modelA.provider),
        status: statusLabel(modelA),
        score: modelA.score ?? null,
        inputPer1M: modelA.inputPer1M ?? modelA.inputPricePer1M ?? null,
        outputPer1M: modelA.outputPer1M ?? modelA.outputPricePer1M ?? null,
      },
      modelB: {
        slug: modelB.slug,
        provider: normalizeProviderSlug(modelB.providerSlug || modelB.provider),
        status: statusLabel(modelB),
        score: modelB.score ?? null,
        inputPer1M: modelB.inputPer1M ?? modelB.inputPricePer1M ?? null,
        outputPer1M: modelB.outputPer1M ?? modelB.outputPricePer1M ?? null,
      },
    };
  });

  const hardErrors = [
    ...reverseDuplicates.map((d) => `REVERSE_DUPLICATE: ${d.slug} duplicates ${d.existing}`),
    ...canonicalMismatches.map((c) => `CANONICAL_MISMATCH: ${c.slug} -> ${c.actual} (expected ${c.expected})`),
    ...invalidHtml.map((s) => `INVALID_HTML: ${s}`),
  ];

  const report = {
    outDir: path.relative(process.cwd(), outDir) || '.',
    totalPages: counts.totalPages,
    technicalDefects: {
      reverseDuplicates: reverseDuplicates.length,
      canonicalMismatches: canonicalMismatches.length,
      invalidHtml: invalidHtml.length,
      unresolvedSlugs: unresolvedSlugs.length,
      missingPriceAny: counts.missingPriceAny,
      crossModalityMismatches: counts.crossModalityMismatches,
    },
    crossModalitySamples,
    lifecycleMix: {
      bothActive: counts.bothActive,
      oneActiveOneNonActive: counts.oneActiveOneNonActive,
      oneActiveOneNonActiveSuccessor: counts.oneActiveOneNonActiveSuccessor,
      oneActiveOneNonActiveOther: counts.oneActiveOneNonActiveOther,
      bothNonActive: counts.bothNonActive,
      bothNonActiveSuccessor: counts.bothNonActiveSuccessor,
      anyNonActive: counts.oneActiveOneNonActive + counts.bothNonActive,
    },
    providerDiversity: {
      crossProvider: counts.crossProvider,
      sameProvider: counts.sameProvider,
    },
    benchmarkCompleteness: {
      bothScored: counts.bothScored,
      oneMissingScore: counts.oneMissingScore,
      bothMissingScore: counts.bothMissingScore,
    },
    wordCount: {
      min: wordCounts[0] ?? 0,
      p25: percentile(wordCounts, 25),
      median: percentile(wordCounts, 50),
      p75: percentile(wordCounts, 75),
      max: wordCounts[wordCounts.length - 1] ?? 0,
    },
    templateOverlapSample: {
      sampleSize: sampleTexts.length,
      pairsCompared: overlaps.length,
      shingleWords: 5,
      medianJaccard: Number((percentile(overlaps, 50)).toFixed(3)),
      p75Jaccard: Number((percentile(overlaps, 75)).toFixed(3)),
      maxJaccard: Number((overlaps[overlaps.length - 1] ?? 0).toFixed(3)),
    },
    qualityTiers: {
      tierA: counts.tierA,
      tierB: counts.tierB,
      tierC: counts.tierC,
      tierCSubcategories,
      samples: tierSamples,
    },
    droppedSampleChecks: droppedSamples,
  };

  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const pct = (n) => (counts.totalPages ? `${((n / counts.totalPages) * 100).toFixed(1)}%` : '0.0%');
    console.log(`=== Compare Page Quality Audit (${report.outDir}/compare) ===`);
    console.log(`Total static pages: ${counts.totalPages}`);
    console.log(
      `Technical defects: reverseDuplicates=${reverseDuplicates.length}, canonicalMismatches=${canonicalMismatches.length}, invalidHtml=${invalidHtml.length}, unresolvedSlugs=${unresolvedSlugs.length}, missingPriceAny=${counts.missingPriceAny}, crossModalityMismatches=${counts.crossModalityMismatches}`,
    );
    if (crossModalitySamples.length > 0) {
      console.log('Cross-modality mismatch samples:');
      for (const s of crossModalitySamples) console.log(`  - ${s}`);
    }
    console.log('\nLifecycle mix:');
    console.log(`  Both Active:                       ${counts.bothActive} (${pct(counts.bothActive)})`);
    console.log(
      `  One Active + one non-Active:       ${counts.oneActiveOneNonActive} (${pct(counts.oneActiveOneNonActive)}) [successor=${counts.oneActiveOneNonActiveSuccessor}, other=${counts.oneActiveOneNonActiveOther}]`,
    );
    console.log(
      `  Both non-Active:                   ${counts.bothNonActive} (${pct(counts.bothNonActive)}) [successor=${counts.bothNonActiveSuccessor}]`,
    );
    console.log(
      `  Any non-Active model included:     ${report.lifecycleMix.anyNonActive} (${pct(report.lifecycleMix.anyNonActive)})`,
    );
    console.log('\nProvider diversity:');
    console.log(`  Cross-provider:                    ${counts.crossProvider} (${pct(counts.crossProvider)})`);
    console.log(`  Same-provider:                     ${counts.sameProvider} (${pct(counts.sameProvider)})`);
    console.log('\nBenchmark completeness:');
    console.log(`  Both scored:                       ${counts.bothScored} (${pct(counts.bothScored)})`);
    console.log(`  One missing score:                 ${counts.oneMissingScore} (${pct(counts.oneMissingScore)})`);
    console.log(`  Both missing score:                ${counts.bothMissingScore} (${pct(counts.bothMissingScore)})`);
    console.log(
      `\nWord count (<main> visible): min=${report.wordCount.min}, p25=${report.wordCount.p25}, median=${report.wordCount.median}, p75=${report.wordCount.p75}, max=${report.wordCount.max}`,
    );
    console.log(
      `5-gram Jaccard overlap (${report.templateOverlapSample.sampleSize} pages, ${report.templateOverlapSample.pairsCompared} pairs): median=${report.templateOverlapSample.medianJaccard}, p75=${report.templateOverlapSample.p75Jaccard}, max=${report.templateOverlapSample.maxJaccard}`,
    );
    console.log('\nDiagnostic quality tiers (no pruning performed):');
    console.log(`  Tier A (both Active & scored, or Active/non-Active successor): ${counts.tierA} (${pct(counts.tierA)})`);
    console.log(`  Tier B (partial active/scored pairs):                          ${counts.tierB} (${pct(counts.tierB)})`);
    console.log(`  Tier C (both non-Active non-successor, or both unscored):      ${counts.tierC} (${pct(counts.tierC)})`);
    console.log('  Tier C evidence-based subcategories:');
    for (const [sub, val] of Object.entries(tierCSubcategories)) {
      console.log(`    - ${sub}: ${val}`);
    }
    for (const [tier, items] of Object.entries(tierSamples)) {
      console.log(`  Samples (${tier}):`);
      for (const it of items) {
        console.log(`    - ${it.slug} [${it.statuses} | ${it.providers} | scores ${it.scores} | ${it.words}w]`);
      }
    }
    console.log('\nDropped 404 sample comparison checks:');
    for (const d of droppedSamples) {
      if (!d.resolved) {
        console.log(`  - ${d.slug}: unresolved (inExport=${d.inExport})`);
      } else {
        console.log(
          `  - ${d.slug}: inExport=${d.inExport} | A=${d.modelA.provider}:${d.modelA.status}(score=${d.modelA.score}, $${d.modelA.inputPer1M}/$${d.modelA.outputPer1M}) vs B=${d.modelB.provider}:${d.modelB.status}(score=${d.modelB.score}, $${d.modelB.inputPer1M}/$${d.modelB.outputPer1M})`,
        );
      }
    }
  }

  if (hardErrors.length > 0) {
    console.error(`\nFAILED with ${hardErrors.length} technical defect(s):`);
    for (const err of hardErrors.slice(0, 20)) console.error(`  - ${err}`);
    process.exit(1);
  }
}

main();
