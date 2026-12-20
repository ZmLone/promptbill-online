// Run against the static export to catch problems invisible after hydration.
import { readFileSync } from 'node:fs';

const read = path => readFileSync('out/' + path, 'utf8');
const links = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
if (!links.length) throw new Error('Empty sitemap');
const titles = new Map();
const descriptions = new Map();
const failures = [];
for (const url of links) {
  const path = new URL(url).pathname;
  const html = read((path === '/' ? 'index' : decodeURIComponent(path.slice(1))) + '.html');
  const fail = message => failures.push(path + ' ' + message);
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  if (canonical?.replace(/\/$/, '') !== url.replace(/\/$/, '')) fail('canonical mismatch');
  if (/name="robots" content="[^"]*noindex/.test(html)) fail('noindex in sitemap');
  if (html.match(/<h1[ >]/g)?.length !== 1) fail('expected one H1');
  for (const [name, value, seen] of [
    ['title', html.match(/<title>([^<]+)<\/title>/)?.[1], titles],
    ['description', html.match(/name="description" content="([^"]+)"/)?.[1], descriptions],
  ]) {
    if (!value?.trim()) fail('missing ' + name);
    else if (seen.has(value)) fail('duplicate ' + name + ' with ' + seen.get(value));
    else seen.set(value, path);
  }
  const schemas = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
  if (!schemas.length) fail('missing JSON-LD');
  for (const [, json] of schemas) {
    try { JSON.parse(json); } catch { fail('invalid JSON-LD'); }
  }
}
console.log(`Checked ${links.length} sitemap URLs. Found ${failures.length} issues.`);
if (failures.length) {
  console.error(failures.slice(0, 20).join('\n'));
  process.exitCode = 1;
}
