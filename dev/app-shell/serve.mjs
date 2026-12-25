import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindPostcss from '@tailwindcss/postcss';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '../..');
const outDir = path.join(root, 'out');
const port = Number(process.env.PORT ?? 3108);
const host = process.env.HOST ?? '127.0.0.1';

// 1. Bundle & execute canonical catalog snapshot extractor in Node
const snapshotResult = await build({
  entryPoints: [path.join(dir, 'extract-catalog-snapshot.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  alias: { '@': path.join(root, 'src') },
  packages: 'external',
  logLevel: 'silent',
});
const snapshotTmp = path.join(root, 'node_modules/.cache/app-shell-snapshot.cjs');
const fs = await import('node:fs');
fs.mkdirSync(path.dirname(snapshotTmp), { recursive: true });
fs.writeFileSync(snapshotTmp, snapshotResult.outputFiles[0].contents);
const snapshotJson = execFileSync(process.execPath, [snapshotTmp], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 25 * 1024 * 1024,
});

// 2. Compile Tailwind v4 + Stage 7A/7B design-system CSS
const cssInput = readFileSync(path.join(dir, 'app-shell.css'), 'utf8');
const cssResult = await postcss([tailwindPostcss()]).process(cssInput, {
  from: path.join(dir, 'app-shell.css'),
});

// 3. Bundle prototype browser app with next/link shim
const jsResult = await build({
  entryPoints: [path.join(dir, 'main.tsx')],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  jsx: 'automatic',
  write: false,
  alias: {
    'next/link': path.join(root, 'dev/design-system/next-link-shim.tsx'),
    '@': path.join(root, 'src'),
  },
  define: {
    'process.env.NODE_ENV': '"development"',
  },
});

const jsBundle = jsResult.outputFiles[0].contents;

// Use exact same pre-paint theme script semantics as production homepage
const themeScriptResult = await build({
  entryPoints: [path.join(root, 'src/design-system/themeScript.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  logLevel: 'silent',
});
const themeModTmp = path.join(root, 'node_modules/.cache/app-shell-theme-script.cjs');
fs.writeFileSync(themeModTmp, themeScriptResult.outputFiles[0].contents);
const prePaint = execFileSync(
  process.execPath,
  ['-e', `const m = require(${JSON.stringify(themeModTmp)}); process.stdout.write(m.getPrePaintThemeScript('[data-pb-surface="app"]'));`],
  { encoding: 'utf8' },
);

const safeSnapshotJson = snapshotJson.replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow,noarchive" />
  <title>PromptBill Application Shell Prototype (Stage 7B · Dev Only)</title>
  <link rel="icon" href="data:," />
  <script>${prePaint}</script>
  <link rel="stylesheet" href="/app-shell.css" />
</head>
<body>
  <div id="app-shell-root"></div>
  <script>window.__PB_APP_SHELL_SNAPSHOT__ = ${safeSnapshotJson};</script>
  <script type="module" src="/app-shell.js"></script>
</body>
</html>`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
};

const PROTO_ROUTES = new Set(['/', '/dashboard', '/models', '/calculator']);

const server = createServer((req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
  if (pathname.includes('..')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (PROTO_ROUTES.has(pathname)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }
  if (pathname === '/app-shell.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    return res.end(cssResult.css);
  }
  if (pathname === '/app-shell.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return res.end(jsBundle);
  }
  if (pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('User-agent: *\nDisallow: /\n');
  }

  // Same-origin homepage preview for theme persistence & cross-tab sync testing
  if (pathname === '/__home') {
    const homeFile = path.join(outDir, 'index.html');
    if (existsSync(homeFile)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(homeFile).pipe(res);
    }
  }

  // Serve static assets from out/ for /__home testing
  const staticPath = path.join(outDir, pathname.replace(/^\/+/, ''));
  if (staticPath.startsWith(outDir) && existsSync(staticPath) && statSync(staticPath).isFile()) {
    const ext = path.extname(staticPath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return fs.createReadStream(staticPath).pipe(res);
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(port, host, () => {
  console.log(`Dev-only Stage 7B App Shell Prototype: http://${host}:${port}/ (noindex, isolated from Next build)`);
});
