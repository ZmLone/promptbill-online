'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '@/lib/toolModelData';
import { calculateModelCost, formatCurrency } from '@/lib/pricingEngine';

type Workload = { id: string; name: string; slug: string; input: number; output: number; calls: number; baseline: number | null; saved: string };
const key = 'promptbill-workloads-v1';
const field = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900';
const action = 'min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold';
export function Workloads({models}: {models: ToolModelData[]}) {
  const [items, setItems] = useState<Workload[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState(models[0]?.slug ?? '');
  const [input, setInput] = useState(3500);
  const [output, setOutput] = useState(500);
  const [calls, setCalls] = useState(1000);
  useEffect(() => {
    const timer = setTimeout(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(data) || !data.every(x => x && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.slug === 'string'
        && ['input','output','calls'].every(k => Number.isFinite(x[k]) && x[k] >= 0)
        && (x.baseline === null || Number.isFinite(x.baseline)) && typeof x.saved === 'string')) throw new Error();
      setItems(data);
    } catch { setMessage('Saved data could not be loaded. Existing browser data has been preserved.'); }
    setReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  function estimate(modelSlug: string, i: number, o: number, c: number) {
    const model = models.find(m => m.slug === modelSlug);
    return model ? calculateModelCost(model, {inputTokensPerCall:i, outputTokensPerCall:o, callsPerDay:c, cacheHitPercent:0, batchPercent:0}) : null;
  }
  const quote = estimate(slug,input,output,calls);
  function persist(next: Workload[]) {
    try { localStorage.setItem(key,JSON.stringify(next)); setItems(next); setMessage('Saved on this browser.'); return true; }
    catch { setMessage('Browser storage is unavailable or full. Your changes have not been saved.'); return false; }
  }
  return <div className="space-y-8"><Link className={action} href="/dashboard">Your dashboard →</Link>
    <p className="max-w-2xl leading-7 text-slate-600">Save a named application and revisit its estimate using current catalog rates. Workloads stay in this browser. Estimates use 30 days, standard input and output pricing, with no cache or batch discounts.</p>
    <form className="grid gap-4 border-y border-slate-200 py-6 sm:grid-cols-2" onSubmit={e => {
      e.preventDefault();
      const item = {id:editing ?? crypto.randomUUID(), name:name.trim(), slug,input,output,calls,baseline:quote?.monthlyTotalCost ?? null,saved:new Date().toISOString()};
      if (!item.name || !ready) return;
      if (persist(editing ? items.map(w => w.id===editing ? item:w) : [...items,item])) {setEditing(null);setName('');}
    }}>
      <h2 className="text-xl font-semibold sm:col-span-2">{editing ? 'Edit workload' : 'Create a workload'}</h2>
      <label className="grid gap-2">Application name<input className={field} required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Customer support" /></label>
      <label className="grid gap-2">Model<select className={field} value={slug} onChange={e=>setSlug(e.target.value)}>{models.map(m=><option key={m.slug} value={m.slug}>{m.name}</option>)}</select></label>
      {([{label:'Input tokens per request',value:input,set:setInput},{label:'Output tokens per request',value:output,set:setOutput},{label:'Requests per day',value:calls,set:setCalls}]).map(f=><label key={f.label} className="grid gap-2">{f.label}<input className={field} required type="number" min={0} max={1000000000} step={1} value={f.value} onChange={e=>f.set(Number(e.target.value))}/></label>)}
      <div className="flex flex-col justify-center text-emerald-900"><span className="text-sm">Estimated monthly cost</span><strong className="text-3xl">{formatCurrency(quote?.monthlyTotalCost)}</strong>{quote?.exceedsContextWindow && <span role="alert">This request exceeds the listed context window.</span>}</div>
      <div className="flex gap-3 sm:col-span-2"><button disabled={!ready} className={action+' bg-emerald-900 text-white'}>{editing?'Save changes':'Save workload'}</button>{editing && <button type="button" className={action} onClick={()=>{setEditing(null);setName('');}}>Cancel</button>}</div>
    </form>
    <p role="status" className="text-sm text-slate-600">{message}</p>
    <section className="space-y-4"><h2 className="text-xl font-semibold">Saved applications</h2>
      {!ready ? <p>Loading saved workloads…</p> : !items.length ? <p className="text-slate-600">Create your first workload above to keep an estimate for your next visit.</p> : items.map(w=>{
        const model=models.find(m=>m.slug===w.slug);
        const current=estimate(w.slug,w.input,w.output,w.calls)?.monthlyTotalCost ?? null;
        const difference=current!==null && w.baseline!==null ? current-w.baseline:null;
        return <article key={w.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="min-w-0"><h3 className="break-words font-semibold">{w.name}</h3><p className="text-sm text-slate-600">{model?.name ?? 'Model no longer in active catalog'} · {w.calls.toLocaleString('en-US')} requests/day</p><p className="text-sm text-slate-600">{w.input.toLocaleString('en-US')} input / {w.output.toLocaleString('en-US')} output tokens</p><p className="text-xs text-slate-500">Saved baseline {formatCurrency(w.baseline)} · {w.saved.slice(0,10)}</p></div>
          <div><strong className="text-xl">{formatCurrency(current)}/month</strong><p className="text-xs text-slate-600">{difference===null?'Current quote unavailable':difference===0?'Matches saved estimate':(difference>0?'Increase ':'Decrease ')+formatCurrency(Math.abs(difference))+' since saved'}</p></div>
          <div className="flex flex-wrap gap-2">
            {model && <Link className={action} href={'/compare?' + new URLSearchParams({ models:w.slug, workloadInput:String(w.input*w.calls*30), workloadOutput:String(w.output*w.calls*30), mode:'first-party' })}>Compare alternatives →</Link>}
            {model && <Link className={action} href={'/models/'+w.slug}>Model details →</Link>}
            <button className={action} onClick={()=>{setEditing(w.id);setName(w.name);setSlug(w.slug);setInput(w.input);setOutput(w.output);setCalls(w.calls);window.scrollTo({top:0,behavior:'smooth'});}}>Edit</button>
            <button className={action} onClick={()=>{if(persist(items.filter(x=>x.id!==w.id)) && editing===w.id){setEditing(null);setName('');}}}>Delete</button>
          </div>
        </article>;
      })}
    </section>
  </div>;
}
