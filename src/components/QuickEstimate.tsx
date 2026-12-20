'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

type Rate = { name: string; input: number; output: number };
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
function money(value: number) {
  return value > 0 && value < 0.01 ? '< $0.01' : dollars.format(value);
}

export function QuickEstimate({ rates }: { rates: Rate[] }) {
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState(2);
  const [output, setOutput] = useState(1);
  const rate = rates[index] ?? rates[0];
  if (!rate) return null;
  const cost = rate.input * input + rate.output * output;
  const share = cost ? (100 * rate.input * input) / cost : 0;

  return (
    <section id="estimator" className="estimate scroll-mt-24" aria-label="API cost calculator">
      <div className="estimate-heading">
        <h2>Cost calculator</h2>
        <select aria-label="Model for estimate" value={index} onChange={e => setIndex(Number(e.target.value))}>
          {rates.map(({ name }, i) => <option key={i} value={i}>{name}</option>)}
        </select>
      </div>
      <div className="estimate-body">
        <div className="cost-dial">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="83" pathLength="100" stroke={cost ? '#d88835' : '#e4e8e6'} />
            <circle cx="100" cy="100" r="83" pathLength="100" stroke="#006352" strokeDasharray={`${share} 100`} />
            <circle cx="100" cy="100" r="83" pathLength="100" stroke="white" strokeDasharray="0.28 0.72" />
          </svg>
          <div>Total USD<output>{money(cost)}</output></div>
        </div>
        <div className="token-controls">
          {(['Input', 'Output'] as const).map(label => {
            const value = label === 'Input' ? input : output;
            const update = label === 'Input' ? setInput : setOutput;
            const price = label === 'Input' ? rate.input : rate.output;
            return (
              <label key={label}>
                <span>{label} tokens <b>{value}M</b></span>
                <input type="range" min="0" max="10" step="0.1" value={value}
                  aria-label={label + ' tokens in millions'} aria-valuetext={value + ' million'}
                  style={{ backgroundSize: value * 10 + '% 3px, 100% 3px' }}
                  onChange={e => update(e.target.valueAsNumber)} />
                <small>{money(price)} / 1M <span>{money(price * value)}</span></small>
              </label>
            );
          })}
        </div>
      </div>
      <div className="estimate-note">Excludes caching and batch discounts
        <Link prefetch={false} href="#llm-playground">Test a prompt <ArrowRight size={15}/></Link>
      </div>
    </section>
  );
}
