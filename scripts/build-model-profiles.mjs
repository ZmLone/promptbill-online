// Explicit local build, never part of production data:build during the audit.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {buildProfile} from '../src/lib/modelProfile.mjs';

const json=f=>JSON.parse(readFileSync(f,'utf8'));
const models=json('src/data/models.json');
const root='src/data/modelProfiles/';
const feed=json(root+'router-2026-12-29.json');
const primary=json(root+'direct-2026-12-29.json');
const gateways=json(root+'gateways-2026-12-29.json');
assert.equal(gateways.observed,feed.observed);
const ids=json(root+'router-ids.json');
const slugs=new Set(models.map(m=>m.slug));
assert.equal(slugs.size,models.length);
for(const k of [...Object.keys(primary.entries),...Object.keys(feed.entries),...Object.keys(gateways.gateway),...Object.keys(gateways.withdrawn)]) assert(slugs.has(k),'Unknown slug: '+k);
assert.deepEqual(Object.keys(ids).sort(),Object.keys(feed.entries).sort());
for(const [slug,id] of Object.entries(ids)) assert.equal(feed.entries[slug].router.id,id);
const profiles={};
for(const m of models) {
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(m.slug));
  const profile=buildProfile(m,primary,feed);
  const gateway=gateways.gateway[m.slug];
  if (gateway) {
    assert.match(gateway.blob,/^[0-9a-f]{40}$/);
    assert(gateway.source.endsWith('/'+gateway.gateway+'/models/'+gateway.listing+'.toml'));
    profile.gateway=gateway;
  }
  if(gateways.withdrawn[m.slug]) profile.inactiveRoute=gateways.withdrawn[m.slug];
  profiles[m.slug]=profile;
}
const dest='node_modules/.cache/model-review';
mkdirSync(dest,{recursive:true});
for(const [slug,profile] of Object.entries(profiles)) writeFileSync(join(dest,slug+'.json'), JSON.stringify(profile));
writeFileSync(join(dest,'_audit.json'),JSON.stringify(profiles));
console.log('Private review profiles:',Object.keys(profiles).length,'in',dest);

const changes = Object.values(profiles).flatMap(p=>(p.routerDifferences??[]).map(rate=>({
  slug:p.slug, route:p.router.id, revision:p.router.revision, field:rate.field,
  priorUSDperMillion:rate.prior, observedUSDperMillion:rate.observed, observationDate:p.observed,
  conditional:p.router.tariff.overrides.length>0, evidence:p.router.url
})));
if (!changes.length) {
  writeFileSync(join(dest,'router-differences.csv'),'slug,route,revision,field,priorUSDperMillion,observedUSDperMillion,observationDate,conditional,evidence\n');
} else {
  const csv = v => '"' + String(v).replaceAll('"','""') + '"';
  writeFileSync(join(dest,'router-differences.csv'),[Object.keys(changes[0]).join(','),
    ...changes.map(row=>Object.values(row).map(csv).join(','))].join('\n')+'\n');
}
console.log(changes.length,'field changes across',new Set(changes.map(c=>c.slug)).size,'router listings');
