'use client';

import React, { useState, useMemo } from 'react';
import type {
  EditableEndpointFormRow,
  EndpointProviderType,
  HostingEndpoint,
} from '@/lib/catalogEndpoints';
import { normalizeEndpointForSave } from '@/lib/catalogEndpoints';
import {
  AdminSiteDataEditor,
  type AdminSiteData,
  type AdminSiteDataKey,
} from './admin/AdminSiteDataEditor';
import { normalizeModelIconKey, type ModelIconKey } from '../lib/modelTypes';

export interface PendingQueueItem {
  queueId: string;
  type: 'new_model' | 'price_update' | 'benchmark_update';
  detectedAt: string;
  modelId: string;
  modelSlug: string;
  modelName: string;
  provider: string;
  sourceUrl?: string | null;
  summary: string;
  currentValues?: Record<string, unknown>;
  proposedValues?: Record<string, unknown>;
  adminEdits?: Partial<EditableOverrides>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  draftModel?: Record<string, any>;
}

export interface PendingQueuePayload {
  updatedAt: string | null;
  items: PendingQueueItem[];
}

interface EditableOverrides {
  score: string;
  tokPerSec: string;
  officialInput: string;
  officialOutput: string;
  cachedInput: string;
  cacheWrite: string;
  routerInput: string;
  routerOutput: string;
  batchDiscount: string;
  contextWindow: string;
  markVerified: boolean;
}

interface LiveEditState {
  score: string;
  tokPerSec: string;
  inputPer1M: string;
  outputPer1M: string;
  cachedInputPer1M: string;
  cacheWritePer1M: string;
  batchDiscount: string;
  rpmLimit: string;
  tpmLimit: string;
  contextWindow: string;
  license: string;
  bestFor: string;
  modalities: string[];
  pricingUnit: PricingUnit;
  lifecycleStatus: string;
  successorSlug: string;
  archived: boolean;
  ag: string;
  co: string;
  re: string;
  mm: string;
  kn: string;
  ml: string;
  ifScore: string;
  ma: string;
  verified: boolean;
  logoUrl: string;
  iconKey: ModelIconKey | '';
  featured: boolean;
  hostingEndpoints: EditableEndpointFormRow[];
}

interface NewManualModelState {
  name: string;
  slug: string;
  provider: string;
  license: string;
  contextWindow: string;
  maxOutputTokens: string;
  inputPer1M: string;
  outputPer1M: string;
  cachedInputPer1M: string;
  cacheWritePer1M: string;
  batchDiscount: string;
  score: string;
  tokPerSec: string;
  rpmLimit: string;
  bestFor: string;
  modalities: string[];
  pricingUnit: PricingUnit;
  notes: string;
  verified: boolean;
  logoUrl: string;
  iconKey: ModelIconKey | '';
  featured: boolean;
  hostingEndpoints: EditableEndpointFormRow[];
}

interface BulkImportPatch {
  keyRaw: string;
  slugGuess: string;
  matchedSlug: string | null;
  matchedName: string | null;
  fields: Record<string, unknown>;
  endpoints: HostingEndpoint[];
}

type Modality = 'text' | 'image' | 'video' | 'audio' | 'embedding';
type PricingUnit =
  | 'per_1m_tokens'
  | 'per_image'
  | 'per_second'
  | 'per_minute'
  | 'per_1m_chars';

const MODALITY_OPTIONS: { value: Modality; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'embedding', label: 'Embedding' },
];

const PRICING_UNIT_OPTIONS: { value: PricingUnit; label: string }[] = [
  { value: 'per_1m_tokens', label: 'Per 1M tokens' },
  { value: 'per_image', label: 'Per image' },
  { value: 'per_second', label: 'Per second' },
  { value: 'per_minute', label: 'Per minute' },
  { value: 'per_1m_chars', label: 'Per 1M characters' },
];

const ICON_KEY_OPTIONS: Array<{ value: ModelIconKey; label: string }> = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'google', label: 'Google' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'qwen', label: 'Qwen' },
  { value: 'meta', label: 'Meta' },
  { value: 'mistral', label: 'Mistral' },
  { value: 'bfl', label: 'Black Forest Labs / Flux' },
  { value: 'stability', label: 'Stability AI' },
  { value: 'runway', label: 'Runway' },
  { value: 'luma', label: 'Luma' },
  { value: 'kling', label: 'Kling' },
  { value: 'minimax', label: 'MiniMax' },
  { value: 'moonshot', label: 'Moonshot / Kimi' },
  { value: 'zhipu', label: 'Zhipu / GLM' },
  { value: 'cohere', label: 'Cohere' },
  { value: 'perplexity', label: 'Perplexity' },
  { value: 'together', label: 'Together AI' },
  { value: 'groq', label: 'Groq' },
  { value: 'fireworks', label: 'Fireworks AI' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'bedrock', label: 'AWS Bedrock' },
  { value: 'azure', label: 'Microsoft Azure' },
  { value: 'huggingface', label: 'Hugging Face' },
  { value: 'nvidia', label: 'NVIDIA' },
  { value: 'cerebras', label: 'Cerebras' },
  { value: 'liquid', label: 'Liquid AI' },
  { value: 'bytedance', label: 'ByteDance' },
  { value: 'ai21', label: 'AI21 Labs' },
  { value: 'jina', label: 'Jina AI' },
  { value: 'replicate', label: 'Replicate' },
  { value: 'xai', label: 'xAI' },
];

function normalizeModalities(value: unknown, primary?: unknown): Modality[] {
  const rawValues = Array.isArray(value)
    ? value
    : typeof value === 'string'
    ? value.split(/[,\s]+/)
    : [];
  const valid = rawValues
    .map((item) => String(item).toLowerCase())
    .filter((item): item is Modality =>
      MODALITY_OPTIONS.some((option) => option.value === item)
    );
  const primaryValue = String(primary || '').toLowerCase();
  const fallback = MODALITY_OPTIONS.some((option) => option.value === primaryValue)
    ? [primaryValue as Modality]
    : ['text' as Modality];
  return Array.from(new Set(valid.length > 0 ? valid : fallback));
}

function normalizePricingUnit(value: unknown): PricingUnit {
  const normalized = String(value || '').toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'per_image') return 'per_image';
  if (normalized === 'per_second') return 'per_second';
  if (normalized === 'per_minute') return 'per_minute';
  if (normalized === 'per_1m_chars' || normalized === 'per_1m_characters') return 'per_1m_chars';
  return 'per_1m_tokens';
}

function pricingAmountLabel(unit: PricingUnit, direction: 'Input' | 'Output'): string {
  const unitLabel: Record<PricingUnit, string> = {
    per_1m_tokens: '1M tokens',
    per_image: 'image',
    per_second: 'second',
    per_minute: 'minute',
    per_1m_chars: '1M chars',
  };
  return `${direction} / ${unitLabel[unit]}`;
}

function normalizeModelForExport(model: Record<string, any>) {
  const modalities = normalizeModalities(model.modalities, model.modality);
  const nullableNumber = (value: unknown) => {
    if (value === null || value === undefined || value === '') return null;
    const number = typeof value === 'number' ? value : Number(String(value));
    return Number.isFinite(number) ? number : null;
  };
  const subBenchmarks =
    model.subBenchmarks && typeof model.subBenchmarks === 'object' && !Array.isArray(model.subBenchmarks)
      ? Object.fromEntries(
          Object.entries(model.subBenchmarks).map(([key, value]) => [key, nullableNumber(value)])
        )
      : model.subBenchmarks ?? null;
  return {
    ...model,
    modality: modalities[0],
    modalities,
    pricingUnit: normalizePricingUnit(model.pricingUnit),
    logoUrl: typeof model.logoUrl === 'string' ? model.logoUrl.trim() || null : null,
    iconKey: normalizeModelIconKey(model.iconKey),
    featured: model.featured === true,
    score: nullableNumber(model.score),
    qualityScore: nullableNumber(model.qualityScore),
    ag: nullableNumber(model.ag),
    co: nullableNumber(model.co),
    re: nullableNumber(model.re),
    mm: nullableNumber(model.mm),
    kn: nullableNumber(model.kn),
    ml: nullableNumber(model.ml),
    if: nullableNumber(model.if),
    ma: nullableNumber(model.ma),
    tokPerSec: nullableNumber(model.tokPerSec),
    tokensPerSecond: nullableNumber(model.tokensPerSecond),
    speedTokensPerSecond: nullableNumber(model.speedTokensPerSecond),
    contextWindow: model.contextWindow === '' ? null : model.contextWindow ?? null,
    subBenchmarks,
  };
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^[^/]+\//, '')
    .replace(/[._\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function emptyEndpointRow(
  providerType: EndpointProviderType = 'Inference Cloud',
  host = '',
  defaultVerified = true
): EditableEndpointFormRow {
  return {
    host,
    providerType,
    inputPer1M: '',
    outputPer1M: '',
    cachedInputPer1M: '',
    cacheWritePer1M: '',
    batchDiscount: '',
    latencyMs: '',
    tokPerSec: '',
    notes: '',
    sourceUrl: '',
    evidenceStatus: defaultVerified ? 'Verified' : 'Estimated',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRecordEndpointsToRows(endpoints: any[], defaultVerified = true): EditableEndpointFormRow[] {
  if (!Array.isArray(endpoints) || endpoints.length === 0) return [];
  return endpoints.map((ep) => ({
    host: String(ep?.host ?? ''),
    providerType:
      ep?.providerType === 'Official API' ||
      ep?.providerType === 'Router' ||
      ep?.providerType === 'Inference Cloud'
        ? ep.providerType
        : 'Inference Cloud',
    inputPer1M: ep?.inputPer1M !== null && ep?.inputPer1M !== undefined ? String(ep.inputPer1M) : '',
    outputPer1M: ep?.outputPer1M !== null && ep?.outputPer1M !== undefined ? String(ep.outputPer1M) : '',
    cachedInputPer1M:
      ep?.cachedInputPer1M !== null && ep?.cachedInputPer1M !== undefined ? String(ep.cachedInputPer1M) : '',
    cacheWritePer1M:
      ep?.cacheWritePer1M !== null && ep?.cacheWritePer1M !== undefined ? String(ep.cacheWritePer1M) : '',
    batchDiscount:
      ep?.batchDiscount !== null && ep?.batchDiscount !== undefined
        ? String(
            Number(ep.batchDiscount) <= 1
              ? Math.round(Number(ep.batchDiscount) * 10000) / 100
              : Number(ep.batchDiscount)
          )
        : '',
    latencyMs: ep?.latencyMs !== null && ep?.latencyMs !== undefined ? String(ep.latencyMs) : '',
    tokPerSec:
      ep?.tokPerSec !== null && ep?.tokPerSec !== undefined
        ? String(ep.tokPerSec)
        : ep?.speedTokensPerSec !== null && ep?.speedTokensPerSec !== undefined
        ? String(ep.speedTokensPerSec)
        : '',
    notes: ep?.notes ? String(ep.notes) : '',
    sourceUrl: ep?.sourceUrl ? String(ep.sourceUrl) : '',
    evidenceStatus:
      ep?.evidenceStatus === 'Verified' ||
      ep?.evidenceStatus === 'Estimated' ||
      ep?.evidenceStatus === 'Unavailable'
        ? ep.evidenceStatus
        : defaultVerified
        ? 'Verified'
        : 'Estimated',
  }));
}

const COLUMN_ALIASES: Record<string, string> = {
  model: 'model',
  modelslug: 'model',
  slug: 'slug',
  id: 'slug',
  name: 'name',
  modelname: 'name',
  provider: 'provider',
  benchmarkscore: 'score',
  score: 'score',
  qualityscore: 'score',
  speed: 'tokPerSec',
  speedtoks: 'tokPerSec',
  tokpersec: 'tokPerSec',
  throughput: 'tokPerSec',
  rpmlimit: 'rpmLimit',
  rpm: 'rpmLimit',
  tpmlimit: 'tpmLimit',
  tpm: 'tpmLimit',
  license: 'license',
  bestfor: 'bestFor',
  bestforworkloadtags: 'bestFor',
  workloadtags: 'bestFor',
  tags: 'bestFor',
  contextwindow: 'contextWindow',
  context: 'contextWindow',
  officialin: 'inputPer1M',
  officialin1m: 'inputPer1M',
  inputper1m: 'inputPer1M',
  input: 'inputPer1M',
  officialout: 'outputPer1M',
  officialout1m: 'outputPer1M',
  outputper1m: 'outputPer1M',
  output: 'outputPer1M',
  cachedread: 'cachedInputPer1M',
  cachedread1m: 'cachedInputPer1M',
  cachedinputper1m: 'cachedInputPer1M',
  cached: 'cachedInputPer1M',
  cachewrite: 'cacheWritePer1M',
  cachewrite1m: 'cacheWritePer1M',
  cachewriteper1m: 'cacheWritePer1M',
  batchdiscount: 'batchDiscount',
  batch: 'batchDiscount',
  lifecyclestatus: 'lifecycleStatus',
  lifecycle: 'lifecycleStatus',
  modalities: 'modalities',
  modality: 'modalities',
  pricingunit: 'pricingUnit',
  verified: 'verified',
  evidence: 'verified',
  logourl: 'logoUrl',
  iconkey: 'iconKey',
  featured: 'featured',
  isfeatured: 'featured',
  successorslug: 'successorSlug',
  successor: 'successorSlug',
  ag: 'ag',
  agagentic: 'ag',
  agentic: 'ag',
  co: 'co',
  cocoding: 'co',
  coding: 'co',
  re: 're',
  rereasoning: 're',
  reasoning: 're',
  mm: 'mm',
  mmmultimodal: 'mm',
  multimodal: 'mm',
  kn: 'kn',
  knknowledge: 'kn',
  knowledge: 'kn',
  ml: 'ml',
  mlmultilingual: 'ml',
  multilingual: 'ml',
  if: 'if',
  ifinstruction: 'if',
  instruction: 'if',
  ma: 'ma',
  mamath: 'ma',
  math: 'ma',
};

function canonicalColKey(rawHeader: string): string | null {
  const cleaned = rawHeader
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (COLUMN_ALIASES[cleaned]) return COLUMN_ALIASES[cleaned];
  const fullCleaned = rawHeader.toLowerCase().replace(/[^a-z0-9]/g, '');
  return COLUMN_ALIASES[fullCleaned] || null;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCellValue(field: string, rawVal: string): string | number | null | undefined {
  const v = rawVal.trim();
  if (!v || /^n\/?a$/i.test(v) || v === '-' || v === '—') return undefined;
  if (/^null$/i.test(v)) return null;

  const numericFields = new Set([
    'score',
    'tokPerSec',
    'inputPer1M',
    'outputPer1M',
    'cachedInputPer1M',
    'cacheWritePer1M',
    'batchDiscount',
    'ag',
    'co',
    're',
    'mm',
    'kn',
    'ml',
    'if',
    'ma',
  ]);

  if (numericFields.has(field)) {
    const cleaned = v.replace(/[$,%]/g, '').replace(/,/g, '').trim();
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return undefined;
    if (field === 'batchDiscount' && num > 1) return Number((num / 100).toFixed(4));
    return num;
  }

  return v;
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseBooleanValue(value: unknown): boolean {
  return value === true || ['true', 'yes', '1', 'featured'].includes(String(value).toLowerCase());
}

function extractModelKeyAndSlug(
  rawModelCell: string,
  explicitSlugCell?: string
): {
  keyRaw: string;
  slugGuess: string;
} {
  const trimmed = rawModelCell.trim();
  if (explicitSlugCell && explicitSlugCell.trim()) {
    return { keyRaw: trimmed || explicitSlugCell.trim(), slugGuess: slugify(explicitSlugCell) };
  }
  const parenMatch = trimmed.match(/\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1]) {
    return {
      keyRaw: trimmed.replace(/\(([^)]+)\)\s*$/, '').trim() || parenMatch[1].trim(),
      slugGuess: slugify(parenMatch[1]),
    };
  }
  return { keyRaw: trimmed, slugGuess: slugify(trimmed) };
}

function EndpointEditorList({
  rows,
  onAdd,
  onUpdate,
  onRemove,
}: {
  rows: EditableEndpointFormRow[];
  onAdd: (presetType?: EndpointProviderType, presetHost?: string) => void;
  onUpdate: (index: number, patch: Partial<EditableEndpointFormRow>) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900 text-xs">
            Provider Endpoints ({rows.length})
          </div>
          <p className="text-[11px] text-slate-600">
            Configure Official API, Inference Cloud (DeepInfra, Together AI, Fireworks, Groq, Bedrock), and Router endpoints with TTFT latency, throughput, token rates, and cache/batch terms.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onAdd('Official API')}
            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Official API
          </button>
          <button
            type="button"
            onClick={() => onAdd('Inference Cloud')}
            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Inference Cloud
          </button>
          <button
            type="button"
            onClick={() => onAdd('Router', 'OpenRouter')}
            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Router
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded border border-dashed border-slate-200 p-3 text-[11px] text-slate-500">
          No explicit endpoint rows added yet. Saving top-level Official In / Out pricing will still sync the primary Official API endpoint.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((ep, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-700 block">
                    Endpoint / Host Name
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. DeepSeek Official API, Fireworks AI, Together AI"
                    value={ep.host}
                    onChange={(e) => onUpdate(idx, { host: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Endpoint Type</span>
                  <select
                    value={ep.providerType}
                    onChange={(e) =>
                      onUpdate(idx, { providerType: e.target.value as EndpointProviderType })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="Official API">Official API</option>
                    <option value="Inference Cloud">Inference Cloud</option>
                    <option value="Router">Router</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Status</span>
                  <select
                    value={ep.evidenceStatus}
                    onChange={(e) =>
                      onUpdate(idx, {
                        evidenceStatus: e.target.value as 'Verified' | 'Estimated' | 'Unavailable',
                      })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="Verified">Verified</option>
                    <option value="Estimated">Estimated</option>
                    <option value="Unavailable">Unavailable</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">In / 1M ($)</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.30"
                    value={ep.inputPer1M}
                    onChange={(e) => onUpdate(idx, { inputPer1M: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Out / 1M ($)</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="1.20"
                    value={ep.outputPer1M}
                    onChange={(e) => onUpdate(idx, { outputPer1M: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Cached / 1M ($)</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.0068"
                    value={ep.cachedInputPer1M}
                    onChange={(e) => onUpdate(idx, { cachedInputPer1M: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Batch Disc (%)</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="50"
                    value={ep.batchDiscount}
                    onChange={(e) => onUpdate(idx, { batchDiscount: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">TTFT (ms)</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="175"
                    value={ep.latencyMs}
                    onChange={(e) => onUpdate(idx, { latencyMs: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700 block">Speed (tok/s)</span>
                  <input
                    type="number"
                    step="1"
                    placeholder="140"
                    value={ep.tokPerSec}
                    onChange={(e) => onUpdate(idx, { tokPerSec: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => onRemove(idx)}
                    className="w-full rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Endpoint notes (e.g. 90% cache hit discount, serverless FP8)"
                  value={ep.notes}
                  onChange={(e) => onUpdate(idx, { notes: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
                />
                <input
                  type="url"
                  placeholder="Verification source URL (https://...)"
                  value={ep.sourceUrl}
                  onChange={(e) => onUpdate(idx, { sourceUrl: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface AdminNewsArticleInput {
  slug: string;
  title: string;
  summary: string;
  category: 'Price Drop' | 'New Model' | 'Benchmark Shift' | 'Deprecation' | 'Endpoint Update';
  publishedAt: string;
  updatedAt?: string;
  authorName?: string;
  authorUrl?: string;
  featured?: boolean;
  relatedModelSlugs: string[];
  priceDeltas: {
    modelSlug: string;
    modelName: string;
    provider: string;
    endpointHost?: string;
    oldInputPer1M?: number | null;
    newInputPer1M: number | null;
    oldOutputPer1M?: number | null;
    newOutputPer1M: number | null;
  }[];
  keyTakeaways: string[];
  sections: { heading: string; body: string }[];
  sourceUrls: { label: string; url: string }[];
}

const ADMIN_DRAFT_STORAGE_KEY = 'promptbill_admin_staged_draft_v1';

export function AdminRegistryClient({
  initialModels,
  initialPending,
  initialSiteData,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  initialModels: any[];
  initialPending: PendingQueuePayload;
  initialSiteData: AdminSiteData;
}) {
  const [adminPassword, setAdminPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [unlocked, setUnlocked] = useState<boolean>(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [models, setModels] = useState<any[]>(initialModels);
  const [pendingItems, setPendingItems] = useState<PendingQueueItem[]>(initialPending.items || []);
  const [siteData, setSiteData] = useState<AdminSiteData>(initialSiteData);
  const [dirtySiteData, setDirtySiteData] = useState<AdminSiteDataKey[]>([]);
  const [newsItems, setNewsItems] = useState<AdminNewsArticleInput[]>([]);
  const [newsForm, setNewsForm] = useState({
    title: '',
    slug: '',
    category: 'Price Drop' as AdminNewsArticleInput['category'],
    summary: '',
    relatedModelSlugs: '',
    modelName: '',
    provider: '',
    endpointHost: 'OpenRouter',
    oldInput: '',
    newInput: '',
    oldOutput: '',
    newOutput: '',
    keyTakeawaysText: '',
    sectionHeading: 'Pricing & Workload Impact',
    sectionBody: '',
    sourceLabel: 'OpenRouter Models API',
    sourceUrl: 'https://openrouter.ai/api/v1/models',
    featured: true,
  });
  const [activeTab, setActiveTab] = useState<
    | 'all'
    | 'new_model'
    | 'price_update'
    | 'benchmark_update'
    | 'catalog'
    | 'bulk_import'
    | 'manual_add'
    | 'news'
    | 'site_data'
  >('all');
  const pendingRegistryUploadRef = React.useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [selectedCatalogSlugs, setSelectedCatalogSlugs] = useState<string[]>([]);
  const [bulkCatalogVerification, setBulkCatalogVerification] = useState<
    '' | 'Verified' | 'Estimated' | 'Unavailable'
  >('');
  const [bulkCatalogLifecycle, setBulkCatalogLifecycle] = useState<string>('');
  const [bulkCatalogFeatured, setBulkCatalogFeatured] = useState<'' | 'true' | 'false'>('');

  const [overrides, setOverrides] = useState<Record<string, EditableOverrides>>({});
  const [dismissedCount, setDismissedCount] = useState<number>(0);
  const [statusLog, setStatusLog] = useState<string[]>([]);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [publishBanner, setPublishBanner] = useState<{
    type: 'success' | 'error' | 'warn';
    text: string;
  } | null>(null);
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState<boolean>(false);

  const [bulkRawInput, setBulkRawInput] = useState<string>('');
  const [bulkMarkVerified, setBulkMarkVerified] = useState<boolean>(true);
  const [bulkSourceUrl, setBulkSourceUrl] = useState<string>('');
  const [bulkPreview, setBulkPreview] = useState<BulkImportPatch[]>([]);
  const [bulkParseError, setBulkParseError] = useState<string | null>(null);

  const [editingLiveSlug, setEditingLiveSlug] = useState<string | null>(null);
  const [liveEditForm, setLiveEditForm] = useState<LiveEditState>({
    score: '',
    tokPerSec: '',
    inputPer1M: '',
    outputPer1M: '',
    cachedInputPer1M: '',
    cacheWritePer1M: '',
    batchDiscount: '',
    rpmLimit: '',
    tpmLimit: '',
    contextWindow: '',
    license: '',
    bestFor: '',
    modalities: ['text'],
    pricingUnit: 'per_1m_tokens',
    lifecycleStatus: 'Active',
    successorSlug: '',
    archived: false,
    ag: '',
    co: '',
    re: '',
    mm: '',
    kn: '',
    ml: '',
    ifScore: '',
    ma: '',
    verified: true,
    logoUrl: '',
    iconKey: '',
    featured: false,
    hostingEndpoints: [],
  });

  const [manualForm, setManualForm] = useState<NewManualModelState>({
    name: '',
    slug: '',
    provider: 'OpenAI',
    license: 'Proprietary',
    contextWindow: '128K',
    maxOutputTokens: '16384',
    inputPer1M: '',
    outputPer1M: '',
    cachedInputPer1M: '',
    cacheWritePer1M: '',
    batchDiscount: '',
    score: '',
    tokPerSec: '',
    rpmLimit: '',
    bestFor: '',
    modalities: ['text'],
    pricingUnit: 'per_1m_tokens',
    notes: '',
    verified: true,
    logoUrl: '',
    iconKey: '',
    featured: false,
    hostingEndpoints: [],
  });

  const [draftRestored, setDraftRestored] = useState<boolean>(false);

  React.useEffect(() => {
    if (!unlocked || draftRestored) return;
    try {
      const raw = window.localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.hasUnpublishedChanges === true || typeof saved.editingLiveSlug === 'string') {
          if (Array.isArray(saved.models) && saved.models.length > 0) setModels(saved.models);
          if (Array.isArray(saved.pendingItems)) setPendingItems(saved.pendingItems);
          if (saved.overrides && typeof saved.overrides === 'object') setOverrides(saved.overrides);
          if (typeof saved.dismissedCount === 'number') setDismissedCount(saved.dismissedCount);
          if (Array.isArray(saved.newsItems)) setNewsItems(saved.newsItems);
          if (saved.siteData && typeof saved.siteData === 'object') {
            setSiteData((current) => ({ ...current, ...saved.siteData }));
          }
          if (Array.isArray(saved.dirtySiteData)) {
            setDirtySiteData(
              saved.dirtySiteData.filter((key: string): key is AdminSiteDataKey =>
                key in initialSiteData
              )
            );
          }
          if (Array.isArray(saved.selectedCatalogSlugs)) {
            setSelectedCatalogSlugs(saved.selectedCatalogSlugs);
          }
          if (typeof saved.editingLiveSlug === 'string') setEditingLiveSlug(saved.editingLiveSlug);
          if (saved.liveEditForm && typeof saved.liveEditForm === 'object') {
            setLiveEditForm((current) => ({ ...current, ...saved.liveEditForm }));
          }
          setHasUnpublishedChanges(true);
        } else {
          window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setDraftRestored(true);
    }
  }, [unlocked, draftRestored]);

  React.useEffect(() => {
    if (!unlocked || !draftRestored) return;
    try {
      if (
        !hasUnpublishedChanges &&
        newsItems.length === 0 &&
        dirtySiteData.length === 0 &&
        dismissedCount === 0 &&
        !editingLiveSlug
      ) {
        window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
        return;
      }
      window.localStorage.setItem(
        ADMIN_DRAFT_STORAGE_KEY,
        JSON.stringify({
          models,
          pendingItems,
          overrides,
          dismissedCount,
          newsItems,
          siteData,
          dirtySiteData,
          selectedCatalogSlugs,
          editingLiveSlug,
          liveEditForm,
          hasUnpublishedChanges,
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [
    unlocked,
    draftRestored,
    hasUnpublishedChanges,
    models,
    pendingItems,
    overrides,
    dismissedCount,
    newsItems,
    siteData,
    dirtySiteData,
    selectedCatalogSlugs,
    editingLiveSlug,
    liveEditForm,
  ]);

  const allProviders = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (m?.provider) set.add(String(m.provider));
    }
    for (const p of pendingItems) {
      if (p?.provider) set.add(String(p.provider));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [models, pendingItems]);

  function findModelMatch(keyRaw: string, slugGuess: string) {
    const normName = slugify(keyRaw);
    return (
      models.find(
        (m) =>
          m.slug === slugGuess ||
          m.id === slugGuess ||
          slugify(m.slug) === slugGuess ||
          slugify(m.name) === normName ||
          slugify(m.name) === slugGuess
      ) || null
    );
  }

  function parseBulkText(rawText: string) {
    setBulkParseError(null);
    const trimmed = rawText.trim();
    if (!trimmed) {
      setBulkPreview([]);
      return;
    }

    const patches: BulkImportPatch[] = [];
    const nowIso = new Date().toISOString();

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        const rows = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.models)
          ? parsed.models
          : [parsed];
        for (const row of rows) {
          if (!row || typeof row !== 'object') continue;
          const rawIdentifier = String(row.slug || row.id || row.model || row.name || '');
          if (!rawIdentifier) continue;
          const { keyRaw, slugGuess } = extractModelKeyAndSlug(
            String(row.name || row.model || rawIdentifier),
            row.slug || row.id ? String(row.slug || row.id) : undefined
          );
          const fields: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(row)) {
            if (k === 'hostingEndpoints' || k === 'endpoints' || k === 'id') continue;
            if (k === 'slug' || k === 'name' || k === 'model') continue;
            const mapped = /[^a-zA-Z0-9]/.test(k) ? canonicalColKey(k) || k : k;
            fields[mapped] = v;
          }

          const rawEps = Array.isArray(row.hostingEndpoints)
            ? row.hostingEndpoints
            : Array.isArray(row.endpoints)
            ? row.endpoints
            : [];
          const endpoints: HostingEndpoint[] = [];
          for (const ep of rawEps) {
            if (!ep || typeof ep !== 'object') continue;
            const normalized = normalizeEndpointForSave(
              {
                host: String(ep.host || ''),
                providerType:
                  ep.providerType === 'Official API' ||
                  ep.providerType === 'Router' ||
                  ep.providerType === 'Inference Cloud'
                    ? ep.providerType
                    : 'Inference Cloud',
                inputPer1M:
                  ep.inputPer1M !== null && ep.inputPer1M !== undefined ? String(ep.inputPer1M) : '',
                outputPer1M:
                  ep.outputPer1M !== null && ep.outputPer1M !== undefined
                    ? String(ep.outputPer1M)
                    : '',
                cachedInputPer1M:
                  ep.cachedInputPer1M !== null && ep.cachedInputPer1M !== undefined
                    ? String(ep.cachedInputPer1M)
                    : '',
                cacheWritePer1M:
                  ep.cacheWritePer1M !== null && ep.cacheWritePer1M !== undefined
                    ? String(ep.cacheWritePer1M)
                    : '',
                batchDiscount:
                  ep.batchDiscount !== null && ep.batchDiscount !== undefined
                    ? String(ep.batchDiscount)
                    : '',
                latencyMs:
                  ep.latencyMs !== null && ep.latencyMs !== undefined ? String(ep.latencyMs) : '',
                tokPerSec:
                  ep.tokPerSec !== null && ep.tokPerSec !== undefined ? String(ep.tokPerSec) : '',
                notes: ep.notes ? String(ep.notes) : '',
                sourceUrl: ep.sourceUrl ? String(ep.sourceUrl) : bulkSourceUrl.trim(),
                evidenceStatus:
                  ep.evidenceStatus === 'Verified' ||
                  ep.evidenceStatus === 'Estimated' ||
                  ep.evidenceStatus === 'Unavailable'
                    ? ep.evidenceStatus
                    : bulkMarkVerified
                    ? 'Verified'
                    : 'Estimated',
              },
              nowIso,
              bulkMarkVerified ? 'Verified' : 'Estimated'
            );
            if (normalized) endpoints.push(normalized);
          }

          const matched = findModelMatch(keyRaw, slugGuess);
          patches.push({
            keyRaw,
            slugGuess,
            matchedSlug: matched ? matched.slug : null,
            matchedName: matched ? matched.name : null,
            fields,
            endpoints,
          });
        }
        setBulkPreview(patches);
        return;
      } catch (err) {
        setBulkParseError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        setBulkPreview([]);
        return;
      }
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^\|?[\s:-]+\|[\s|:-]*$/.test(l));

    if (lines.length < 2) {
      setBulkParseError(
        'Paste at least a header row and one model row (CSV, TSV, Markdown table, or JSON).'
      );
      setBulkPreview([]);
      return;
    }

    const headerLine = lines[0];
    const delimiter = headerLine.includes('|') ? '|' : headerLine.includes('\t') ? '\t' : ',';

    const rawHeaders = splitDelimitedLine(headerLine, delimiter).filter(
      (h, idx, arr) => !(delimiter === '|' && h === '' && (idx === 0 || idx === arr.length - 1))
    );
    const mappedHeaders = rawHeaders.map((h) => canonicalColKey(h));

    const modelColIdx = mappedHeaders.findIndex((h) => h === 'model' || h === 'name');
    const slugColIdx = mappedHeaders.findIndex((h) => h === 'slug');
    const primaryKeyIdx = modelColIdx >= 0 ? modelColIdx : slugColIdx >= 0 ? slugColIdx : 0;

    for (let r = 1; r < lines.length; r++) {
      const rawCells = splitDelimitedLine(lines[r], delimiter).filter(
        (c, idx, arr) => !(delimiter === '|' && c === '' && (idx === 0 || idx === arr.length - 1))
      );
      if (rawCells.length === 0) continue;

      const primaryRaw = rawCells[primaryKeyIdx] || '';
      const explicitSlug =
        slugColIdx >= 0 && slugColIdx !== primaryKeyIdx ? rawCells[slugColIdx] : undefined;
      const { keyRaw, slugGuess } = extractModelKeyAndSlug(primaryRaw, explicitSlug);
      if (!slugGuess) continue;

      const fields: Record<string, unknown> = {};
      for (let c = 0; c < mappedHeaders.length; c++) {
        const field = mappedHeaders[c];
        if (!field || field === 'model' || field === 'slug' || field === 'name') continue;
        if (c >= rawCells.length) continue;
        const val = parseCellValue(field, rawCells[c]);
        if (val !== undefined) fields[field] = val;
      }

      const matched = findModelMatch(keyRaw, slugGuess);
      patches.push({
        keyRaw,
        slugGuess,
        matchedSlug: matched ? matched.slug : null,
        matchedName: matched ? matched.name : null,
        fields,
        endpoints: [],
      });
    }

    if (patches.length === 0) {
      setBulkParseError(
        'Could not detect any model rows. Make sure the first row has column headers like Model, AG, CO, RE or Benchmark Score.'
      );
    }
    setBulkPreview(patches);
  }

  function handleBulkFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setBulkRawInput(content);
      parseBulkText(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function applyBulkPatches() {
    const matchedPatches = bulkPreview.filter(
      (p) => p.matchedSlug && (Object.keys(p.fields).length > 0 || p.endpoints.length > 0)
    );
    if (matchedPatches.length === 0) return;

    const nowIso = new Date().toISOString();
    const status = bulkMarkVerified ? 'Verified' : 'Estimated';
    const patchBySlug = new Map<
      string,
      { fields: Record<string, unknown>; endpoints: HostingEndpoint[] }
    >();

    for (const p of matchedPatches) {
      if (!p.matchedSlug) continue;
      const existing = patchBySlug.get(p.matchedSlug) || { fields: {}, endpoints: [] };
      patchBySlug.set(p.matchedSlug, {
        fields: { ...existing.fields, ...p.fields },
        endpoints: p.endpoints.length > 0 ? p.endpoints : existing.endpoints,
      });
    }

    setModels((prev) =>
      prev.map((m) => {
        const entry = patchBySlug.get(m.slug);
        if (!entry) return m;
        const { fields: patch, endpoints: incomingEndpoints } = entry;

        const next = { ...m };
        const {
          modalities: modalityPatch,
          modality: primaryModalityPatch,
          pricingUnit: unitPatch,
          verified: verifiedPatch,
          ...modelPatch
        } = patch;
        Object.assign(next, modelPatch);
        const requestedModalities = modalityPatch ?? primaryModalityPatch;
        if (requestedModalities !== undefined) {
          const modalities = normalizeModalities(requestedModalities, primaryModalityPatch);
          next.modalities = modalities;
          next.modality = modalities[0];
        }
        if (unitPatch !== undefined) {
          const pricingUnit = normalizePricingUnit(unitPatch);
          next.pricingUnit = pricingUnit;
          next.pricingProvenance = {
            ...(m.pricingProvenance || {}),
            pricingUnit,
          };
          if (Array.isArray(m.hostingEndpoints)) {
            next.hostingEndpoints = m.hostingEndpoints.map((endpoint: HostingEndpoint) => ({
              ...endpoint,
              pricingUnit,
            }));
          }
        }
        if (patch.logoUrl !== undefined) {
          next.logoUrl = typeof patch.logoUrl === 'string' ? patch.logoUrl.trim() || null : null;
        }
        if (patch.iconKey !== undefined) {
          next.iconKey = normalizeModelIconKey(patch.iconKey);
        }
        if (patch.featured !== undefined) {
          next.featured = parseBooleanValue(patch.featured);
        }
        if (patch.lifecycleStatus !== undefined) next.lifecycleStatus = String(patch.lifecycleStatus);
        if (patch.score !== undefined) {
          const importedScore = nullableNumber(patch.score);
          next.score = importedScore;
          next.qualityScore = importedScore;
          next.benchmarkProvenance = {
            ...(m.benchmarkProvenance || {}),
            status: importedScore !== null ? status : 'Unavailable',
            sourceUrl: bulkSourceUrl.trim() || m.benchmarkProvenance?.sourceUrl || null,
            lastVerified: importedScore !== null ? nowIso : null,
            notes: 'Imported via PromptBill Admin Bulk Importer',
          };
        }
        if (
          patch.ag !== undefined ||
          patch.co !== undefined ||
          patch.re !== undefined ||
          patch.mm !== undefined ||
          patch.kn !== undefined ||
          patch.ml !== undefined ||
          patch.if !== undefined ||
          patch.ma !== undefined
        ) {
          next.benchmarkProvenance = {
            ...(next.benchmarkProvenance || m.benchmarkProvenance || {}),
            status,
            sourceUrl: bulkSourceUrl.trim() || m.benchmarkProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            notes: 'Capability scores imported via PromptBill Admin Bulk Importer',
          };
        }
        if (patch.tokPerSec !== undefined) {
          const importedSpeed = nullableNumber(patch.tokPerSec);
          next.tokPerSec = importedSpeed;
          next.speedTokensPerSec = importedSpeed;
          next.speedProvenance = {
            ...(m.speedProvenance || {}),
            status: importedSpeed !== null ? status : 'Unavailable',
            sourceUrl: bulkSourceUrl.trim() || m.speedProvenance?.sourceUrl || null,
            lastVerified: importedSpeed !== null ? nowIso : null,
            notes: 'Speed imported via PromptBill Admin Bulk Importer',
          };
        }

        const endpoints =
          incomingEndpoints.length > 0
            ? incomingEndpoints
            : Array.isArray(next.hostingEndpoints)
            ? [...next.hostingEndpoints]
            : [];

        if (
          patch.inputPer1M !== undefined ||
          patch.outputPer1M !== undefined ||
          patch.cachedInputPer1M !== undefined ||
          patch.cacheWritePer1M !== undefined ||
          patch.batchDiscount !== undefined
        ) {
          next.pricingProvenance = {
            ...(m.pricingProvenance || {}),
            status,
            sourceUrl: bulkSourceUrl.trim() || m.pricingProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            notes: 'Pricing imported via PromptBill Admin Bulk Importer',
          };
          const offIdx = endpoints.findIndex((ep) => ep && ep.providerType === 'Official API');
          if (offIdx >= 0) {
            endpoints[offIdx] = {
              ...endpoints[offIdx],
              ...(patch.inputPer1M !== undefined ? { inputPer1M: nullableNumber(patch.inputPer1M) } : {}),
              ...(patch.outputPer1M !== undefined ? { outputPer1M: nullableNumber(patch.outputPer1M) } : {}),
              ...(patch.cachedInputPer1M !== undefined
                ? { cachedInputPer1M: nullableNumber(patch.cachedInputPer1M) }
                : {}),
              ...(patch.cacheWritePer1M !== undefined
                ? { cacheWritePer1M: nullableNumber(patch.cacheWritePer1M) }
                : {}),
              ...(patch.batchDiscount !== undefined
                ? { batchDiscount: nullableNumber(patch.batchDiscount) }
                : {}),
              lastVerified: nowIso,
              evidenceStatus: status,
            };
          }
        }

        next.hostingEndpoints = endpoints;
        if (
          next.pricingUnit === 'per_1m_tokens' &&
          typeof next.inputPer1M === 'number' &&
          typeof next.outputPer1M === 'number' &&
          (patch.inputPer1M !== undefined || patch.outputPer1M !== undefined)
        ) {
          next.priceHistory = appendPriceHistorySnapshot(m.priceHistory, {
            date: nowIso.slice(0, 10),
            timestamp: nowIso,
            inputPer1M: Number(next.inputPer1M),
            outputPer1M: Number(next.outputPer1M),
            source: 'catalog',
            host: `${m.provider || 'Official'} API`,
          });
        }
        if (verifiedPatch !== undefined) {
          const importedVerification = String(verifiedPatch || '').toLowerCase();
          next.evidence =
            importedVerification === 'true' || importedVerification === 'verified'
              ? 'Verified'
              : importedVerification === 'unavailable'
              ? 'Unavailable'
              : importedVerification === 'false' || importedVerification === 'estimated'
              ? 'Estimated'
              : status;
        } else if (patch.evidence === undefined) {
          next.evidence = status;
        }
        return next;
      })
    );

    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [
      `Bulk-updated ${patchBySlug.size} model(s) from imported file/table`,
      ...prev,
    ]);
    setBulkRawInput('');
    setBulkPreview([]);
    setActiveTab('catalog');
  }

  function downloadSampleCsvTemplate() {
    const sample = [
      'Model,Slug,Benchmark Score,Speed (tok/s),RPM Limit,License,AG,CO,RE,MM,KN,ML,IF,MA,Best For',
      ...models.slice(0, 5).map(
        (m) =>
          `"${m.name}",${m.slug},${m.score ?? ''},${m.tokPerSec ?? ''},"${m.rpmLimit ?? ''}",${
            m.license ?? 'Proprietary'
          },${m.ag ?? ''},${m.co ?? ''},${m.re ?? ''},${m.mm ?? ''},${m.kn ?? ''},${m.ml ?? ''},${
            m.if ?? ''
          },${m.ma ?? ''},"${m.bestFor ?? ''}"`
      ),
    ].join('\n');
    const blob = new Blob([sample + '\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'promptbill-bulk-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function getItemEdits(item: PendingQueueItem): EditableOverrides {
    return {
      ...getItemEditsDefaults(item),
      ...(item.adminEdits || {}),
      ...(overrides[item.queueId] || {}),
    };
  }

  function getItemEditsDefaults(item: PendingQueueItem): EditableOverrides {
    const draft = item.draftModel || {};
    const proposed = item.proposedValues || {};

    const rawScore = proposed.score ?? proposed.benchmarkScore ?? draft.score;
    const rawSpeed =
      proposed.tokPerSec ?? proposed.speedTokPerSec ?? draft.tokPerSec;
    const rawOfficialIn =
      proposed.officialInputPer1M ??
      (item.type === 'new_model' ? draft.inputPer1M : undefined);
    const rawOfficialOut =
      proposed.officialOutputPer1M ??
      (item.type === 'new_model' ? draft.outputPer1M : undefined);
    const rawRouterIn =
      proposed.routerInputPer1M ??
      proposed.inputPer1M ??
      proposed.officialInputPer1M ??
      draft.inputPer1M;
    const rawRouterOut =
      proposed.routerOutputPer1M ??
      proposed.outputPer1M ??
      proposed.officialOutputPer1M ??
      draft.outputPer1M;
    const rawCachedIn =
      proposed.cachedInputPer1M ??
      proposed.cachedReadPer1M ??
      draft.cachedInputPer1M;
    const rawCacheWrite =
      proposed.cacheWritePer1M ?? draft.cacheWritePer1M;
    const rawBatchDiscount =
      proposed.batchDiscount ?? draft.batchDiscount;
    const rawContextWindow =
      proposed.contextWindow ?? draft.contextWindow;

    return {
      score:
        rawScore !== null && rawScore !== undefined ? String(rawScore) : '',
      tokPerSec:
        rawSpeed !== null && rawSpeed !== undefined ? String(rawSpeed) : '',
      officialInput:
        rawOfficialIn !== null && rawOfficialIn !== undefined
          ? String(rawOfficialIn)
          : '',
      officialOutput:
        rawOfficialOut !== null && rawOfficialOut !== undefined
          ? String(rawOfficialOut)
          : '',
      cachedInput:
        rawCachedIn !== null && rawCachedIn !== undefined
          ? String(rawCachedIn)
          : '',
      cacheWrite:
        rawCacheWrite !== null && rawCacheWrite !== undefined
          ? String(rawCacheWrite)
          : '',
      routerInput:
        rawRouterIn !== null && rawRouterIn !== undefined
          ? String(rawRouterIn)
          : '',
      routerOutput:
        rawRouterOut !== null && rawRouterOut !== undefined
          ? String(rawRouterOut)
          : '',
      batchDiscount:
        rawBatchDiscount !== null && rawBatchDiscount !== undefined
          ? String(
              Number(rawBatchDiscount) <= 1
                ? Math.round(Number(rawBatchDiscount) * 100)
                : Number(rawBatchDiscount)
            )
          : '',
      contextWindow:
        rawContextWindow !== null && rawContextWindow !== undefined
          ? String(rawContextWindow)
          : '',
      markVerified: false,
    };
  }

  function updateItemEdit(queueId: string, patch: Partial<EditableOverrides>, item: PendingQueueItem) {
    const current = getItemEdits(item);
    const nextEdits = { ...current, ...patch };
    setOverrides((prev) => ({
      ...prev,
      [queueId]: nextEdits,
    }));
    setPendingItems((prev) =>
      prev.map((pending) =>
        pending.queueId === queueId ? { ...pending, adminEdits: nextEdits } : pending
      )
    );
    setHasUnpublishedChanges(true);
  }

  function parseOptionalNum(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function parseOptionalDiscount(raw: string): number | null {
    const n = parseOptionalNum(raw);
    if (n === null) return null;
    return n > 1 ? Number((n / 100).toFixed(4)) : Number(n.toFixed(4));
  }

  function buildAutoNewsDraftForApprovedItem(
    item: PendingQueueItem,
    edits: EditableOverrides
  ): AdminNewsArticleInput {
    const nowIso = new Date().toISOString();
    const dateStamp = nowIso.slice(0, 10);
    const cur = item.currentValues || {};
    const prop = item.proposedValues || {};
    const resolvedSlug = String(
      item.draftModel?.slug || item.modelSlug || slugify(item.modelName || item.modelId)
    );
    const oldIn = parseOptionalNum(String(cur.routerInputPer1M ?? cur.inputPer1M ?? ''));
    const newIn =
      parseOptionalNum(edits.routerInput) ??
      parseOptionalNum(edits.officialInput) ??
      parseOptionalNum(String(prop.routerInputPer1M ?? prop.inputPer1M ?? ''));
    const oldOut = parseOptionalNum(String(cur.routerOutputPer1M ?? cur.outputPer1M ?? ''));
    const newOut =
      parseOptionalNum(edits.routerOutput) ??
      parseOptionalNum(edits.officialOutput) ??
      parseOptionalNum(String(prop.routerOutputPer1M ?? prop.outputPer1M ?? ''));
    const isPriceDrop =
      (oldIn !== null && newIn !== null && newIn < oldIn) ||
      (oldOut !== null && newOut !== null && newOut < oldOut);
    const category: AdminNewsArticleInput['category'] =
      item.type === 'new_model'
        ? 'New Model'
        : isPriceDrop
        ? 'Price Drop'
        : item.type === 'benchmark_update'
        ? 'Benchmark Shift'
        : 'Endpoint Update';
    const inLabel = newIn !== null ? `$${newIn}` : 'N/A';
    const outLabel = newOut !== null ? `$${newOut}` : 'N/A';
    const title =
      item.type === 'new_model'
        ? `${item.modelName} API Pricing (${inLabel} In / ${outLabel} Out per 1M) & Launch Guide`
        : isPriceDrop
        ? `${item.modelName} API Price Drop: New Rates at ${inLabel} In / ${outLabel} Out per 1M`
        : `${item.modelName} (${item.provider}) API Rate & Endpoint Update`;
    const summary = `${item.modelName} (${item.provider}) update on PromptBill: input ${
      oldIn !== null ? `$${oldIn} → ` : ''
    }${inLabel}/1M, output ${oldOut !== null ? `$${oldOut} → ` : ''}${outLabel}/1M.`;

    return {
      slug: `${resolvedSlug}-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dateStamp}`,
      title,
      summary,
      category,
      publishedAt: nowIso,
      updatedAt: nowIso,
      authorName: 'PromptBill Research',
      authorUrl: 'https://promptbill.online/methodology',
      featured: isPriceDrop || item.type === 'new_model',
      relatedModelSlugs: [resolvedSlug],
      priceDeltas:
        newIn !== null || newOut !== null
          ? [
              {
                modelSlug: resolvedSlug,
                modelName: item.modelName,
                provider: item.provider,
                endpointHost: 'OpenRouter',
                oldInputPer1M: oldIn,
                newInputPer1M: newIn,
                oldOutputPer1M: oldOut,
                newOutputPer1M: newOut,
              },
            ]
          : [],
      keyTakeaways: [
        summary,
        `Compare live endpoints and estimate monthly token spend on /models/${resolvedSlug}.`,
      ],
      sections: [
        {
          heading: `${item.modelName} Pricing & Token Economics`,
          body: `${summary} Compare token costs, caching discounts, and throughput on PromptBill.`,
        },
      ],
      sourceUrls: item.sourceUrl
        ? [{ label: 'Source Reference', url: item.sourceUrl }]
        : [{ label: 'OpenRouter Models API', url: 'https://openrouter.ai/api/v1/models' }],
    };
  }

  interface StoredCatalogPricePoint {
    date: string;
    timestamp?: string;
    inputPer1M: number;
    outputPer1M: number;
    source: 'archive' | 'openrouter-live' | 'catalog';
    host?: string;
  }

  function appendPriceHistorySnapshot(
    existingHistory: unknown,
    point: StoredCatalogPricePoint
  ): StoredCatalogPricePoint[] {
    const list: StoredCatalogPricePoint[] = Array.isArray(existingHistory)
      ? existingHistory
          .filter(
            (p): p is StoredCatalogPricePoint =>
              Boolean(p) &&
              typeof p === 'object' &&
              typeof (p as StoredCatalogPricePoint).date === 'string' &&
              typeof (p as StoredCatalogPricePoint).inputPer1M === 'number' &&
              typeof (p as StoredCatalogPricePoint).outputPer1M === 'number'
          )
          .map((p) => ({ ...p }))
      : [];

    if (!Number.isFinite(point.inputPer1M) || !Number.isFinite(point.outputPer1M)) {
      return list;
    }

    const sameDayIdx = list.findIndex((p) => p.date === point.date);
    if (sameDayIdx >= 0) {
      list[sameDayIdx] = {
        ...list[sameDayIdx],
        ...point,
      };
    } else {
      const last = list[list.length - 1];
      const unchanged =
        last &&
        Math.abs(last.inputPer1M - point.inputPer1M) <= 0.0001 &&
        Math.abs(last.outputPer1M - point.outputPer1M) <= 0.0001 &&
        last.source === point.source;
      if (!unchanged) {
        list.push(point);
      }
    }

    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(-365);
  }

  function approveItem(item: PendingQueueItem) {
    const edits = getItemEdits(item);
    const nowIso = new Date().toISOString();
    const provStatus = edits.markVerified ? 'Verified' : 'Estimated';

    setModels((prevModels) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const next: any[] = [...prevModels];

      if (item.type === 'new_model' && item.draftModel) {
        const scoreVal = parseOptionalNum(edits.score);
        const speedVal = parseOptionalNum(edits.tokPerSec);
        const offIn = parseOptionalNum(edits.officialInput);
        const offOut = parseOptionalNum(edits.officialOutput);
        const cachedIn = parseOptionalNum(edits.cachedInput);
        const cacheWr = parseOptionalNum(edits.cacheWrite);
        const rIn = parseOptionalNum(edits.routerInput);
        const rOut = parseOptionalNum(edits.routerOutput);
        const batchDisc = parseOptionalDiscount(edits.batchDiscount);
        const ctxVal = edits.contextWindow.trim() || item.draftModel.contextWindow || null;
        const modalities = normalizeModalities(item.draftModel.modalities, item.draftModel.modality);
        const pricingUnit = normalizePricingUnit(item.draftModel.pricingUnit);

        const endpoints: HostingEndpoint[] = [];
        if (offIn !== null && offOut !== null) {
          endpoints.push({
            host: `${item.provider} Official API`,
            providerType: 'Official API',
            inputPer1M: offIn,
            cachedInputPer1M: cachedIn,
            cacheWritePer1M: cacheWr,
            outputPer1M: offOut,
            batchDiscount: batchDisc,
            latencyMs: null,
            notes: 'Approved via PromptBill Admin',
            currency: 'USD',
            pricingUnit,
            sourceUrl: item.sourceUrl || null,
            lastVerified: nowIso,
            evidenceStatus: provStatus,
          });
        }
        if (rIn !== null && rOut !== null) {
          endpoints.push({
            host: 'OpenRouter',
            providerType: 'Router',
            inputPer1M: rIn,
            cachedInputPer1M: null,
            cacheWritePer1M: null,
            outputPer1M: rOut,
            batchDiscount: null,
            latencyMs: null,
            notes: 'Synced from OpenRouter & approved via Admin',
            currency: 'USD',
            pricingUnit,
            sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
            lastVerified: nowIso,
            evidenceStatus: 'Verified',
          });
        }

        const resolvedSlug = String(item.draftModel.slug || item.modelSlug || item.modelId);
        const resolvedId = String(item.draftModel.id || item.modelId || resolvedSlug);

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newRecord: Record<string, any> = {
          ...item.draftModel,
          id: resolvedId,
          slug: resolvedSlug,
          rank: next.length + 1,
          evidence: provStatus,
          lifecycleStatus: 'Active',
          archived: false,
          modality: modalities[0],
          modalities,
          pricingUnit,
          score: scoreVal,
          qualityScore: scoreVal,
          tokPerSec: speedVal,
          speedTokensPerSec: speedVal,
          contextWindow: ctxVal,
          inputPer1M: offIn ?? rIn,
          cachedInputPer1M: cachedIn,
          cacheWritePer1M: cacheWr,
          outputPer1M: offOut ?? rOut,
          batchDiscount: batchDisc,
          pricingProvenance: {
            status: (offIn ?? rIn) !== null ? provStatus : 'Unavailable',
            sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
            lastVerified: nowIso,
            currency: 'USD',
            pricingUnit,
            notes: 'Approved via PromptBill Admin',
          },
          benchmarkProvenance: {
            status: scoreVal !== null ? provStatus : 'Unavailable',
            sourceUrl: null,
            lastVerified: scoreVal !== null ? nowIso : null,
            notes: scoreVal !== null ? 'Approved via PromptBill Admin' : 'No benchmark score recorded.',
          },
          speedProvenance: {
            status: speedVal !== null ? provStatus : 'Unavailable',
            sourceUrl: null,
            lastVerified: speedVal !== null ? nowIso : null,
            hardwareOrProvider: null,
            conditions: null,
            notes: speedVal !== null ? 'Approved via PromptBill Admin' : 'No speed measurement recorded.',
          },
          priceHistory:
            pricingUnit === 'per_1m_tokens' &&
            (offIn ?? rIn) !== null &&
            (offOut ?? rOut) !== null
              ? appendPriceHistorySnapshot(item.draftModel.priceHistory, {
                  date: nowIso.slice(0, 10),
                  timestamp: nowIso,
                  inputPer1M: (offIn ?? rIn) as number,
                  outputPer1M: (offOut ?? rOut) as number,
                  source: offIn !== null ? 'catalog' : 'openrouter-live',
                  host: offIn !== null ? `${item.provider} Official API` : 'OpenRouter',
                })
              : Array.isArray(item.draftModel.priceHistory)
              ? item.draftModel.priceHistory
              : [],
          hostingEndpoints: endpoints,
        };

        const existingIdx = next.findIndex((m) => m.slug === resolvedSlug || m.id === resolvedId);
        if (existingIdx >= 0) {
          next[existingIdx] = newRecord;
        } else {
          next.push(newRecord);
        }
      } else if (item.type === 'price_update') {
        const idx = next.findIndex((m) => m.slug === item.modelSlug || m.id === item.modelId);
        if (idx >= 0) {
          const target = { ...next[idx] };
          const rIn = parseOptionalNum(edits.routerInput);
          const rOut = parseOptionalNum(edits.routerOutput);
          const cachedIn = parseOptionalNum(edits.cachedInput);
          const cacheWr = parseOptionalNum(edits.cacheWrite);
          const batchDisc = parseOptionalDiscount(edits.batchDiscount);
          if (cachedIn !== null) target.cachedInputPer1M = cachedIn;
          if (cacheWr !== null) target.cacheWritePer1M = cacheWr;
          if (batchDisc !== null) target.batchDiscount = batchDisc;

          const endpoints = Array.isArray(target.hostingEndpoints) ? [...target.hostingEndpoints] : [];
          const routerIdx = endpoints.findIndex(
            (ep) => ep && (ep.providerType === 'Router' || /openrouter/i.test(String(ep.host || '')))
          );
          if (rIn !== null && rOut !== null) {
            const updatedEp = {
              ...(routerIdx >= 0 ? endpoints[routerIdx] : {}),
              host: 'OpenRouter',
              providerType: 'Router',
              inputPer1M: rIn,
              outputPer1M: rOut,
              currency: 'USD',
              pricingUnit: 'per 1M tokens',
              sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
              lastVerified: nowIso,
              evidenceStatus: 'Verified',
            };
            if (routerIdx >= 0) endpoints[routerIdx] = updatedEp;
            else endpoints.push(updatedEp);
          }
          target.hostingEndpoints = endpoints;
          if (rIn !== null && rOut !== null) {
            const hasOfficial = endpoints.some((ep) => ep && ep.providerType === 'Official API');
            if (!hasOfficial) {
              target.inputPer1M = rIn;
              target.outputPer1M = rOut;
              target.pricingProvenance = {
                ...(target.pricingProvenance || {}),
                status: 'Verified',
                sourceUrl: item.sourceUrl || 'https://openrouter.ai/api/v1/models',
                lastVerified: nowIso,
                currency: 'USD',
                pricingUnit: 'per 1M tokens',
                notes: 'Router price update approved via PromptBill Admin',
              };
            }
            target.priceHistory = appendPriceHistorySnapshot(target.priceHistory, {
              date: nowIso.slice(0, 10),
              timestamp: nowIso,
              inputPer1M: rIn,
              outputPer1M: rOut,
              source: 'openrouter-live',
              host: 'OpenRouter',
            });
          }
          next[idx] = target;
        }
      } else if (item.type === 'benchmark_update') {
        const idx = next.findIndex((m) => m.slug === item.modelSlug || m.id === item.modelId);
        if (idx >= 0) {
          const target = { ...next[idx] };
          const scoreVal = parseOptionalNum(edits.score);
          const speedVal = parseOptionalNum(edits.tokPerSec);
          if (scoreVal !== null) {
            target.score = scoreVal;
            target.qualityScore = scoreVal;
            target.benchmarkProvenance = {
              status: provStatus,
              sourceUrl: item.sourceUrl || target.benchmarkProvenance?.sourceUrl || null,
              lastVerified: nowIso,
              notes: 'Benchmark update approved via PromptBill Admin',
            };
          }
          if (speedVal !== null) {
            target.tokPerSec = speedVal;
            target.speedTokensPerSec = speedVal;
            target.speedProvenance = {
              status: provStatus,
              sourceUrl: item.sourceUrl || target.speedProvenance?.sourceUrl || null,
              lastVerified: nowIso,
              hardwareOrProvider: target.speedProvenance?.hardwareOrProvider || null,
              conditions: null,
              notes: 'Speed update approved via PromptBill Admin',
            };
          }
          if (edits.markVerified) target.evidence = 'Verified';
          next[idx] = target;
        }
      }

      return next;
    });

    const autoDraft = buildAutoNewsDraftForApprovedItem(item, edits);
    setNewsItems((prev) => {
      const idx = prev.findIndex((a) => a.slug === autoDraft.slug);
      return idx >= 0 ? prev.map((a, i) => (i === idx ? autoDraft : a)) : [autoDraft, ...prev];
    });
    setPendingItems((prev) => prev.filter((p) => p.queueId !== item.queueId));
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [
      `Approved: ${item.modelName} (${item.type.replace('_', ' ')}) + staged news draft "${autoDraft.title}"`,
      ...prev,
    ]);
  }

  function rejectItem(item: PendingQueueItem) {
    setPendingItems((prev) => prev.filter((p) => p.queueId !== item.queueId));
    setDismissedCount((c) => c + 1);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Dismissed: ${item.modelName}`, ...prev]);
  }

  function approveAllVisible() {
    for (const item of filteredPending) {
      approveItem(item);
    }
  }

  function dismissAllVisible() {
    if (filteredPending.length === 0) return;
    const ok = window.confirm(`Dismiss all ${filteredPending.length} visible pending item(s)?`);
    if (!ok) return;
    const ids = new Set(filteredPending.map((i) => i.queueId));
    setPendingItems((prev) => prev.filter((p) => !ids.has(p.queueId)));
    setDismissedCount((c) => c + ids.size);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Dismissed ${ids.size} visible pending item(s)`, ...prev]);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function startEditingLiveModel(m: any) {
    setEditingLiveSlug(m.slug);
    setLiveEditForm({
      score: m.score !== null && m.score !== undefined ? String(m.score) : '',
      tokPerSec: m.tokPerSec !== null && m.tokPerSec !== undefined ? String(m.tokPerSec) : '',
      inputPer1M: m.inputPer1M !== null && m.inputPer1M !== undefined ? String(m.inputPer1M) : '',
      outputPer1M: m.outputPer1M !== null && m.outputPer1M !== undefined ? String(m.outputPer1M) : '',
      cachedInputPer1M:
        m.cachedInputPer1M !== null && m.cachedInputPer1M !== undefined
          ? String(m.cachedInputPer1M)
          : '',
      cacheWritePer1M:
        m.cacheWritePer1M !== null && m.cacheWritePer1M !== undefined
          ? String(m.cacheWritePer1M)
          : '',
      batchDiscount:
        m.batchDiscount !== null && m.batchDiscount !== undefined
          ? String(Math.round(Number(m.batchDiscount) * 100))
          : '',
      rpmLimit: m.rpmLimit ? String(m.rpmLimit) : '',
      tpmLimit: m.tpmLimit ? String(m.tpmLimit) : '',
      contextWindow: m.contextWindow ? String(m.contextWindow) : '',
      license: m.licenseLabel ? String(m.licenseLabel) : m.license ? String(m.license) : '',
      bestFor: m.bestFor ? String(m.bestFor) : '',
      modalities: normalizeModalities(m.modalities, m.modality),
      pricingUnit: normalizePricingUnit(m.pricingUnit),
      lifecycleStatus: m.lifecycleStatus ? String(m.lifecycleStatus) : 'Active',
      successorSlug: m.successorSlug ? String(m.successorSlug) : '',
      archived: Boolean(m.archived),
      ag: m.ag !== null && m.ag !== undefined ? String(m.ag) : '',
      co: m.co !== null && m.co !== undefined ? String(m.co) : '',
      re: m.re !== null && m.re !== undefined ? String(m.re) : '',
      mm: m.mm !== null && m.mm !== undefined ? String(m.mm) : '',
      kn: m.kn !== null && m.kn !== undefined ? String(m.kn) : '',
      ml: m.ml !== null && m.ml !== undefined ? String(m.ml) : '',
      ifScore: m.if !== null && m.if !== undefined ? String(m.if) : '',
      ma: m.ma !== null && m.ma !== undefined ? String(m.ma) : '',
      verified: m.evidence === 'Verified',
      logoUrl: typeof m.logoUrl === 'string' ? m.logoUrl : '',
      iconKey: normalizeModelIconKey(m.iconKey) || '',
      featured: m.featured === true,
      hostingEndpoints: mapRecordEndpointsToRows(
        m.hostingEndpoints,
        m.evidence === 'Verified'
      ),
    });
  }

  function updateLiveEndpointRow(index: number, patch: Partial<EditableEndpointFormRow>) {
    setLiveEditForm((prev) => ({
      ...prev,
      hostingEndpoints: prev.hostingEndpoints.map((row, i) =>
        i === index ? { ...row, ...patch } : row
      ),
    }));
  }

  function addLiveEndpointRow(
    presetType: EndpointProviderType = 'Inference Cloud',
    presetHost = ''
  ) {
    setLiveEditForm((prev) => ({
      ...prev,
      hostingEndpoints: [
        ...prev.hostingEndpoints,
        emptyEndpointRow(presetType, presetHost, prev.verified),
      ],
    }));
  }

  function removeLiveEndpointRow(index: number) {
    setLiveEditForm((prev) => ({
      ...prev,
      hostingEndpoints: prev.hostingEndpoints.filter((_, i) => i !== index),
    }));
  }

  function saveLiveModelEdit(slug: string) {
    const nowIso = new Date().toISOString();
    const scoreVal = parseOptionalNum(liveEditForm.score);
    const speedVal = parseOptionalNum(liveEditForm.tokPerSec);
    const inVal = parseOptionalNum(liveEditForm.inputPer1M);
    const outVal = parseOptionalNum(liveEditForm.outputPer1M);
    const cachedInVal = parseOptionalNum(liveEditForm.cachedInputPer1M);
    const cacheWrVal = parseOptionalNum(liveEditForm.cacheWritePer1M);
    const batchVal = parseOptionalDiscount(liveEditForm.batchDiscount);
    const status = liveEditForm.verified ? 'Verified' : 'Estimated';

    setModels((prev) =>
      prev.map((m) => {
        if (m.slug !== slug) return m;

        const normalizedEndpoints: HostingEndpoint[] = [];
        for (const row of liveEditForm.hostingEndpoints) {
          const ep = normalizeEndpointForSave(row, nowIso, status);
          if (ep) normalizedEndpoints.push({ ...ep, pricingUnit: liveEditForm.pricingUnit });
        }

        const offIdx = normalizedEndpoints.findIndex((ep) => ep.providerType === 'Official API');
        if (offIdx >= 0 && (inVal !== null || outVal !== null)) {
          normalizedEndpoints[offIdx] = {
            ...normalizedEndpoints[offIdx],
            ...(inVal !== null ? { inputPer1M: inVal } : {}),
            ...(outVal !== null ? { outputPer1M: outVal } : {}),
            pricingUnit: liveEditForm.pricingUnit,
            ...(cachedInVal !== null ? { cachedInputPer1M: cachedInVal } : {}),
            ...(cacheWrVal !== null ? { cacheWritePer1M: cacheWrVal } : {}),
            ...(batchVal !== null ? { batchDiscount: batchVal } : {}),
            lastVerified: nowIso,
            evidenceStatus: status,
          };
        } else if (offIdx === -1 && inVal !== null && outVal !== null && normalizedEndpoints.length === 0) {
          normalizedEndpoints.push({
            host: `${m.provider} Official API`,
            providerType: 'Official API',
            inputPer1M: inVal,
            outputPer1M: outVal,
            cachedInputPer1M: cachedInVal,
            cacheWritePer1M: cacheWrVal,
            batchDiscount: batchVal,
            latencyMs: null,
            notes: 'Updated via PromptBill Admin',
            currency: 'USD',
            pricingUnit: liveEditForm.pricingUnit,
            sourceUrl: m.pricingProvenance?.sourceUrl || null,
            lastVerified: nowIso,
            evidenceStatus: status,
          });
        }

        return {
          ...m,
          evidence: status,
          modality: normalizeModalities(liveEditForm.modalities)[0],
          modalities: normalizeModalities(liveEditForm.modalities),
          pricingUnit: liveEditForm.pricingUnit,
          logoUrl: liveEditForm.logoUrl.trim() || null,
          iconKey: normalizeModelIconKey(liveEditForm.iconKey),
          featured: liveEditForm.featured,
          score: scoreVal,
          qualityScore: scoreVal,
          tokPerSec: speedVal,
          speedTokensPerSec: speedVal,
          inputPer1M: inVal,
          outputPer1M: outVal,
          cachedInputPer1M: cachedInVal,
          cacheWritePer1M: cacheWrVal,
          batchDiscount: batchVal,
          rpmLimit: liveEditForm.rpmLimit.trim() || null,
          tpmLimit: liveEditForm.tpmLimit.trim() || null,
          contextWindow: liveEditForm.contextWindow.trim() || null,
          license: liveEditForm.license.trim() || null,
          bestFor: liveEditForm.bestFor.trim() || null,
          lifecycleStatus: liveEditForm.lifecycleStatus || 'Active',
          successorSlug: liveEditForm.successorSlug.trim() || null,
          archived: liveEditForm.archived,
          ag: parseOptionalNum(liveEditForm.ag),
          co: parseOptionalNum(liveEditForm.co),
          re: parseOptionalNum(liveEditForm.re),
          mm: parseOptionalNum(liveEditForm.mm),
          kn: parseOptionalNum(liveEditForm.kn),
          ml: parseOptionalNum(liveEditForm.ml),
          if: parseOptionalNum(liveEditForm.ifScore),
          ma: parseOptionalNum(liveEditForm.ma),
          pricingProvenance: {
            ...(m.pricingProvenance || {}),
            status: inVal !== null && outVal !== null ? status : 'Unavailable',
            lastVerified: nowIso,
            pricingUnit: liveEditForm.pricingUnit,
          },
          benchmarkProvenance: {
            ...(m.benchmarkProvenance || {}),
            status: scoreVal !== null ? status : 'Unavailable',
            lastVerified: scoreVal !== null ? nowIso : null,
          },
          speedProvenance: {
            ...(m.speedProvenance || {}),
            status: speedVal !== null ? status : 'Unavailable',
            lastVerified: speedVal !== null ? nowIso : null,
          },
          priceHistory:
            liveEditForm.pricingUnit === 'per_1m_tokens' && inVal !== null && outVal !== null
              ? appendPriceHistorySnapshot(m.priceHistory, {
                  date: nowIso.slice(0, 10),
                  timestamp: nowIso,
                  inputPer1M: inVal,
                  outputPer1M: outVal,
                  source: 'catalog',
                  host: `${m.provider || 'Official'} API`,
                })
              : Array.isArray(m.priceHistory)
              ? m.priceHistory
              : [],
          hostingEndpoints: normalizedEndpoints,
        };
      })
    );

    setEditingLiveSlug(null);
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Updated live model: ${slug}`, ...prev]);
  }

  function handleAddManualModel(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = manualForm.name.trim();
    if (!cleanName) return;
    const resolvedSlug = slugify(manualForm.slug.trim() || cleanName);
    if (!resolvedSlug) return;

    const nowIso = new Date().toISOString();
    const status = manualForm.verified ? 'Verified' : 'Estimated';
    const inVal = parseOptionalNum(manualForm.inputPer1M);
    const outVal = parseOptionalNum(manualForm.outputPer1M);
    const cachedInVal = parseOptionalNum(manualForm.cachedInputPer1M);
    const cacheWrVal = parseOptionalNum(manualForm.cacheWritePer1M);
    const batchVal = parseOptionalDiscount(manualForm.batchDiscount);
    const scoreVal = parseOptionalNum(manualForm.score);
    const speedVal = parseOptionalNum(manualForm.tokPerSec);
    const maxOutVal = parseOptionalNum(manualForm.maxOutputTokens);
    const providerClean = manualForm.provider.trim() || 'Unknown';

    const customEndpoints: HostingEndpoint[] = [];
    for (const row of manualForm.hostingEndpoints) {
      const ep = normalizeEndpointForSave(row, nowIso, status);
      if (ep) customEndpoints.push({ ...ep, pricingUnit: manualForm.pricingUnit });
    }

    const hasOfficialEp = customEndpoints.some((ep) => ep.providerType === 'Official API');
    const finalEndpoints: HostingEndpoint[] = hasOfficialEp
      ? customEndpoints
      : inVal !== null && outVal !== null
      ? [
          {
            host: `${providerClean} Official API`,
            providerType: 'Official API',
            inputPer1M: inVal,
            cachedInputPer1M: cachedInVal,
            cacheWritePer1M: cacheWrVal,
            outputPer1M: outVal,
            batchDiscount: batchVal,
            latencyMs: null,
            notes: 'Added via PromptBill Admin',
            currency: 'USD',
            pricingUnit: manualForm.pricingUnit,
            sourceUrl: null,
            lastVerified: nowIso,
            evidenceStatus: status,
          },
          ...customEndpoints,
        ]
      : customEndpoints;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newRecord: Record<string, any> = {
      id: resolvedSlug,
      slug: resolvedSlug,
      rank: models.length + 1,
      name: cleanName,
      provider: providerClean,
      providerSlug: slugify(providerClean),
      family: null,
      license: manualForm.license.trim() || null,
      evidence: status,
      lifecycleStatus: 'Active',
      archived: false,
      modality: normalizeModalities(manualForm.modalities)[0],
      modalities: normalizeModalities(manualForm.modalities),
      pricingUnit: manualForm.pricingUnit,
      logoUrl: manualForm.logoUrl.trim() || null,
      iconKey: normalizeModelIconKey(manualForm.iconKey),
      featured: manualForm.featured,
      score: scoreVal,
      qualityScore: scoreVal,
      interval: null,
      elo: null,
      inputPer1M: inVal,
      cachedInputPer1M: cachedInVal,
      cacheWritePer1M: cacheWrVal,
      outputPer1M: outVal,
      longContextMultiplierInput: null,
      longContextMultiplierOutput: null,
      longContextThresholdTokens: null,
      contextWindow: manualForm.contextWindow.trim() || null,
      maxOutputTokens: maxOutVal,
      tokPerSec: speedVal,
      speedTokensPerSec: speedVal,
      ag: null,
      co: null,
      re: null,
      mm: null,
      kn: null,
      ml: null,
      if: null,
      ma: null,
      rpmLimit: manualForm.rpmLimit.trim() || null,
      tpmLimit: null,
      tpdLimit: null,
      batchDiscount: batchVal,
      tier: null,
      bestFor: manualForm.bestFor.trim() || null,
      notes: manualForm.notes.trim() || 'Added manually via PromptBill Admin.',
      pricingProvenance: {
        status: inVal !== null && outVal !== null ? status : 'Unavailable',
        sourceUrl: null,
        lastVerified: nowIso,
        currency: 'USD',
        pricingUnit: manualForm.pricingUnit,
        notes: 'Added via PromptBill Admin',
      },
      benchmarkProvenance: {
        status: scoreVal !== null ? status : 'Unavailable',
        sourceUrl: null,
        lastVerified: scoreVal !== null ? nowIso : null,
        notes: scoreVal !== null ? 'Added via PromptBill Admin' : 'No benchmark score recorded.',
      },
      speedProvenance: {
        status: speedVal !== null ? status : 'Unavailable',
        sourceUrl: null,
        lastVerified: speedVal !== null ? nowIso : null,
        hardwareOrProvider: null,
        conditions: null,
        notes: speedVal !== null ? 'Added via PromptBill Admin' : 'No speed measurement recorded.',
      },
      priceHistory:
        manualForm.pricingUnit === 'per_1m_tokens' && inVal !== null && outVal !== null
          ? appendPriceHistorySnapshot([], {
              date: nowIso.slice(0, 10),
              timestamp: nowIso,
              inputPer1M: inVal,
              outputPer1M: outVal,
              source: 'catalog',
              host: `${providerClean} Official API`,
            })
          : [],
      hostingEndpoints: finalEndpoints,
    };

    setModels((prev) => {
      const idx = prev.findIndex((m) => m.slug === resolvedSlug || m.id === resolvedSlug);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = newRecord;
        return copy;
      }
      return [...prev, newRecord];
    });

    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [`Added manual model: ${cleanName} (${resolvedSlug})`, ...prev]);
    setManualForm({
      name: '',
      slug: '',
      provider: providerClean,
      license: 'Proprietary',
      contextWindow: '128K',
      maxOutputTokens: '16384',
      inputPer1M: '',
      outputPer1M: '',
      cachedInputPer1M: '',
      cacheWritePer1M: '',
      batchDiscount: '',
      score: '',
      tokPerSec: '',
      rpmLimit: '',
      bestFor: '',
      modalities: ['text'],
      pricingUnit: 'per_1m_tokens',
      notes: '',
      verified: true,
      logoUrl: '',
      iconKey: '',
      featured: false,
      hostingEndpoints: [],
    });
    setActiveTab('catalog');
  }

  async function publishToGitHub() {
    setPublishing(true);
    setPublishBanner(null);

    const modelsJsonContent = getModelsJsonContent();
    const pendingJsonContent = getPendingJsonContent();
    const newsJsonContent = JSON.stringify(newsItems, null, 2) + '\n';
    const siteDataJsonContents = Object.fromEntries(
      dirtySiteData.map((key) => [key, `${JSON.stringify(siteData[key], null, 2)}\n`])
    ) as Partial<Record<AdminSiteDataKey, string>>;

    try {
      const res = await fetch('/api/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPassword,
          modelsJsonContent,
          pendingJsonContent,
          newsJsonContent,
          siteDataJsonContents,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setHasUnpublishedChanges(false);
        setDismissedCount(0);
        setOverrides({});
        setDirtySiteData([]);
        try {
          window.localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY);
        } catch {
          // Ignore storage clear errors
        }
        setPublishBanner({ type: 'success', text: data.message });
      } else {
        setPublishBanner({
          type: data.needsSetup ? 'warn' : 'error',
          text: data.error || 'Could not publish automatically.',
        });
      }
    } catch {
      setPublishBanner({
        type: 'error',
        text: 'Network error while publishing. You can still download models.json below.',
      });
    } finally {
      setPublishing(false);
    }
  }

  function downloadJsonFile(filename: string, content: string) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function applySiteData(key: AdminSiteDataKey, value: unknown) {
    setSiteData((current) => ({ ...current, [key]: value }));
    setDirtySiteData((current) => (current.includes(key) ? current : [...current, key]));
    setHasUnpublishedChanges(true);
    setPublishBanner(null);
  }

  async function importPendingRegistry(file: File | undefined) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { items?: unknown };
      if (!Array.isArray(parsed.items)) {
        throw new Error('Pending registry JSON must contain an items array.');
      }
      const normalized = parsed.items.map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          throw new Error(`Pending item ${index + 1} must be an object.`);
        }
        const record = item as PendingQueueItem;
        return {
          ...record,
          ...(record.draftModel
            ? { draftModel: normalizeModelForExport(record.draftModel) }
            : {}),
        };
      });
      setPendingItems(normalized);
      setHasUnpublishedChanges(true);
      setPublishBanner(null);
      setStatusLog((current) => [`Imported ${normalized.length} pending registry items`, ...current]);
    } catch (caught) {
      setPublishBanner({
        type: 'error',
        text: caught instanceof Error ? caught.message : 'Could not import pending registry JSON.',
      });
    } finally {
      if (pendingRegistryUploadRef.current) pendingRegistryUploadRef.current.value = '';
    }
  }

  function getModelsJsonContent(): string {
    return JSON.stringify(models.map((model) => normalizeModelForExport(model)), null, 2) + '\n';
  }

  function getPendingJsonContent(): string {
    const formattedModels = pendingItems.map((item, idx) => {
      const edits = getItemEdits(item);
      const dm = item.draftModel || {};
      const pv = item.proposedValues || {};
      const cv = item.currentValues || {};

      const slug = String(dm.slug || item.modelSlug || item.modelId || `pending-model-${idx + 1}`);
      const id = String(dm.id || item.modelId || slug);
      const name = String(dm.name || item.modelName || slug);
      const provider = String(dm.provider || item.provider || 'Unknown');
      const providerSlug = String(dm.providerSlug || slugify(provider));

      const score =
        parseOptionalNum(edits.score) ??
        nullableNumber(pv.score ?? pv.benchmarkScore ?? dm.score);
      const tokPerSec =
        parseOptionalNum(edits.tokPerSec) ??
        nullableNumber(pv.tokPerSec ?? pv.speedTokPerSec ?? dm.tokPerSec);
      const inputPer1M =
        parseOptionalNum(edits.officialInput) ??
        parseOptionalNum(edits.routerInput) ??
        nullableNumber(
          pv.officialInputPer1M ??
            pv.routerInputPer1M ??
            pv.inputPer1M ??
            dm.inputPer1M ??
            cv.officialInputPer1M ??
            cv.routerInputPer1M ??
            cv.inputPer1M
        );
      const outputPer1M =
        parseOptionalNum(edits.officialOutput) ??
        parseOptionalNum(edits.routerOutput) ??
        nullableNumber(
          pv.officialOutputPer1M ??
            pv.routerOutputPer1M ??
            pv.outputPer1M ??
            dm.outputPer1M ??
            cv.officialOutputPer1M ??
            cv.routerOutputPer1M ??
            cv.outputPer1M
        );
      const cachedInputPer1M =
        parseOptionalNum(edits.cachedInput) ??
        nullableNumber(pv.cachedInputPer1M ?? pv.cachedReadPer1M ?? dm.cachedInputPer1M);
      const cacheWritePer1M =
        parseOptionalNum(edits.cacheWrite) ??
        nullableNumber(pv.cacheWritePer1M ?? dm.cacheWritePer1M);
      const batchDiscount =
        parseOptionalDiscount(edits.batchDiscount) ??
        nullableNumber(pv.batchDiscount ?? dm.batchDiscount);
      const contextWindow =
        edits.contextWindow.trim() ||
        (pv.contextWindow !== undefined && pv.contextWindow !== null
          ? pv.contextWindow
          : dm.contextWindow ?? null);

      const evidence =
        edits.markVerified || pv.evidence === 'Verified' || dm.evidence === 'Verified'
          ? 'Verified'
          : typeof dm.evidence === 'string' && dm.evidence
          ? dm.evidence
          : 'Estimated';

      return normalizeModelForExport({
        id,
        slug,
        rank: typeof dm.rank === 'number' ? dm.rank : models.length + idx + 1,
        name,
        provider,
        providerSlug,
        family: dm.family ?? null,
        license: pv.license ?? dm.license ?? null,
        evidence,
        lifecycleStatus:
          typeof pv.lifecycleStatus === 'string' && pv.lifecycleStatus
            ? pv.lifecycleStatus.charAt(0).toUpperCase() + pv.lifecycleStatus.slice(1)
            : typeof dm.lifecycleStatus === 'string' && dm.lifecycleStatus
            ? dm.lifecycleStatus
            : item.type === 'new_model'
            ? 'Preview'
            : 'Active',
        archived: false,
        modality: dm.modality ?? 'text',
        modalities: dm.modalities ?? ['text'],
        pricingUnit: dm.pricingUnit ?? 'per_1m_tokens',
        logoUrl: dm.logoUrl ?? null,
        iconKey: dm.iconKey ?? null,
        featured: dm.featured === true,
        score,
        qualityScore: score,
        interval: dm.interval ?? null,
        elo: dm.elo ?? null,
        inputPer1M,
        cachedInputPer1M,
        cacheWritePer1M,
        outputPer1M,
        longContextMultiplierInput: dm.longContextMultiplierInput ?? null,
        longContextMultiplierOutput: dm.longContextMultiplierOutput ?? null,
        longContextThresholdTokens: dm.longContextThresholdTokens ?? null,
        contextWindow,
        maxOutputTokens: dm.maxOutputTokens ?? null,
        tokPerSec,
        speedTokensPerSec: tokPerSec,
        ag: dm.ag ?? null,
        co: dm.co ?? null,
        re: dm.re ?? null,
        mm: dm.mm ?? null,
        kn: dm.kn ?? null,
        ml: dm.ml ?? null,
        if: dm.if ?? null,
        ma: dm.ma ?? null,
        rpmLimit: dm.rpmLimit ?? null,
        tpmLimit: dm.tpmLimit ?? null,
        tpdLimit: dm.tpdLimit ?? null,
        batchDiscount,
        tier: dm.tier ?? null,
        bestFor: dm.bestFor ?? null,
        notes:
          typeof dm.notes === 'string' && dm.notes
            ? dm.notes
            : `${item.summary}${item.sourceUrl ? ` | Source: ${item.sourceUrl}` : ''}`,
        pricingProvenance: dm.pricingProvenance ?? {
          status: inputPer1M !== null && outputPer1M !== null ? evidence : 'Unavailable',
          sourceUrl: item.sourceUrl || null,
          lastVerified: item.detectedAt || new Date().toISOString(),
          currency: 'USD',
          pricingUnit: dm.pricingUnit ?? 'per_1m_tokens',
          notes: item.summary,
        },
        benchmarkProvenance: dm.benchmarkProvenance ?? {
          status: score !== null ? evidence : 'Unavailable',
          sourceUrl:
            typeof pv.benchmarkSource === 'string' ? pv.benchmarkSource : item.sourceUrl || null,
          lastVerified: score !== null ? item.detectedAt || new Date().toISOString() : null,
          notes: score !== null ? 'Staged in pending queue' : 'No benchmark score recorded.',
        },
        speedProvenance: dm.speedProvenance ?? {
          status: tokPerSec !== null ? evidence : 'Unavailable',
          sourceUrl: item.sourceUrl || null,
          lastVerified: tokPerSec !== null ? item.detectedAt || new Date().toISOString() : null,
          hardwareOrProvider: null,
          conditions: null,
          notes: tokPerSec !== null ? 'Staged in pending queue' : 'No speed measurement recorded.',
        },
        priceHistory: Array.isArray(dm.priceHistory) ? dm.priceHistory : [],
        hostingEndpoints: Array.isArray(dm.hostingEndpoints) ? dm.hostingEndpoints : [],
      });
    });

    return JSON.stringify(
      {
        updatedAt: new Date().toISOString(),
        items: formattedModels,
      },
      null,
      2
    ) + '\n';
  }
  const filteredPending = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pendingItems.filter((item) => {
      if (
        activeTab !== 'all' &&
        activeTab !== 'catalog' &&
        activeTab !== 'bulk_import' &&
        activeTab !== 'manual_add' &&
        activeTab !== 'news' &&
        activeTab !== 'site_data' &&
        item.type !== activeTab
      ) {
        return false;
      }
      if (providerFilter !== 'ALL' && item.provider !== providerFilter) return false;
      if (q) {
        const hay = `${item.modelName} ${item.modelSlug} ${item.provider} ${item.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pendingItems, activeTab, providerFilter, searchQuery]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (!showArchived && m.archived) return false;
      if (providerFilter !== 'ALL' && m.provider !== providerFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.slug} ${m.provider} ${m.bestFor || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [models, showArchived, providerFilter, searchQuery]);

  function applyBulkCatalogEdit() {
    if (
      selectedCatalogSlugs.length === 0 ||
      (!bulkCatalogVerification && !bulkCatalogLifecycle && !bulkCatalogFeatured)
    ) return;
    const selected = new Set(selectedCatalogSlugs);
    setModels((prev) =>
      prev.map((model) => {
        if (!selected.has(String(model.slug))) return model;
        const next = { ...model };
        if (bulkCatalogVerification) {
          next.evidence = bulkCatalogVerification;
          next.pricingProvenance = {
            ...(model.pricingProvenance || {}),
            status: bulkCatalogVerification,
          };
          next.benchmarkProvenance = {
            ...(model.benchmarkProvenance || {}),
            status: bulkCatalogVerification,
          };
          next.speedProvenance = {
            ...(model.speedProvenance || {}),
            status: bulkCatalogVerification,
          };
          if (Array.isArray(model.hostingEndpoints)) {
            next.hostingEndpoints = model.hostingEndpoints.map((endpoint: HostingEndpoint) => ({
              ...endpoint,
              evidenceStatus: bulkCatalogVerification,
            }));
          }
        }
        if (bulkCatalogLifecycle) next.lifecycleStatus = bulkCatalogLifecycle;
        if (bulkCatalogFeatured) next.featured = bulkCatalogFeatured === 'true';
        return next;
      })
    );
    setHasUnpublishedChanges(true);
    setStatusLog((prev) => [
      `Bulk-edited ${selectedCatalogSlugs.length} catalog model(s)`,
      ...prev,
    ]);
    setSelectedCatalogSlugs([]);
  }

  const counts = useMemo(
    () => ({
      all: pendingItems.length,
      new_model: pendingItems.filter((i) => i.type === 'new_model').length,
      price_update: pendingItems.filter((i) => i.type === 'price_update').length,
      benchmark_update: pendingItems.filter((i) => i.type === 'benchmark_update').length,
    }),
    [pendingItems]
  );

  const matchedBulkCount = useMemo(
    () =>
      bulkPreview.filter(
        (p) => p.matchedSlug && (Object.keys(p.fields).length > 0 || p.endpoints.length > 0)
      ).length,
    [bulkPreview]
  );

  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Unlock PromptBill Admin</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Enter your <code className="font-mono">ADMIN_PASSWORD</code> (configured in Vercel Environment Variables) to review and publish model, pricing, and benchmark updates.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (adminPassword.trim()) setUnlocked(true);
          }}
          className="space-y-3"
        >
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter admin password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 pr-16 py-2 text-sm text-slate-900"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          <button
            type="submit"
            className="w-full min-h-[42px] rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Open Approval Dashboard
          </button>
        </form>
      </div>
    );
  }

  function handleAddNewsArticle(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = newsForm.title.trim();
    const cleanSummary = newsForm.summary.trim();
    if (!cleanTitle || !cleanSummary) return;

    const resolvedSlug = slugify(newsForm.slug.trim() || cleanTitle);
    if (!resolvedSlug) return;

    const nowIso = new Date().toISOString();
    const slugs = newsForm.relatedModelSlugs
      .split(',')
      .map((s) => slugify(s.trim()))
      .filter(Boolean);

    const nIn = parseOptionalNum(newsForm.newInput);
    const nOut = parseOptionalNum(newsForm.newOutput);
    const oIn = parseOptionalNum(newsForm.oldInput);
    const oOut = parseOptionalNum(newsForm.oldOutput);

    const priceDeltas =
      nIn !== null || nOut !== null
        ? [
            {
              modelSlug: slugs[0] || resolvedSlug,
              modelName: newsForm.modelName.trim() || cleanTitle,
              provider: newsForm.provider.trim() || 'Provider',
              endpointHost: newsForm.endpointHost.trim() || undefined,
              oldInputPer1M: oIn,
              newInputPer1M: nIn,
              oldOutputPer1M: oOut,
              newOutputPer1M: nOut,
            },
          ]
        : [];

    const takeaways = newsForm.keyTakeawaysText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const article: AdminNewsArticleInput = {
      slug: resolvedSlug,
      title: cleanTitle,
      summary: cleanSummary,
      category: newsForm.category,
      publishedAt: nowIso,
      updatedAt: nowIso,
      authorName: 'PromptBill Research',
      authorUrl: 'https://promptbill.online/methodology',
      featured: newsForm.featured,
      relatedModelSlugs: slugs,
      priceDeltas,
      keyTakeaways:
        takeaways.length > 0
          ? takeaways
          : [cleanSummary, 'Check full per-1M endpoint rates and calculator tools on PromptBill.'],
      sections: [
        {
          heading: newsForm.sectionHeading.trim() || 'Update Summary',
          body:
            newsForm.sectionBody.trim() ||
            `${cleanSummary} View full model pricing and comparisons on PromptBill.`,
        },
      ],
      sourceUrls: newsForm.sourceUrl.trim()
        ? [
            {
              label: newsForm.sourceLabel.trim() || 'Source',
              url: newsForm.sourceUrl.trim(),
            },
          ]
        : [],
    };

    setNewsItems((prev) => {
      const idx = prev.findIndex((a) => a.slug === resolvedSlug);
      return idx >= 0
        ? prev.map((a, i) => (i === idx ? { ...article, publishedAt: a.publishedAt } : a))
        : [article, ...prev];
    });
    setHasUnpublishedChanges(true);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-600">
            Last GitHub Sync:{' '}
            {initialPending.updatedAt
              ? new Date(initialPending.updatedAt).toLocaleString()
              : 'Not run yet'}{' '}
            · Live Models: {models.length}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
            <span>{pendingItems.length} item(s) waiting for your approval</span>
            {dismissedCount > 0 ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                {dismissedCount} dismissed in session
              </span>
            ) : null}
            {hasUnpublishedChanges ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                Unsaved changes ready to publish
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={publishToGitHub}
            disabled={publishing}
            className="min-h-[42px] rounded-lg bg-emerald-800 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {publishing ? 'Publishing to GitHub...' : 'Publish Approved Changes to Website'}
          </button>
          <button
            type="button"
            onClick={() => downloadJsonFile('models.json', getModelsJsonContent())}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Download JSON Data
          </button>
          <button
            type="button"
            onClick={() => downloadJsonFile('pending-registry.json', getPendingJsonContent())}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Download Pending JSON Data
          </button>
          <button
            type="button"
            onClick={() => pendingRegistryUploadRef.current?.click()}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Upload Pending JSON
          </button>
          <input
            ref={pendingRegistryUploadRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => void importPendingRegistry(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => {
              setUnlocked(false);
              setAdminPassword('');
            }}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Lock
          </button>
        </div>
      </div>

      {publishBanner ? (
        <div
          className={`rounded-xl border p-4 text-xs sm:text-sm ${
            publishBanner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : publishBanner.type === 'warn'
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-rose-300 bg-rose-50 text-rose-950'
          }`}
        >
          {publishBanner.text}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: 'all', label: `All Pending (${counts.all})` },
            { id: 'new_model', label: `New Models (${counts.new_model})` },
            { id: 'price_update', label: `Price Updates (${counts.price_update})` },
            { id: 'benchmark_update', label: `Benchmarks (${counts.benchmark_update})` },
            { id: 'catalog', label: `Edit Live Catalog (${models.length})` },
            { id: 'bulk_import', label: 'Bulk Import (CSV / Table / JSON)' },
            { id: 'manual_add', label: '+ Add Model Manually' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[38px] rounded-lg px-3.5 py-2 font-semibold ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setActiveTab('news')}
            className={`min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold border ${
              activeTab === 'news'
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            News Posts ({newsItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('site_data')}
            className={`min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold border ${
              activeTab === 'site_data'
                ? 'bg-indigo-900 text-white border-indigo-900'
                : 'bg-white text-indigo-900 border-indigo-300 hover:bg-indigo-50'
            }`}
          >
            Site Data &amp; Config
          </button>
        </div>

        {activeTab !== 'catalog' &&
        activeTab !== 'bulk_import' &&
        activeTab !== 'manual_add' &&
        activeTab !== 'news' &&
        activeTab !== 'site_data' &&
        filteredPending.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={approveAllVisible}
              className="min-h-[38px] rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              Approve Visible ({filteredPending.length})
            </button>
            <button
              type="button"
              onClick={dismissAllVisible}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Dismiss Visible ({filteredPending.length})
            </button>
          </div>
        ) : null}
      </div>

      {activeTab !== 'manual_add' &&
      activeTab !== 'bulk_import' &&
      activeTab !== 'news' &&
      activeTab !== 'site_data' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 text-xs">
          <input
            type="search"
            placeholder="Search by model name, slug, or provider..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-h-[38px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-slate-900"
          />
          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800"
          >
            <option value="ALL">All Providers ({allProviders.length})</option>
            {allProviders.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
          {activeTab === 'catalog' ? (
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 px-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Show Archived</span>
            </label>
          ) : null}
          {searchQuery || providerFilter !== 'ALL' ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setProviderFilter('ALL');
              }}
              className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'bulk_import' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Bulk Import Benchmarks, Capability Scores, Endpoints &amp; Metadata
              </h3>
              <p className="text-slate-600 mt-0.5 leading-relaxed">
                Upload a <strong>.csv</strong> / <strong>.tsv</strong> / <strong>.json</strong> file or paste a copied Markdown/spreadsheet table (such as Capability Scores <code className="font-mono">AG–MA</code>, <code className="font-mono">Benchmark Score</code>, <code className="font-mono">Speed (tok/s)</code>, <code className="font-mono">RPM Limit</code>, <code className="font-mono">License</code>, <code className="font-mono">Best For</code>, or JSON <code className="font-mono">hostingEndpoints</code>). Models are automatically matched by name or slug.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleCsvTemplate}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Download Sample CSV Template
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-100">
              <span>Upload CSV / TSV / JSON File</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt,.md,.json"
                onChange={handleBulkFileUpload}
                className="hidden"
              />
            </label>
            <input
              type="url"
              placeholder="Optional verification source URL (e.g. https://...)"
              value={bulkSourceUrl}
              onChange={(e) => setBulkSourceUrl(e.target.value)}
              className="min-h-[38px] flex-1 min-w-[240px] rounded-lg border border-slate-300 px-3 py-1.5"
            />
            <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkMarkVerified}
                onChange={(e) => setBulkMarkVerified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Mark Imported Data Verified</span>
            </label>
          </div>

          <textarea
            rows={7}
            placeholder={`Paste Markdown table, CSV, TSV, or JSON here, e.g.:
| Model (slug) | AG (Agentic) | CO (Coding) | RE (Reasoning) | MM (Multimodal) | KN (Knowledge) | ML (Multilingual) |
| GPT-6.2 Astra (gpt-6-2-astra) | 96 | 95 | 96 | 93 | 94 | 93 |`}
            value={bulkRawInput}
            onChange={(e) => {
              setBulkRawInput(e.target.value);
              parseBulkText(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900"
          />

          {bulkParseError ? (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-rose-900">
              {bulkParseError}
            </div>
          ) : null}

          {bulkPreview.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-900">
                  Preview: {matchedBulkCount} of {bulkPreview.length} row(s) matched to existing catalog models
                </div>
                <button
                  type="button"
                  disabled={matchedBulkCount === 0}
                  onClick={applyBulkPatches}
                  className="min-h-[40px] rounded-lg bg-emerald-800 px-4 py-2 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  Apply {matchedBulkCount} Matched Model Update(s)
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 font-semibold text-slate-800">
                      <th className="py-2 px-3">Row Input</th>
                      <th className="py-2 px-3">Matched Live Model</th>
                      <th className="py-2 px-3">Fields &amp; Endpoints to Fill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bulkPreview.map((p, idx) => {
                      const summaryParts = [
                        ...Object.entries(p.fields).map(([k, v]) => `${k}: ${v}`),
                        ...(p.endpoints.length > 0
                          ? [`endpoints (${p.endpoints.length}): ${p.endpoints.map((e) => e.host).join(', ')}`]
                          : []),
                      ];
                      return (
                        <tr key={idx} className={p.matchedSlug ? 'bg-white' : 'bg-amber-50/70'}>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {p.keyRaw} <span className="font-mono text-slate-500">({p.slugGuess})</span>
                          </td>
                          <td className="py-2 px-3">
                            {p.matchedSlug ? (
                              <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                                ✓ {p.matchedName} ({p.matchedSlug})
                              </span>
                            ) : (
                              <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                                Not found in live catalog (approve or add model first)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">
                            {summaryParts.join(' · ') || 'No recognized columns'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : activeTab === 'manual_add' ? (
        <form
          onSubmit={handleAddManualModel}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">Add Model Manually to Catalog</h3>
            <p className="text-slate-600 mt-0.5">
              Use this for flagship models before they appear on OpenRouter. After adding, click{' '}
              <strong>Publish Approved Changes to Website</strong> at the top.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Model Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Claude Sonnet 4.6"
                value={manualForm.name}
                onChange={(e) =>
                  setManualForm({
                    ...manualForm,
                    name: e.target.value,
                    slug: slugify(e.target.value),
                  })
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">URL Slug *</span>
              <input
                type="text"
                required
                placeholder="claude-sonnet-4-6"
                value={manualForm.slug}
                onChange={(e) => setManualForm({ ...manualForm, slug: slugify(e.target.value) })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Provider *</span>
              <input
                type="text"
                required
                placeholder="Anthropic"
                value={manualForm.provider}
                onChange={(e) => setManualForm({ ...manualForm, provider: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Custom Logo URL (optional)</span>
              <input
                type="url"
                placeholder="https://provider.example/logo.svg"
                value={manualForm.logoUrl}
                onChange={(e) => setManualForm({ ...manualForm, logoUrl: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Provider Icon Override</span>
              <select
                value={manualForm.iconKey}
                onChange={(e) =>
                  setManualForm({
                    ...manualForm,
                    iconKey: normalizeModelIconKey(e.target.value) || '',
                  })
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="">Auto-detect from provider and model</option>
                {ICON_KEY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="inline-flex min-h-[38px] items-center gap-2 font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={manualForm.featured}
                onChange={(e) => setManualForm({ ...manualForm, featured: e.target.checked })}
                className="rounded border-slate-300"
              />
              Feature this model
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Pricing Unit</span>
              <select
                value={manualForm.pricingUnit}
                onChange={(e) =>
                  setManualForm({
                    ...manualForm,
                    pricingUnit: normalizePricingUnit(e.target.value),
                  })
                }
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                {PRICING_UNIT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="sm:col-span-2">
              <legend className="font-semibold text-slate-700 mb-1">Modalities</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {MODALITY_OPTIONS.map((option) => (
                  <label key={option.value} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={manualForm.modalities.includes(option.value)}
                      onChange={(e) =>
                        setManualForm((prev) => {
                          const modalities = e.target.checked
                            ? [...prev.modalities, option.value]
                            : prev.modalities.filter((value) => value !== option.value);
                          return {
                            ...prev,
                            modalities: modalities.length > 0 ? modalities : [option.value],
                          };
                        })
                      }
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">
                {pricingAmountLabel(manualForm.pricingUnit, 'Input')} ($)
              </span>
              <input
                type="number"
                step="any"
                placeholder="3.00"
                value={manualForm.inputPer1M}
                onChange={(e) => setManualForm({ ...manualForm, inputPer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">
                {pricingAmountLabel(manualForm.pricingUnit, 'Output')} ($)
              </span>
              <input
                type="number"
                step="any"
                placeholder="15.00"
                value={manualForm.outputPer1M}
                onChange={(e) => setManualForm({ ...manualForm, outputPer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Cached Read / 1M ($)</span>
              <input
                type="number"
                step="any"
                placeholder="0.30"
                value={manualForm.cachedInputPer1M}
                onChange={(e) => setManualForm({ ...manualForm, cachedInputPer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Cache Write / 1M ($)</span>
              <input
                type="number"
                step="any"
                placeholder="3.75"
                value={manualForm.cacheWritePer1M}
                onChange={(e) => setManualForm({ ...manualForm, cacheWritePer1M: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Batch Discount (%)</span>
              <input
                type="number"
                step="1"
                placeholder="50"
                value={manualForm.batchDiscount}
                onChange={(e) => setManualForm({ ...manualForm, batchDiscount: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Benchmark Score</span>
              <input
                type="number"
                step="0.1"
                placeholder="89.5"
                value={manualForm.score}
                onChange={(e) => setManualForm({ ...manualForm, score: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Speed (tok/s)</span>
              <input
                type="number"
                step="1"
                placeholder="120"
                value={manualForm.tokPerSec}
                onChange={(e) => setManualForm({ ...manualForm, tokPerSec: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Context Window</span>
              <input
                type="text"
                placeholder="200K"
                value={manualForm.contextWindow}
                onChange={(e) => setManualForm({ ...manualForm, contextWindow: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">License</span>
              <input
                type="text"
                placeholder="Proprietary or Open-Weight"
                value={manualForm.license}
                onChange={(e) => setManualForm({ ...manualForm, license: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">RPM Limit</span>
              <input
                type="text"
                placeholder="4,000 RPM"
                value={manualForm.rpmLimit}
                onChange={(e) => setManualForm({ ...manualForm, rpmLimit: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Best For / Workload Tags</span>
              <input
                type="text"
                placeholder="Coding, agentic workflows, long-context synthesis"
                value={manualForm.bestFor}
                onChange={(e) => setManualForm({ ...manualForm, bestFor: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Notes</span>
              <input
                type="text"
                placeholder="Official pricing verified from provider docs"
                value={manualForm.notes}
                onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                className="min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
          </div>

          <EndpointEditorList
            rows={manualForm.hostingEndpoints}
            onAdd={(presetType, presetHost) =>
              setManualForm((prev) => ({
                ...prev,
                hostingEndpoints: [
                  ...prev.hostingEndpoints,
                  emptyEndpointRow(presetType, presetHost, prev.verified),
                ],
              }))
            }
            onUpdate={(idx, patch) =>
              setManualForm((prev) => ({
                ...prev,
                hostingEndpoints: prev.hostingEndpoints.map((r, i) =>
                  i === idx ? { ...r, ...patch } : r
                ),
              }))
            }
            onRemove={(idx) =>
              setManualForm((prev) => ({
                ...prev,
                hostingEndpoints: prev.hostingEndpoints.filter((_, i) => i !== idx),
              }))
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={manualForm.verified}
                onChange={(e) => setManualForm({ ...manualForm, verified: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Mark as Verified</span>
            </label>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900"
            >
              Add to Working Catalog
            </button>
          </div>
        </form>
      ) : activeTab === 'catalog' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={
                  filteredCatalog.length > 0 &&
                  filteredCatalog.every((model) => selectedCatalogSlugs.includes(String(model.slug)))
                }
                onChange={(e) =>
                  setSelectedCatalogSlugs((prev) => {
                    const visible = new Set(filteredCatalog.map((model) => String(model.slug)));
                    return e.target.checked
                      ? Array.from(new Set([...prev, ...visible]))
                      : prev.filter((slug) => !visible.has(slug));
                  })
                }
              />
              Select visible ({filteredCatalog.length})
            </label>
            <span className="font-semibold text-slate-600">
              {selectedCatalogSlugs.length} selected
            </span>
            <select
              aria-label="Bulk verification status"
              value={bulkCatalogVerification}
              onChange={(e) =>
                setBulkCatalogVerification(
                  e.target.value as '' | 'Verified' | 'Estimated' | 'Unavailable'
                )
              }
              className="min-h-[34px] rounded border border-slate-300 bg-white px-2.5"
            >
              <option value="">Keep verification</option>
              <option value="Verified">Mark Verified</option>
              <option value="Estimated">Mark Estimated</option>
              <option value="Unavailable">Mark Unavailable</option>
            </select>
            <select
              aria-label="Bulk lifecycle status"
              value={bulkCatalogLifecycle}
              onChange={(e) => setBulkCatalogLifecycle(e.target.value)}
              className="min-h-[34px] rounded border border-slate-300 bg-white px-2.5"
            >
              <option value="">Keep lifecycle</option>
              <option value="Active">Active</option>
              <option value="Preview">Preview</option>
              <option value="Deprecated">Deprecated</option>
              <option value="Legacy">Legacy</option>
            </select>
            <select
              aria-label="Bulk featured status"
              value={bulkCatalogFeatured}
              onChange={(e) => setBulkCatalogFeatured(e.target.value as '' | 'true' | 'false')}
              className="min-h-[34px] rounded border border-slate-300 bg-white px-2.5"
            >
              <option value="">Keep featured</option>
              <option value="true">Feature selected</option>
              <option value="false">Unfeature selected</option>
            </select>
            <button
              type="button"
              disabled={
                selectedCatalogSlugs.length === 0 ||
                (!bulkCatalogVerification && !bulkCatalogLifecycle && !bulkCatalogFeatured)
              }
              onClick={applyBulkCatalogEdit}
              className="min-h-[34px] rounded bg-emerald-800 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              Apply to Selected
            </button>
            {selectedCatalogSlugs.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedCatalogSlugs([])}
                className="min-h-[34px] rounded border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
              >
                Clear Selection
              </button>
            ) : null}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 font-semibold text-slate-800">
                  <th className="py-2.5 px-3" aria-label="Select models" />
                  <th className="py-2.5 px-3">Model</th>
                  <th className="py-2.5 px-3">Lifecycle</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Speed</th>
                  <th className="py-2.5 px-3">Official In / Out</th>
                  <th className="py-2.5 px-3">Cached / Batch</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCatalog.map((m) => {
                  const isEditing = editingLiveSlug === m.slug;
                  const epCount = Array.isArray(m.hostingEndpoints) ? m.hostingEndpoints.length : 0;
                  return (
                    <React.Fragment key={m.slug}>
                      <tr className={m.archived ? 'bg-slate-50 text-slate-500' : 'bg-white'}>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${m.name}`}
                            checked={selectedCatalogSlugs.includes(String(m.slug))}
                            onChange={(e) =>
                              setSelectedCatalogSlugs((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, String(m.slug)]))
                                  : prev.filter((slug) => slug !== String(m.slug))
                              )
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {m.name} <span className="font-normal text-slate-500">({m.provider})</span>
                          <span className="block pt-1 text-[10px] font-normal text-slate-500">
                            {normalizeModalities(m.modalities, m.modality)
                              .map((modality) =>
                                MODALITY_OPTIONS.find((option) => option.value === modality)?.label
                              )
                              .join(', ')}{' '}
                            · {PRICING_UNIT_OPTIONS.find(
                              (option) => option.value === normalizePricingUnit(m.pricingUnit)
                            )?.label}
                          </span>
                          {epCount > 0 ? (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {epCount} ep
                            </span>
                          ) : null}
                          {m.archived ? (
                            <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              ARCHIVED
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              m.lifecycleStatus === 'Deprecated' || m.lifecycleStatus === 'Legacy'
                                ? 'bg-amber-100 text-amber-900'
                                : m.lifecycleStatus === 'Preview'
                                ? 'bg-indigo-100 text-indigo-900'
                                : 'bg-emerald-50 text-emerald-900'
                            }`}
                          >
                            {m.lifecycleStatus || 'Active'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono">{m.score ?? 'N/A'}</td>
                        <td className="py-2.5 px-3 font-mono">
                          {m.tokPerSec !== null && m.tokPerSec !== undefined
                            ? `${m.tokPerSec} tok/s`
                            : 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          ${m.inputPer1M ?? 'N/A'} / ${m.outputPer1M ?? 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          ${m.cachedInputPer1M ?? 'N/A'} ·{' '}
                          {m.batchDiscount !== null && m.batchDiscount !== undefined
                            ? `${Math.round(Number(m.batchDiscount) * 100)}%`
                            : 'N/A'}
                        </td>
                        <td className="py-2.5 px-3">{m.evidence || 'Estimated'}</td>
                        <td className="py-2.5 px-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveLiveModelEdit(m.slug)}
                                className="rounded bg-emerald-800 px-2.5 py-1 font-semibold text-white"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLiveSlug(null)}
                                className="rounded border border-slate-300 px-2.5 py-1"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditingLiveModel(m)}
                              className="rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              Full Edit
                            </button>
                          )}
                        </td>
                      </tr>

                      {isEditing ? (
                        <tr className="bg-slate-50/90">
                          <td colSpan={9} className="p-4">
                            <div className="space-y-3 text-xs">
                              <div className="font-bold text-slate-900">
                                Editing {m.name} ({m.slug})
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">Pricing Unit</span>
                                  <select
                                    value={liveEditForm.pricingUnit}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        pricingUnit: normalizePricingUnit(e.target.value),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  >
                                    {PRICING_UNIT_OPTIONS.map((option) => (
                                      <option key={option.value} value={option.value}>
                                        {option.label}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <fieldset className="sm:col-span-2">
                                  <legend className="text-slate-600 font-medium mb-1">Modalities</legend>
                                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                                    {MODALITY_OPTIONS.map((option) => (
                                      <label key={option.value} className="inline-flex items-center gap-1.5">
                                        <input
                                          type="checkbox"
                                          checked={liveEditForm.modalities.includes(option.value)}
                                          onChange={(e) =>
                                            setLiveEditForm((prev) => {
                                              const modalities = e.target.checked
                                                ? [...prev.modalities, option.value]
                                                : prev.modalities.filter((value) => value !== option.value);
                                              return {
                                                ...prev,
                                                modalities:
                                                  modalities.length > 0 ? modalities : [option.value],
                                              };
                                            })
                                          }
                                        />
                                        {option.label}
                                      </label>
                                    ))}
                                  </div>
                                </fieldset>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">Custom Logo URL</span>
                                  <input
                                    type="url"
                                    value={liveEditForm.logoUrl}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, logoUrl: e.target.value })
                                    }
                                    placeholder="https://provider.example/logo.svg"
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">Provider Icon Override</span>
                                  <select
                                    value={liveEditForm.iconKey}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        iconKey: normalizeModelIconKey(e.target.value) || '',
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  >
                                    <option value="">Auto-detect from provider and model</option>
                                    {ICON_KEY_OPTIONS.map((option) => (
                                      <option key={option.value} value={option.value}>{option.label}</option>
                                    ))}
                                  </select>
                                </label>
                                <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                                  <input
                                    type="checkbox"
                                    checked={liveEditForm.featured}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, featured: e.target.checked })
                                    }
                                  />
                                  Featured model
                                </label>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    {pricingAmountLabel(liveEditForm.pricingUnit, 'Input')}
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.inputPer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, inputPer1M: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    {pricingAmountLabel(liveEditForm.pricingUnit, 'Output')}
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.outputPer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        outputPer1M: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Cached Read / 1M
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.cachedInputPer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        cachedInputPer1M: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Cache Write / 1M
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={liveEditForm.cacheWritePer1M}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        cacheWritePer1M: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Batch Discount (%)
                                  </span>
                                  <input
                                    type="number"
                                    step="1"
                                    value={liveEditForm.batchDiscount}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        batchDiscount: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Benchmark Score
                                  </span>
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={liveEditForm.score}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, score: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Speed (tok/s)
                                  </span>
                                  <input
                                    type="number"
                                    step="1"
                                    value={liveEditForm.tokPerSec}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, tokPerSec: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Context Window
                                  </span>
                                  <input
                                    type="text"
                                    value={liveEditForm.contextWindow}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        contextWindow: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">RPM Limit</span>
                                  <input
                                    type="text"
                                    value={liveEditForm.rpmLimit}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, rpmLimit: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">License</span>
                                  <input
                                    type="text"
                                    value={liveEditForm.license}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, license: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Lifecycle Status
                                  </span>
                                  <select
                                    value={liveEditForm.lifecycleStatus}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        lifecycleStatus: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  >
                                    <option value="Active">Active</option>
                                    <option value="Preview">Preview</option>
                                    <option value="Deprecated">Deprecated</option>
                                    <option value="Legacy">Legacy</option>
                                  </select>
                                </label>
                                <label className="space-y-1">
                                  <span className="text-slate-600 font-medium block">
                                    Successor Model Slug
                                  </span>
                                  <input
                                    type="text"
                                    placeholder="e.g. gpt-5-4"
                                    value={liveEditForm.successorSlug}
                                    onChange={(e) =>
                                      setLiveEditForm({
                                        ...liveEditForm,
                                        successorSlug: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                                  />
                                </label>
                                <label className="space-y-1 sm:col-span-2">
                                  <span className="text-slate-600 font-medium block">
                                    Best For / Workload Tags
                                  </span>
                                  <input
                                    type="text"
                                    value={liveEditForm.bestFor}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, bestFor: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                                {[
                                  ['AG', 'ag'],
                                  ['CO', 'co'],
                                  ['RE', 're'],
                                  ['MM', 'mm'],
                                  ['KN', 'kn'],
                                  ['ML', 'ml'],
                                  ['IF', 'ifScore'],
                                  ['MA', 'ma'],
                                ].map(([label, key]) => (
                                  <label key={key} className="space-y-1">
                                    <span className="text-[11px] text-slate-600 font-semibold block">
                                      {label}
                                    </span>
                                    <input
                                      type="number"
                                      step="0.1"
                                      value={liveEditForm[key as keyof LiveEditState] as string}
                                      onChange={(e) =>
                                        setLiveEditForm({
                                          ...liveEditForm,
                                          [key]: e.target.value,
                                        })
                                      }
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                                    />
                                  </label>
                                ))}
                              </div>

                              <EndpointEditorList
                                rows={liveEditForm.hostingEndpoints}
                                onAdd={addLiveEndpointRow}
                                onUpdate={updateLiveEndpointRow}
                                onRemove={removeLiveEndpointRow}
                              />

                              <div className="flex flex-wrap items-center gap-5 pt-1">
                                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={liveEditForm.verified}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, verified: e.target.checked })
                                    }
                                  />
                                  <span>Verified Status</span>
                                </label>
                                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={liveEditForm.archived}
                                    onChange={(e) =>
                                      setLiveEditForm({ ...liveEditForm, archived: e.target.checked })
                                    }
                                  />
                                  <span>Archive / Hide from Default Catalog</span>
                                </label>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab !== 'news' && activeTab !== 'site_data' ? (
        filteredPending.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No pending items match the current tab/filters. GitHub Actions checks daily at 04:00 UTC (or you can run the workflow manually in GitHub Actions).
          </div>
        ) : (
          <div className="space-y-4">
            {filteredPending.map((item) => {
              const edits = getItemEdits(item);
              const cur = item.currentValues || {};
              const prop = item.proposedValues || {};
              return (
                <div
                  key={item.queueId}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            item.type === 'new_model'
                              ? 'bg-indigo-100 text-indigo-900'
                              : item.type === 'price_update'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {item.type.replace('_', ' ')}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">{item.modelName}</h3>
                        <span className="text-xs text-slate-500">({item.provider})</span>
                        {item.sourceUrl ? (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-emerald-800 underline"
                          >
                            Source ↗
                          </a>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-700">{item.summary}</p>
                      {Object.keys(cur).length > 0 || Object.keys(prop).length > 0 ? (
                        <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono text-slate-600">
                          {item.type === 'price_update' ? (
                            <>
                              <span>
                                Current Router: ${String(cur.routerInputPer1M ?? 'N/A')} / $
                                {String(cur.routerOutputPer1M ?? 'N/A')}
                              </span>
                              <span className="text-amber-900 font-semibold">
                                Proposed Router: ${String(prop.routerInputPer1M ?? 'N/A')} / $
                                {String(prop.routerOutputPer1M ?? 'N/A')}
                              </span>
                            </>
                          ) : null}
                          {item.type === 'benchmark_update' ? (
                            <>
                              <span>
                                Current: Score {String(cur.score ?? 'N/A')}, Speed{' '}
                                {String(cur.tokPerSec ?? 'N/A')} tok/s
                              </span>
                              <span className="text-emerald-900 font-semibold">
                                Proposed: Score {String(prop.score ?? 'N/A')}, Speed{' '}
                                {String(prop.tokPerSec ?? 'N/A')} tok/s
                              </span>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => approveItem(item)}
                        className="min-h-[38px] rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-900"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectItem(item)}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs">
                    {item.type === 'new_model' ? (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Official In / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.officialInput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { officialInput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Official Out / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.officialOutput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { officialOutput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                      </>
                    ) : null}

                    {item.type !== 'benchmark_update' ? (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Router In / 1M</span>
                          <input
                            type="number"
                            step="any"
                            value={edits.routerInput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { routerInput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Router Out / 1M</span>
                          <input
                            type="number"
                            step="any"
                            value={edits.routerOutput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { routerOutput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Cached Read / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.cachedInput}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { cachedInput: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Cache Write / 1M</span>
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={edits.cacheWrite}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { cacheWrite: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-600 font-medium block">Batch Discount (%)</span>
                          <input
                            type="number"
                            step="1"
                            placeholder="e.g. 50"
                            value={edits.batchDiscount}
                            onChange={(e) =>
                              updateItemEdit(item.queueId, { batchDiscount: e.target.value }, item)
                            }
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                          />
                        </label>
                      </>
                    ) : null}

                    {item.type === 'new_model' ? (
                      <label className="space-y-1">
                        <span className="text-slate-600 font-medium block">Context Window</span>
                        <input
                          type="text"
                          placeholder="e.g. 128K"
                          value={edits.contextWindow}
                          onChange={(e) =>
                            updateItemEdit(item.queueId, { contextWindow: e.target.value }, item)
                          }
                          className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                        />
                      </label>
                    ) : null}

                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium block">Benchmark Score</span>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="e.g. 88.5"
                        value={edits.score}
                        onChange={(e) => updateItemEdit(item.queueId, { score: e.target.value }, item)}
                        className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium block">Speed (tok/s)</span>
                      <input
                        type="number"
                        step="1"
                        placeholder="e.g. 140"
                        value={edits.tokPerSec}
                        onChange={(e) =>
                          updateItemEdit(item.queueId, { tokPerSec: e.target.value }, item)
                        }
                        className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                      />
                    </label>

                    <label className="flex items-center gap-2 pt-5 font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={edits.markVerified}
                        onChange={(e) =>
                          updateItemEdit(item.queueId, { markVerified: e.target.checked }, item)
                        }
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <span>Mark Verified</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {statusLog.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs text-slate-700">
          <div className="font-bold text-slate-900">Session Activity</div>
          <ul className="list-disc pl-5 space-y-1">
            {statusLog.slice(0, 12).map((entry, idx) => (
              <li key={idx}>{entry}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {activeTab === 'news' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleAddNewsArticle}
            className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 text-xs"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Create or Stage /news Article (src/data/news.json)
              </h3>
              <p className="text-slate-600 mt-0.5">
                Draft a pricing or model update here, then publish changes to GitHub.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Headline / Title *</span>
                <input
                  type="text"
                  required
                  value={newsForm.title}
                  onChange={(e) => setNewsForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="DeepSeek V4.1 Flash Rate Shift"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">URL Slug (/news/[slug])</span>
                <input
                  type="text"
                  value={newsForm.slug}
                  onChange={(e) => setNewsForm((f) => ({ ...f, slug: e.target.value }))}
                  placeholder="auto-generated from title"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-slate-900"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Category</span>
                <select
                  value={newsForm.category}
                  onChange={(e) =>
                    setNewsForm((f) => ({
                      ...f,
                      category: e.target.value as AdminNewsArticleInput['category'],
                    }))
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="Price Drop">Price Drop</option>
                  <option value="New Model">New Model</option>
                  <option value="Endpoint Update">Endpoint Update</option>
                  <option value="Benchmark Shift">Benchmark Shift</option>
                  <option value="Deprecation">Deprecation</option>
                </select>
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">Summary *</span>
                <input
                  type="text"
                  required
                  value={newsForm.summary}
                  onChange={(e) => setNewsForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="Concise summary of the rate or model update..."
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">
                  Related Model Slugs (comma-separated)
                </span>
                <input
                  type="text"
                  value={newsForm.relatedModelSlugs}
                  onChange={(e) =>
                    setNewsForm((f) => ({ ...f, relatedModelSlugs: e.target.value }))
                  }
                  placeholder="deepseek-v4-1-flash"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-slate-900"
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <div className="font-bold text-slate-800">
                Optional Rate Delta Row (USD per 1M Tokens)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
                <label className="block space-y-1 font-sans">
                  <span className="text-[11px] font-semibold text-slate-600">Model Name</span>
                  <input
                    type="text"
                    value={newsForm.modelName}
                    onChange={(e) => setNewsForm((f) => ({ ...f, modelName: e.target.value }))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                  />
                </label>
                <label className="block space-y-1 font-sans">
                  <span className="text-[11px] font-semibold text-slate-600">Endpoint</span>
                  <input
                    type="text"
                    value={newsForm.endpointHost}
                    onChange={(e) => setNewsForm((f) => ({ ...f, endpointHost: e.target.value }))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-sans font-semibold text-slate-600">
                    Old In / 1M
                  </span>
                  <input
                    type="text"
                    value={newsForm.oldInput}
                    onChange={(e) => setNewsForm((f) => ({ ...f, oldInput: e.target.value }))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-sans font-semibold text-slate-600">
                    New In / 1M
                  </span>
                  <input
                    type="text"
                    value={newsForm.newInput}
                    onChange={(e) => setNewsForm((f) => ({ ...f, newInput: e.target.value }))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-sans font-semibold text-slate-600">
                    Old Out / 1M
                  </span>
                  <input
                    type="text"
                    value={newsForm.oldOutput}
                    onChange={(e) => setNewsForm((f) => ({ ...f, oldOutput: e.target.value }))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-sans font-semibold text-slate-600">
                    New Out / 1M
                  </span>
                  <input
                    type="text"
                    value={newsForm.newOutput}
                    onChange={(e) => setNewsForm((f) => ({ ...f, newOutput: e.target.value }))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">
                  Key Takeaways (one per line)
                </span>
                <textarea
                  rows={4}
                  value={newsForm.keyTakeawaysText}
                  onChange={(e) => setNewsForm((f) => ({ ...f, keyTakeawaysText: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </label>

              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Section Heading</span>
                  <input
                    type="text"
                    value={newsForm.sectionHeading}
                    onChange={(e) =>
                      setNewsForm((f) => ({ ...f, sectionHeading: e.target.value }))
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Article Body</span>
                  <textarea
                    rows={3}
                    value={newsForm.sectionBody}
                    onChange={(e) => setNewsForm((f) => ({ ...f, sectionBody: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Source Label</span>
                <input
                  type="text"
                  value={newsForm.sourceLabel}
                  onChange={(e) => setNewsForm((f) => ({ ...f, sourceLabel: e.target.value }))}
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-slate-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Source URL</span>
                <input
                  type="url"
                  value={newsForm.sourceUrl}
                  onChange={(e) => setNewsForm((f) => ({ ...f, sourceUrl: e.target.value }))}
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-slate-900"
                />
              </label>
              <label className="inline-flex min-h-[38px] items-center gap-2 font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={newsForm.featured}
                  onChange={(e) => setNewsForm((f) => ({ ...f, featured: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                <span>Feature at top of /news</span>
              </label>
            </div>

            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-emerald-900 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Stage News Post
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
            <h4 className="font-bold text-slate-900">Staged News Posts ({newsItems.length})</h4>
            <div className="divide-y divide-slate-100">
              {newsItems.map((art) => (
                <div
                  key={art.slug}
                  className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-slate-900">{art.title}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      /news/{art.slug} · {art.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewsItems((prev) => prev.filter((x) => x.slug !== art.slug));
                      setHasUnpublishedChanges(true);
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      {activeTab === 'site_data' ? (
        <AdminSiteDataEditor files={siteData} onApply={applySiteData} />
      ) : null}
    </div>
  );
}
