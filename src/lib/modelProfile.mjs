// Pure projection for the draft. The route can consume one profile without importing a full snapshot.
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
const amount = n => Number.isFinite(n) && n >= 0;
const count = n => Number.isSafeInteger(n) && n >= 0;
const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
  && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
const secure = s => typeof s === 'string' && /^https:\/\/[^/]+\//.test(s) && !!new URL(s).hostname;
const signature = keys => obj => JSON.stringify(keys.map(key=>obj[key]));
const seriesKey = signature(['host','id','revision','tier','region','currency','unit']);
const speedKey = signature(['host','id','revision','tier','region','metric','unit','percentile',
  'windowMinutes','inputTokens','outputTokens','concurrency','reasoningEffort','method']);

function series(rows, key, valid) {
  const groups = new Map();
  for (const r of rows) {
    requireValue(day(r.date) && secure(r.url) && valid(r), 'Incomplete dated observation');
    const group = key(r);
    requireValue(!JSON.parse(group).some(v=>v == null || v === ''), 'Missing comparison dimension');
    if (!groups.has(group)) groups.set(group, []);
    const points = groups.get(group);
    requireValue(!points.some(p=>p.date===r.date),'Conflicting or duplicate observation day');
    points.push(r);
  }
  return [...groups.values()].filter(points=>points.length>=2)
    .map(points=>({points:points.sort((a,b)=>a.date.localeCompare(b.date))}));
}
export function priceSeries(rows) {
  return series(rows,seriesKey,r=>amount(r.input) && amount(r.output));
}
export function performanceSeries(rows) {
  return series(rows,speedKey,r=>amount(r.value) && count(r.sampleCount) && r.sampleCount>0
    && ['p50','p90','p95','p99'].includes(r.percentile)
    && count(r.inputTokens) && count(r.outputTokens) && count(r.concurrency) && r.concurrency>0
    && count(r.windowMinutes) && r.windowMinutes>0
    && ({ttft:'ms',latency:'ms',throughput:'tokens/s'})[r.metric]===r.unit);
}

function validateBands(bands) {
  requireValue(Array.isArray(bands) && bands[0]?.above===0,'Missing base price');
  for(const [i,b] of bands.entries()) {
    requireValue(count(b.above) && (!i || b.above>bands[i-1].above),'Unordered price boundaries');
    requireValue(b.inclusive===undefined || typeof b.inclusive==='boolean','Invalid band inclusivity');
    requireValue(amount(b.input) && amount(b.output) && (b.read===undefined || amount(b.read))
      && Object.values(b.writes ?? {}).every(amount),'Incomplete prices');
  }
}

// A historical estimate at the observation date, for standard or explicitly listed batch text rates.
// Input includes reads and writes. Output includes any separately counted reasoning tokens.
// Unit prices are complete replacement rates. A write does not incur uncached input a second time.
export function quoteText(profile, request) {
  const {input,output,calls=1,reads=0,writes=0,ttl,mode='standard',asOf=profile.observed} = request;
  const {direct:d} = profile;
  requireValue(d?.quote && ['standard','batch'].includes(mode),'Unsupported text quote');
  requireValue(day(asOf),'Invalid quote date');
  requireValue(!profile.identityReview,'Unresolved identity');
  requireValue(!profile.shutdown || profile.shutdown.date > asOf,'Retired API');
  requireValue([input,output,calls,reads,writes].every(count) && input>0 && calls>0 && reads+writes<=input,
    'Invalid token or call count');
  requireValue(output<=d.outputLimit && input+output<=d.context,'Request exceeds published limits');
  const activeSchedule=d.quote.scheduledQuotes?.find(s=>s.effectiveFrom<=asOf && (!s.until || asOf<=s.until));
  const bands=activeSchedule ? activeSchedule[mode] : d.quote[mode];
  validateBands(bands);
  const band=bands.filter(b=>b.inclusive ? input>=b.above : input>b.above).at(-1);
  const writeRate=Object.hasOwn(band.writes ?? {},ttl) ? band.writes[ttl] : null;
  requireValue(!reads || amount(band.read),'Unverified cache read rate');
  requireValue(!writes || amount(writeRate),'Unverified cache duration');
  const cost=(units,rate)=> units ? units*rate*calls/1e6 : 0;
  const parts={
    input:cost(input-reads-writes,band.input), cacheRead:cost(reads,band.read),
    cacheWrite:cost(writes,writeRate), output:cost(output,band.output)
  };
  const next=bands.find(b=>b.inclusive ? b.above>input : b.above>=input);
  const total=Object.values(parts).reduce((sum,n)=>sum+n,0);
  requireValue(amount(total),'Invalid charge');
  return {parts,total,perCall:total/calls,mode,above:band.above,
    nextTierStartsAt:next ? (next.inclusive ? next.above : next.above+1) : null,
    scope:'Direct API text only, excluding tools, storage, taxes and other fees',
    asOf, url:activeSchedule ? activeSchedule.url : d.quote.url};
}

// Price a single explicitly selected line. Bundled and alternative offers must never be summed implicitly.
export function quoteUnit(profile,index,quantity) {
  const rate=profile.unitOffers?.find(r=>r.index===index);
  requireValue(rate && count(quantity) && quantity>0,'Choose an offer and whole billed units');
  requireValue(rate.from<=profile.observed && (!rate.until || profile.observed<=rate.until),'Inactive rate');
  requireValue(!profile.shutdown || profile.shutdown.date>profile.observed,'Retired API');
  const scale=rate.unit.startsWith('per_1m_') ? 1e6 : 1;
  return {charge:quantity*rate.amount/scale, unit:rate.unit, metric:rate.metric, tier:rate.tier,
    conditions:rate.conditions, asOf:profile.observed, url:rate.source};
}

export function buildProfile(model, primary, feed) {
  const {slug,modality}=model;
  requireValue(day(primary.observed) && primary.observed===feed.observed && secure(feed.source),'Inconsistent evidence dates');
  const observed=primary.observed;
  const {unitRates=[],observations=[],measurements=[],...facts}=primary.entries[slug] ?? {};
  const {direct,release,shutdown,evaluations=[],independentBenchmarks=[]}=facts;
  for(const item of [direct,release,shutdown,facts.decisionRate,facts.priceFloors,facts.routeReview,facts.earliestShutdown,facts.redirect,facts.availability,facts.license,direct?.quote,...evaluations]){
    if(item) requireValue(secure(item.url),'Missing reference for '+slug);
  }
  if (release) requireValue(release.date===model.releaseDate && day(release.date) && release.date<=observed,'Bad release date');
  if (facts.earliestShutdown) requireValue(day(facts.earliestShutdown.date),'Invalid earliest shutdown');
  if (facts.redirect?.effective) requireValue(day(facts.redirect.effective),'Invalid alias date');
  if (shutdown) requireValue(day(shutdown.date),'Bad shutdown date');
  if (direct) {
    requireValue(direct.apiId && count(direct.context) && direct.context>0,'Invalid API specification');
    if (direct.outputLimitMode!==undefined) {
      requireValue(['fixed','shared_with_context','not_applicable','unknown'].includes(direct.outputLimitMode),'Invalid outputLimitMode');
      if (direct.outputLimitMode==='not_applicable') requireValue(direct.outputLimit==null,'Non-applicable output limit must be null');
    }
    if (direct.outputLimit!=null) requireValue(count(direct.outputLimit) && direct.outputLimit>0
      && direct.outputLimit<=direct.context,'Invalid output limit');
    if(direct.example) requireValue(direct.example.body.model===direct.apiId
      && secure(direct.example.documentation),'Mismatched example');
    if(direct.timeWindows!==undefined){
      requireValue(Array.isArray(direct.timeWindows),'Invalid timeWindows');
      for(const w of direct.timeWindows){
        requireValue(typeof w?.name==='string' && w.name.trim() && Array.isArray(w.utcRanges) && w.utcRanges.length>0
          && w.utcRanges.every(r=>typeof r==='string' && r.trim()) && typeof w.days==='string' && w.days.trim() && secure(w.url),
          'Incomplete timeWindow');
      }
    }
    if(direct.regionalOffers!==undefined){
      requireValue(Array.isArray(direct.regionalOffers),'Invalid regionalOffers');
      for(const o of direct.regionalOffers){
        requireValue(typeof o?.region==='string' && o.region.trim() && o.currency==='USD' && amount(o.input) && amount(o.output)
          && (o.read===undefined || amount(o.read)) && secure(o.url),'Incomplete regionalOffer');
      }
    }
    if(direct.deprecatedParameters!==undefined){
      requireValue(Array.isArray(direct.deprecatedParameters),'Invalid deprecatedParameters');
      for(const p of direct.deprecatedParameters){
        requireValue(Array.isArray(p?.parameters) && p.parameters.length>0 && day(p.effectiveDate)
          && typeof p.behavior==='string' && p.behavior.trim() && secure(p.url),'Incomplete deprecatedParameter');
      }
    }
    if(direct.quote){
      requireValue(modality==='text' && direct.quote.currency==='USD' && direct.quote.unit==='1M text tokens'
        && direct.quote.scope==='whole request' && direct.outputLimit>0,'Incompatible pricing type');
      validateBands(direct.quote.standard);
      if(direct.quote.batch) validateBands(direct.quote.batch);
      if(direct.quote.scheduledQuotes!==undefined){
        requireValue(Array.isArray(direct.quote.scheduledQuotes),'Invalid scheduledQuotes');
        for(const s of direct.quote.scheduledQuotes){
          requireValue(day(s?.effectiveFrom) && (!s.until || day(s.until)) && secure(s.url),'Incomplete scheduledQuote');
          validateBands(s.standard);
          if(s.batch) validateBands(s.batch);
        }
      }
    }
  }
  for (const e of evaluations) requireValue(e.name && e.method && e.reportedBy && day(e.date)
    && e.date<=observed && e.unit==='percent' && amount(e.value) && e.value<=100,'Incomplete evaluation');
  if (facts.independentBenchmarks!==undefined){
    requireValue(Array.isArray(independentBenchmarks),'Invalid independentBenchmarks');
    for (const b of independentBenchmarks){
      requireValue(b?.name && b.method && b.conditions && b.reportedBy && count(b.samples) && b.samples>0
        && day(b.date) && b.date<=observed && amount(b.value) && b.unit && secure(b.url),'Incomplete independentBenchmark');
    }
  }
  const unitOffers=unitRates.map(r=>{
    const raw=model.structuredRates?.[r.index];
    requireValue(raw && raw.metric===r.metric && raw.unit===r.unit && raw.currency==='USD'
      && raw.amountUsd===r.amount && raw.pricingTier===r.tier && amount(r.amount)
      && raw.sourceUrl===r.source && secure(r.source),'Offer changed, review '+slug);
    requireValue((!raw.effectiveDate || day(raw.effectiveDate)) && (!r.until || day(r.until)),'Invalid rate date');
    return {...r,from:raw.effectiveDate ?? observed,until:r.until ?? null,conditions:raw.conditions};
  });
  const listing=feed.entries[slug];
  const profile={slug,modality,observed,...facts,unitOffers,
    histories:priceSeries(observations),performanceSeries:performanceSeries(measurements)};
  if (listing) {
    const {router,routes}=listing;
    requireValue(router.id && router.revision && Array.isArray(routes),'Missing router identity');
    profile.router={...router,url:feed.source};
    // Status, a rate and a technical limit are separate assertions. Quarantine conflicts at field level.
    profile.routes=routes.map(r=>({
      ...r, observed,
      review:[
        ...(r.statusCode !== 0 ? ['provider_status'] : []),
        ...(r.maxOutput>0 && direct?.outputLimit && r.maxOutput>direct.outputLimit &&
          !direct.longDecodeLimit ? ['exceeds_direct_output'] : []),
        ...(r.maxOutput>r.context && r.context>0 ? ['exceeds_route_context'] : []),
        ...(Object.values(r.tariff.base).some(v=>Number(v)<0) ? ['variable_rate'] : [])
      ]
    }));
    if (Object.values(router.tariff.base).some(v=>Number(v)<0)) profile.router.variableRate=true;
    if(routes.length) profile.routeSource=feed.source+'/'+router.id+'/endpoints';
    // Compare only like-for-like router base prices. Never substitute them into direct charges.
    const legacy=model.hostingEndpoints.find(e=>e.host==='OpenRouter');
    const changes=[];
    if(legacy && model.pricingUnit==='per_1m_tokens') {
      for(const [key,field] of [['prompt','inputPer1M'],['completion','outputPer1M'],['input_cache_read','cachedInputPer1M']]){
        const raw=router.tariff.base[key];
        if (raw==null || Number(raw)<0 || !amount(legacy[field])) continue;
        const latest=Number((Number(raw)*1e6).toFixed(9));
        if(Math.abs(latest-legacy[field])>1e-7) changes.push({field,prior:legacy[field],observed:latest});
      }
    }
    profile.routerDifferences=changes;
  }
  return profile;
}

// Text bill comparison is a scenario only. Do not turn it into quality ranking or a global recommendation.
export function compareTextCosts(profiles,request,required={}) {
  const priced=[], excluded=[];
  for (const p of profiles) {
    if (p.modality!=='text') continue;
    if(required.input && required.input!=='text') {
      excluded.push({slug:p.slug,reason:'Use native modality pricing'});
      continue;
    }
    const d=p.direct;
    if (!d?.quote || p.shutdown || p.redirect || p.identityReview || p.availability?.status!=='Active') {
      excluded.push({slug:p.slug,reason:'Requires reviewed current availability and direct pricing'});
      continue;
    }
    if ((required.tools && !d.tools) || (required.jsonSchema && !d.jsonSchema)
       || (required.input && !d.inputs?.includes(required.input))) {
      excluded.push({slug:p.slug,reason:'Required capability is unconfirmed'});
      continue;
    }
    try {
      const bill=quoteText(p,request);
      priced.push({slug:p.slug,...bill});
    } catch(error) {
      excluded.push({slug:p.slug,reason:error.message});
    }
  }
  requireValue(new Set(priced.map(p=>p.asOf)).size<=1,'Different observation dates');
  return {priced:priced.sort((a,b)=>a.total-b.total),excluded};
}
