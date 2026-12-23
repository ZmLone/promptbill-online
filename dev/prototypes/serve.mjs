import { build } from 'esbuild';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({ options: {
  prototype: { type: 'string', default: 'foundation' },
  port: { type: 'string', default: '3100' },
  host: { type: 'string', default: '127.0.0.1' },
  'platform-url': { type: 'string', default: 'http://localhost:3000' },
} });
const id = values.prototype;
if (!['foundation', 'a', 'b', 'c'].includes(id)) throw new Error('Use --prototype a, b, c or foundation');
const port = Number(values.port);
const reserved = [22, 8000, 8001, 8080, 8081, 8082, 8083, 8085, 9222, 31460, 50002];
if (!Number.isInteger(port) || port < 1024 || port > 65535 || reserved.includes(port)) throw new Error('Choose an unreserved port from 1024–65535');
const platformUrl = new URL(values['platform-url']);
if (!['http:', 'https:'].includes(platformUrl.protocol)) throw new Error('platform-url must be HTTP(S)');
const entry = path.join(root, 'dev/prototypes', id === 'foundation' ? 'foundation.ts' : `${id}/main.tsx`);
if (!existsSync(entry)) throw new Error(`Prototype ${id} is not implemented. Add dev/prototypes/${id}/main.tsx exporting mount(root, context).`);
const cache = path.join(root, 'node_modules/.cache/design-preview');
const emptyCwd = path.join(cache, 'empty-cwd');
mkdirSync(emptyCwd, { recursive: true });
if (existsSync(path.join(emptyCwd, 'public'))) throw new Error('Remove public/ from design-preview/empty-cwd to ensure versioned catalog fallback');
const dataEntry = path.join(cache, 'data.cjs');
await build({ entryPoints: [path.join(root, 'dev/prototypes/shared/data.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: dataEntry });
const data = JSON.parse(execFileSync(process.execPath, [dataEntry], { cwd: emptyCwd, maxBuffer: 16 * 1024 * 1024, env: {} }).toString());
const hash = value => createHash('sha256').update(value).digest('hex');
const metadata = {
  baselineMain: '11133f166b2d9c8a01d27924374f83ad724761c3',
  checkoutCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim(),
  catalogSha256: hash(readFileSync(path.join(root, 'src/data/models.json'))),
  dataSha256: hash(JSON.stringify(data)),
};
const snapshot = JSON.stringify({ ...data, metadata });
const outputDir = path.join(cache, id);
const browser = await build({
  stdin: {
    contents: `import { mount } from ${JSON.stringify(entry)};
const response = await fetch('/snapshot.json');
if (!response.ok) throw new Error('Preview data unavailable');
const snapshot = await response.json();
await mount(document.getElementById('prototype-root'), {
  prototype: ${JSON.stringify(id)}, snapshot,
  platformUrl: path => {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\\\')) throw new Error('Use an absolute platform path');
    return new URL(path, ${JSON.stringify(platformUrl.origin)}).href;
  }
});`,
    resolveDir: root, sourcefile: 'prototype-bootstrap.ts', loader: 'ts',
  },
  bundle: true, platform: 'browser', format: 'esm', jsx: 'automatic',
  target: ['chrome111', 'firefox111', 'safari16.4'],
  outdir: outputDir, entryNames: 'preview', assetNames: 'assets/[name]-[hash]',
  write: false, metafile: true,
  loader: { '.svg': 'file', '.png': 'file', '.webp': 'file', '.woff': 'file', '.woff2': 'file' },
});
// Fail closed if a prototype accidentally pulls server catalog/secrets into its browser bundle.
for (const input of Object.keys(browser.metafile.inputs)) {
  if (/src\/(data\/|lib\/(catalog\.ts|turso\.ts|liveRegistryBridge\.ts))/.test(input)) {
    throw new Error(`Server data import in browser bundle: ${input}. Use context.snapshot instead.`);
  }
}
const files = new Map(browser.outputFiles.map(file => ['/' + path.relative(outputDir, file.path).split(path.sep).join('/'), file.contents]));
const css = files.has('/preview.css') ? '<link rel="stylesheet" href="/preview.css">' : '';
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><link rel="icon" href="data:,"><title>Prototype ${id} · development only</title>${css}</head><body><div id="prototype-root"></div><script type="module" src="/preview.js"></script></body></html>`;
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  const pathname = new URL(req.url, 'http://localhost').pathname;
  let body; let contentType;
  if (pathname === '/') { body = html; contentType = 'text/html; charset=utf-8'; }
  else if (pathname === '/snapshot.json') { body = snapshot; contentType = 'application/json'; }
  else if (pathname === '/robots.txt') { body = 'User-agent: *\nDisallow: /\n'; contentType = 'text/plain'; }
  else if (files.has(pathname)) { body = files.get(pathname); contentType = mime[path.extname(pathname)] ?? 'application/octet-stream'; }
  else { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(req.method === 'HEAD' ? undefined : body);
});
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
server.listen(port, values.host, () => {
  console.log(`Development-only ${id}: http://${values.host}:${port}/`);
  console.log(JSON.stringify(metadata, null, 2));
  console.log('Restart after edits. No production server, API proxy, analytics or polling is started.');
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
