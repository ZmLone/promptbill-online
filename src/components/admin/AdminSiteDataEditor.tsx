'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  normalizeModelIconKey,
  normalizeModelModalities,
  normalizeModelPricingUnit,
} from '../../lib/modelTypes';

export type AdminSiteDataKey =
  | 'pending-models.json'
  | 'presets.json'
  | 'deals.json'
  | 'news.json'
  | 'priceChangelog.json'
  | 'releases.json'
  | 'leaderboard.json'
  | 'featured-compare-pairs.json'
  | 'blog.json';

export type AdminSiteData = Record<AdminSiteDataKey, unknown>;

const DATA_FILE_OPTIONS: Array<{ key: AdminSiteDataKey; label: string }> = [
  { key: 'pending-models.json', label: 'Pending Models Queue' },
  { key: 'presets.json', label: 'Calculator Presets' },
  { key: 'deals.json', label: 'Deals' },
  { key: 'news.json', label: 'News Articles' },
  { key: 'priceChangelog.json', label: 'Price Changelog' },
  { key: 'releases.json', label: 'Releases' },
  { key: 'leaderboard.json', label: 'Leaderboard Configuration' },
  { key: 'featured-compare-pairs.json', label: 'Featured Compare Pairs' },
  { key: 'blog.json', label: 'Blog Content' },
];

function validateDataFile(key: AdminSiteDataKey, parsed: unknown): unknown {
  if (key === 'pending-models.json') {
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      !Array.isArray((parsed as { items?: unknown }).items)
    ) {
      throw new Error('Pending Models Queue must be an object containing an items array.');
    }
    const queue = parsed as { items: unknown[]; [key: string]: unknown };
    return {
      ...queue,
      items: queue.items.map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          throw new Error(`Pending model item ${index + 1} must be an object.`);
        }
        const record = item as Record<string, unknown>;
        if (!record.draftModel || typeof record.draftModel !== 'object' || Array.isArray(record.draftModel)) {
          return record;
        }
        const model = record.draftModel as Record<string, unknown>;
        const modalities = normalizeModelModalities(model.modalities, model.modality);
        const numericOrNull = (value: unknown) => {
          if (value === null || value === undefined || value === '') return null;
          const number = typeof value === 'number' ? value : Number(String(value));
          return Number.isFinite(number) ? number : null;
        };
        const subBenchmarks =
          model.subBenchmarks &&
          typeof model.subBenchmarks === 'object' &&
          !Array.isArray(model.subBenchmarks)
            ? Object.fromEntries(
                Object.entries(model.subBenchmarks as Record<string, unknown>).map(([name, score]) => [
                  name,
                  numericOrNull(score),
                ])
              )
            : model.subBenchmarks ?? null;
        return {
          ...record,
          draftModel: {
            ...model,
            modality: modalities[0],
            modalities,
            pricingUnit: normalizeModelPricingUnit(model.pricingUnit),
            logoUrl: typeof model.logoUrl === 'string' ? model.logoUrl.trim() || null : null,
            iconKey: normalizeModelIconKey(model.iconKey),
            score: numericOrNull(model.score),
            qualityScore: numericOrNull(model.qualityScore),
            ag: numericOrNull(model.ag),
            co: numericOrNull(model.co),
            re: numericOrNull(model.re),
            mm: numericOrNull(model.mm),
            kn: numericOrNull(model.kn),
            ml: numericOrNull(model.ml),
            if: numericOrNull(model.if),
            ma: numericOrNull(model.ma),
            tokPerSec: numericOrNull(model.tokPerSec),
            tokensPerSecond: numericOrNull(model.tokensPerSecond),
            speedTokensPerSecond: numericOrNull(model.speedTokensPerSecond),
            contextWindow: model.contextWindow === '' ? null : model.contextWindow ?? null,
            subBenchmarks,
          },
        };
      }),
    };
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${key} must contain a JSON array.`);
  }
  return parsed;
}

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AdminSiteDataEditor({
  files,
  onApply,
}: {
  files: AdminSiteData;
  onApply: (key: AdminSiteDataKey, value: unknown) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<AdminSiteDataKey>('pending-models.json');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const normalized = validateDataFile(selectedFile, files[selectedFile]);
      setContent(`${JSON.stringify(normalized, null, 2)}\n`);
      setError(null);
    } catch (caught) {
      setContent('');
      setError(caught instanceof Error ? caught.message : 'Invalid dataset.');
    }
  }, [files, selectedFile]);

  function applyContent(nextContent: string) {
    try {
      const parsed = validateDataFile(selectedFile, JSON.parse(nextContent));
      onApply(selectedFile, parsed);
      setContent(`${JSON.stringify(parsed, null, 2)}\n`);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Invalid JSON data.');
    }
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    try {
      const parsed = validateDataFile(selectedFile, JSON.parse(await file.text()));
      onApply(selectedFile, parsed);
      setContent(`${JSON.stringify(parsed, null, 2)}\n`);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read the selected JSON file.');
    } finally {
      if (uploadRef.current) uploadRef.current.value = '';
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-slate-950">Site Data &amp; Configuration</h2>
        <p className="mt-1 text-sm text-slate-600">
          Edit or replace JSON datasets. Model and pending queue objects retain modalities,
          pricing units, nullable scores, and logo overrides when exported or published.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-60 flex-1 space-y-1 text-xs font-semibold text-slate-700">
          <span>Dataset</span>
          <select
            value={selectedFile}
            onChange={(event) => setSelectedFile(event.target.value as AdminSiteDataKey)}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950"
          >
            {DATA_FILE_OPTIONS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label} · {option.key}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => uploadRef.current?.click()}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          Upload JSON
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              downloadJson(selectedFile, validateDataFile(selectedFile, files[selectedFile]));
              setError(null);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : 'Could not export dataset.');
            }
          }}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          Download {selectedFile}
        </button>
        <button
          type="button"
          onClick={() => applyContent(content)}
          className="h-10 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Apply JSON
        </button>
        <input
          ref={uploadRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => void handleUpload(event.target.files?.[0])}
        />
      </div>

      <textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        spellCheck={false}
        aria-label={`Edit ${selectedFile}`}
        className="min-h-[28rem] w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:border-emerald-500 focus:outline-none"
      />
      {error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      <p className="text-xs text-slate-500">
        Applying updates the staged dataset. Use Publish Approved Changes to persist it to the
        repository, or download JSON for review.
      </p>
    </section>
  );
}
