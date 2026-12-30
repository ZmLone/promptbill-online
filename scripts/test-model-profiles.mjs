import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {quoteText,quoteUnit,priceSeries,performanceSeries,compareTextCosts,buildProfile} from '../src/lib/modelProfile.mjs';
import {calculateModelCost} from '../src/lib/pricingEngine.ts';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const d=read('node_modules/.cache/model-review/_audit.json');
const models=read('src/data/models.json');
const values=Object.values(d);
const haiku=d['claude-haiku-5-5'], mini=d['gpt-4-1-mini'], astra=d['gpt-6-3-astra'];
const ask={input:100000,output:1000,calls:3000};
const close=(a,b,tolerance=1e-9)=>assert(Math.abs(a-b)<=tolerance, a+' vs '+b);
test('exactly one profile per source slug, never an inferred rank or latency',()=>{
  assert.equal(values.length,models.length);
  for (const m of models) {
    const p=d[m.slug];
    assert.equal(p.slug,m.slug);
    assert(!('score' in p || 'tokPerSec' in p || 'rank' in p));
    assert.deepEqual(p.performanceSeries,[]);
    if (p.direct?.example) assert.equal(p.direct.example.body.model,p.direct.apiId);
  }
});
test('quote each reviewed direct rate through independent pricing paths',()=>{
  let cases=0;
  for (const m of models) {
    const p=d[m.slug];
    if(!p.direct?.quote) continue;
    if(p.identityReview) {
      assert.throws(()=>quoteText(p,ask));
      continue;
    }
    for (const input of [1,100000,100001,272000,272001]) for(const cache of [0,100]){
      if(input+1000>p.direct.context) continue;
      if(cache && p.direct.quote.standard[0].read===undefined) {
        assert.throws(()=>quoteText(p,{...ask,input,reads:input}));
        continue;
      }
      const a=quoteText(p,{...ask,input,reads:input*cache/100});
      const b=calculateModelCost(m,{inputTokensPerCall:input,outputTokensPerCall:1000,callsPerDay:100,
        cacheHitPercent:cache,batchPercent:0});
      close(a.total,b.monthlyTotalCost,0.00006);
      cases++;
    }
  }
  assert(cases>250);
  console.log('Direct cost comparisons', cases);
});
test('full-request tiers, exact thresholds and explicit batch prices',()=>{
  close(quoteText(haiku,ask).total,31.5);
  assert.equal(quoteText(haiku,ask).nextTierStartsAt,100001);
  close(quoteText(haiku,{...ask,input:100001}).total,157.5015);
  close(quoteText(haiku,{...ask,mode:'batch'}).total,15.75);
  close(quoteText(astra,{input:272000,output:1000}).total,2.216);
  close(quoteText(astra,{input:272001,output:1000}).total,4.412016);
});
test('no double count of reads or writes, explicit TTL',()=>{
  close(quoteText(haiku,{input:1000,reads:500,writes:200,ttl:'5m',output:0}).total,0.00006);
  close(quoteText(haiku,{input:1000,reads:500,writes:200,ttl:'1h',output:0}).total,0.000075);
  assert.throws(()=>quoteText(haiku,{...ask,mode:'batch',reads:50}));
  assert.throws(()=>quoteText(haiku,{...ask,writes:10,ttl:'12h'}));
});
test('no silent fallback on invalid quantities or unsupported modes',()=>{
  for(const patch of [{input:0},{calls:0},{reads:100001},{reads:99999,writes:2},{input:2.5},
    {output:128001},{output:-1},{input:1000000},{calls:Infinity},{mode:'priority'}])
    assert.throws(()=>quoteText(haiku,{...ask,...patch}));
  assert.throws(()=>quoteText(d['text-embedding-3-small'],ask));
  assert.throws(()=>quoteText({...mini,observed:'2027-01-14'},ask));
});
test('host-specific output limits remain separate from developer specification',()=>{
  assert.equal(mini.direct.outputLimit,32768);
  const azure=mini.routes.find(r=>r.host==='Azure');
  assert(azure.review.includes('exceeds_direct_output'));
  assert.throws(()=>quoteText(mini,{...ask,output:32769}));
  assert.equal(mini.direct.snapshot,'gpt-4.1-mini-2025-04-14');
  assert.equal(mini.shutdown.replacementId,'gpt-6-luna');
});
test('host variation and rolling aliases never silently replace a direct quote',()=>{
  assert.deepEqual(haiku.routerDifferences,[]);
  const sample=structuredClone(models.find(m=>m.slug===haiku.slug));
  sample.hostingEndpoints.find(e=>e.host==='OpenRouter').cachedInputPer1M=0.05;
  const replay=buildProfile(sample,read('src/data/modelProfiles/direct-2026-12-29.json'),
    read('src/data/modelProfiles/router-2026-12-29.json'));
  assert.equal(replay.routerDifferences[0].observed,0.01);
  assert.equal(replay.routerDifferences[0].prior,0.05);
  assert.equal(haiku.direct.quote.standard[0].read,0.01);
  assert.equal(d['gemini-4-argon'].redirect.replacementId,'gemini-4-carbon');
  assert(!d['gemini-4-argon'].shutdown);
  assert(!d['gemini-embedding-001'].shutdown);
  assert.equal(d['gemini-embedding-001'].earliestShutdown.date,'2028-05-14');
  assert.equal(d['cohere-command-r7b'].identityReview,'command-r7b-12-2024');
  assert.equal(d['auto'].router.variableRate,true);
});
test('conditional prices, precision and source lineage survive projection',()=>{
  assert.deepEqual(d['qwen3-7-flash'].router.tariff.overrides.map(x=>x.boundary),[32000,256000]);
  assert.equal(d['minimax-m3-1-flash'].router.tariff.overrides[0].kind,'time');
  assert.equal(haiku.router.batch.id,'anthropic/claude-haiku-5.5:batch');
  assert.equal(d['kilo-minimax-minimax-m4'].gateway.listing,'minimax/minimax-m4');
  assert.equal(d['glm-4-5'].inactiveRoute.host,'OpenRouter');
});
test('media and embedding line items use native quantities and effective dates',()=>{
  close(quoteUnit(d['text-embedding-3-large'],0,1000000).charge,0.13);
  close(quoteUnit(d['runway-gen-4-turbo'],0,10).charge,0.5);
  close(quoteUnit(d['flux-1-1-pro'],1,5).charge,0.3);
  close(quoteUnit(d['deepgram-aura-2'],0,1000).charge,0.03);
  const tts=d['gemini-3-8-flash-tts'];
  assert.throws(()=>quoteUnit(tts,2,1000));
  assert.throws(()=>quoteUnit({...tts,observed:'2027-01-01'},0,1000));
  close(quoteUnit({...tts,observed:'2027-01-01'},2,1000000).charge,1);
});
test('same revision and host required for price charts',()=>{
  const [a,b]=d['deepseek-v3-2'].histories[0].points;
  assert.equal(priceSeries([b,a])[0].points[0].date,a.date);
  for(const key of ['host','tier','region','currency','id','unit','revision'])
    assert.equal(priceSeries([a,{...b,[key]:'other'}]).length,0);
  assert.throws(()=>priceSeries([a,a]));
  assert.throws(()=>priceSeries([{...a,url:null}]));
});
test('synthetic performance fixtures require compatible method and sufficient fields',()=>{
  const a={...d['deepseek-v3-2'].histories[0].points[0],metric:'ttft',unit:'ms',value:200,sampleCount:100,
    percentile:'p50',windowMinutes:30,inputTokens:1000,outputTokens:50,concurrency:1,reasoningEffort:'none',method:'test fixture'};
  const b={...a,date:'2026-12-06'};
  assert.equal(performanceSeries([a,b]).length,1);
  assert.equal(performanceSeries([a,{...b,percentile:'p95'}]).length,0);
  assert.throws(()=>performanceSeries([{...a,sampleCount:0}]));
});
test('comparison excludes unknowns, incompatible features and sunsets',()=>{
  const {priced,excluded}=compareTextCosts([haiku,mini,d['claude-opus-5-5']],ask,{tools:true});
  assert.equal(priced[0].slug,haiku.slug);
  assert.equal(excluded[0].slug,mini.slug);
  assert.equal(compareTextCosts([haiku],ask,{jsonSchema:true}).priced.length,0);
});
test('reject stale references and changed native rates',()=>{
  const a=read('src/data/modelProfiles/direct-2026-12-29.json');
  const r=read('src/data/modelProfiles/router-2026-12-29.json');
  const model=models.find(m=>m.slug==='text-embedding-3-small');
  assert.throws(()=>buildProfile(model,a,{...r,observed:'2020-01-01'}));
  model.structuredRates[0].amountUsd=42;
  assert.throws(()=>buildProfile(model,a,r));
});

test('reconciled rates, batch arithmetic and segregated history',()=>{
  for(const m of models){
    const p=d[m.slug];
    assert.equal(p.routerDifferences?.length??0,0,m.slug);
    assert(new Set((m.priceHistory??[]).map(h=>h.host)).size<=1,m.slug);
    for(const a of [m,...m.hostingEndpoints]){
      for(const k of ['Input','Output']){
        const b=a['batch'+k+'PricePer1M'],price=a[k.toLowerCase()+'Per1M'];
        if([price,b,a.batchDiscount].every(Number.isFinite))close(price*(1-a.batchDiscount),b,1e-7);
      }
      if(a.host==='OpenRouter' && p.router && a.modelId===p.router.id && p.router.batch && a.lastVerified===p.observed){
        if(a.batchInputPricePer1M!=null)close(a.batchInputPricePer1M,1e6*Number(p.router.batch.tariff.base.prompt));
        if(a.batchOutputPricePer1M!=null)close(a.batchOutputPricePer1M,1e6*Number(p.router.batch.tariff.base.completion));
      }
    }
  }
});

test('Stage 9E.3 shared identities, gateway coverage, Cohere fixes and BFL unit offers',()=>{
  const unbacked=models.filter(m=>{
    const p=d[m.slug];
    return !p.direct && !p.router && !p.gateway && !p.inactiveRoute && !(p.unitOffers?.length) && !p.release && !p.shutdown && !p.availability;
  });
  assert.equal(unbacked.length,0,'Unbacked slugs remain: '+unbacked.map(m=>m.slug).join(','));
  close(quoteText(d['command-r-08-2024'],{input:100000,output:1000,calls:3000}).total,46.8);
  assert.equal(d['command-a-plus'].direct.context,128000);
  assert.equal(d['command-a-plus'].direct.outputLimit,64000);
  assert.equal(d['qwen-3-7-flash'].direct.outputLimit,131072);
  assert.throws(()=>quoteText(d['qwen-3-7-flash'],ask));
  assert.throws(()=>quoteText(d['cohere-command-r7b'],ask));
  assert.equal(d['venice-amazon-ergo-1-0'].gateway.blob,'13e34d8cd9b7618a7071a76d74bed8c97468d860');
  assert.equal(d['vercel-stealth-tinsel-alpha'].inactiveRoute.inactiveSince,'2026-12-08');
  assert.equal(d['openrouter-google-gemini-hydrogen-latest'].inactiveRoute.inactiveSince,'2026-12-19');
  close(quoteUnit(d['flux-3-1-image'],0,10).charge,0.15);
  close(quoteUnit(d['flux-2-pro'],1,4).charge,0.18);
});

test('Stage 9E.4 DeepSeek, xAI, Google Gemini and Mistral direct specs and lifecycle',()=>{
  assert.equal(d['deepseek-v4-1-flash'].direct.outputLimit,393216);
  assert.equal(d['deepseek-v4-1-flash'].evaluations.length,5);
  assert.equal(d['deepseek-v4-pro-0813'].availability.status,'Active');
  assert.equal(d['deepseek-v3-2'].license.name,'MIT');
  assert.equal(d['grok-4-7'].direct.context,500000);
  assert.equal(d['grok-4-7'].release.date,'2026-09-21');
  close(quoteText(d['gemini-4-carbon'],{...ask,mode:'batch'}).total,630);
  close(quoteText(d['gemini-3-8-flash'],ask).total,236.25);
  close(quoteText(d['gemini-3-1-flash-lite'],ask).total,79.5);
  close(quoteText(d['gemini-2-5-flash-lite'],ask).total,31.2);
  assert.equal(d['gemini-omni-1-2-flash'].direct.context,131072);
  assert.equal(d['mistral-large-4-0'].license.name,'Mistral Ecosystem Open Weight License');
  assert.equal(d['mistral-small-2603'].license.name,'Apache-2.0');
  assert.equal(d['codestral-2508'].shutdown.date,'2026-12-31');
  assert.equal(d['devstral-2512'].shutdown.date,'2026-07-31');
});

test('Stage 9E.5 Anthropic earliest shutdowns, open-weight licenses and Alibaba/Z.ai/MiniMax/Kimi direct specs',()=>{
  assert.equal(d['claude-fable-5-2'].earliestShutdown.date,'2027-11-09');
  assert.equal(d['claude-haiku-5-5'].earliestShutdown.date,'2027-10-07');
  assert.equal(d['claude-opus-4-5'].shutdown.replacementId,'claude-opus-5-6');
  assert.equal(d['gemma-4-31b-it'].license.name,'Apache-2.0');
  assert.equal(d['gemma-4-31b-it'].release.date,'2026-04-02');
  assert.equal(d['gemma-3-27b-it'].license.name,'Gemma Terms of Use');
  assert.equal(d['llama-4-maverick'].license.name,'Llama 4 Community License');
  assert.equal(d['llama-4-maverick'].release.date,'2025-04-05');
  assert.equal(d['llama-3-3-70b-instruct'].license.name,'Llama 3.3 Community License');
  assert.equal(d['qwen4-max'].direct.outputLimit,131072);
  close(quoteText(d['qwen4-max'],ask).total,463.5);
  close(quoteText(d['qwen3-8-flash'],ask).total,46.41);
  assert.equal(d['qwen3-6-35b-a3b'].license.name,'Apache-2.0');
  close(quoteText(d['glm-5-4'],ask).total,433.2);
  assert.equal(d['glm-4-5'].license.name,'MIT');
  assert.equal(d['minimax-m4'].direct.context,1000000);
  assert.equal(d['kimi-k3'].license.name,'Kimi K3 License');
  assert.equal(d['kimi-k2-7-code'].availability.status,'Deprecated');
});

test('Stage 9E.7 schema expansions, scheduled quotes, inclusive bands and six promoted models',()=>{
  for(const slug of ['claude-opus-5-6','claude-sonnet-5-6','gemini-helium','mistral-5-flash','mistral-5-nano','kimi-k3-2-flash']){
    assert(d[slug]?.direct?.quote, 'Missing direct quote on '+slug);
  }
  close(quoteText(d['claude-opus-5-6'],ask).total,1260);
  close(quoteText(d['claude-sonnet-5-6'],ask).total,630);
  close(quoteText(d['gemini-helium'],ask).total,472.5);
  close(quoteText(d['gemini-helium'],{...ask,mode:'batch'}).total,236.25);
  close(quoteText(d['mistral-5-flash'],ask).total,64.8);
  close(quoteText(d['mistral-5-nano'],ask).total,32.4);
  close(quoteText(d['kimi-k3-2-flash'],ask).total,93.6);
  // Scheduled future quote switch on gemini-3-8-flash (2026-12-29 vs 2027-01-01)
  close(quoteText(d['gemini-3-8-flash'],ask).total,236.25);
  close(quoteText(d['gemini-3-8-flash'],{...ask,asOf:'2027-01-01'}).total,472.5);
  // Inclusive band boundary test
  const incProfile=structuredClone(d['claude-opus-5-6']);
  incProfile.direct.quote.standard=[
    {above:0,input:2,output:6},
    {above:200000,inclusive:true,input:4,output:12}
  ];
  assert.equal(quoteText(incProfile,{input:199999,output:0}).nextTierStartsAt,200000);
  close(quoteText(incProfile,{input:200000,output:0}).total,0.8);
  // Time windows, regional offers, outputLimitMode, deprecatedParameters and vendor evaluations
  assert.equal(d['deepseek-v4-1-flash'].direct.timeWindows.length,2);
  assert.equal(d['qwen4-max'].direct.regionalOffers.length,2);
  assert.equal(d['glm-5-4'].direct.regionalOffers[0].read,0.18);
  assert.equal(d['grok-4-7'].direct.outputLimitMode,'shared_with_context');
  assert.equal(d['liquid-d1-3-ultra'].direct.outputLimitMode,'not_applicable');
  assert.equal(d['liquid-d1-3-ultra'].direct.outputLimit,null);
  assert.equal(d['claude-opus-5-6'].direct.deprecatedParameters[0].effectiveDate,'2026-12-21');
  assert.equal(d['gemini-helium'].evaluations.length,10);
  assert.equal(d['kimi-k3-2-flash'].evaluations.length,9);
  assert.equal(d['grok-4-5'].evaluations.length,5);
});




