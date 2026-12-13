#!/usr/bin/env node
/**
 * IndexNow URL collector + submitter for https://promptbill.online
 *
 * Why this exists: the previous workflow POSTed {"fromSitemap":true} to
 * /api/indexnow, which re-submitted the entire sitemap (~989 URLs) to Bing
 * on every run, including stale/dead URLs. This collector instead derives
 * the exact set of URLs affected by a git diff and submits only those.
 *
 * Modes:
 *   diff              (default) URLs for files changed between --before
 *                     and --after (fallback: HEAD~1..HEAD). models.json
 *                     is diffed record-by-record by slug because the file
 *                     is minified to one line (a text diff would flag all
 *                     309 models on any touch).
 *   core              Only the 5 core entry pages.
 *   sitemap           Full live sitemap. MANUAL RECOVERY ONLY.
 *   cleanup-dead-news One-time batch of every /news/** URL that ever
 *                     existed (recovered from git history) so Bing drops
 *                     the dead links. ONLY mode that may emit /news/.
 *
 * Flags:
 *   --submit          POST to https://api.indexnow.org/indexnow
 *                     (default is a dry run that only prints the URLs)
 *   --allow-large     Permit >500 URLs in a normal mode (guardrail off)
 *   --self-test       Run URL-normalization checks and exit
 *
 * Every emitted URL is normalized to https://promptbill.online/...
 * (www. is rewritten to the apex) and /admin, /api and (outside cleanup
 * mode) /news paths are dropped.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'promptbill.online';
const SITE_URL = 'https://' + HOST;
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const MODELS_PATH = 'src/data/models.json';
const SITE_UPDATES_PATH = 'src/data/site-updates.json';
const CORE_URLS = [
  SITE_URL + '/',
  SITE_URL + '/models',
  SITE_URL + '/leaderboard',
  SITE_URL + '/compare',
  SITE_URL + '/pricing',
];
const BLOCKED_PREFIXES = ['/admin', '/api', '/news'];
const PAGE_FILES = new Set(['page.tsx', 'page.ts', 'page.jsx', 'page.js', 'route.ts', 'route.js']);
const SKIP_BASENAMES = new Set([
  'layout.tsx', 'layout.ts', 'loading.tsx', 'loading.ts', 'error.tsx', 'error.ts',
  'global-error.tsx', 'not-found.tsx', 'not-found.ts', 'template.tsx', 'template.ts',
  'default.tsx', 'opengraph-image.tsx', 'twitter-image.tsx', 'icon.tsx', 'icon.ts',
  'apple-icon.tsx', 'sitemap.ts', 'robots.ts', 'manifest.ts',
]);
const ZERO_SHA = /^0+$/;
// Fields re-stamped on every admin republish even when nothing meaningful
// changed. Stripped before record comparison so a bulk re-verification
// stamp does not re-submit all 309 model pages.
const VOLATILE_KEY = /lastverified|updatedat|checkedat|verifiedat|syncedat|timestamp/i;
const NORMAL_MODE_LIMIT = 500;
const INDEXNOW_BATCH_SIZE = 1000;
const SPECIMEN_NEWS_SLUG = 'claude-opus-4-1-new-model-2026-11-30';
function parseArgs(argv) {
  const opts = { mode: 'diff', before: '', after: 'HEAD', submit: false, dryRun: false, allowLarge: false, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--submit') opts.submit = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--allow-large') opts.allowLarge = true;
    else if (a === '--self-test') opts.selfTest = true;
    else if (a === '--mode') opts.mode = argv[++i] || 'diff';
    else if (a.startsWith('--mode=')) opts.mode = a.slice('--mode='.length);
    else if (a === '--before') opts.before = argv[++i] || '';
    else if (a.startsWith('--before=')) opts.before = a.slice('--before='.length);
    else if (a === '--after') opts.after = argv[++i] || 'HEAD';
    else if (a.startsWith('--after=')) opts.after = a.slice('--after='.length);
    else if (a.startsWith('--')) { console.error('Unknown flag: ' + a); process.exit(2); }
    else { console.error('Unexpected argument: ' + a); process.exit(2); }
  }
  if (!['diff', 'core', 'sitemap', 'cleanup-dead-news'].includes(opts.mode)) {
    console.error('Unknown --mode: ' + opts.mode + ' (expected diff|core|sitemap|cleanup-dead-news)');
    process.exit(2);
  }
  opts.dryRun = opts.dryRun || !opts.submit;
  return opts;
}

/** Normalize one URL to the strict canonical form, or return null to drop it. */
function normalizeUrl(raw, { allowNews = false } = {}) {
  if (typeof raw !== 'string') return null;
  let u = raw.trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) {
    u = /^www\.promptbill\.online\b/i.test(u) || /^promptbill\.online\b/i.test(u)
      ? 'https://' + u
      : (u.startsWith('/') ? SITE_URL + u : SITE_URL + '/' + u);
  }
  let parsed;
  try { parsed = new URL(u); } catch { return null; }
  parsed.protocol = 'https:';
  if (parsed.hostname === 'www.' + HOST) parsed.hostname = HOST;
  if (parsed.hostname !== HOST) return null;
  parsed.hash = '';
  parsed.search = '';
  let p = parsed.pathname.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  const segments = p.split('/').filter(Boolean).map((seg) => {
    try { return encodeURIComponent(decodeURIComponent(seg)); } catch { return encodeURIComponent(seg); }
  });
  const pathname = segments.length ? '/' + segments.join('/') : '/';
  const lower = pathname.toLowerCase();
  for (const prefix of BLOCKED_PREFIXES) {
    if (prefix === '/news' && allowNews) continue;
    if (lower === prefix || lower.startsWith(prefix + '/')) return null;
  }
  return SITE_URL + pathname;
}

function finalize(urls, opts = {}) {
  const seen = new Set();
  for (const u of urls) {
    const n = normalizeUrl(u, opts);
    if (n) seen.add(n);
  }
  return [...seen].sort();
}

function pathOf(u) {
  try { return new URL(u).pathname; } catch { return ''; }
}

/** netloc for a candidate URL string without requiring a parseable URL. */
function hostOf(raw) {
  if (typeof raw !== 'string') return '';
  const m = raw.trim().match(/^(?:https?:\/\/)?([^/?#]+)/i);
  return m ? m[1].toLowerCase().replace(/:\d+$/, '') : '';
}

/** Throw if any generated URL violates the canonical-host / blocked-path rules. */
function assertClean(urls, { allowNews = false } = {}) {
  for (const u of urls) {
    let parsed;
    try { parsed = new URL(u); } catch { throw new Error('Invalid URL generated: ' + u); }
    if (parsed.protocol !== 'https:' || parsed.hostname !== HOST) {
      throw new Error('Non-canonical URL generated: ' + u);
    }
    const lower = parsed.pathname.toLowerCase();
    for (const prefix of BLOCKED_PREFIXES) {
      if (prefix === '/news' && allowNews) continue;
      if (lower === prefix || lower.startsWith(prefix + '/')) {
        throw new Error('Forbidden ' + prefix + ' URL generated: ' + u);
      }
    }
  }
}
function git(args, { allowFail = false } = {}) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  } catch (err) {
    if (allowFail) return '';
    throw new Error('git ' + args.join(' ') + ' failed: ' + (err.stderr ? String(err.stderr).trim() : err.message));
  }
}

function revExists(rev) {
  if (!rev || ZERO_SHA.test(rev)) return false;
  return git(['rev-parse', '--verify', '--quiet', rev + '^{commit}'], { allowFail: true }).trim().length > 0;
}

/** Parse `git diff --name-status` output into [{status, path, oldPath}]. */
function parseNameStatus(text) {
  const entries = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const status = parts[0].trim().toUpperCase();
    if ((status.startsWith('R') || status.startsWith('C')) && parts.length >= 3) {
      entries.push({ status: status[0], path: parts[2], oldPath: parts[1] });
    } else if (parts.length >= 2) {
      entries.push({ status: status[0], path: parts[1], oldPath: null });
    }
  }
  return entries;
}

function diffEntries(before, after) {
  const out = git(['diff', '--name-status', before + '..' + after]);
  return parseNameStatus(out);
}

function showFileAt(rev, filePath) {
  const out = git(['show', rev + ':' + filePath], { allowFail: true });
  return out && out.trim() ? out : null;
}

function readFileAt(rev, filePath) {
  if (rev === 'WORKTREE') {
    const abs = path.join(ROOT, filePath);
    return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
  }
  return showFileAt(rev, filePath);
}

function parseModelArray(text) {
  if (!text) return null;
  try {
    const raw = JSON.parse(text);
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.models)) return raw.models;
    if (raw && Array.isArray(raw.data)) return raw.data;
    return null;
  } catch {
    return null;
  }
}

/** slug/id -> record map (first record wins, mirrors build-split-data.mjs). */
function modelMap(records) {
  const map = new Map();
  for (const rec of records || []) {
    if (!rec || typeof rec !== 'object') continue;
    const slug = String(rec.slug ?? rec.id ?? '').trim();
    if (!slug || map.has(slug)) continue;
    map.set(slug, rec);
  }
  return map;
}

function slugify(value) {
  return String(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function providerSlugOf(rec) {
  if (!rec) return '';
  if (typeof rec.providerSlug === 'string' && rec.providerSlug.trim()) return rec.providerSlug.trim();
  if (typeof rec.provider === 'string' && rec.provider.trim()) return slugify(rec.provider);
  return '';
}

function stripVolatile(value) {
  if (Array.isArray(value)) return value.map(stripVolatile);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (VOLATILE_KEY.test(k)) continue;
      out[k] = stripVolatile(v);
    }
    return out;
  }
  return value;
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

/** Record-level diff of the model catalog between two revisions. */
function diffModels(beforeRev, afterRev) {
  const oldRecords = parseModelArray(readFileAt(beforeRev, MODELS_PATH)) || [];
  const newRecords = parseModelArray(readFileAt(afterRev, MODELS_PATH)) || [];
  const oldMap = modelMap(oldRecords);
  const newMap = modelMap(newRecords);
  const added = [];
  const removed = [];
  const changed = [];
  for (const slug of newMap.keys()) {
    if (!oldMap.has(slug)) { added.push(slug); continue; }
    const a = stableStringify(stripVolatile(oldMap.get(slug)));
    const b = stableStringify(stripVolatile(newMap.get(slug)));
    if (a !== b) changed.push(slug);
  }
  for (const slug of oldMap.keys()) {
    if (!newMap.has(slug)) removed.push(slug);
  }
  return { added, removed, changed, oldMap, newMap };
}
async function fetchLiveSitemap() {
  const res = await fetch(SITE_URL + '/sitemap.xml', { cache: 'no-store' });
  if (!res.ok) throw new Error('Sitemap fetch failed: HTTP ' + res.status + ' ' + SITE_URL + '/sitemap.xml');
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  return locs.filter(Boolean);
}

function compareLocsFromSitemap(locs) {
  return locs.filter((u) => /\/compare\//i.test(pathOf(u)));
}

/** Expand changed model slugs to /compare/<a-vs-b> locs from the live sitemap. */
function expandCompareUrls(changedSlugs, compareLocs) {
  if (!changedSlugs.length || !compareLocs.length) return [];
  const changed = new Set(changedSlugs);
  const out = [];
  for (const loc of compareLocs) {
    const pairSlug = pathOf(loc).split('/').filter(Boolean).pop() || '';
    const idx = pairSlug.indexOf('-vs-');
    if (idx < 0) continue;
    const left = pairSlug.slice(0, idx);
    if (changed.has(left) || changed.has(pairSlug.slice(idx + 4))) out.push(loc);
  }
  return out;
}

/** Map changed src/app/** files to route URLs. Dynamic segments are never guessed. */
function urlsFromAppChanges(entries) {
  const urls = [];
  const skipped = [];
  for (const e of entries) {
    const file = e.path.replace(/\\/g, '/');
    if (!file.startsWith('src/app/')) continue;
    const rel = file.slice('src/app/'.length);
    const segments = rel.split('/').filter(Boolean);
    const routeSegs = segments.slice(0, -1);
    const base = segments[segments.length - 1] || '';
    if (e.oldPath) {
      const oldSegs = e.oldPath.replace(/\\/g, '/').replace(/^src\/app\//, '').split('/').filter(Boolean);
      const oldRoute = oldSegs.slice(0, -1);
      if (PAGE_FILES.has(e.oldPath.split(/[\\/]/).pop()) && !oldRoute.some((s) => s.startsWith('[')) && !oldRoute.some((s) => s.startsWith('('))) {
        urls.push(SITE_URL + (oldRoute.length ? '/' + oldRoute.join('/') : '/'));
      }
    }
    if (SKIP_BASENAMES.has(base)) { skipped.push({ file, reason: 'non-page file (no own route)' }); continue; }
    if (!PAGE_FILES.has(base)) { skipped.push({ file, reason: 'not a page/route file' }); continue; }
    if (routeSegs.some((s) => s.startsWith('['))) { skipped.push({ file, reason: 'dynamic [segment] route - slug-level diffs are covered by the models/catalog handling' }); continue; }
    if (routeSegs.some((s) => s.startsWith('('))) { skipped.push({ file, reason: 'route group - needs manual mapping' }); continue; }
    if (routeSegs.some((s) => s.startsWith('_') || s.startsWith('.'))) { skipped.push({ file, reason: 'private/internal segment - no public route' }); continue; }
    urls.push(SITE_URL + (routeSegs.length ? '/' + routeSegs.join('/') : '/'));
  }
  return { urls, skipped };
}

function collectModelsDiffUrls(before, after) {
  const { added, removed, changed, oldMap, newMap } = diffModels(before, after);
  const touched = [...added, ...changed, ...removed];
  const urls = [];
  for (const slug of touched) {
    urls.push(SITE_URL + '/models/' + encodeURIComponent(slug));
    urls.push(SITE_URL + '/cost/' + encodeURIComponent(slug));
    const provider = providerSlugOf(newMap.get(slug)) || providerSlugOf(oldMap.get(slug));
    if (provider) urls.push(SITE_URL + '/providers/' + encodeURIComponent(provider));
  }
  return { urls, added, removed, changed };
}

async function collectDiffUrls(before, after) {
  const urls = [];
  const notes = [];
  const entries = diffEntries(before, after);
  const changedFiles = entries.map((e) => e.path);
  const modelsTouched = changedFiles.includes(MODELS_PATH) || entries.some((e) => e.oldPath === MODELS_PATH);
  const siteUpdatesTouched = changedFiles.includes(SITE_UPDATES_PATH) || entries.some((e) => e.oldPath === SITE_UPDATES_PATH);
  let modelStats = null;
  let compareUrls = [];
  if (modelsTouched) {
    const r = collectModelsDiffUrls(before, after);
    modelStats = { added: r.added.length, removed: r.removed.length, changed: r.changed.length };
    urls.push(...r.urls);
    urls.push(...CORE_URLS);
    notes.push('models.json record diff: +' + r.added.length + ' added, ~' + r.changed.length + ' changed, -' + r.removed.length + ' removed (core pages included)');
    const touchedSlugs = [...r.added, ...r.changed, ...r.removed];
    if (touchedSlugs.length) {
      try {
        const locs = await fetchLiveSitemap();
        compareUrls = expandCompareUrls(touchedSlugs, compareLocsFromSitemap(locs));
        urls.push(...compareUrls);
        notes.push('compare pairs expanded from live sitemap locs: ' + compareUrls.length);
      } catch (err) {
        notes.push('compare expansion skipped (sitemap unavailable: ' + err.message + ')');
      }
    }
  }
  if (siteUpdatesTouched) {
    urls.push(...CORE_URLS);
    notes.push('site-updates.json changed: core pages included');
  }
  const { urls: appUrls, skipped } = urlsFromAppChanges(entries);
  urls.push(...appUrls);
  if (skipped.length) {
    notes.push('src/app handling: ' + appUrls.length + ' route URL(s); skipped: ' + skipped.map((s) => s.file + ' (' + s.reason + ')').join('; '));
  }
  return { urls, notes, modelStats, compareCount: compareUrls.length };
}
/** Every /news slug that ever existed, from any historical news.json tree. */
function collectDeadNewsSlugs() {
  const slugs = new Set();
  const trees = new Set();
  try {
    // Every commit that touched news.json, plus its parent tree (the
    // parent holds the pre-deletion version for the delete commit).
    // One commit-graph walk — no per-revision process spawns.
    const touchRevs = git(['rev-list', '--all', '--', 'src/data/news.json'])
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const rev of touchRevs) {
      trees.add(rev);
      trees.add(rev + '^');
    }
  } catch { /* fall through to explicit revs */ }
  trees.add('679bd22^');
  trees.add('4b6941e');
  trees.add('3f811a9');
  for (const rev of trees) {
    const text = showFileAt(rev, 'src/data/news.json');
    if (!text) continue;
    let parsed;
    try { parsed = JSON.parse(text); } catch { continue; }
    const arr = Array.isArray(parsed) ? parsed : (parsed.posts || parsed.news || []);
    for (const post of arr || []) {
      const slug = post && (post.slug || post.id);
      if (typeof slug === 'string' && slug.trim()) slugs.add(slug.trim());
    }
  }
  slugs.add(SPECIMEN_NEWS_SLUG);
  return [...slugs].sort();
}

function collectCleanupUrls() {
  const slugs = collectDeadNewsSlugs();
  const urls = [
    SITE_URL + '/news',
    SITE_URL + '/news/rss.xml',
    ...slugs.map((s) => SITE_URL + '/news/' + encodeURIComponent(s)),
  ];
  return finalize(urls, { allowNews: true });
}

function resolveIndexNowKey() {
  const envKey = (process.env.INDEXNOW_KEY || '').trim();
  let fileKey = '';
  try {
    const candidates = fs.readdirSync(path.join(ROOT, 'public')).filter((f) => /^[a-f0-9]{8,128}\.txt$/i.test(f));
    for (const f of candidates) {
      const content = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8').trim();
      if (content && !fileKey) fileKey = content;
    }
  } catch { /* no public dir */ }
  if (envKey && fileKey && envKey !== fileKey) {
    throw new Error('INDEXNOW_KEY env (' + envKey + ') does not match public key file (' + fileKey + ') - refusing to submit with a mismatched key');
  }
  const key = envKey || fileKey;
  if (!key) throw new Error('No IndexNow key found (set INDEXNOW_KEY or add public/<key>.txt)');
  return key;
}

async function submitToIndexNow(urls) {
  const key = resolveIndexNowKey();
  const results = [];
  for (let i = 0; i < urls.length; i += INDEXNOW_BATCH_SIZE) {
    const batch = urls.slice(i, i + INDEXNOW_BATCH_SIZE);
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key, keyLocation: SITE_URL + '/' + key + '.txt', urlList: batch }),
    });
    const text = await res.text();
    results.push({ status: res.status, ok: res.ok, count: batch.length, body: text.slice(0, 500) });
    if (!res.ok) throw new Error('IndexNow HTTP ' + res.status + ' for batch of ' + batch.length + ': ' + text.slice(0, 300));
    console.error('IndexNow accepted ' + batch.length + ' URLs (HTTP ' + res.status + ')');
  }
  return results;
}

function runSelfTest() {
  const cases = [
    ['https://www.promptbill.online/news/abc', {}, null],
    ['https://www.promptbill.online/models/gpt-x', {}, 'https://promptbill.online/models/gpt-x'],
    ['www.promptbill.online/pricing/', {}, 'https://promptbill.online/pricing'],
    ['https://promptbill.online/news/abc', { allowNews: true }, 'https://promptbill.online/news/abc'],
    ['/leaderboard#top', {}, 'https://promptbill.online/leaderboard'],
    ['https://promptbill.online/api/indexnow', {}, null],
    ['https://promptbill.online/admin', {}, null],
    ['https://evil.example.com/models/x', {}, null],
  ];
  let failures = 0;
  for (const [input, opts, expected] of cases) {
    const got = normalizeUrl(input, opts);
    if (got !== expected) {
      console.error('SELF-TEST FAIL: normalizeUrl(' + JSON.stringify(input) + ') = ' + JSON.stringify(got) + ', expected ' + JSON.stringify(expected));
      failures++;
    }
  }
  if (failures) { console.error('Self-test FAILED (' + failures + ' case(s))'); process.exit(1); }
  console.log('Self-test passed: ' + cases.length + ' normalization cases OK');
}
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.selfTest) { runSelfTest(); return; }
  const allowNews = opts.mode === 'cleanup-dead-news';
  let urls = [];
  let notes = [];
  let meta = {};
  if (opts.mode === 'core') {
    urls = finalize(CORE_URLS);
    notes.push('core mode: ' + CORE_URLS.length + ' entry pages');
  } else if (opts.mode === 'sitemap') {
    const locs = await fetchLiveSitemap();
    urls = finalize(locs);
    notes.push('sitemap mode (manual recovery): ' + locs.length + ' live sitemap locs');
  } else if (allowNews) {
    urls = collectCleanupUrls();
    notes.push('cleanup-dead-news: /news + /news/rss.xml + every historical /news/<slug> (incl. specimen)');
  } else {
    let before = opts.before;
    const after = opts.after || 'HEAD';
    let fallbackNote = null;
    if (!before || ZERO_SHA.test(before) || !revExists(before)) {
      const fallback = after + '~1';
      if (revExists(fallback)) {
        if (before && !ZERO_SHA.test(before)) fallbackNote = 'before rev ' + before + ' is not reachable; falling back to ' + fallback;
        before = fallback;
      } else {
        urls = finalize(CORE_URLS);
        notes.push('diff mode: no usable base revision (before=' + (opts.before || '(unset)') + ', after=' + after + '); submitting core pages only - refusing to guess a full dump');
        if (fallbackNote) notes.push(fallbackNote);
        console.log(JSON.stringify({ mode: opts.mode, dryRun: opts.dryRun, count: urls.length, urls, notes }, null, 2));
        return;
      }
    }
    const r = await collectDiffUrls(before, after);
    urls = finalize(r.urls);
    notes.push(...r.notes);
    meta = { before, after, models: r.modelStats, comparePairsExpanded: r.compareCount };
    if (!r.modelStats && !urlsFromAppChanges(diffEntries(before, after)).urls.length) {
      notes.push('diff mode: no models.json / site-updates.json / src/app page changes in ' + before + '..' + after);
    }
  }
  assertClean(urls, { allowNews });
  const isCleanup = allowNews;
  const isSitemapMode = opts.mode === 'sitemap';
  if (!opts.allowLarge && !isCleanup && !isSitemapMode && urls.length > NORMAL_MODE_LIMIT) {
    console.error('Guardrail: ' + urls.length + ' URLs exceeds the normal-mode limit of ' + NORMAL_MODE_LIMIT + '. Re-run with --allow-large if this is intentional.');
    process.exit(3);
  }
  console.log(JSON.stringify({ mode: opts.mode, dryRun: opts.dryRun, count: urls.length, urls, notes, ...meta }, null, 2));
  if (opts.submit) {
    if (!urls.length) { console.error('Nothing to submit (0 URLs).'); return; }
    assertClean(urls, { allowNews });
    const results = await submitToIndexNow(urls);
    console.error('IndexNow submission complete: ' + results.map((r) => r.count + ' @ HTTP ' + r.status).join(', '));
  }
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
