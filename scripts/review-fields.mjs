// node --experimental-strip-types scripts/review-fields.mjs YYYY-MM-DD [previous-fields.jsonl]
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {buildCanonicalModelArchitecture} from '../src/lib/canonicalIdentity.ts';
import {statuses,assess,changes,expired,verified,conflict,estimate,missing,na,stale} from './field-evidence.mjs';
const dir='node_modules/.cache/model-review/',root='src/data/modelProfiles/';
const json=f=>JSON.parse(readFileSync(f,'utf8'));
const [asOf,previous]=process.argv.slice(2);
const profiles=json(dir+'_audit.json'), models=json('src/data/models.json');
const additions=assess(readdirSync(root).filter(f=>/^claims-.*\.json$/.test(f)).sort().flatMap(f=>json(root+f)),asOf);
const slugs=new Set(models.map(m=>m.slug));
assert.equal(slugs.size,models.length);
for(const r of additions) assert(slugs.has(r.slug));
const ledger=[],summary=[],keys=new Map(),queue=[];
const leaves=(obj,path,fn)=>{
  if(obj && typeof obj==='object' && Object.keys(obj).length){
    for(const [k,v] of Object.entries(obj)) leaves(v,path?path+'.'+k:k,fn);
  }else fn(path,obj);
};
const csv=v=>'"'+String(v??'').replaceAll('"','""')+'"';
function table(file,rows,cols=Object.keys(rows[0])){
  writeFileSync(dir+file,[cols.join(','),...rows.map(r=>cols.map(k=>csv(r[k])).join(','))].join('\n')+'\n');
}
for(const m of models){
  const slug=m.slug,p=profiles[slug], start=ledger.length;
  assert(p?.observed && p.observed<=asOf && p.slug===slug);
  const canonical=buildCanonicalModelArchitecture(m);
  for(const key of ['version:'+canonical.canonicalVersionKey,...(p.router?['router:'+p.router.id]:[]),
    ...(p.direct?['api:'+m.providerSlug+':'+p.direct.apiId]:[])]){
    if(keys.has(key))queue.push({slug,field:key,reason:'shared identity with '+keys.get(key)});
    else keys.set(key,slug);
  }
  // Catalog claims do not inherit verification from a parent object. Preserve legacy pointers as leads.
  leaves(m,'',(field,value)=>{
    const [k,i]=field.split('.');
    const ep=k==='hostingEndpoints'?m.hostingEndpoints[i]:k==='endpoints'?
      (i==='other'?m.endpoints.other[Number(field.split('.')[2])]:m.endpoints[i]):null;
    const isTest=/^(score|qualityScore|ag|co|re|mm|kn|ml|if|ma|subBenchmarks|elo|interval)$/.test(k);
    const speed=/^(tokPerSec|tokensPerSecond|speedTokensPerSecond|speedTokensPerSec|throughputTokPerSec|latencyMs)$/.test(field.split('.').at(-1));
    const ref=speed?m.speedProvenance:isTest?m.benchmarkProvenance:ep??
      (k==='priceHistory'?m.priceHistory?.[i]:k==='structuredRates'?m.structuredRates?.[i]:
       /Per1M|^batch|^pricing|^longContext/.test(k)?m.pricingProvenance:null);
    const status=value==null || value===''?missing:(isTest||speed)&&ref?.status==='Estimated'?estimate:stale;
    ledger.push({slug,field:'legacy.'+field,value,status,endpoint:ep?.host??ref?.host??null,
      version:ep?.modelId??null,source:ref?.sourceUrl??null,checked:null,claimedDate:ref?.lastVerified??ref?.date??null});
  });
  const legacy=ledger.length-start;
  function scoped(field,obj,endpoint,version,source,authority,status=verified){
    leaves(obj,field,(key,value)=>{
      if(/\.(url|source|documentation|review|example|observed)(\.|$)/.test(key))return;
      const pending=key.includes('.tariff.') && Number(value)<0;
      const state=value==null?missing:pending?conflict:expired(p.observed,asOf,authority==='host'?7:30)?stale:status;
      assert(source?.startsWith('https://') && endpoint && version,slug+' '+key);
      ledger.push({slug,field:key,value,endpoint,version,source,authority,checked:p.observed,status:state,rights:'internal'});
    });
  }
  const d=p.direct,version=d?.snapshot??d?.apiId??slug;
  if(d){
    const {quote,...spec}=d;
    scoped('direct',spec,d.apiId,version,d.url,'publisher');
    if(quote)scoped('direct.quote',quote,d.apiId,version,quote.url,'publisher');
  }
  if(p.router){
    const {id,revision,batch,...info}=p.router;
    scoped('router',{id,revision,...info},id,revision,p.router.url,'host');
    if(batch)scoped('batch',batch,batch.id,batch.revision,p.router.url,'host');
    for(const r of p.routes)scoped('route.'+r.tag,r,id+'#'+r.tag,revision,p.routeSource,'host',r.review.length?conflict:verified);
  }
  for(const k of ['availability','release','license','shutdown','earliestShutdown','redirect','priceFloors','decisionRate','inactiveRoute','routeReview']){
    if(p[k])scoped(k,p[k],p[k].host??p[k].apiId??(k==='license'||k==='release'?'model':d?.apiId??m.provider),
      p[k].apiId??version,p[k].url,k==='inactiveRoute'||k==='routeReview'?'host':'publisher',k==='routeReview'?conflict:verified);
  }
  for(const [i,test] of (p.evaluations??[]).entries())scoped('vendorTest.'+i,test,'model',version,test.url,'publisher');
  for(const rate of p.unitOffers)scoped('offer.'+rate.index,rate,d?.apiId??m.provider,version,rate.source,'publisher');
  if(p.gateway) scoped('gateway',p.gateway,p.gateway.gateway,p.gateway.listing,p.gateway.source,'aggregator',stale);
  for(const a of additions.filter(a=>a.slug===slug))ledger.push({...a,status:expired(a.checked,asOf,a.authority==='host'?7:30)?stale:a.status});
  for(const k of ['license','release','shutdown','evaluations','performanceSeries','histories','direct','router']){
    if(!p[k] || p[k].length===0) ledger.push({slug,field:'gap.'+k,value:null,status:missing,source:null,checked:null,endpoint:null,version});
  }
  if(m.modality==='embedding')ledger.push({slug,field:'generatedTextTokens',value:null,status:na,source:null,checked:null,endpoint:null,version});
  const records=ledger.slice(start), counts=Object.fromEntries(statuses.map(s=>[s,records.filter(r=>r.status===s).length]));
  for(const r of records)if(r.status===conflict || r.field.startsWith('gap.') || (r.status===stale && !r.field.startsWith('legacy.')))
    queue.push({slug,field:r.field,reason:r.status});
  if(p.identityReview) queue.push({slug,field:'identity',reason:p.identityReview});
  for(const delta of p.routerDifferences??[])queue.push({slug,field:delta.field,reason:'router rate differs'});
  summary.push({slug,versionKey:canonical.canonicalVersionKey,legacy,...counts,
    publisherSpec:d?.apiId,router:p.router?.id,review:queue.filter(r=>r.slug===slug).length});
}
if(previous) {
  const last=readFileSync(previous,'utf8').trim().split('\n').map(s=>JSON.parse(s));
  writeFileSync(dir+'changes.json',JSON.stringify(changes(last,ledger)));
}
writeFileSync(dir+'fields.jsonl',ledger.map(r=>JSON.stringify(r)).join('\n')+'\n');
table('verification.csv',summary);
table('field-queue.csv',queue,['slug','field','reason']);
console.log(summary.length,'models',ledger.length,'fields',queue.length,'review items');
for(const s of statuses)console.log(s,summary.reduce((a,b)=>a+b[s],0));
