// Run against an already-started foundation (no external services or browser needed).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const base = process.argv[2] ?? 'http://127.0.0.1:3100';
const get = path => fetch(new URL(path, base));
const home = await get('/');
assert.equal(home.status, 200);
assert.match(home.headers.get('x-robots-tag'), /noindex/);
assert.match(await home.text(), /name="robots" content="noindex,nofollow,noarchive"/);
const response = await get('/snapshot.json');
assert.equal(response.status, 200);
const { metadata, ...data } = await response.json();
assert.equal(metadata.dataSha256, createHash('sha256').update(JSON.stringify(data)).digest('hex'));
assert.equal(metadata.baselineMain, '11133f166b2d9c8a01d27924374f83ad724761c3');
assert.equal(metadata.catalogSha256, '91719e2137ec8a8c8e08236e30cd8219d60984a354e07d9f6e40368619276270');
assert.equal(metadata.dataSha256, '2984102731a4ee9093d54557d92bb4831a4449aa2f485b95135fb048e6b1ec4b');
assert.equal(data.models.length, 323, 'Pinned foundation catalog coverage changed');
assert.equal(data.comparisonModels.length, data.models.length);
assert.ok(data.timeline.length > 0);
assert.equal(new Set(data.models.map(m => m.slug)).size, data.models.length);
assert.deepEqual(data.models.map(m => m.slug), data.comparisonModels.map(m => m.slug));
for (const route of ['/src/data/models.json', '/dev/prototypes/serve.mjs', '/api/votes', '/models', '/sitemap.xml', '/assets/missing.png']) {
  assert.equal((await get(route)).status, 404, route);
}
assert.equal((await fetch(new URL('/', base), { method: 'POST' })).status, 405);
assert.match(await (await get('/robots.txt')).text(), /Disallow: \//);
assert.equal((await get('/preview.js')).status, 200);
console.log(`Foundation HTTP/data isolation checks passed: ${data.models.length} models; ${data.timeline.length} timeline events; data ${metadata.dataSha256}`);
console.log('Canonical cost rendering is checked separately in the browser; this is not prototype UI acceptance.');
