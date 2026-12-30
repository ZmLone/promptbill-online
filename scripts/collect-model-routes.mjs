// Offline import: feed = OpenRouter /api/v1/models. Optional details[id] = /models/{id}/endpoints data.endpoints.
// Keep the source tariff strings (USD per native unit). A listing is never a direct-provider quote.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const [file, observed, target] = process.argv.slice(2);
const json = f => JSON.parse(readFileSync(f,'utf8'));
assert(file && target && /^\d{4}-\d{2}-\d{2}$/.test(observed), 'Supply feed JSON, observation day and a NEW filename');
assert.equal(new Date(observed).toISOString().slice(0,10), observed);
const {data, details = {}, total_count: total} = json(file);
if(total !== undefined) assert.equal(total, data.length, 'Incomplete feed');
const mapping = json('src/data/modelProfiles/router-ids.json');
const listings = new Map(data.map(m=>[m.id,m]));
assert.equal(listings.size, data.length);
assert.equal(new Set(Object.values(mapping)).size, Object.keys(mapping).length);
const source = 'https://openrouter.ai/api/v1/models';
const entries = {};
const known = new Set('input_cache_read audio_output web_search completion image_output audio internal_reasoning input_cache_write input_audio_cache prompt request input_cache_write_1h discount image'.split(' '));
const tariff = pricing => {
  const {overrides = [], ...base} = pricing;
  const amounts = values => {
    for (const [field,amount] of Object.entries(values)) {
      assert(known.has(field), 'Unreviewed price or condition: '+field);
      assert(typeof amount==='number' || (typeof amount==='string' && amount.trim()));
      assert(amount !== '' && amount != null && Number.isFinite(Number(amount)), 'Unexpected rate');
    }
    return values;
  };
  let last = -1;
  const bands = overrides.map(({min_prompt_tokens: boundary, utc_days, utc_start, utc_end, ...prices})=>{
    if (utc_days || utc_start != null || utc_end != null) {
      assert(boundary == null && (utc_start == null) === (utc_end == null));
      for (const t of [utc_start, utc_end]) {
        if (t != null) assert(Number.isInteger(t) && t >= 0 && t <= 2359 && t % 100 < 60);
      }
      return {kind:'time', utc_days, utc_start, utc_end, prices:amounts(prices)};
    }
    assert(Number.isSafeInteger(boundary) && boundary > last);
    last = boundary;
    return {kind:'prompt', boundary, prices:amounts(prices)};
  });
  return {base:amounts(base), overrides:bands};
};
for (const [slug,id] of Object.entries(mapping)) {
  const m = listings.get(id);
  assert(m, 'Investigate missing route before replacing snapshot: '+id);
  const batch = listings.get(id + ':batch');
  const router = {
    id, revision:m.canonical_slug, listedUnix:m.created, inputs:m.architecture.input_modalities,
    outputs:m.architecture.output_modalities, tokenizer:m.architecture.tokenizer,
    routerContext:m.context_length, routerOutputLimit:m.top_provider?.max_completion_tokens ?? null,
    parameters:m.supported_parameters, apiPaths:m.endpoints, reasoning:m.reasoning ?? null,
    routerExpiry:m.expiration_date ?? null, reportedCutoff:m.knowledge_cutoff ?? null,
    weightsId:m.hugging_face_id || null, reportedOpenWeight:m.is_open_weight,
    tariff:tariff(m.pricing),
    batch:batch ? {id:batch.id, revision:batch.canonical_slug, tariff:tariff(batch.pricing)} : null
  };
  const routes = (details[id] ?? []).map(e=>{
    assert.equal(e.model_id,id);
    assert(e.tag && e.provider_name);
    const uptimePercent = {day:e.uptime_last_1d, halfHour:e.uptime_last_30m, fiveMinutes:e.uptime_last_5m};
    for(const n of Object.values(uptimePercent)) assert(n == null || (Number.isFinite(n) && n>=0 && n<=100));
    return {host:e.provider_name, tag:e.tag, tier:e.service_tier, statusCode:e.status,
      quantization:e.quantization, context:e.context_length, maxInput:e.max_prompt_tokens,
      maxOutput:e.max_completion_tokens, parameters:e.supported_parameters,
      tariff:tariff(e.pricing), uptimePercent};
  });
  assert.equal(new Set(routes.map(r=>r.tag)).size, routes.length);
  entries[slug] = {router,routes};
}
const snapshot = {observed,source,entries};
writeFileSync(target, JSON.stringify(snapshot,null,1)+'\n',{flag:'wx'});
console.log(Object.keys(entries).length,'listings,',Object.values(entries).flatMap(x=>x.routes).length,'endpoint records');
