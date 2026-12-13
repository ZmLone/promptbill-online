import type { CatalogModel } from './catalog';
import { catalogLifecycleStatus, isActivelyTrackedModel } from './catalogClient';
import type { FieldProvenance } from './liveRegistryBridge';
import { modelSupportsModality } from './modelTypes';

export type LlmSelectorModel = Pick<
  CatalogModel,
  | 'id'
  | 'slug'
  | 'rank'
  | 'name'
  | 'modality'
  | 'modalities'
  | 'pricingUnit'
  | 'provider'
  | 'family'
  | 'license'
  | 'score'
  | 'qualityScore'
  | 'inputPer1M'
  | 'cachedInputPer1M'
  | 'cacheWritePer1M'
  | 'outputPer1M'
  | 'batchDiscount'
  | 'longContextMultiplierInput'
  | 'longContextMultiplierOutput'
  | 'longContextThresholdTokens'
  | 'contextWindow'
  | 'tokPerSec'
  | 'co'
  | 're'
  | 'ag'
  | 'mm'
  | 'kn'
  | 'ml'
  | 'if'
  | 'ma'
  | 'elo'
  | 'notes'
  | 'licenseLabel'
  | 'isNonGenerative'
  | 'bestFor'
> & {
  benchmarkProvenance: Pick<FieldProvenance, 'status'>;
  speedProvenance: Pick<FieldProvenance, 'status'>;
};

export function buildLlmSelectorData(models: CatalogModel[]): LlmSelectorModel[] {
  return models.filter(isActivelyTrackedModel).map((model) => ({
    id: model.id,
    slug: model.slug,
    rank: model.rank,
    name: model.name,
    modality: model.modality,
    modalities: model.modalities,
    pricingUnit: model.pricingUnit,
    provider: model.provider,
    family: model.family,
    license: model.license,
    score: model.score,
    qualityScore: model.qualityScore,
    inputPer1M: model.inputPer1M,
    cachedInputPer1M: model.cachedInputPer1M,
    cacheWritePer1M: model.cacheWritePer1M,
    outputPer1M: model.outputPer1M,
    batchDiscount: model.batchDiscount,
    longContextMultiplierInput: model.longContextMultiplierInput,
    longContextMultiplierOutput: model.longContextMultiplierOutput,
    longContextThresholdTokens: model.longContextThresholdTokens,
    contextWindow: model.contextWindow,
    tokPerSec: model.tokPerSec,
    co: model.co,
    re: model.re,
    ag: model.ag,
    mm: model.mm,
    kn: model.kn,
    ml: model.ml,
    if: model.if,
    ma: model.ma,
    elo: model.elo,
    notes: model.notes,
    licenseLabel: model.licenseLabel,
    isNonGenerative: model.isNonGenerative,
    bestFor: model.bestFor,
    benchmarkProvenance: { status: model.benchmarkProvenance.status },
    speedProvenance: { status: model.speedProvenance.status },
  }));
}

/* --- Natural-language recommendation engine --- */
export interface MatchableModel {
  slug: string; name: string | null; provider: string | null;
  modality?: string | null; modalities?: unknown;
  license?: string | null; licenseLabel?: string | null; openWeight?: boolean | null;
  score?: number | null; elo?: number | null;
  inputPer1M?: number | null; outputPer1M?: number | null; cachedInputPer1M?: number | null;
  tokPerSec?: number | null; contextWindow?: string | null;
  co?: number | null; re?: number | null; ag?: number | null; mm?: number | null;
  kn?: number | null; ml?: number | null; if?: number | null; ma?: number | null;
  bestFor?: string | null; notes?: string | null; isNonGenerative?: boolean | null;
  lifecycleStatus?: string | null; evidence?: string | null; tier?: string | null; rank?: number | null;
}
export type RecommendationDomain = 'coding'|'reasoning'|'rag'|'extraction'|'classification'|'agentic'|'vision'|'knowledge'|'math'|'multilingual'|'instruction';
export interface WorkloadConstraints {
  maxPricePer1M: number | null; minContextTokens: number | null; minTokPerSec: number | null; minScore: number | null;
  licenseNeed: 'any'|'open'|'mit'|'apache'; preferOpenWeight: boolean;
  requireMultimodal: 'image'|'video'|'audio'|null; requireNonGenerative: boolean;
  domains: RecommendationDomain[]; intents: string[];
  weights: { quality: number; value: number; speed: number; context: number; domain: number };
}
export interface ModelRecommendation {
  model: MatchableModel; fitScore: number; badge: string;
  domainLabel: string | null; domainScore: number | null;
  reasons: string[]; tradeoffs: string[];
  satisfiesPrice: boolean | null; satisfiesContext: boolean | null;
}
export const MAX_RECOMMENDATIONS = 5;
const DOMAIN_KEY: Record<RecommendationDomain, keyof MatchableModel> = { coding:'co', reasoning:'re', rag:'kn', extraction:'if', classification:'kn', agentic:'ag', vision:'mm', knowledge:'kn', math:'ma', multilingual:'ml', instruction:'if' };
const DOMAIN_LABEL: Record<RecommendationDomain, string> = { coding:'Coding (CO)', reasoning:'Reasoning (RE)', rag:'Knowledge / RAG (KN)', extraction:'Instruction & JSON (IF)', classification:'Knowledge (KN)', agentic:'Agentic (AG)', vision:'Multimodal (MM)', knowledge:'Knowledge (KN)', math:'Math (MA)', multilingual:'Multilingual (ML)', instruction:'Instruction (IF)' };
export function parseContextTokens(ctx: string|number|null|undefined): number {
  if (typeof ctx==='number'&&Number.isFinite(ctx)) return ctx;
  if(!ctx) return 0;
  const m=String(ctx).trim().toUpperCase().replace(/,/g,'').match(/([\d.]+)\s*([KM])?/);
  if(!m) return 0; const n=parseFloat(m[1]); if(!Number.isFinite(n)) return 0;
  return m[2]==='M'?n*1e6:m[2]==='K'?n*1e3:n;
}
export function formatContextTokens(t:number):string{
  if(!t||t<=0) return '—';
  if(t>=1e6){const v=t/1e6;return `${Number.isInteger(v)?v:v.toFixed(2).replace(/0+$/,'').replace(/\.$/,'')}M`;}
  if(t>=1e3) return `${Math.round(t/1e3)}K`;
  return `${Math.round(t)}`;
}
export function isOpenWeightModel(m:MatchableModel):boolean{
  if(m.openWeight===true) return true;
  const raw=String(m.licenseLabel??m.license??'').trim();
  if(!raw||/^n\/?a$/i.test(raw)) return false;
  if(/proprietary|closed/i.test(raw)) return false;
  return /open|apache|\bmit\b|llama|gemma|qwen|deepseek|mistral|weights/i.test(raw);
}
function licenseFamily(m:MatchableModel):string{
  const raw=String(m.licenseLabel??m.license??'').trim(); if(!raw) return 'Unspecified';
  if(/apache/i.test(raw)) return 'Apache 2.0';
  if(/\bmit\b/i.test(raw)) return 'MIT';
  if(/llama/i.test(raw)) return 'Llama Community';
  if(/gemma/i.test(raw)) return 'Gemma Terms';
  if(/qwen/i.test(raw)) return 'Qwen License';
  if(/deepseek/i.test(raw)) return 'DeepSeek License';
  if(/mistral/i.test(raw)) return 'Mistral Research';
  if(/kimi/i.test(raw)) return 'Kimi (Modified MIT)';
  if(/open/i.test(raw)) return 'Open Weights';
  return raw;
}
function blendedPer1M(m:MatchableModel):number|null{
  const a=m.inputPer1M,b=m.outputPer1M;
  // $0 rates are router/placeholder entries, not real prices — treat as unknown.
  return (typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)&&a>0&&b>0)?(3*a+b)/4:null;
}
function fmtMoney(v:number|null|undefined):string{
  if(typeof v!=='number'||!Number.isFinite(v)) return 'N/A';
  if(v>0&&v<0.01) return `$${v.toFixed(4)}`;
  if(v>0&&v<1) return `$${v.toFixed(3).replace(/0$/,'')}`;
  return `$${v.toFixed(2)}`;
}
function cleanBlurb(raw:string|null|undefined):string{
  if(!raw) return '';
  return raw.replace(/#1\s+benchmark\s+score\s*;?\s*/gi,'Top-tier benchmark performance; ').replace(/#1\s+Score\/\$\s+ratio\s*/gi,'Leading Score/$ efficiency ').replace(/#1\s+overall\s*/gi,'Leading ').replace(/;\s*$/g,'').trim();
}

export function parseWorkloadQuery(query:string):WorkloadConstraints{
  const q=` ${String(query||'').toLowerCase()} `;
  const domains:RecommendationDomain[]=[]; const add=(d:RecommendationDomain)=>{if(!domains.includes(d))domains.push(d);};
  if(/\b(coding|code|refactor\w*|debug\w*|typescript|javascript|python|rust|golang|sql|repository|repo\w*|pull request|compiler|unit tests?|full[- ]?stack|backend|frontend|software|program\w*)\b/.test(q)) add('coding');
  if(/\b(reason\w*|math\w*|theorem|proof|logic|legal|contract\w*|complian\w*|audit\w*|research|synthesis|multi[- ]?step|complex|hard|frontier|deep thinking|analysis|analy[sz]\w*)\b/.test(q)) add('reasoning');
  if(/\b(rag|retrieval|ground\w*|citation\w*|knowledge base|semantic search|support (bot|agent|desk)|customer service|q&a|embeddings?|vector)\b/.test(q)) add('rag');
  if(/\b(json|schema|structured output|extract\w*|pars\w*|csv|xml|entity|format\w*|fields?|records?)\b/.test(q)) add('extraction');
  if(/\b(classif\w*|categor\w*|tag\w*|label\w*|route|routing|triage|intent detection|sentiment|moderation)\b/.test(q)) add('classification');
  if(/\b(agent\w*|tool[- ]?(use|call\w*|calling)|function[- ]?call\w*|autonomous|multi[- ]?tool|orchestrat\w*)\b/.test(q)) add('agentic');
  if(/\b(vision|multimodal|image\w*|photo\w*|screenshot\w*|ocr|document understanding)\b/.test(q)) add('vision');
  if(/\b(knowledge|facts?|encyclop\w*|qa|question answering)\b/.test(q)) add('knowledge');
  if(/\b(math\w*|arithmetic|calculation|theorem|quantitative|statistics?|algebra|geometry)\b/.test(q)) add('math');
  if(/\b(multilingual|translation|translate|spanish|french|german|hindi|chinese|arabic|japanese|korean|locali[sz]\w*)\b/.test(q)) add('multilingual');
  if(/\b(follow instructions|instruction|prompt following|system prompt)\b/.test(q)) add('instruction');
  let maxPricePer1M:number|null=null;
  const pm=q.match(/\$?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*1m|per\s*1m|usd|\$|dollars?)/i)||q.match(/(?:under|below|less than|at most|max(?:imum)?|budget(?: of)?|cheaper than|within)\s*\$?\s*(?<![\d.])(\d+(?:\.\d+)?)/i)||q.match(/<=\s*\$?\s*(\d+(?:\.\d+)?)/i)||q.match(/<\s*\$?\s*(\d+(?:\.\d+)?)/i);
  if(pm){const v=parseFloat(pm[1]); if(Number.isFinite(v)&&v>0) maxPricePer1M=v;}
  const costSensitive=maxPricePer1M!==null||/\b(cheap\w*|budget|low[- ]?cost|inexpensive|affordable|bulk|batch|high[- ]?volume|economical|low[- ]?price|price[- ]?sensitive|cost[- ]?effect\w*)\b/.test(q)||domains.includes('classification')||domains.includes('extraction');
  let minContextTokens:number|null=null;
  const strongCtx=q.match(/(\d+(?:\.\d+)?)\s*(m|million|k|thousand)\s*(?:context|window)/i);
  if(strongCtx){const b=parseFloat(strongCtx[1]); minContextTokens=/^m/i.test(strongCtx[2])?b*1e6:b*1e3;}
  if(minContextTokens===null){
    // Bare sizes like "500k" / "1M" — but never the "1M" inside a price
    // ("$2/1M", "per 1M tokens"), which the price regex already claimed.
    for(const m of q.matchAll(/(\d+(?:\.\d+)?)\s*(m|million|k|thousand)\b/g)){
      const prev=q[m.index-1]||' ';
      const after=q.slice(m.index+m[0].length, m.index+m[0].length+14);
      if(prev==='/'||prev==='$') continue;
      if(/^\s+tokens?\b/.test(after)&&!/context|window/.test(after)) continue;
      const b=parseFloat(m[1]); minContextTokens=/^m/i.test(m[2])?b*1e6:b*1e3; break;
    }
  }
  if(minContextTokens===null&&/\b(long[- ]?context|entire codebase|whole repo|monorepo|full codebase|300[- ]?page|contracts?|pdfs?|books?|documents?|transcripts?)\b/.test(q)) minContextTokens=256000;
  let minTokPerSec:number|null=null;
  const sm=q.match(/(?:>|>=|over|above|at least|minimum|min\.?)\s*(\d{2,4})\s*(?:tok(?:ens)?\s*\/\s*s(?:ec)?|tps\b)/i)||q.match(/(\d{2,4})\s*(?:tok(?:ens)?\s*\/\s*s(?:ec)?|tps\b)/i);
  if(sm) minTokPerSec=parseInt(sm[1],10);
  const speedSensitive=minTokPerSec!==null||/\b(fast\w*|low[- ]?latency|real[- ]?time|instant|stream\w*|sub[- ]?second|responsive|interactive|voice|autocomplete|quick\w*)\b/.test(q);
  let minScore:number|null=null;
  const scm=q.match(/score\s*(?:above|over|>|>=|at least|minimum)?\s*(\d{2,3}(?:\.\d+)?)\s*\+?/i)||q.match(/(\d{2,3}(?:\.\d+)?)\s*\+\s*score/i);
  if(scm){const v=parseFloat(scm[1]); if(Number.isFinite(v)) minScore=v;}
  let licenseNeed:WorkloadConstraints['licenseNeed']='any';
  if(/\bapache\b/.test(q)) licenseNeed='apache';
  else if(/\bmit\b/.test(q)) licenseNeed='mit';
  else if(/\b(open[- ]?weights?|open[- ]?source|self[- ]?host\w*|on[- ]?prem\w*|private (cloud|gpu|vpc)|weights)\b/.test(q)) licenseNeed='open';
  const preferOpenWeight=licenseNeed!=='any'||/\b(open[- ]?weights?|open[- ]?source|self[- ]?host\w*)\b/.test(q);
  const closedPreferred=/\b(closed|proprietary|managed api|enterprise sla|official api)\b/.test(q)&&!preferOpenWeight;
  let requireMultimodal:WorkloadConstraints['requireMultimodal']=null;
  if(/\b(video|frames?|motion)\b/.test(q)) requireMultimodal='video';
  else if(/\b(audio|voice|speech|transcri\w*|whisper)\b/.test(q)) requireMultimodal='audio';
  else if(domains.includes('vision')) requireMultimodal='image';
  const requireNonGenerative=domains.includes('classification')&&/\b(embeddings?|rerank\w*|classifier|classification only)\b/.test(q);
  const intents:string[]=[...domains.map(d=>DOMAIN_LABEL[d])];
  if(costSensitive) intents.push('Cost efficiency');
  if(speedSensitive) intents.push('Low latency');
  if(minContextTokens) intents.push('Long context');
  if(preferOpenWeight) intents.push('Open weights');
  if(closedPreferred) intents.push('Managed API');
  return { maxPricePer1M, minContextTokens, minTokPerSec, minScore, licenseNeed, preferOpenWeight, requireMultimodal, requireNonGenerative, domains, intents:intents.length>0?intents:['General production workload'], weights:{ quality:1+(domains.includes('reasoning')?0.5:0)+(minScore!==null?0.6:0), value:0.7+(costSensitive?1.1:0)+(maxPricePer1M!==null?0.5:0), speed:0.6+(speedSensitive?1.1:0), context:0.45+(minContextTokens?1.15:0)+(domains.includes('rag')?0.4:0), domain:domains.length>0?1.6:0.3 } };
}
function badgeFor(i:number,w:WorkloadConstraints['weights'],r:{satisfiesPrice:boolean|null}):string{
  if(i===0) return 'Best Overall Match';
  if(i===1) return w.value>w.quality?'Best Value Pick':'Strong Runner-Up';
  if(i===2) return w.speed>=w.value?'Fastest Alternative':'High-Efficiency Option';
  if(r.satisfiesPrice===false) return 'Best Effort Above Budget';
  if(w.context>=1.2) return 'Longest-Context Option';
  return 'Strong Alternative';
}

export function recommendModels(query:string,models:readonly MatchableModel[],limit:number=MAX_RECOMMENDATIONS):{constraints:WorkloadConstraints;recommendations:ModelRecommendation[]}{
  const constraints=parseWorkloadQuery(query);
  const pool=models.filter(m=>m&&typeof m.slug==='string'&&m.slug.length>0&&m.name);
  const safeLimit=Math.max(1,Math.min(10,Math.round(limit)||MAX_RECOMMENDATIONS));
  const maxVal=Math.max(10,...pool.map(m=>(typeof m.score==='number'&&typeof m.outputPer1M==='number'&&m.outputPer1M>0)?m.score/m.outputPer1M:0));
  const maxCtx=Math.max(1e6,...pool.map(m=>parseContextTokens(m.contextWindow)));
  const maxSpd=Math.max(100,...pool.map(m=>m.tokPerSec??0));
  const tokens=String(query||'').toLowerCase().split(/[^a-z0-9]+/).filter(t=>t.length>=3&&!['the','and','for','with','from','that','this','model','models','need','want','best','good','find','which'].includes(t));
  const scored=pool.map(model=>{
    const scoreNorm=(typeof model.score==='number'&&Number.isFinite(model.score))?Math.max(0,Math.min(100,model.score)):55;
    const spdVal=(typeof model.score==='number'&&typeof model.outputPer1M==='number'&&model.outputPer1M>0)?model.score/model.outputPer1M:null;
    const valueNorm=spdVal!==null?Math.min(100,(spdVal/maxVal)*100):35;
    const speedNorm=(typeof model.tokPerSec==='number'&&model.tokPerSec>0)?Math.min(100,(model.tokPerSec/maxSpd)*100):40;
    const ctxTokens=parseContextTokens(model.contextWindow);
    const contextNorm=ctxTokens>0?(Math.log10(ctxTokens+1)/Math.log10(maxCtx+1))*100:30;
    let domainNorm=50,domainLabel:string|null=null,domainScore:number|null=null;
    if(constraints.domains.length>0){
      const hits:Array<{label:string;value:number}>=[];
      for(const d of constraints.domains){const v=model[DOMAIN_KEY[d]]; if(typeof v==='number'&&Number.isFinite(v)) hits.push({label:DOMAIN_LABEL[d],value:v});}
      if(hits.length>0){domainScore=Math.max(...hits.map(h=>h.value)); domainLabel=hits.reduce((b,h)=>h.value>b.value?h:b).label; domainNorm=Math.max(0,Math.min(100,domainScore));}
      else domainNorm=45;
    }
    const w=constraints.weights;
    let fit=(scoreNorm*w.quality+valueNorm*w.value+speedNorm*w.speed+contextNorm*w.context+domainNorm*w.domain)/(w.quality+w.value+w.speed+w.context+w.domain);
    let disqualified=false; let satisfiesPrice:boolean|null=null; let satisfiesContext:boolean|null=null;
    const reasons:string[]=[]; const tradeoffs:string[]=[];
    const blended=blendedPer1M(model);
    if(constraints.maxPricePer1M!==null){
      const cap=constraints.maxPricePer1M;
      const out=model.outputPer1M;
      const outKnown=typeof out==='number'&&Number.isFinite(out)&&out>0;
      const outOk=outKnown&&out<=cap;
      const blendOk=blended!==null&&blended<=cap;
      if(outKnown||blended!==null){
        satisfiesPrice=outOk||blendOk;
        if(!satisfiesPrice){disqualified=true; tradeoffs.push(`Priced at ${fmtMoney(model.inputPer1M)} in / ${fmtMoney(model.outputPer1M)} out per 1M — above your ${fmtMoney(cap)} ceiling`);}
        else reasons.push(`Within your ${fmtMoney(cap)}/1M cap: ${fmtMoney(model.inputPer1M)} input / ${fmtMoney(model.outputPer1M)} output`);
      }
    } else if(blended!==null&&blended<=1) reasons.push(`Low blended cost ${fmtMoney(blended)}/1M (${fmtMoney(model.outputPer1M)} output)`);
    if(constraints.minContextTokens!==null){
      satisfiesContext=ctxTokens>=constraints.minContextTokens;
      if(!satisfiesContext){disqualified=true; tradeoffs.push(`Context window ${model.contextWindow||'N/A'} is below your ${formatContextTokens(constraints.minContextTokens)} minimum`);}
      else reasons.push(`${model.contextWindow||formatContextTokens(ctxTokens)} context clears your ${formatContextTokens(constraints.minContextTokens)} minimum`);
    } else if(ctxTokens>=512000) reasons.push(`Long ${model.contextWindow||formatContextTokens(ctxTokens)} context window`);
    if(constraints.requireMultimodal){
      if(!modelSupportsModality(model,constraints.requireMultimodal)){disqualified=true; tradeoffs.push(`Does not accept ${constraints.requireMultimodal} input`);}
      else reasons.push(`Accepts ${constraints.requireMultimodal} input`);
    }
    const open=isOpenWeightModel(model);
    if(constraints.licenseNeed==='mit'||constraints.licenseNeed==='apache'){
      const fam=licenseFamily(model); const raw=String(model.licenseLabel??model.license??'');
      const matches=constraints.licenseNeed==='mit'?(fam==='MIT'||/modified mit/i.test(raw)):(fam==='Apache 2.0');
      if(!matches){disqualified=true; tradeoffs.push(`License is ${fam} — you asked for ${constraints.licenseNeed==='mit'?'MIT':'Apache 2.0'}`);}
      else reasons.push(`${fam} license fits your requirement`);
    } else if(constraints.licenseNeed==='open'){
      if(!open){disqualified=true; tradeoffs.push('Closed API only — not open-weight');}
      else reasons.push(`${licenseFamily(model)} weights you can self-host`);
    } else if(constraints.preferOpenWeight&&open) reasons.push(`Open-weight (${licenseFamily(model)})`);
    if(constraints.requireNonGenerative&&model.isNonGenerative!==true){disqualified=true; tradeoffs.push('Generative chat model — not a dedicated embedding/rerank model');}
    if(constraints.minTokPerSec!==null){
      const s=model.tokPerSec??0;
      if(s>=constraints.minTokPerSec) reasons.push(`${s.toLocaleString('en-US')} tok/s meets your speed target`);
      else tradeoffs.push(`~${s||'—'} tok/s is below your ${constraints.minTokPerSec} tok/s target`);
    } else if(typeof model.tokPerSec==='number'&&model.tokPerSec>=150) reasons.push(`Fast ~${model.tokPerSec.toLocaleString('en-US')} tok/s throughput`);
    if(constraints.minScore!==null){
      const s=model.score??0;
      if(s>=constraints.minScore) reasons.push(`Benchmark score ${s.toFixed(1)} clears your ${constraints.minScore}+ bar`);
      else tradeoffs.push(`Benchmark score ${s.toFixed(1)} is below ${constraints.minScore}`);
    }
    const corpus=`${model.name??''} ${model.provider??''} ${cleanBlurb(model.bestFor)} ${cleanBlurb(model.notes)} ${licenseFamily(model)}`.toLowerCase();
    let hits=0; for(const t of tokens) if(corpus.includes(t)) hits+=1;
    fit+=Math.min(10,hits*2.5);
    const lc=(catalogLifecycleStatus(model as never)||'').toLowerCase();
    if(lc==='deprecated'||lc==='retired'||lc==='superseded') fit-=25;
    // Auto-router pseudo-models ($0 placeholder rates) are not real,
    // directly-callable models — keep them out of recommendations.
    if(model.slug==='auto'||model.slug.startsWith('auto-')||model.slug.startsWith('pareto')) fit-=35;
    if(disqualified) fit-=40;
    return { model, fitScore:Math.max(0,Math.min(100,fit)), domainLabel, domainScore, reasons, tradeoffs, satisfiesPrice, satisfiesContext, _dq:disqualified, _extra:{spdVal,ctxTokens,blended} };
  });
  const eligible=scored.filter(s=>!s._dq);
  const rankedPool=eligible.length>0?eligible:scored;
  rankedPool.sort((a,b)=>b.fitScore-a.fitScore||((a.model.rank??9999)-(b.model.rank??9999)));
  const recommendations:ModelRecommendation[]=rankedPool.slice(0,safeLimit).map((r,i)=>{
    const reasons=[...r.reasons];
    if(r.domainScore!==null&&r.domainLabel) reasons.push(`${r.domainLabel} score ${r.domainScore.toFixed(1)}`);
    if(typeof r.model.score==='number'&&r.model.score>=85) reasons.push(`Overall benchmark score ${r.model.score.toFixed(1)}`);
    const spd=r._extra.spdVal;
    if(spd!==null&&spd>=20&&constraints.weights.value>1.1) reasons.push(`Strong ${spd.toFixed(1)} score per output $`);
    const blurb=cleanBlurb(r.model.bestFor); if(blurb) reasons.push(blurb);
    return { model:r.model, fitScore:Math.round(r.fitScore), badge:badgeFor(i,constraints.weights,r), domainLabel:r.domainLabel, domainScore:r.domainScore, reasons:(reasons.length>0?Array.from(new Set(reasons)).slice(0,4):[`${r.model.name} — see the model page for full pricing and benchmarks`]), tradeoffs:r.tradeoffs, satisfiesPrice:r.satisfiesPrice, satisfiesContext:r.satisfiesContext };
  });
  return { constraints, recommendations };
}
export function playgroundUrlForSlugs(slugs:string[]):string{const u=Array.from(new Set(slugs.filter(Boolean))).slice(0,4); return u.length>0?`/playground?models=${u.join(',')}`:'/playground';}
export function compareUrlForSlugs(slugs:string[]):string{const u=Array.from(new Set(slugs.filter(Boolean))); if(u.length===0) return '/compare'; const p=new URLSearchParams(); p.set('models',u.join(',')); if(u[0])p.set('a',u[0]); if(u[1])p.set('b',u[1]); return `/compare?${p.toString()}`;}

