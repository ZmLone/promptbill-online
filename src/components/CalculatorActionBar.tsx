'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowUpRight, Check, Download, FileSpreadsheet, Info, Link2 } from 'lucide-react';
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
  urlNotice?: string | null;
}

function triggerBrowserDownload(content: string, filename: string, mimeType: string): boolean {
  let url: string | null = null;
  let anchor: HTMLAnchorElement | null = null;
  try {
    const blob = new Blob([content], { type: mimeType });
    url = URL.createObjectURL(blob);
    anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    return true;
  } catch {
    return false;
  } finally {
    if (anchor && anchor.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
    if (url) {
      const objectUrl = url;
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore revoke failures
        }
      }, 1000);
    }
  }
}

function tryExecCommandCopy(text: string): boolean {
  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    return document.execCommand('copy') === true;
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export default function CalculatorActionBar({
  currentToolId,
  modelSlug,
  getShareUrl,
  getExportPayload,
  urlNotice,
}: CalculatorActionBarProps) {
  const [copied, setCopied] = useState(false);
  const [manualShareUrl, setManualShareUrl] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopyShareLink = async () => {
    const url = getShareUrl();
    setExportError(null);
    let success = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        success = true;
      } catch {
        // Fall back to execCommand copy below
      }
    }

    if (!success) {
      success = tryExecCommandCopy(url);
    }

    if (success) {
      setManualShareUrl(null);
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
    } else {
      setCopied(false);
      setManualShareUrl(url);
    }
  };

  const handleDownloadJson = () => {
    setExportError(null);
    const payload = getExportPayload();
    const json = buildCalculatorExportJson(payload);
    const ok = triggerBrowserDownload(
      json,
      buildExportFilename(currentToolId, modelSlug, 'json'),
      'application/json;charset=utf-8',
    );
    if (!ok) {
      setExportError('Unable to download JSON in this browser environment.');
    }
  };

  const handleDownloadCsv = () => {
    setExportError(null);
    const payload = getExportPayload();
    const csv = buildCalculatorExportCsv(payload);
    const ok = triggerBrowserDownload(
      csv,
      buildExportFilename(currentToolId, modelSlug, 'csv'),
      'text/csv;charset=utf-8',
    );
    if (!ok) {
      setExportError('Unable to download CSV in this browser environment.');
    }
  };

  const currentRoute = CALCULATOR_ROUTES.find((route) => route.id === currentToolId);
  const isTextTool = !currentRoute || currentRoute.category === 'text';
  const peerTools = CALCULATOR_ROUTES.filter((route) => {
    if (route.id === currentToolId) return false;
    return isTextTool ? route.category === 'text' : route.category !== 'text';
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm space-y-2.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-700">Copied share link</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>Copy Share Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-500">
            {isTextTool ? 'Open model in:' : 'Other calculators:'}
          </span>
          {peerTools.map((tool) => (
            <Link
              key={tool.id}
              href={isTextTool ? buildCrossToolUrl(tool.path, modelSlug) : tool.path}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <span>{tool.shortLabel}</span>
              <ArrowUpRight className="h-3 w-3 opacity-60" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span>
          Shared links encode your selected model and numeric calculator inputs in the URL (never API keys, private prompts, or Saved Workload names). Anyone with the link can view those inputs, and shared URLs may appear in browser history, server logs, or referrer data.
        </span>
      </p>

      {manualShareUrl && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 space-y-1.5"
        >
          <p className="font-semibold">
            Clipboard access is unavailable in this browser. Copy the share URL manually:
          </p>
          <input
            type="text"
            readOnly
            value={manualShareUrl}
            aria-label="Share URL"
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded border border-amber-300 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-800"
          />
        </div>
      )}

      {exportError && (
        <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{exportError}</span>
        </p>
      )}

      {urlNotice && (
        <p
          role="status"
          className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>{urlNotice}</span>
        </p>
      )}
    </div>
  );
}
