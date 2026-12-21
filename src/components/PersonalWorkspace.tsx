'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '@/lib/toolModelData';
import { formatCurrency } from '@/lib/pricingEngine';

type Watch = { slug: string; input: number | null; output: number | null; seen: string };
const storageKey = 'promptbill-watchlist-v1';
const button = 'inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold';
export function PersonalWorkspace({models, view}: {models: ToolModelData[]; view: 'dashboard'|'watchlist'|'updates'}) {
  const [watches,setWatches] = useState<Watch[]>([]);
  const [ready,setReady] = useState(false);
  const [error,setError] = useState('');
  const [query,setQuery] = useState('');
  const [workloads,setWorkloads] = useState(0);
  useEffect(()=>{
    const timer=setTimeout(()=>{
      try {
        const value: unknown=JSON.parse(localStorage.getItem(storageKey)??'[]');
        if(!Array.isArray(value)||!value.every(w=>w&&typeof w.slug==='string'&&typeof w.seen==='string'&&[w.input,w.output].every(n=>n===null||(typeof n==='number'&&Number.isFinite(n)&&n>=0))))throw new Error();
        setWatches(value);
        const saved=JSON.parse(localStorage.getItem('promptbill-workloads-v1')??'[]');
        if(Array.isArray(saved))setWorkloads(saved.length);
        setReady(true);
      } catch {setError('Unable to read browser data. Saved data has been preserved.');}
    },0);
    return ()=>clearTimeout(timer);
  },[]);
  function save(next: Watch[]){
    try{localStorage.setItem(storageKey,JSON.stringify(next));setWatches(next);setError('');}
    catch{setError('Browser storage is unavailable or full. Changes have not been saved.');}
  }
  const watched=watches.map(w=>({saved:w,current:models.find(m=>m.slug===w.slug)}));
  const changes=watched.filter(({saved,current})=>!current||current.inputPer1M!==saved.input||current.outputPer1M!==saved.output);
  const visible=view==='updates'?changes:watched;
  return <div className="space-y-7">
    <nav aria-label="Personal workspace" className="flex flex-wrap gap-3">
      {(['dashboard','watchlist','updates','workloads'] as const).map(path=><Link key={path} aria-current={path===view?'page':undefined} className={button+' aria-[current=page]:bg-emerald-900 aria-[current=page]:text-white'} href={'/'+path}>{path[0].toUpperCase()+path.slice(1)}</Link>)}
    </nav>
    <p className="max-w-2xl leading-7 text-slate-600">Follow models and review catalog price changes against your last saved snapshot. Data stays in this browser. Checks happen when you visit. Listed rates may reflect catalog corrections as well as provider price changes.</p>
    {error&&<p role="alert" className="text-rose-700">{error}</p>}
    {!ready&&!error&&<p>Loading your workspace…</p>}
    {view==='dashboard'&&ready&&<div className="grid grid-cols-3 gap-3 border-y border-slate-200 py-6">
      <Link href="/workloads"><strong className="block text-3xl">{workloads}</strong><span className="text-sm">Saved workloads</span></Link>
      <Link href="/watchlist"><strong className="block text-3xl">{watches.length}</strong><span className="text-sm">Watched models</span></Link>
      <Link href="/updates"><strong className="block text-3xl">{changes.length}</strong><span className="text-sm">Changed quotes</span></Link>
    </div>}
    {view!=='updates'&&<section className="space-y-3">
      <h2 className="text-xl font-semibold">Follow a model</h2>
      <label className="block"><span className="sr-only">Search models to follow</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search a model or provider" className="min-h-11 w-full rounded-lg border border-slate-300 px-3"/></label>
      {query.trim()&&<ul className="divide-y divide-slate-200">{models.filter(m=>(m.name+' '+m.provider).toLowerCase().includes(query.toLowerCase())&&!watches.some(w=>w.slug===m.slug)).slice(0,8).map(m=><li key={m.slug} className="flex items-center justify-between gap-3 py-3"><span>{m.name}</span><button disabled={!ready} className={button} onClick={()=>{save([...watches,{slug:m.slug!,input:m.inputPer1M,output:m.outputPer1M,seen:new Date().toISOString()}]);setQuery('');}}>Follow {m.name}</button></li>)}</ul>}
    </section>}
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{view==='updates'?'Changes since your saved snapshot':'Watched models'}</h2>
      {ready&&visible.length===0&&<p className="text-slate-600">{view==='updates'?'No changes detected. Follow models to start tracking.':'Follow your first model using search above.'}</p>}
      {visible.map(({saved,current})=><article key={saved.slug} className="flex flex-wrap justify-between gap-4 border-b border-slate-200 py-4">
        <div className="min-w-0"><h3 className="break-words font-semibold">{current?<Link href={'/models/'+saved.slug}>{current.name}</Link>:saved.slug}</h3>
          <p className="text-sm text-slate-600">Snapshot from {saved.seen.slice(0,10)} · USD per 1M tokens</p>
          <p className="text-sm">Input {formatCurrency(saved.input)} → {formatCurrency(current?.inputPer1M)} · Output {formatCurrency(saved.output)} → {formatCurrency(current?.outputPer1M)}</p>
          {!current&&<p className="text-sm text-amber-800">Model is absent from the active text catalog. Check its model page for lifecycle details.</p>}
        </div>
        <div className="flex flex-wrap gap-2">{current&&<button className={button} onClick={()=>save(watches.map(w=>w.slug===saved.slug?{...w,input:current.inputPer1M,output:current.outputPer1M,seen:new Date().toISOString()}:w))}>Mark reviewed</button>}
          <button className={button} onClick={()=>save(watches.filter(w=>w.slug!==saved.slug))}>Unfollow {current?.name??saved.slug}</button>
        </div>
      </article>)}
    </section>
    <p className="text-xs text-slate-500">Model-level catalog rates are estimates. Confirm serving provider, eligibility and effective price dates before switching.</p>
  </div>;
}
