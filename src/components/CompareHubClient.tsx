"use client";

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CatalogModel } from '../lib/catalog';
import type { getAutoComparisonPairs } from '../lib/catalog';
import { normalizeProvider } from '../lib/taxonomy';
import { ArrowRight, Flame, Code2, Sparkles, Filter } from 'lucide-react';
import { ProviderLogo } from './ProviderLogo';

export type CatalogModelItem = CatalogModel;
export type ComparisonPairItem = ReturnType<typeof getAutoComparisonPairs>[number];

interface CompareHubClientProps {
  models: readonly CatalogModelItem[];
  pairs: readonly ComparisonPairItem[];
}

function fmtScore(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(1) : 'N/A';
}

function fmtPrice(val: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  if (val === 0) return '$0.00';
  if (val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

function fmtSpeed(m: { tokPerSec: number | null; isNonGenerative?: boolean }): string {
  if (m.isNonGenerative) return 'Single-pass';
  return typeof m.tokPerSec === 'number' && Number.isFinite(m.tokPerSec) && m.tokPerSec > 0
    ? `${m.tokPerSec} tok/s`
    : 'N/A';
}

function buildCanonicalPairSlug(
  slugA: string,
  slugB: string,
  models: readonly CatalogModelItem[]
): string {
  const rankMap = new Map<string, number>();
  models.forEach((m) => {
    if (typeof m.rank === 'number' && Number.isFinite(m.rank)) {
      rankMap.set(m.slug, m.rank);
    }
  });

  const rankA = rankMap.get(slugA) ?? 999999;
  const rankB = rankMap.get(slugB) ?? 999999;

  if (rankA !== rankB) {
    return rankA < rankB ? `${slugA}-vs-${slugB}` : `${slugB}-vs-${slugA}`;
  }
  return [slugA, slugB].sort()[0] === slugA
    ? `${slugA}-vs-${slugB}`
    : `${slugB}-vs-${slugA}`;
}

export const CompareHubClient: React.FC<CompareHubClientProps> = ({ models, pairs }) => {
  const router = useRouter();

  const defaultA =
    models.find((m) => m.slug === 'claude-sonnet-5-5')?.slug || models[0]?.slug || '';
  const defaultB =
    models.find((m) => m.slug === 'deepseek-v4-1-flash')?.slug || models[1]?.slug || '';

  const [modelASlug, setModelASlug] = useState<string>(defaultA);
  const [modelBSlug, setModelBSlug] = useState<string>(defaultB);
  const [providerFilter, setProviderFilter] = useState<string>('All');
  const [directorySearch, setDirectorySearch] = useState<string>('');
  const selectedModelA = models.find((model) => model.slug === modelASlug);
  const selectedModelB = models.find((model) => model.slug === modelBSlug);
  const differentModalities =
    selectedModelA !== undefined &&
    selectedModelB !== undefined &&
    selectedModelA.modality !== selectedModelB.modality;

  const handleCompareNow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelASlug || !modelBSlug || modelASlug === modelBSlug) return;
    const canonicalSlug = buildCanonicalPairSlug(modelASlug, modelBSlug, models);
    router.push(`/compare/${canonicalSlug}`);
  };

  const curatedGroups = useMemo(() => {
    const findPair = (a: string, b: string) => {
      const targetCanonical = buildCanonicalPairSlug(a, b, models);
      return (
        pairs.find((p) => p.slug === targetCanonical) ||
        pairs.find(
          (p) =>
            (p.modelA.slug === a && p.modelB.slug === b) ||
            (p.modelA.slug === b && p.modelB.slug === a)
        )
      );
    };

    const flagshipRaw = [
      findPair('claude-fable-5-2', 'gemini-4-neon'),
      findPair('gpt-6-2-astra', 'claude-fable-5-2'),
      findPair('gpt-6-2-astra', 'gemini-4-neon'),
      findPair('claude-opus-5-5', 'gpt-6-2-sol'),
    ].filter((x): x is ComparisonPairItem => Boolean(x));

    const budgetCodingRaw = [
      findPair('deepseek-v4-1-flash', 'qwen-3-7-flash'),
      findPair('claude-sonnet-5-5', 'gemini-4-carbon'),
      findPair('deepseek-v4-1-flash', 'claude-sonnet-5-5'),
      findPair('kimi-k2-7-code', 'qwen-3-7-flash'),
    ].filter((x): x is ComparisonPairItem => Boolean(x));

    return {
      flagship: flagshipRaw.slice(0, 4),
      budgetCoding: budgetCodingRaw.slice(0, 4),
    };
  }, [models, pairs]);

  const providerPills = ['All', 'Anthropic', 'Google', 'OpenAI', 'DeepSeek', 'Qwen'];

  const groupedByPrimaryModel = useMemo(() => {
    const map = new Map<
      string,
      { primaryModel: CatalogModelItem; items: ComparisonPairItem[] }
    >();
    for (const pair of pairs) {
      const key = pair.modelA.slug;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(pair);
      } else {
        map.set(key, { primaryModel: pair.modelA, items: [pair] });
      }
    }
    return Array.from(map.values());
  }, [pairs]);

  const isPairVisibleByFilter = (pair: ComparisonPairItem): boolean => {
    const q = directorySearch.trim().toLowerCase();
    const provA = normalizeProvider(pair.modelA.provider).name.toLowerCase();
    const provB = normalizeProvider(pair.modelB.provider).name.toLowerCase();

    const matchesSearch =
      !q ||
      pair.modelA.name.toLowerCase().includes(q) ||
      pair.modelB.name.toLowerCase().includes(q) ||
      provA.includes(q) ||
      provB.includes(q);

    if (!matchesSearch) return false;
    if (providerFilter === 'All') return true;

    const pLower = providerFilter.toLowerCase();
    return (
      provA.includes(pLower) ||
      provB.includes(pLower) ||
      pair.modelA.name.toLowerCase().includes(pLower) ||
      pair.modelB.name.toLowerCase().includes(pLower)
    );
  };

  const renderMatchupCard = (pair: ComparisonPairItem) => {
    const canonicalSlug = buildCanonicalPairSlug(
      pair.modelA.slug,
      pair.modelB.slug,
      models
    );
    return (
      <Link
        key={pair.slug}
        href={`/compare/${canonicalSlug}`}
        prefetch={true}
        className="group rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors flex flex-col justify-between gap-2.5"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ProviderLogo
              provider={pair.modelA.provider}
              providerSlug={pair.modelA.providerSlug}
              modelId={pair.modelA.id}
              modelName={pair.modelA.name}
              modelSlug={pair.modelA.slug}
              size="xs"
            />
            <span className="font-bold text-sm text-slate-900 group-hover:text-emerald-900">
              {pair.modelA.name}
            </span>
            <span className="text-xs text-slate-500">vs.</span>
            <ProviderLogo
              provider={pair.modelB.provider}
              providerSlug={pair.modelB.providerSlug}
              modelId={pair.modelB.id}
              modelName={pair.modelB.name}
              modelSlug={pair.modelB.slug}
              size="xs"
            />
            <span className="font-bold text-sm text-slate-900 group-hover:text-emerald-900">
              {pair.modelB.name}
            </span>
          </div>
          <div className="font-mono text-xs font-semibold text-emerald-800">
            Score {fmtScore(pair.modelA.score)} vs {fmtScore(pair.modelB.score)}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-700">
          <span>
            {fmtPrice(pair.modelA.inputPer1M)}/{fmtPrice(pair.modelA.outputPer1M)} (
            {fmtSpeed(pair.modelA)})
          </span>
          <span>
            {fmtPrice(pair.modelB.inputPer1M)}/{fmtPrice(pair.modelB.outputPer1M)} (
            {fmtSpeed(pair.modelB)})
          </span>
        </div>
      </Link>
    );
  };

  return (
    <div className="space-y-6">
      <div className="relative md:sticky md:top-16 z-20 rounded-xl border border-slate-300 bg-white/95 md:backdrop-blur p-4 shadow-sm">
        <form
          onSubmit={handleCompareNow}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <label className="md:col-span-5 space-y-1 text-xs">
            <span className="font-semibold text-slate-800 block">Select Model A</span>
            <select
              value={modelASlug}
              onChange={(e) => setModelASlug(e.target.value)}
              aria-label="Select Model A"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {models.map((m) => (
                <option key={m.id} value={m.slug}>
                  {m.name} ({normalizeProvider(m.provider).name} · Score {fmtScore(m.score)})
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-5 space-y-1 text-xs">
            <span className="font-semibold text-slate-800 block">Select Model B</span>
            <select
              value={modelBSlug}
              onChange={(e) => setModelBSlug(e.target.value)}
              aria-label="Select Model B"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {models.map((m) => (
                <option key={m.id} value={m.slug}>
                  {m.name} ({normalizeProvider(m.provider).name} · Score {fmtScore(m.score)})
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={modelASlug === modelBSlug}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              <span>Compare Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
        {differentModalities ? (
          <p
            role="status"
            className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
          >
            These models use different modalities ({selectedModelA?.modality} and{' '}
            {selectedModelB?.modality}); their benchmark scores will not be compared.
          </p>
        ) : null}
      </div>

      <section
        aria-labelledby="curated-matchups-heading"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-800" />
          <h2 id="curated-matchups-heading" className="text-lg font-bold text-slate-900">
            Popular &amp; Trending Matchups
          </h2>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800">
            <Flame className="w-4 h-4 text-emerald-800" />
            <span>Flagship Showdowns</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {curatedGroups.flagship.map(renderMatchupCard)}
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800">
            <Code2 className="w-4 h-4 text-emerald-800" />
            <span>Budget &amp; Coding Matchups</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {curatedGroups.budgetCoding.map(renderMatchupCard)}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="all-matchups-heading"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 id="all-matchups-heading" className="text-lg font-bold text-slate-900">
              All Head-to-Head Model Matchups ({pairs.length})
            </h2>
            <p className="text-xs text-slate-700 mt-0.5">
              Grouped by primary model with scores, official API pricing, and throughput where available.
            </p>
          </div>

          <input
            type="text"
            value={directorySearch}
            onChange={(e) => setDirectorySearch(e.target.value)}
            placeholder="Filter matchups by model name..."
            aria-label="Filter matchups by model name"
            className="min-h-[42px] w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-1 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Provider:
          </span>
          {providerPills.map((pill) => {
            const active = providerFilter === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setProviderFilter(pill)}
                className={`min-h-[40px] shrink-0 rounded-lg border px-3.5 py-2 font-semibold transition-colors ${
                  active
                    ? 'border-emerald-800 bg-emerald-800 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                {pill}
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {groupedByPrimaryModel.map(({ primaryModel, items }, groupIndex) => {
            const hasMatchingItems = items.some(isPairVisibleByFilter);
            const shouldForceOpen =
              providerFilter !== 'All' || directorySearch.trim().length > 0 || groupIndex < 2;

            return (
              <details
                key={primaryModel.slug}
                open={shouldForceOpen ? true : undefined}
                className={`${
                  hasMatchingItems ? 'block' : 'hidden'
                } rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 sm:p-4`}
              >
                <summary className="cursor-pointer min-h-[36px] flex items-center justify-between gap-2 text-sm sm:text-base font-bold text-slate-900">
                  <span>
                    All {primaryModel.name} Comparisons ({items.length})
                  </span>
                  <span className="font-mono text-xs text-slate-600">
                    Score {fmtScore(primaryModel.score)} · {fmtPrice(primaryModel.inputPer1M)}/
                    {fmtPrice(primaryModel.outputPer1M)}
                  </span>
                </summary>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {items.map((pair) => {
                    const visible = isPairVisibleByFilter(pair);
                    return (
                      <div key={pair.slug} className={visible ? 'block' : 'hidden'}>
                        {renderMatchupCard(pair)}
                      </div>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
};
