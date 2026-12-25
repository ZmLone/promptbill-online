import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindPostcss from '@tailwindcss/postcss';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '../..');
const port = Number(process.env.PORT ?? 3107);
const host = process.env.HOST ?? '127.0.0.1';

// Compile Tailwind v4 + Stage 7A design-system CSS
const cssInput = readFileSync(path.join(dir, 'showcase.css'), 'utf8');
const cssResult = await postcss([tailwindPostcss()]).process(cssInput, {
  from: path.join(dir, 'showcase.css'),
});

// Bundle ShowcaseApp using real src/design-system components with a next/link shim
const jsResult = await build({
  entryPoints: [path.join(dir, 'main.tsx')],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  jsx: 'automatic',
  write: false,
  alias: {
    'next/link': path.join(dir, 'next-link-shim.tsx'),
    '@': path.join(root, 'src'),
  },
  define: {
    'process.env.NODE_ENV': '"development"',
  },
});

const jsBundle = jsResult.outputFiles[0].contents;
const prePaint = `(function(){try{var s=localStorage.getItem('promptbill-theme-v1');var t=(s==='light'||s==='dark')?s:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.pbActiveTheme=t;document.documentElement.dataset.pbHomeTheme=t;}catch(e){}})();`;
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow,noarchive" />
  <title>PromptBill Design System Showcase (Dev Only)</title>
  <link rel="icon" href="data:," />
  <script>${prePaint}</script>
  <link rel="stylesheet" href="/showcase.css" />
</head>
<body>
  <div id="showcase-root"></div>
  <script type="module" src="/showcase.js"></script>
</body>
</html>`;

const server = createServer((req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
  if (pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else if (pathname === '/showcase.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    res.end(cssResult.css);
  } else if (pathname === '/showcase.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end(jsBundle);
  } else if (pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('User-agent: *\nDisallow: /\n');
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(port, host, () => {
  console.log(`Dev-only Design System Showcase: http://${host}:${port}/ (noindex, isolated from Next build)`);
});
