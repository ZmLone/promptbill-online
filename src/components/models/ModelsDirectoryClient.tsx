"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatTokenPrice } from "@/lib/formatPrice";
import {
  normalizeProvider,
  parseAndFormatTags,
  humanizeInlineTagsInText,
  stripIngestionArtifacts,
} from "@/lib/taxonomy";

export type DirectoryModelItem = {
  slug: string;
  name: string;
  provider: string;
  providerSlug?: string;
  rank: number | null;
  score: number | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M?: number | null;
  contextWindow?: string | null;
  tokPerSec?: number | null;
  isNonGenerative?: boolean;
  evidence?: string | null;
  licenseLabel?: string | null;
  tier?: string | null;
  bestFor?: string | null;
  notes?: string | null;
  description?: string | null;
  tags?: string[] | string | null;
  hostingEndpointsCount?: number;
};

type Props = {
  models: DirectoryModelItem[];
  pageSize?: number;
};

function sanitizeDirectoryDescription(item: DirectoryModelItem): string {
  const raw = item.description || item.bestFor || item.notes || "";
  const stripped = stripIngestionArtifacts(raw);

  if (stripped && !/^[a-z0-9]+(?:[.-][a-z0-9]+)+\)\s*[;,.]?/i.test(stripped)) {
    const cleaned = humanizeInlineTagsInText(stripped)
      .replace(/\band\s+and\b/gi, "and")
      .trim();
    if (cleaned.length >= 8) {
      return cleaned;
    }
  }

  const formattedTags = parseAndFormatTags(item.tags).map((t) =>
    t === "RAG" ? "RAG" : t.toLowerCase()
  );
  const prov = normalizeProvider(item.provider).name;
  const ctx = item.contextWindow ? `${item.contextWindow} context window` : "standard context";

  if (formattedTags.length > 0) {
    const joinedTags =
      formattedTags.length === 1
        ? formattedTags[0]
        : formattedTags.length === 2
        ? `${formattedTags[0]} and ${formattedTags[1]}`
        : `${formattedTags.slice(0, -1).join(", ")}, and ${
            formattedTags[formattedTags.length - 1]
          }`;
    return `${prov} model optimized for ${joinedTags} with ${ctx}.`;
  }

  return `${prov} API model with ${ctx} and verified token pricing.`;
}

export function ModelsDirectoryClient({ models, pageSize = 24 }: Props) {
  const [search, setSearch] = useState("");
  const [selectedProviderSlug, setSelectedProviderSlug] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"rank" | "score" | "price" | "value">("rank");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [page, setPage] = useState(1);

  const normalizedModels = useMemo(() => {
    return models.map((m) => {
      const canon = normalizeProvider(m.provider);
      const isNonGen = Boolean(m.isNonGenerative);
      const validTps =
        !isNonGen &&
        typeof m.tokPerSec === "number" &&
        Number.isFinite(m.tokPerSec) &&
        m.tokPerSec > 0
          ? m.tokPerSec
          : null;

      const scorePerDollar =
        m.score !== null && m.outputPer1M !== null && m.outputPer1M > 0
          ? m.score / m.outputPer1M
          : null;

      return {
        ...m,
        provider: canon.name,
        providerSlug: canon.slug,
        isNonGenerative: isNonGen,
        validTps,
        scorePerDollar,
        cleanDescription: sanitizeDirectoryDescription(m),
        formattedTags: parseAndFormatTags(m.tags),
      };
    });
  }, [models]);

  // Single deduplicated provider filter list
  const providerCounts = useMemo(() => {
    const map = new Map<string, { name: string; slug: string; count: number }>();
    for (const m of normalizedModels) {
      const existing = map.get(m.providerSlug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(m.providerSlug, {
          name: m.provider,
          slug: m.providerSlug,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [normalizedModels]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = normalizedModels.filter((m) => {
      if (selectedProviderSlug !== "all" && m.providerSlug !== selectedProviderSlug) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q) ||
        m.cleanDescription.toLowerCase().includes(q) ||
        m.formattedTags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "score") {
        return (b.score ?? -1) - (a.score ?? -1);
      }
      if (sortBy === "price") {
        return (a.outputPer1M ?? Number.POSITIVE_INFINITY) - (b.outputPer1M ?? Number.POSITIVE_INFINITY);
      }
      if (sortBy === "value") {
        return (b.scorePerDollar ?? -1) - (a.scorePerDollar ?? -1);
      }
      return (a.rank ?? 9999) - (b.rank ?? 9999);
    });
  }, [normalizedModels, search, selectedProviderSlug, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredModels.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedModels = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredModels.slice(start, start + pageSize);
  }, [filteredModels, safePage, pageSize]);

  return (
    <div className="space-y-6">
      {/* Controls & Search */}
      <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search models, providers, context windows, or capabilities..."
          aria-label="Search models"
          className="w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none sm:max-w-md"
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as "rank" | "score" | "price" | "value");
              setPage(1);
            }}
            aria-label="Sort models"
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700"
          >
            <option value="rank">Sort: Overall Rank</option>
            <option value="score">Sort: Benchmark Score</option>
            <option value="price">Sort: Lowest Output Price</option>
            <option value="value">Sort: Highest Score/$</option>
          </select>

          <div
            role="group"
            aria-label="Directory layout view"
            className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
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
              aria-pressed={viewMode === "table"}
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

      {/* Single Canonical Provider Filter Bar */}
      <div
        role="navigation"
        aria-label="Filter models by provider"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedProviderSlug("all");
            setPage(1);
          }}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            selectedProviderSlug === "all"
              ? "bg-stone-900 text-white"
              : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
          }`}
        >
          All ({normalizedModels.length})
        </button>
        {providerCounts.map((prov) => (
          <button
            key={prov.slug}
            type="button"
            onClick={() => {
              setSelectedProviderSlug(prov.slug);
              setPage(1);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedProviderSlug === prov.slug
                ? "bg-stone-900 text-white"
                : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            }`}
          >
            {prov.name} ({prov.count})
          </button>
        ))}
      </div>

      {/* Single Active View Mount (prevents duplicate DOM mounting of cards + table) */}
      {paginatedModels.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          No models matched your current search or provider filter.
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {paginatedModels.map((model) => (
            <Link
              key={model.slug}
              href={`/models/${model.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs transition-all hover:border-amber-400 hover:shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-stone-500">{model.provider}</span>
                  <div className="flex items-center gap-1.5">
                    {model.rank !== null && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        #{model.rank}
                      </span>
                    )}
                    {model.score !== null && (
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-stone-800">
                        {model.score}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-extrabold text-stone-900 group-hover:text-amber-900">
                    {model.name}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-600">
                    {model.cleanDescription}
                  </p>
                </div>

                {model.formattedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {model.formattedTags.slice(0, 4).map((tag) => (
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

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-stone-100 pt-3 font-mono text-xs">
                <div>
                  <div className="font-sans text-[10px] text-stone-400">Input / 1M</div>
                  <div className="font-bold text-stone-900">
                    {formatTokenPrice(model.inputPer1M)}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-stone-400">Output / 1M</div>
                  <div className="font-bold text-stone-900">
                    {formatTokenPrice(model.outputPer1M)}
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-stone-400">Speed</div>
                  <div className="font-bold text-stone-700">
                    {model.isNonGenerative
                      ? "Single-pass"
                      : model.validTps !== null
                      ? `${model.validTps} tok/s`
                      : model.contextWindow || "N/A"}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-2xs">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/70 text-xs font-semibold uppercase text-stone-500">
                <th className="py-3 pl-4 pr-3">Model</th>
                <th className="py-3 px-3">Provider</th>
                <th className="py-3 px-3">Score</th>
                <th className="py-3 px-3">Input / 1M</th>
                <th className="py-3 px-3">Output / 1M</th>
                <th className="py-3 px-3">Score/$</th>
                <th className="py-3 px-3">Context</th>
                <th className="py-3 pl-3 pr-4">Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {paginatedModels.map((model) => (
                <tr key={model.slug} className="transition-colors hover:bg-stone-50/70">
                  <td className="py-3 pl-4 pr-3">
                    <Link
                      href={`/models/${model.slug}`}
                      className="font-bold text-stone-900 hover:text-amber-800"
                    >
                      {model.name}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-stone-500">
                      {model.cleanDescription}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-xs font-medium text-stone-700">
                    {model.provider}
                  </td>
                  <td className="py-3 px-3 font-mono font-semibold text-amber-800">
                    {model.score ?? "N/A"}
                  </td>
                  <td className="py-3 px-3 font-mono">
                    {formatTokenPrice(model.inputPer1M)}
                  </td>
                  <td className="py-3 px-3 font-mono">
                    {formatTokenPrice(model.outputPer1M)}
                  </td>
                  <td className="py-3 px-3 font-mono text-emerald-700">
                    {model.scorePerDollar !== null ? model.scorePerDollar.toFixed(1) : "N/A"}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs">
                    {model.contextWindow || "N/A"}
                  </td>
                  <td className="py-3 pl-3 pr-4 font-mono text-xs">
                    {model.isNonGenerative
                      ? "Single-pass"
                      : model.validTps !== null
                      ? `${model.validTps} tok/s`
                      : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-stone-200 pt-4 text-xs text-stone-600">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filteredModels.length)} of {filteredModels.length} models
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-mono font-semibold">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
