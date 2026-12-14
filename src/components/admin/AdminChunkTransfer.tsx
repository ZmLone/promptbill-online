'use client';

// Chunked JSON download/upload panel for both datasets.
// Downloads: only the selected numbered chunk is serialized per click, so
// each output file stays small. Uploads: files are processed one by one
// through /api/admin/chunk-merge in small sequential batches and merged by
// slug (live catalog) or queueId (pending queue) with exact per-chunk
// Updated/Added counts shown before publishing.

import React, { useMemo, useRef, useState } from 'react';
import {
  ADMIN_CHUNK_SIZE_OPTIONS,
  buildModelsChunkFile,
  buildPendingChunkFile,
  chunkCountFor,
  chunkFilename,
  mergeModelsBySlug,
  mergePendingByQueueId,
  parseAdminChunkPayload,
  sliceChunk,
  toAdminParityRecord,
  type AdminChunkSizeSelection,
} from '../../lib/adminModelSchema';

type ChunkDataset = 'models' | 'pending';

type AnyRecord = Record<string, unknown>;

interface ChunkMergeLogEntry {
  filename: string;
  dataset: ChunkDataset;
  updated: number;
  added: number;
  skipped: number;
  fileSize: number;
}

interface AdminChunkTransferProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  pendingItems: AnyRecord[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onMergeModels: (merged: any[]) => void;
  onMergePending: (merged: AnyRecord[]) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  onActivity: (text: string) => void;
}

const CHUNK_SIZE_SELECT_CLASS =
  'min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800';

const CHUNK_BUTTON_CLASS =
  'min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-50';

function downloadJsonFile(filename: string, value: unknown) {
  // Compact output keeps chunk files small; browsers pretty-print on open.
  const blob = new Blob([formatChunkJson(value)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatChunkJson(value: unknown): string {
  return `${JSON.stringify(value)}\n`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

const BATCH_SIZE = 3;

export function AdminChunkTransfer({
  models,
  pendingItems,
  onMergeModels,
  onMergePending,
  onNotify,
  onActivity,
}: AdminChunkTransferProps) {
  const [modelsChunkSize, setModelsChunkSize] = useState<AdminChunkSizeSelection>(25);
  const [pendingChunkSize, setPendingChunkSize] = useState<AdminChunkSizeSelection>(25);
  const [mergeLog, setMergeLog] = useState<ChunkMergeLogEntry[]>([]);
  const [processing, setProcessing] = useState(false);
  const modelsUploadRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadRef = useRef<HTMLInputElement | null>(null);

  const modelsChunkCount = useMemo(
    () =>
      modelsChunkSize === 'all'
        ? 1
        : chunkCountFor(models.length, modelsChunkSize),
    [models.length, modelsChunkSize]
  );
  const pendingChunkCount = useMemo(
    () =>
      pendingChunkSize === 'all'
        ? 1
        : chunkCountFor(pendingItems.length, pendingChunkSize),
    [pendingItems.length, pendingChunkSize]
  );

  const totalUpdated = mergeLog.reduce((sum, entry) => sum + entry.updated, 0);
  const totalAdded = mergeLog.reduce((sum, entry) => sum + entry.added, 0);

  function downloadModelsChunk(chunkIndex: number) {
    if (modelsChunkSize === 'all') {
      downloadJsonFile('models.json', models.map((record) => toAdminParityRecord(record)));
      return;
    }
    const file = buildModelsChunkFile(models, chunkIndex, modelsChunkSize);
    const slice = sliceChunk(models, chunkIndex, modelsChunkSize).map((record) =>
      toAdminParityRecord(record)
    );
    downloadJsonFile(file.filename, { ...file.payload, models: slice });
  }

  function downloadAllModelsChunks() {
    if (modelsChunkSize === 'all') {
      downloadModelsChunk(1);
      return;
    }
    for (let index = 1; index <= modelsChunkCount; index += 1) {
      downloadModelsChunk(index);
    }
  }

  function downloadPendingChunk(chunkIndex: number) {
    const toExportItem = (item: AnyRecord) => ({
      ...item,
      draftModel: toAdminParityRecord(item.draftModel ?? {}),
    });
    if (pendingChunkSize === 'all') {
      downloadJsonFile('pending-registry.json', {
        updatedAt: new Date().toISOString(),
        items: pendingItems.map(toExportItem),
      });
      return;
    }
    const file = buildPendingChunkFile(pendingItems, chunkIndex, pendingChunkSize);
    const slice = sliceChunk(pendingItems, chunkIndex, pendingChunkSize).map(toExportItem);
    downloadJsonFile(file.filename, { ...file.payload, items: slice });
  }

  function downloadAllPendingChunks() {
    if (pendingChunkSize === 'all') {
      downloadPendingChunk(1);
      return;
    }
    for (let index = 1; index <= pendingChunkCount; index += 1) {
      downloadPendingChunk(index);
    }
  }

  async function normalizeChunkStrict(
    parsed: unknown,
    dataset: ChunkDataset,
    filename: string
  ): Promise<{ dataset: ChunkDataset; records: AnyRecord[] }> {
    const response = await fetch('/api/admin/chunk-merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset, filename, payload: parsed }),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      dataset?: ChunkDataset;
      records?: AnyRecord[];
      error?: string;
    } | null;
    if (!response.ok || !data?.ok || !Array.isArray(data.records)) {
      throw new Error(data?.error || `Chunk merge failed for ${filename} (${response.status}).`);
    }
    return { dataset: data.dataset ?? dataset, records: data.records };
  }

  function normalizeChunkLocal(
    parsed: unknown,
    dataset: ChunkDataset
  ): { dataset: ChunkDataset; records: AnyRecord[] } | null {
    const chunk = parseAdminChunkPayload(parsed);
    if (!chunk) return null;
    const resolved = chunk.dataset === dataset ? chunk.dataset : dataset;
    if (resolved === 'pending') {
      return {
        dataset: 'pending',
        records: chunk.records.map((item) => ({
          ...item,
          draftModel: toAdminParityRecord(item.draftModel ?? {}),
        })),
      };
    }
    return {
      dataset: 'models',
      records: chunk.records.map((record) => toAdminParityRecord(record)),
    };
  }


  async function processChunkFiles(files: FileList | File[] | null, target: ChunkDataset) {
    const list = files ? Array.from(files) : [];
    if (list.length === 0 || processing) return;
    setProcessing(true);
    const entries: ChunkMergeLogEntry[] = [];
    let errorMessage: string | null = null;
    // Working copies accumulate across files in this batch; props are stale
    // until the parent re-renders, so merging must never restart from them.
    let workingModels = models;
    let workingPending = pendingItems;

    for (let start = 0; start < list.length; start += BATCH_SIZE) {
      const batch = list.slice(start, start + BATCH_SIZE);
      for (const file of batch) {
        try {
          const parsed = JSON.parse(await file.text());
          let normalized: { dataset: ChunkDataset; records: AnyRecord[] } | null = null;
          try {
            normalized = await normalizeChunkStrict(parsed, target, file.name);
          } catch (err) {
            // Never silently fall back on auth/expiry errors: masking a 401
            // as local normalization defers the failure to publish time.
            const message = err instanceof Error ? err.message : '';
            if (/401|authentication|unauthorized|session/i.test(message)) {
              throw new Error(
                `${file.name}: admin session expired or unauthorized — sign in again, then re-upload.`,
              );
            }
            normalized = normalizeChunkLocal(parsed, target);
          }
          if (!normalized || normalized.records.length === 0) {
            entries.push({
              filename: file.name,
              dataset: target,
              updated: 0,
              added: 0,
              skipped: 0,
              fileSize: file.size,
            });
            if (!errorMessage) {
              errorMessage = `${file.name}: no records found. Expected a chunk wrapper, a plain array, or an object with items/models.`;
            }
            continue;
          }
          const dataset = normalized.dataset;
          if (dataset === 'models') {
            const result = mergeModelsBySlug(workingModels, normalized.records);
            workingModels = result.merged;
            onMergeModels(result.merged);
            entries.push({
              filename: file.name,
              dataset,
              updated: result.updated,
              added: result.added,
              skipped: result.skipped,
              fileSize: file.size,
            });
            onActivity(
              `${file.name} (${formatBytes(file.size)}) — Updated ${result.updated}, Added ${result.added}${result.skipped ? `, Skipped ${result.skipped}` : ''}`
            );
          } else {
            const result = mergePendingByQueueId(workingPending, normalized.records);
            workingPending = result.merged;
            onMergePending(result.merged);
            entries.push({
              filename: file.name,
              dataset,
              updated: result.updated,
              added: result.added,
              skipped: result.skipped,
              fileSize: file.size,
            });
            onActivity(
              `${file.name} — Updated ${result.updated}, Added ${result.added}${result.skipped ? `, Skipped ${result.skipped}` : ''}`
            );
          }
        } catch (caught) {
          entries.push({
            filename: file.name,
            dataset: target,
            updated: 0,
            added: 0,
            skipped: 0,
            fileSize: file.size,
          });
          if (!errorMessage) {
            errorMessage = `${file.name}: ${caught instanceof Error ? caught.message : 'Could not read this file.'}`;
          }
        }
      }
    }

    setMergeLog(entries);
    setProcessing(false);
    const updatedTotal = entries.reduce((sum, entry) => sum + entry.updated, 0);
    const addedTotal = entries.reduce((sum, entry) => sum + entry.added, 0);
    if (errorMessage) {
      onNotify('error', errorMessage);
    } else {
      onNotify(
        'success',
        `Merged ${list.length} chunk file(s): Updated ${updatedTotal}, Added ${addedTotal}. Review the counts below, then publish when ready.`
      );
    }
  }


  function renderChunkButtons(
    dataset: ChunkDataset,
    count: number,
    onDownload: (chunkIndex: number) => void
  ) {
    const prefix = dataset === 'models' ? 'models' : 'pending';
    return (
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: count }, (_, index) => index + 1).map((chunkIndex) => (
          <button
            key={chunkIndex}
            type="button"
            onClick={() => onDownload(chunkIndex)}
            title={chunkFilename(prefix, chunkIndex, count)}
            className={CHUNK_BUTTON_CLASS}
          >
            {prefix === 'models' ? 'models' : 'pending'} {pad2(chunkIndex)}/{pad2(count)}
          </button>
        ))}
      </div>
    );
  }

  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h3 className="text-base font-bold text-slate-900">Chunked JSON Download &amp; Upload</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
          Download numbered chunk files so each file stays small and easy to verify. Upload
          chunk files one at a time or in small batches — each file is merged by slug and the
          exact Updated / Added counts are shown before you publish. Every record includes the
          full field set: name, slug, provider, status, modality, context window, max output,
          official and router endpoints, all per-1M prices including batch prices, benchmark
          scores, throughput, capability flags, license, last verified date, and blog post.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900">
              Live models.json <span className="font-medium text-slate-500">({models.length} records)</span>
            </h4>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              Records per file
              <select
                value={String(modelsChunkSize)}
                onChange={(event) =>
                  setModelsChunkSize(
                    event.target.value === 'all'
                      ? 'all'
                      : (Number(event.target.value) as AdminChunkSizeSelection)
                  )
                }
                className={CHUNK_SIZE_SELECT_CLASS}
                aria-label="Models chunk size"
              >
                {ADMIN_CHUNK_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option} per file
                  </option>
                ))}
                <option value="all">All records</option>
              </select>
            </label>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {modelsChunkSize === 'all'
              ? 'All records in one large file (models.json).'
              : `Downloads ${modelsChunkCount} small chunk file(s), e.g. ${chunkFilename('models', 1, modelsChunkCount)}. Chunk sizes are approximate — busy records with long histories run larger.`}
          </p>
          {modelsChunkSize !== 'all' ? (
            renderChunkButtons('models', modelsChunkCount, downloadModelsChunk)
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadAllModelsChunks}
              className="min-h-[38px] rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {modelsChunkSize === 'all'
                ? 'Download models.json'
                : `Download all ${modelsChunkCount} chunks in order`}
            </button>
            <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
              <span>{processing ? 'Processing chunks…' : 'Upload models chunk files'}</span>
              <input
                ref={modelsUploadRef}
                type="file"
                accept=".json,application/json"
                multiple
                className="hidden"
                onChange={(event) => {
                  void processChunkFiles(event.target.files, 'models');
                  event.target.value = '';
                }}
              />
            </label>
          </div>
        </div>


        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900">
              Pending pending-registry.json{' '}
              <span className="font-medium text-slate-500">({pendingItems.length} items)</span>
            </h4>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              Items per file
              <select
                value={String(pendingChunkSize)}
                onChange={(event) =>
                  setPendingChunkSize(
                    event.target.value === 'all'
                      ? 'all'
                      : (Number(event.target.value) as AdminChunkSizeSelection)
                  )
                }
                className={CHUNK_SIZE_SELECT_CLASS}
                aria-label="Pending chunk size"
              >
                {ADMIN_CHUNK_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option} per file
                  </option>
                ))}
                <option value="all">All items</option>
              </select>
            </label>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {pendingChunkSize === 'all'
              ? 'All items in one file (pending-registry.json).'
              : `Downloads ${pendingChunkCount} small chunk file(s), e.g. ${chunkFilename('pending', 1, pendingChunkCount)}. Each item keeps its full draft model record.`}
          </p>
          {pendingChunkSize !== 'all' ? (
            renderChunkButtons('pending', pendingChunkCount, downloadPendingChunk)
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadAllPendingChunks}
              className="min-h-[38px] rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {pendingChunkSize === 'all'
                ? 'Download pending-registry.json'
                : `Download all ${pendingChunkCount} chunks in order`}
            </button>
            <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
              <span>{processing ? 'Processing chunks…' : 'Upload pending chunk files'}</span>
              <input
                ref={pendingUploadRef}
                type="file"
                accept=".json,application/json"
                multiple
                className="hidden"
                onChange={(event) => {
                  void processChunkFiles(event.target.files, 'pending');
                  event.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {mergeLog.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-900">Chunk merge results</span>
            <span className="font-semibold text-slate-700">
              Updated {totalUpdated} · Added {totalAdded}
            </span>
          </div>
          <ul className="space-y-1">
            {mergeLog.map((entry, index) => (
              <li
                key={`${entry.filename}-${index}`}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5"
              >
                <span className="font-mono text-slate-700">
                  {entry.filename} · {formatBytes(entry.fileSize)}
                </span>
                <span className="font-semibold text-slate-800">
                  {entry.dataset === 'models' ? 'models.json' : 'pending-registry.json'} — Updated{' '}
                  {entry.updated}, Added {entry.added}
                  {entry.skipped > 0 ? `, Skipped ${entry.skipped}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500">
            Counts above are exact for this merge session — publish when the totals match what
            you verified.
          </p>
        </div>
      ) : null}
    </section>
  );
}

