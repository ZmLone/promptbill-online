'use client';

import { useState } from 'react';
import { Calculator, ArrowRight } from 'lucide-react';
import Link from 'next/link';

type Rate = { name: string; input: number; output: number };
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function QuickEstimate({ rates }: { rates: Rate[] }) {
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState(2);
  const [output, setOutput] = useState(1);
  const rate = rates[index] ?? rates[0];
  if (!rate) return null;
  const cost = rate.input * input + rate.output * output;

  return (
    <section id="estimator" className="estimate scroll-mt-24" aria-label="Quick estimate">
      <h2 className="flex items-center gap-2 font-bold"><Calculator size={18}/> Quick estimate</h2>
      <select aria-label="Model for estimate" value={index} onChange={e => setIndex(Number(e.target.value))}>
        {rates.map(({ name }, i) => <option key={i} value={i}>{name}</option>)}
      </select>
      {(['Input', 'Output'] as const).map(label => {
        const value = label === 'Input' ? input : output;
        const update = label === 'Input' ? setInput : setOutput;
        return (
          <label key={label}>
            <span className="flex justify-between">{label} tokens <b>{value}M</b></span>
            <input type="range" min="0" max="10" step="0.1" value={value}
              aria-label={label + ' tokens in millions'} aria-valuetext={value + ' million'}
              style={{ backgroundSize: value * 10 + '% 4px, 100% 4px' }}
              onChange={e => update(e.target.valueAsNumber)} />
          </label>
        );
      })}
      <div className="flex flex-wrap items-end justify-between gap-2 border-t border-slate-200 pt-3">
        <div>Estimated cost · USD
          <output className="block text-3xl font-bold tracking-tight text-emerald-900">
            {cost > 0 && cost < 0.01 ? '< $0.01' : dollars.format(cost)}
          </output>
        </div>
        <Link href="#community-playground" className="flex items-center gap-1 py-2 font-bold text-emerald-800 hover:underline">
          Try a model <ArrowRight size={15}/>
        </Link>
      </div>
    </section>
  );
}
