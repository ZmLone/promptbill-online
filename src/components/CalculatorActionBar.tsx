'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, Download, FileSpreadsheet, Link2 } from 'lucide-react';
import {
  CALCULATOR_ROUTES,
  buildCalculatorExportCsv,
  buildCalculatorExportJson,
  buildCrossToolUrl,
  buildExportFilename,
  type CalculatorExportPayload,
  type CalculatorId,
} from '@/lib/calculatorShare';

interface CalculatorActionBarProps {
  currentToolId: CalculatorId;
  modelSlug: string | null;
  getShareUrl: () => string;
  getExportPayload: () => CalculatorExportPayload;
}

function triggerBrowserDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function CalculatorActionBar({
  currentToolId,
  modelSlug,
  getShareUrl,
  getExportPayload,
}: CalculatorActionBarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyShareLink = async () => {
    const url = getShareUrl();
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleDownloadJson = () => {
    const payload = getExportPayload();
    const json = buildCalculatorExportJson(payload);
    triggerBrowserDownload(json, buildExportFilename(currentToolId, modelSlug, 'json'), 'application/json;charset=utf-8');
  };

  const handleDownloadCsv = () => {
    const payload = getExportPayload();
    const csv = buildCalculatorExportCsv(payload);
    triggerBrowserDownload(csv, buildExportFilename(currentToolId, modelSlug, 'csv'), 'text/csv;charset=utf-8');
  };

  const peerTools = CALCULATOR_ROUTES.filter((route) => route.id !== currentToolId);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied share link</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-slate-600" />
                <span>Copy Share Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-500">Open model in:</span>
          {peerTools.map((tool) => (
            <Link
              key={tool.id}
              href={buildCrossToolUrl(tool.path, modelSlug)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <span>{tool.shortLabel}</span>
              <ArrowUpRight className="h-3 w-3 opacity-60" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
