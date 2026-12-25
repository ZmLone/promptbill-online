#!/usr/bin/env node
/**
 * Repository-wide Schema.org & JSON-LD static export validator.
 *
 * Scans every .html file in out/ (not just sitemap URLs) and checks:
 *   - JSON-LD syntax and @context
 *   - Valid Schema.org @type values (explicitly rejecting UpvoteAction / unknown types)
 *   - Property domain compatibility (strict Schema.org rules)
 *   - Disallowing SoftwareApplication for LLM model entities
 *   - Duplicate/conflicting @id definitions within the same page
 *   - Canonical URL consistency with WebPage.url, TechArticle.mainEntityOfPage,
 *     and final BreadcrumbList item
 *   - Null, undefined, "NaN", or empty-string values in JSON-LD properties
 *   - Google Rich Results eligibility notes (reported separately from Schema.org errors)
 *   - Structured data payload size statistics
 *
 * Zero external dependencies. Safe for CI and local audits.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const OUT_DIR = process.argv.slice(2).find((arg) => !arg.startsWith('-')) || 'out';
const JSON_OUTPUT = process.argv.includes('--json');
const SHOW_DETAILS = process.argv.includes('--verbose');

const ALLOWED_TYPES = new Set([
  'Organization',
  'ImageObject',
  'WebSite',
  'SearchAction',
  'EntryPoint',
  'WebPage',
  'CollectionPage',
  'AboutPage',
  'ContactPage',
  'ItemPage',
  'FAQPage',
  'Question',
  'Answer',
  'BreadcrumbList',
  'ItemList',
  'ListItem',
  'Dataset',
  'DataDownload',
  'PropertyValue',
  'TechArticle',
  'Article',
  'BlogPosting',
  'SpeakableSpecification',
  'WebApplication',
  'SoftwareApplication',
  'WebAPI',
  'Service',
  'Offer',
  'AggregateOffer',
  'UnitPriceSpecification',
  'Thing',
  'InteractionCounter',
  'LikeAction',
  'ReadAction',
  'ViewAction',
  'ShareAction',
  'FollowAction',
  'QuantitativeValue',
  'Place',
  'DefinedTerm',
  'DefinedTermSet',
  'HowTo',
  'HowToStep',
  'CreativeWork',
]);

// Forbidden action/type names known to fail validators
const REJECTED_TYPES = new Map([
  ['UpvoteAction', 'UpvoteAction is not a valid Schema.org type (not in official vocabulary)'],
]);

// Property domain restrictions: key = property name, value = { allowedTypes, reason }
const PROPERTY_DOMAIN_RULES = [
  {
    prop: 'additionalProperty',
    disallowedOn: new Set(['SoftwareApplication', 'WebApplication', 'WebAPI']),
    reason: 'additionalProperty is defined on Product/Place/Offer/QualitativeValue, not SoftwareApplication/WebApplication/WebAPI',
  },
  {
    prop: 'speakable',
    allowedOn: new Set(['WebPage', 'CollectionPage', 'AboutPage', 'ContactPage', 'ItemPage', 'FAQPage', 'Article', 'TechArticle', 'BlogPosting']),
    reason: 'speakable is only valid on WebPage or Article (and their subtypes)',
  },
  {
    prop: 'provider',
    disallowedOn: new Set(['SoftwareApplication', 'WebApplication']),
    reason: 'provider is a Service/CreativeWork property, not valid on SoftwareApplication/WebApplication (use publisher or author)',
  },
  {
    prop: 'interactionStatistic',
    disallowedOn: new Set(['WebAPI']),
    reason: 'interactionStatistic is not valid on WebAPI (defined on CreativeWork/Organization/Person/Event/MediaObject)',
  },
  {
    prop: 'applicationCategory',
    disallowedOn: new Set(['WebAPI']),
    reason: 'applicationCategory is a SoftwareApplication property, not valid on WebAPI',
  },
  {
    prop: 'applicationSubCategory',
    disallowedOn: new Set(['WebAPI']),
    reason: 'applicationSubCategory is a SoftwareApplication property, not valid on WebAPI',
  },
  {
    prop: 'operatingSystem',
    disallowedOn: new Set(['WebAPI']),
    reason: 'operatingSystem is a SoftwareApplication property, not valid on WebAPI',
  },
  {
    prop: 'author',
    disallowedOn: new Set(['WebAPI']),
    reason: 'author is not a valid property on WebAPI (use provider)',
  },
  {
    prop: 'dateModified',
    disallowedOn: new Set(['WebAPI']),
    reason: 'dateModified is a CreativeWork property, not valid on WebAPI (place it on WebPage, TechArticle, or Dataset)',
  },
];

const MODEL_ROUTE_PREFIXES = ['/models/', '/leaderboard', '/providers/', '/compare/'];

const VALID_CONTEXTS = new Set([
  'https://schema.org',
  'https://schema.org/',
  'http://schema.org',
  'http://schema.org/',
]);

function walkHtmlFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walkHtmlFiles(full));
    } else if (entry.endsWith('.html')) {
      results.push(full);
    }
  }
  return results.sort();
}

function fileToRoute(filePath, baseDir) {
  const rel = relative(baseDir, filePath).split(sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'/index.html'.length);
  if (rel.endsWith('.html')) return '/' + rel.slice(0, -'.html'.length);
  return '/' + rel;
}

function normUrl(url) {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.origin + parsed.pathname.replace(/\/+$/, '') + parsed.search;
  } catch {
    return url.replace(/\/+$/, '');
  }
}

function isModelEntityContext(route, node) {
  const id = typeof node['@id'] === 'string' ? node['@id'] : '';
  if (id.includes('#model')) return true;
  if (id.includes('/models/') && node['@type'] === 'SoftwareApplication') return true;
  if (route === '/leaderboard' && node['@type'] === 'SoftwareApplication') return true;
  if (route.startsWith('/providers/') && node['@type'] === 'SoftwareApplication') return true;
  if (route.startsWith('/compare/') && node['@type'] === 'SoftwareApplication') return true;
  return false;
}

function getTypes(node) {
  const t = node['@type'];
  if (typeof t === 'string') return [t];
  if (Array.isArray(t)) return t.filter((x) => typeof x === 'string');
  return [];
}

function isSubstantiveDefinition(node) {
  const keys = Object.keys(node).filter((k) => k !== '@id' && k !== '@context');
  return keys.length > 0;
}

function walkNode(node, path, ctx) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => walkNode(item, `${path}[${i}]`, ctx));
    return;
  }
  if (!node || typeof node !== 'object') return;

  // Check for invalid property values
  for (const [key, val] of Object.entries(node)) {
    const propPath = `${path}.${key}`;
    if (val === null) {
      ctx.addError('NULL_VALUE', `${propPath} is null`);
      continue;
    }
    if (val === undefined) {
      ctx.addError('UNDEFINED_VALUE', `${propPath} is undefined`);
      continue;
    }
    if (typeof val === 'number' && !Number.isFinite(val)) {
      ctx.addError('INVALID_NUMBER', `${propPath} is non-finite (${val})`);
      continue;
    }
    if (typeof val === 'string') {
      if (val === 'NaN' || val === 'undefined' || val === 'null') {
        ctx.addError('INVALID_STRING_VALUE', `${propPath} has invalid sentinel string "${val}"`);
      } else if (val.trim() === '' && key !== 'alternateName') {
        ctx.addError('EMPTY_STRING', `${propPath} is an empty string`);
      }
    }
    if (Array.isArray(val) && val.some((v) => v === null || v === undefined)) {
      ctx.addError('NULL_IN_ARRAY', `${propPath} contains null or undefined element`);
    }
  }

  // Track @id uniqueness (only for substantive entity definitions, not mere @id references)
  if (typeof node['@id'] === 'string' && isSubstantiveDefinition(node)) {
    const id = node['@id'];
    if (ctx.seenIds.has(id)) {
      ctx.addError('DUPLICATE_ID', `${path}: duplicate @id "${id}" (previously defined at ${ctx.seenIds.get(id)})`);
    } else {
      ctx.seenIds.set(id, path);
    }
  }

  // Validate @type
  const types = getTypes(node);
  for (const t of types) {
    if (REJECTED_TYPES.has(t)) {
      ctx.addError('INVALID_TYPE', `${path}: ${REJECTED_TYPES.get(t)}`);
    } else if (!ALLOWED_TYPES.has(t)) {
      ctx.addError('UNKNOWN_TYPE', `${path}: unallowlisted @type "${t}"`);
    }
  }

  // Check SoftwareApplication used for LLM models
  if (types.includes('SoftwareApplication') && MODEL_ROUTE_PREFIXES.some((p) => ctx.route === p || ctx.route.startsWith(p))) {
    if (isModelEntityContext(ctx.route, node)) {
      ctx.addError(
        'SOFTWARE_APP_FOR_MODEL',
        `${path}: SoftwareApplication used for LLM model entity "${node.name || node['@id'] || 'unnamed'}" — use WebAPI`,
      );
    }
  }

  // Check property-domain rules
  if (types.length > 0) {
    for (const rule of PROPERTY_DOMAIN_RULES) {
      if (!(rule.prop in node)) continue;
      if (rule.disallowedOn && types.some((t) => rule.disallowedOn.has(t))) {
        ctx.addError(
          'INVALID_PROPERTY_DOMAIN',
          `${path} (@type: ${types.join(',')}): property "${rule.prop}" — ${rule.reason}`,
        );
      }
      if (rule.allowedOn && !types.some((t) => rule.allowedOn.has(t))) {
        ctx.addError(
          'INVALID_PROPERTY_DOMAIN',
          `${path} (@type: ${types.join(',')}): property "${rule.prop}" — ${rule.reason}`,
        );
      }
    }
  }

  // Google Rich Results eligibility notes (informational, NOT Schema.org errors)
  if (types.includes('SoftwareApplication') || types.includes('WebApplication')) {
    const hasRating = 'aggregateRating' in node || 'review' in node;
    const hasOffers = 'offers' in node;
    if (!hasRating || !hasOffers) {
      const missing = [];
      if (!hasOffers) missing.push('offers');
      if (!hasRating) missing.push('aggregateRating/review');
      ctx.addEligibilityNote(
        `${types.join('/')} "${node.name || node['@id'] || path}" lacks ${missing.join(' and ')} (not eligible for Google Software App rich result)`,
      );
    }
  }

  // Offer price sanity check
  if (types.includes('Offer') && 'price' in node) {
    const p = typeof node.price === 'string' ? Number(node.price) : node.price;
    if (typeof p !== 'number' || !Number.isFinite(p) || p < 0) {
      ctx.addError('INVALID_PRICE', `${path}: Offer.price "${node.price}" is not a non-negative finite number`);
    }
    if (!('priceCurrency' in node)) {
      ctx.addError('MISSING_CURRENCY', `${path}: Offer with price is missing priceCurrency`);
    }
  }

  // Check ListItem position
  if (types.includes('ListItem') && 'position' in node) {
    if (typeof node.position !== 'number' || !Number.isInteger(node.position) || node.position < 1) {
      ctx.addError('INVALID_POSITION', `${path}: ListItem.position "${node.position}" must be a positive integer`);
    }
  }

  // Recurse into child objects/arrays
  for (const [key, val] of Object.entries(node)) {
    if (val && typeof val === 'object') {
      walkNode(val, `${path}.${key}`, ctx);
    }
  }
}

function checkCanonicalConsistency(topNodes, canonical, ctx) {
  const normCanonical = normUrl(canonical);
  if (!normCanonical) return;

  for (const node of topNodes) {
    if (!node || typeof node !== 'object') continue;
    const types = getTypes(node);

    // WebPage subtypes url check
    if (types.some((t) => ['WebPage', 'CollectionPage', 'AboutPage', 'ContactPage', 'ItemPage'].includes(t))) {
      if (typeof node.url === 'string' && normUrl(node.url) !== normCanonical) {
        ctx.addError(
          'CANONICAL_MISMATCH',
          `${types.join('/')}.url (${node.url}) !== canonical (${canonical})`,
        );
      }
      if (node.breadcrumb && typeof node.breadcrumb === 'object') {
        checkBreadcrumbLastItem(node.breadcrumb, normCanonical, ctx);
      }
    }

    // TechArticle / BlogPosting mainEntityOfPage check
    if (types.some((t) => ['TechArticle', 'BlogPosting', 'Article'].includes(t))) {
      const meop = node.mainEntityOfPage;
      const meopUrl = typeof meop === 'string' ? meop : meop && typeof meop === 'object' ? meop['@id'] || meop.url : null;
      if (typeof meopUrl === 'string' && normUrl(meopUrl) !== normCanonical) {
        ctx.addError(
          'CANONICAL_MISMATCH',
          `${types.join('/')}.mainEntityOfPage (${meopUrl}) !== canonical (${canonical})`,
        );
      }
    }

    // Top-level BreadcrumbList check
    if (types.includes('BreadcrumbList')) {
      checkBreadcrumbLastItem(node, normCanonical, ctx);
    }
  }
}

function checkBreadcrumbLastItem(bc, normCanonical, ctx) {
  const items = bc.itemListElement;
  if (!Array.isArray(items) || items.length === 0) return;
  const last = items[items.length - 1];
  const lastItemUrl =
    last && typeof last === 'object'
      ? typeof last.item === 'string'
        ? last.item
        : last.item && typeof last.item === 'object'
          ? last.item['@id'] || last.item.url
          : null
      : null;
  if (typeof lastItemUrl === 'string' && normUrl(lastItemUrl) !== normCanonical) {
    ctx.addError(
      'CANONICAL_MISMATCH',
      `BreadcrumbList final item (${lastItemUrl}) !== canonical (${normCanonical})`,
    );
  }
}

function runAudit(outDir) {
  const files = walkHtmlFiles(outDir);
  const errors = [];
  const eligibilityNotes = [];
  const errorsByCode = new Map();
  const typeCounts = new Map();
  let totalBlocks = 0;
  let totalBytes = 0;
  let maxPageBytes = 0;
  let maxPageRoute = '';
  let pagesWithJsonLd = 0;
  const pagesWithErrors = new Set();
  const pagesWithEligibilityNotes = new Set();
  const samplePages = new Map();
  const interestingRoutes = new Set([
    '/',
    '/leaderboard',
    '/models/gpt-oss-safeguard-20b',
    '/models/gpt-6-2-astra-pro',
    '/playground',
  ]);

  for (const file of files) {
    const route = fileToRoute(file, outDir);
    const html = readFileSync(file, 'utf8');
    const canonical = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1] || null;
    const isNoindex = /<meta[^>]*name="robots"[^>]*content="[^"]*noindex/i.test(html);
    const blocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];

    if (blocks.length === 0) continue;
    pagesWithJsonLd++;

    let pageBytes = 0;
    const seenIds = new Map();
    const pageErrors = [];
    const pageNotes = [];
    const topNodes = [];

    const ctx = {
      route,
      seenIds,
      addError(code, msg) {
        const entry = { route, code, msg };
        errors.push(entry);
        pageErrors.push(entry);
        pagesWithErrors.add(route);
        errorsByCode.set(code, (errorsByCode.get(code) || 0) + 1);
      },
      addEligibilityNote(msg) {
        eligibilityNotes.push({ route, msg });
        pageNotes.push(msg);
        pagesWithEligibilityNotes.add(route);
      },
    };

    for (let bi = 0; bi < blocks.length; bi++) {
      totalBlocks++;
      const raw = blocks[bi][1];
      pageBytes += Buffer.byteLength(raw, 'utf8');

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        ctx.addError('JSON_PARSE_ERROR', `block[${bi}]: ${e.message}`);
        continue;
      }

      if (!parsed || typeof parsed !== 'object') {
        ctx.addError('INVALID_ROOT', `block[${bi}]: root must be JSON object`);
        continue;
      }

      if (!('@context' in parsed) || !VALID_CONTEXTS.has(parsed['@context'])) {
        ctx.addError('INVALID_CONTEXT', `block[${bi}]: invalid or missing @context "${parsed['@context']}"`);
      }

      const nodes = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
      topNodes.push(...nodes);

      for (let ni = 0; ni < nodes.length; ni++) {
        walkNode(nodes[ni], `block[${bi}].graph[${ni}]`, ctx);
      }

      // Count top-level + nested @types for summary
      const countTypes = (obj) => {
        if (Array.isArray(obj)) {
          obj.forEach(countTypes);
        } else if (obj && typeof obj === 'object') {
          for (const t of getTypes(obj)) {
            typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
          }
          for (const v of Object.values(obj)) {
            if (v && typeof v === 'object') countTypes(v);
          }
        }
      };
      countTypes(nodes);
    }

    if (canonical && !isNoindex) {
      checkCanonicalConsistency(topNodes, canonical, ctx);
    }

    totalBytes += pageBytes;
    if (pageBytes > maxPageBytes) {
      maxPageBytes = pageBytes;
      maxPageRoute = route;
    }

    if (interestingRoutes.has(route)) {
      samplePages.set(route, {
        canonical,
        bytes: pageBytes,
        blocks: blocks.length,
        errors: pageErrors,
        eligibilityNotes: pageNotes,
      });
    }
  }

  const summary = {
    outDir,
    totalHtmlFiles: files.length,
    pagesWithJsonLd,
    totalBlocks,
    totalJsonLdBytes: totalBytes,
    avgJsonLdBytes: pagesWithJsonLd ? Math.round(totalBytes / pagesWithJsonLd) : 0,
    maxJsonLdBytes: maxPageBytes,
    maxJsonLdRoute: maxPageRoute,
    pagesWithErrors: pagesWithErrors.size,
    totalErrors: errors.length,
    errorsByCode: Object.fromEntries([...errorsByCode.entries()].sort((a, b) => b[1] - a[1])),
    pagesWithEligibilityNotes: pagesWithEligibilityNotes.size,
    totalEligibilityNotes: eligibilityNotes.length,
    typeCounts: Object.fromEntries([...typeCounts.entries()].sort((a, b) => b[1] - a[1])),
    samplePages: Object.fromEntries(samplePages.entries()),
  };

  if (JSON_OUTPUT) {
    console.log(JSON.stringify({ ...summary, errors: SHOW_DETAILS ? errors : errors.slice(0, 50) }, null, 2));
  } else {
    console.log(`=== Structured Data Audit (${outDir}) ===`);
    console.log(`HTML files scanned:         ${summary.totalHtmlFiles}`);
    console.log(`Pages with JSON-LD:         ${summary.pagesWithJsonLd}`);
    console.log(`Total JSON-LD blocks:       ${summary.totalBlocks}`);
    console.log(`Total JSON-LD payload:      ${(summary.totalJsonLdBytes / 1024 / 1024).toFixed(2)} MiB`);
    console.log(`Avg payload / page:         ${(summary.avgJsonLdBytes / 1024).toFixed(2)} KiB`);
    console.log(`Max payload / page:         ${(summary.maxJsonLdBytes / 1024).toFixed(2)} KiB (${summary.maxJsonLdRoute})`);
    console.log(`Pages with Schema errors:   ${summary.pagesWithErrors}`);
    console.log(`Total Schema errors:        ${summary.totalErrors}`);
    console.log(`Pages w/ Rich Result notes: ${summary.pagesWithEligibilityNotes} (${summary.totalEligibilityNotes} notes — informational, not errors)`);
    console.log('');
    if (errorsByCode.size > 0) {
      console.log('Errors by code:');
      for (const [code, count] of [...errorsByCode.entries()].sort((a, b) => b[1] - a[1])) {
        console.log(`  ${code.padEnd(26)} ${count}`);
      }
      console.log('');
    }
    console.log('Representative pages:');
    for (const [route, info] of samplePages.entries()) {
      console.log(`  ${route} (${(info.bytes / 1024).toFixed(2)} KiB, ${info.errors.length} errors, ${info.eligibilityNotes.length} eligibility notes)`);
      for (const e of info.errors.slice(0, 5)) {
        console.log(`    [ERROR] ${e.code}: ${e.msg}`);
      }
      if (info.errors.length > 5) {
        console.log(`    ... +${info.errors.length - 5} more errors`);
      }
    }
    if (SHOW_DETAILS && errors.length > 0) {
      console.log('\nSample errors (first 40):');
      for (const e of errors.slice(0, 40)) {
        console.log(`  ${e.route} [${e.code}] ${e.msg}`);
      }
    }
    console.log('\nTop @types emitted:');
    for (const [t, count] of [...typeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18)) {
      console.log(`  ${t.padEnd(26)} ${count}`);
    }
  }

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

runAudit(OUT_DIR);
