import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validate,assess,expired,changes,verified,measured,stale,conflict} from './field-evidence.mjs';
const day='2026-12-29';
const row={slug:'test',version:'r1',endpoint:'host',field:'rate.storage',value:1,unit:'token-million-hour',
  currency:'USD',condition:'paid',source:'https://example.org/price',checked:day,authority:'host',status:verified,rights:'internal'};
test('storage has explicit dimensions, billing condition and endpoint',()=>{
  validate(row,day);
  for(const patch of [{value:-1},{unit:'tokens'},{endpoint:'model'},{condition:''},{authority:'aggregator'},{checked:'2026-02-30'}])
    assert.throws(()=>validate({...row,...patch},day));
});
test('independent observations need method, conditions and sample count',()=>{
  const r={...row,field:'latency',unit:'ms',authority:'independent',status:measured};
  assert.throws(()=>validate(r,day));
  validate({...r,conditions:'serial test fixture',method:'median',samples:10},day);
});
test('changes include removals, additions and superseded facts',()=>{
  const old={...row,checked:'2026-12-28',value:2};
  assert.equal(assess([row,old],day)[1].status,stale);
  assert.deepEqual(changes([old],[row]),[{old,now:row}]);
  assert.equal(changes([old],[{...row,version:'r2'}]).length,2);
  assert(expired(old.checked,'2027-01-10',7));
  assert(!expired(old.checked,day,7));
});
test('disputes are scoped and old observations survive',()=>{
  assert.throws(()=>assess([row,row],day));
  const other={...row,source:'https://example.org/terms',value:3};
  assert(assess([row,other],day).every(r=>r.status===conflict));
  assert(assess([row,{...other,endpoint:'other'}],day).every(r=>r.status===verified));
});
