'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { BILLING_UNIT_META, formatMultimodalUsd } from '@/lib/multimodalPricingEngine';
import { TEXT_PRESETS, quoteBand, textEstimate, unitEstimate, type Estimate, type Workload } from './workload';


const countConfig = {
  image: { label: 'Images / month', value: 1000 },
  video: { label: 'Clips / month', value: 600 },
  audio: { label: 'Recordings / month', value: 2000 },
  embedding: { label: 'Items indexed / month', value: 100000 },
};

function Quantity({ label, value, onChange, fractional = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  fractional?: boolean;
}) {
  return (
    <label className="pb-brief-field">
      <span>{label}</span>
      <input
        type="number"
        min="0"
        max="1000000000"
        step={fractional ? 'any' : 1}
        inputMode={fractional ? 'decimal' : 'numeric'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function quantity(raw: string, fractional = false) {
  const value = Number(raw);
  if (!raw.trim() || !Number.isFinite(value) || value < 0 || value > 1_000_000_000 ||
      (!fractional && !Number.isInteger(value))) return null;
  return value;
}

function EstimateResult({ estimate }: { estimate: Estimate }) {
  const error = 'error' in estimate ? estimate.error : null;
  const result = 'total' in estimate ? estimate : null;
  const lines = result?.lines ?? [];
  const total = result?.total ?? null;
  return (
    <div className="pb-brief-estimate" aria-live="polite" aria-atomic="true">
      <div className="pb-brief-total">
        <strong>{total === null ? '—' : formatMultimodalUsd(total)}</strong>
        <span>USD / month</span>
      </div>
      {total !== null && total > 0 && lines.length === 2 ? (
        <div className="pb-brief-costbar" aria-hidden="true">
          {lines.map((line) => <div key={line.label} style={{ flexGrow: line.value ?? 0 }} />)}
        </div>
      ) : null}
      {lines.length ? (
        <dl className="pb-brief-split">
          {lines.map((line) => <div key={line.label}><dt>{line.label}</dt><dd>{formatMultimodalUsd(line.value)}</dd></div>)}
        </dl>
      ) : null}
      <p>{error ?? result?.basis ?? 'A rate for this workload is unavailable.'}</p>
    </div>
  );
}

function TextWorkload({ offers }: Extract<Workload, { kind: 'text' }>) {
  const [offerIndex, setOfferIndex] = useState(0);
  const [preset, setPreset] = useState<number | null>(0);
  const [requests, setRequests] = useState(String(TEXT_PRESETS[0].requests));
  const [input, setInput] = useState(String(TEXT_PRESETS[0].input));
  const [output, setOutput] = useState(String(TEXT_PRESETS[0].output));
  const [cache, setCache] = useState(false);
  const [batch, setBatch] = useState(false);
  const offer = offers[offerIndex];
  const req = quantity(requests), inputTokens = quantity(input), outputTokens = quantity(output);
  const activeBatch = batch && Boolean(offer.batch?.length);
  const canCache = inputTokens !== null && quoteBand(offer, inputTokens, activeBatch)?.read != null;
  const estimate = req !== null && inputTokens !== null && outputTokens !== null
    ? textEstimate(offer, req, inputTokens, outputTokens, cache && canCache ? 50 : 0, activeBatch)
    : { error: 'Enter whole quantities from 0 to 1 billion.' };

  return (
    <>
      <div className="pb-brief-presets" aria-label="Text workload presets" role="group">
        {TEXT_PRESETS.map((item, index) => (
          <button key={item.label} type="button" aria-pressed={preset === index} onClick={() => {
            setPreset(index);
            setRequests(String(item.requests));
            setInput(String(item.input));
            setOutput(String(item.output));
          }}>{item.label}</button>
        ))}
      </div>
      <div className="pb-brief-fields pb-brief-fields--three" role="group" aria-label="Monthly requests and tokens per request">
        <Quantity label="Requests / month" value={requests} onChange={(v) => {setRequests(v); setPreset(null);}} />
        <Quantity label="Input tokens / call" value={input} onChange={(v) => {setInput(v); setPreset(null);}} />
        <Quantity label="Output tokens / call" value={output} onChange={(v) => {setOutput(v); setPreset(null);}} />
      </div>
      <div className="pb-brief-adjustments">
        {offers.length > 1 ? (
          <label className="pb-brief-select"><span className="sr-only">Rate schedule</span><select value={offerIndex} onChange={(e) => {
            setOfferIndex(Number(e.target.value)); setBatch(false); setCache(false);
          }}>{offers.map((choice, i) => <option key={choice.label} value={i}>{choice.label}</option>)}</select></label>
        ) : null}
        {offer.batch?.length ? (
          <label><input type="checkbox" checked={batch} onChange={(e) => {setBatch(e.target.checked); setCache(false);}} /> Batch</label>
        ) : null}
        {canCache ? <label><input type="checkbox" checked={cache} onChange={(e) => setCache(e.target.checked)} /> 50% cached input</label> : null}
      </div>
      <EstimateResult estimate={estimate} />
      <div className="pb-brief-estimate-source">
        <a href={offer.source}>Rate source <ArrowUpRight size={13} aria-hidden="true" /></a>
        <span>{offer.label}{offer.checked ? ` · ${offer.checked.slice(0, 10)}` : ''}</span>
      </div>
      {offer.validThrough ? <p className="pb-brief-quote-note">Review the dated schedule for {offer.validThrough}.</p> : null}
    </>
  );
}

function UnitWorkload({ kind, offers }: Exclude<Workload, { kind: 'text' }>) {
  const [offerIndex, setOfferIndex] = useState(0);
  const config = countConfig[kind];
  const [count, setCount] = useState(String(config.value));
  const [size, setSize] = useState(String(offers[0].sizeDefault ?? 1));
  const offer = offers[offerIndex];
  const fractional = kind !== 'embedding' && offer.rate.unit !== 'per_1m_image_output_tokens';
  const items = quantity(count);
  const units = offer.sizeLabel ? quantity(size, fractional) : 1;
  const estimate = items !== null && units !== null && units > 0
    ? unitEstimate(offer, items, units)
    : { error: 'Enter a valid workload quantity and a positive size per item.' };

  return (
    <>
      {offers.length > 1 ? (
        <label className="pb-brief-field pb-brief-unit-select">
          <span>{kind === 'embedding' ? 'Input modality' : 'Billing option'}</span>
          <select value={offerIndex} onChange={(event) => {
            const next = Number(event.target.value);
            setOfferIndex(next);
            if (offers[next].sizeLabel !== offer.sizeLabel) setSize(String(offers[next].sizeDefault ?? 1));
          }}>
            {offers.map((choice, index) => <option key={index} value={index}>{choice.label}</option>)}
          </select>
        </label>
      ) : <p className="pb-brief-unit-note">{offer.label} · {BILLING_UNIT_META[offer.rate.unit].shortLabel}</p>}
      <div className="pb-brief-fields">
        <Quantity label={config.label} value={count} onChange={setCount} />
        {offer.sizeLabel ? <Quantity label={offer.sizeLabel} value={size} onChange={setSize} fractional={fractional} /> : null}
      </div>
      <EstimateResult estimate={estimate} />
      <div className="pb-brief-estimate-source">
        <a href={offer.source}>Rate source <ArrowUpRight size={13} aria-hidden="true" /></a>
        <span>{offer.checked ? `Checked ${offer.checked.slice(0, 10)}` : offer.rate.pricingTier}</span>
      </div>
    </>
  );
}

export function WorkloadEstimate({ workload, detailLink }: { workload: Workload | null; detailLink: string }) {
  return (
    <aside className="pb-brief-quote" aria-labelledby="workload-title">
      <div className="pb-brief-quote-head">
        <h2 id="workload-title">Workload estimate</h2>
        <a href={detailLink}>Full calculator <ArrowUpRight size={14} aria-hidden="true" /></a>
      </div>
      {workload ? workload.kind === 'text' ? <TextWorkload {...workload} /> : <UnitWorkload {...workload} /> :
        <p className="pb-brief-unit-note">The reviewed rates do not support an estimate here. See the pricing schedule and its conditions below.</p>}
    </aside>
  );
}
