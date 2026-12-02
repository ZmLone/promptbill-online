"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatTokenPrice } from "@/lib/formatPrice";
import {
  normalizeProvider,
  parseAndFormatTags,
  humanizeInlineTagsInText,
} from "@/lib/taxonomy";

export type DirectoryModelItem = {
  slug: string;
  name: string;
  provider: string;
  providerSlug?: string;
  rank?: number | null;
  score?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  contextWindow?: string | null;
  tokPerSec?: number | null;
  isNonGenerative?: boolean;
  tags?: string[] | string | null;
  bestFor?: string | null;
  description?: string | null;
  notes?: string | null;
};

type ModelsDirectoryClientProps = {
  models: DirectoryModelItem[];
  initialProvider?: string;
  initialQuery?: string;
};

function sanitizeDescription(item: DirectoryModelItem): string {
  const raw = item.description || item.bestFor || item.notes || "";
  const cleaned = raw
    .replace(/Discovered via OpenRouter[^.]*\.?/gi, "")
    .replace(/review official API pricing and benchmarks before publishing\.?/gi, "")
    .replace(/Added manually via PromptBill Admin\.?/gi, "")
    .trim();

  if (cleaned) {
    return humanizeInlineTagsInText(cleaned);
  }

  const formattedTags = parseAndFormatTags(item.tags);
  if (formattedTags.length > 0) {
    return `Optimized for ${formattedTags.join(", ")}.`;
  }

  return `High-efficiency AI model by ${normalizeProvider(item.provider).name}.`;
}

export function ModelsDirectoryClient({
  models,
  initialProvider = "all",
  initialQuery = "",
}: ModelsDirectoryClientProps) {
  const [selectedProviderSlug, setSelectedProviderSlug] = useState<string>(initialProvider);
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [page, setPage] = useState<number>(1);
  const pageSize = 24;

  const normalizedModels = useMemo(() => {
    return models.map((m) => {
      const canon = normalizeProvider(m.provider);
      const formattedTags = parseAndFormatTags(m.tags);
      const cleanDesc = sanitizeDescription(m);
      return {
        ...m,
        canonicalProvider: canon.name,
        canonicalProviderSlug: canon.slug,
        formattedTags,
        cleanDesc,
      };
    });
  }, [models]);

  const providerFilters = useMemo(() => {
    const counts = new Map<string, { name: string; slug: string; count: number }>();
    for (const m of normalizedModels) {
      const existing = counts.get(m.canonicalProviderSlug);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(m.canonicalProviderSlug, {
          name: m.canonicalProvider,
          slug: m.canonicalProviderSlug,
          count: 1,
        });
      }
    }
    return Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
  }, [normalizedModels]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedModels.filter((m) => {
      const matchesProvider =
        selectedProviderSlug === "all" || m.canonicalProviderSlug === selectedProviderSlug;
      if (!matchesProvider) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.canonicalProvider.toLowerCase().includes(q) ||
        m.formattedTags.some((t) => t.toLowerCase().includes(q)) ||
        m.cleanDesc.toLowerCase().includes(q)
      );
    });
  }, [normalizedModels, selectedProviderSlug, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredModels.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedModels = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredModels.slice(start, start + pageSize);
  }, [filteredModels, safePage]);

  const handleSelectProvider = (slug: string) => {
    setSelectedProviderSlug(slug);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search models, providers, or capabilities..."
          aria-label="Search models"
          className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none sm:max-w-sm"
        />

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="text-xs font-medium text-stone-500">
            Showing <strong className="font-mono text-stone-900">{filteredModels.length}</strong> models
          </span>
          <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100/80 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-lg px-3 py-1.5 transition-colors ${
                viewMode === "grid"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-lg px-3 py-1.5 transition-colors ${
                viewMode === "table"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Table
            </button>
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter models by provider"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => handleSelectProvider("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            selectedProviderSlug === "all"
              ? "bg-stone-900 text-white"
              : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
          }`}
        >
          All Providers ({normalizedModels.length})
        </button>

        {providerFilters.map((prov) => (
          <button
            key={prov.slug}
            type="button"
            onClick={() => handleSelectProvider(prov.slug)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedProviderSlug === prov.slug
                ? "bg-amber-600 text-white"
                : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            }`}
          >
            {prov.name} ({prov.count})
          </button>
        ))}
      </div>

      {pagedModels.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center text-sm text-stone-500">
          No models match your current filter criteria.
        </div>
      ) : viewMode === "grid" ? (
        <div
          data-models-view="grid"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {pagedModels.map((m) => (
            <Link
              key={m.slug}
              href={`/models/${m.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs transition-all hover:border-amber-400 hover:shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-800">{m.canonicalProvider}</span>
                  {m.score !== null && m.score !== undefined && (
                    <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono font-bold text-stone-800">
                      Score {m.score}
                    </span>
                  )}
                </div>

                <h2 className="mt-1.5 text-base font-bold text-stone-900 group-hover:text-amber-900">
                  {m.name}
                </h2>

                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-stone-600">
                  {m.cleanDesc}
                </p>

                {m.formattedTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {m.formattedTags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 font-mono text-xs text-stone-700">
                <span>In: {formatTokenPrice(m.inputPer1M)}/1M</span>
                <span>Out: {formatTokenPrice(m.outputPer1M)}/1M</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div
          data-models-view="table"
          className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-2xs"
        >
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs font-semibold uppercase text-stone-500">
                <th className="py-3 px-4">Model</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Capabilities</th>
                <th className="py-3 px-4">Input / 1M</th>
                <th className="py-3 px-4">Output / 1M</th>
                <th className="py-3 px-4">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {pagedModels.map((m) => (
                <tr key={m.slug} className="hover:bg-stone-50/80">
                  <td className="py-3 px-4 font-semibold text-stone-900">
                    <Link href={`/models/${m.slug}`} className="hover:text-amber-800 hover:underline">
                      {m.name}
                    </Link>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-stone-700">
                    {m.canonicalProvider}
                  </td>
                  <td className="py-3 px-4 text-xs text-stone-600">
                    {m.formattedTags.join(", ") || "—"}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    {formatTokenPrice(m.inputPer1M)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    {formatTokenPrice(m.outputPer1M)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-bold">{m.score ?? "N/A"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-semibold text-stone-700 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono text-stone-600">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-semibold text-stone-700 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
