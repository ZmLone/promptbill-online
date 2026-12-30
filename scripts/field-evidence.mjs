// Offline assertion format. The importer never approves a source by domain or by legacy status.
import assert from 'node:assert/strict';
export const statuses=['Verified','Independently measured','Conflicting evidence','Estimated',
  'Unavailable','Not applicable','Stale or requiring reverification'];
export const [verified,measured,conflict,estimate,missing,na,stale]=statuses;
const date=s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s))
  && new Date(s).toISOString().slice(0,10)===s;
const label=s=>typeof s==='string' && !!s.trim();
const positive=x=>Number.isSafeInteger(x) && x>0;
const money=x=>Number.isFinite(x) && x>=0;
export const identity=r=>JSON.stringify([r.slug,r.endpoint,r.version,r.field,r.condition??null]);
export function validate(r,asOf) {
  assert(date(asOf) && date(r.checked) && r.checked<=asOf,'invalid observation day');
  assert([r.slug,r.endpoint,r.version,r.field,r.source].every(label));
  const url=new URL(r.source);
  assert(url.protocol==='https:' && !url.username && !url.password);
  assert(statuses.includes(r.status) && ['publisher','host','independent','aggregator'].includes(r.authority));
  assert(['internal','reviewed-facts'].includes(r.rights));
  assert(r.condition==null || label(r.condition));
  if([missing,na].includes(r.status)) { assert.equal(r.value,null);return; }
  assert(r.value!=null);
  if(r.authority==='aggregator') assert(![verified,measured].includes(r.status));
  if(r.status===measured) {
    assert(r.authority==='independent' && label(r.method) && label(r.conditions)
      && positive(r.samples) && label(r.unit) && money(r.value));
  }
  if(r.field.startsWith('rate.')) {
    assert(r.endpoint!=='model' && money(r.value) && r.currency==='USD' && label(r.unit) && label(r.condition));
    if(r.field==='rate.storage') assert(['token-million-hour','GB-hour','GB-day'].includes(r.unit));
  }
  if(['released','deprecated','shutdown','earliestShutdown'].includes(r.field)) assert(date(r.value));
  if(['context','outputLimit'].includes(r.field)) assert(positive(r.value));
  if(r.field.startsWith('benchmark.')) assert(label(r.method) && label(r.conditions) && label(r.unit));
}
export function assess(rows,asOf) {
  const groups=new Map(), seen=new Set();
  for(const r of rows){
    validate(r,asOf);
    const key=identity(r), id=JSON.stringify([key,r.source,r.checked]);
    assert(!seen.has(id),'duplicate assertion');seen.add(id);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  return [...groups.values()].flatMap(group=>{
    const latest=group.map(r=>r.checked).sort().at(-1);
    const competing=new Set(group.filter(r=>r.checked===latest).map(r=>JSON.stringify(r.value))).size>1;
    return group.map(r=>({...r,status:r.checked!==latest?stale:competing?conflict:r.status}));
  });
}
export function expired(checked,asOf,days){
  assert(date(asOf) && positive(days));
  return !date(checked) || checked>asOf || (Date.parse(asOf)-Date.parse(checked))>days*86400000;
}
// Compare two field ledger exports, retaining removals and the old evidence pointer.
export function changes(previous,current){
  function index(rows){
    const map=new Map();
    for(const r of rows){
      const key=JSON.stringify([identity(r),r.source]);
      if(!map.has(key) || map.get(key).checked<r.checked)map.set(key,r);
    }
    return map;
  }
  const a=index(previous), b=index(current);
  return [...new Set([...a.keys(),...b.keys()])].flatMap(key=>{
    const old=a.get(key)??null, now=b.get(key)??null;
    return !old || !now || JSON.stringify(old.value)!==JSON.stringify(now.value) || old.status!==now.status
      ? [{old,now}] : [];
  });
}
