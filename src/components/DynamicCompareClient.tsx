'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CatalogModel } from '../lib/catalog';
import { getEffectiveModelRates, type EndpointSelectionMode } from '../lib/endpointPricing';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';

function fmtOptionalPrice(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? `$${v.toFixed(2)}` : '—';
}

function getBatchDiscountDisplay(m: CatalogModel): string {
  const rawPct =
    typeof m.batchDiscountPct === 'number' && Number.isFinite(m.batchDiscountPct)
      ? m.batchDiscountPct
      : typeof m.batchDiscount === 'number' && Number.isFinite(m.batchDiscount)
      ? m.batchDiscount
      : null;

  if (rawPct !== null && rawPct > 0) {
    // Support both percentage (e.g. 50) and decimal fraction (e.g. 0.5)
    const pct = rawPct > 0 && rawPct <= 1 ? Math.round(rawPct * 100) : Math.round(rawPct);
    const inRate = typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M) ? m.inputPer1M : null;
    const outRate = typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M) ? m.outputPer1M : null;
    if (inRate !== null && outRate !== null) {
      const factor = Math.max(0, 1 - pct / 100);
      return `-${pct}% ($${(inRate * factor).toFixed(2)} / $${(outRate * factor).toFixed(2)})`;
    }
    return `-${pct}% batch discount`;
  }
  return '—';
}

function getPromptCachingDisplay(m: CatalogModel): string {
  const readVal =
    typeof m.cachedReadPer1M === 'number' && Number.isFinite(m.cachedReadPer1M)
      ? m.cachedReadPer1M
      : typeof m.cachedInputPer1M === 'number' && Number.isFinite(m.cachedInputPer1M)
      ? m.cachedInputPer1M
      : null;
  const writeVal =
    typeof m.cacheWritePer1M === 'number' && Number.isFinite(m.cacheWritePer1M)
      ? m.cacheWritePer1M
      : null;

  if (readVal !== null || writeVal !== null) {
    const readStr = readVal !== null ? `$${readVal.toFixed(2)} read` : null;
    const writeStr = writeVal !== null ? `$${writeVal.toFixed(2)} write` : null;
    return [readStr, writeStr].filter(Boolean).join(' · ');
  }

  const textBlob = [
    m.notes,
    Array.isArray(m.bestFor) ? m.bestFor.join(' ') : m.bestFor,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (textBlob.includes('cache') || textBlob.includes('caching')) {
    return 'Supported (rate N/A)';
  }
  return '—';
}

function getStructuredJsonDisplay(m: CatalogModel): string {
  if (typeof m.structuredOutput === 'boolean') {
    return m.structuredOutput ? 'Structured JSON Schema' : 'Standard text';
  }
  if (typeof m.jsonMode === 'boolean' && m.jsonMode) {
    return 'JSON Mode';
  }
  const textBlob = [
    m.notes,
    Array.isArray(m.bestFor) ? m.bestFor.join(' ') : m.bestFor,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (textBlob.includes('structured') || textBlob.includes('json schema')) {
    return 'Structured JSON Schema';
  }
  if (textBlob.includes('json') || textBlob.includes('tool') || textBlob.includes('function') || textBlob.includes('agent')) {
    return 'JSON / Tool Calling';
  }
  return 'Text / API';
}

function getModalitiesDisplay(m: CatalogModel): string {
  const found = new Set<string>(['Text']);

  const rawList = Array.isArray(m.modalities)
    ? m.modalities
    : Array.isArray(m.inputModalities)
    ? m.inputModalities
    : [];

  for (const item of rawList) {
    const s = String(item || '').toLowerCase();
    if (s.includes('vision') || s.includes('image')) found.add('Vision');
    if (s.includes('audio') || s.includes('speech') || s.includes('voice')) found.add('Audio');
    if (s.includes('video')) found.add('Video');
  }

  const textBlob = [
    m.name,
    m.slug,
    m.notes,
    Array.isArray(m.bestFor) ? m.bestFor.join(' ') : m.bestFor,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (textBlob.includes('vision') || textBlob.includes('multimodal') || textBlob.includes('image') || textBlob.includes('nano banana')) {
    found.add('Vision');
  }
  if (textBlob.includes('audio') || textBlob.includes('voice') || textBlob.includes('speech') || textBlob.includes('lyria')) {
    found.add('Audio');
  }
  if (textBlob.includes('video')) {
    found.add('Video');
  }

  return Array.from(found).join(' · ');
}

function buildCompareDynamicJsonLd(
  comparedModels: Array<
    CatalogModel & {
      _activeLatencyMs?: number | null;
      _activeHost?: string | null;
    }
  >,
  modelA: CatalogModel | undefined,
  modelB: CatalogModel | undefined
) {
  const a = modelA || comparedModels[0];
  const b = modelB || comparedModels[1];
  if (!a || !b) return null;

  const aIn = typeof a.inputPer1M === 'number' && Number.isFinite(a.inputPer1M) ? a.inputPer1M : null;
  const aOut = typeof a.outputPer1M === 'number' && Number.isFinite(a.outputPer1M) ? a.outputPer1M : null;
  const bIn = typeof b.inputPer1M === 'number' && Number.isFinite(b.inputPer1M) ? b.inputPer1M : null;
  const bOut = typeof b.outputPer1M === 'number' && Number.isFinite(b.outputPer1M) ? b.outputPer1M : null;

  const aBlended = aIn !== null && aOut !== null ? (aIn + aOut) / 2 : aOut ?? aIn;
  const bBlended = bIn !== null && bOut !== null ? (bIn + bOut) / 2 : bOut ?? bIn;

  let cheaperAnswer = `Pricing data is partially unavailable to determine a definitive cost winner between ${a.name} and ${b.name}.`;
  if (aBlended !== null && bBlended !== null) {
    if (aBlended < bBlended) {
      cheaperAnswer = `${a.name} is cheaper overall ($${fmtOptionalPrice(aIn).replace('—', 'N/A')} input / $${fmtOptionalPrice(aOut).replace('—', 'N/A')} output per 1M tokens) compared to ${b.name} ($${fmtOptionalPrice(bIn).replace('—', 'N/A')} input / $${fmtOptionalPrice(bOut).replace('—', 'N/A')} output per 1M tokens).`;
    } else if (bBlended < aBlended) {
      cheaperAnswer = `${b.name} is cheaper overall ($${fmtOptionalPrice(bIn).replace('—', 'N/A')} input / $${fmtOptionalPrice(bOut).replace('—', 'N/A')} output per 1M tokens) compared to ${a.name} ($${fmtOptionalPrice(aIn).replace('—', 'N/A')} input / $${fmtOptionalPrice(aOut).replace('—', 'N/A')} output per 1M tokens).`;
    } else {
      cheaperAnswer = `${a.name} and ${b.name} have matching blended API pricing at $${fmtOptionalPrice(aIn).replace('—', 'N/A')} input and $${fmtOptionalPrice(aOut).replace('—', 'N/A')} output per 1M tokens.`;
    }
  }

  const aSpeed = typeof a.tokPerSec === 'number' && Number.isFinite(a.tokPerSec) ? a.tokPerSec : null;
  const bSpeed = typeof b.tokPerSec === 'number' && Number.isFinite(b.tokPerSec) ? b.tokPerSec : null;

  let fasterAnswer = `Throughput measurements are currently unavailable for a side-by-side speed comparison between ${a.name} and ${b.name}.`;
  if (aSpeed !== null && bSpeed !== null) {
    if (aSpeed > bSpeed) {
      fasterAnswer = `${a.name} is faster in generation throughput at ~${Math.round(aSpeed)} tok/s compared to ${b.name} at ~${Math.round(bSpeed)} tok/s.`;
    } else if (bSpeed > aSpeed) {
      fasterAnswer = `${b.name} is faster in generation throughput at ~${Math.round(bSpeed)} tok/s compared to ${a.name} at ~${Math.round(aSpeed)} tok/s.`;
    } else {
      fasterAnswer = `${a.name} and ${b.name} deliver similar generation throughput at ~${Math.round(aSpeed)} tok/s.`;
    }
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Table',
        about: `${a.name} vs ${b.name} LLM API pricing, benchmark scores, latency, throughput, and technical specifications`,
        mainEntityOfPage: 'https://promptbill.online/compare',
      },
      {
        '@type': 'SoftwareApplication',
        name: `${a.name} vs ${b.name} Comparison`,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        url: `https://promptbill.online/compare/${a.slug}-vs-${b.slug}`,
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Which is cheaper: ${a.name} or ${b.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: cheaperAnswer,
            },
          },
          {
            '@type': 'Question',
            name: `Which is faster: ${a.name} or ${b.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: fasterAnswer,
            },
          },
        ],
      },
    ],
  };
}

function fmtPrice(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? `$${v.toFixed(2)}` : 'N/A';
}

function fmtScore(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : 'N/A';
}

function formatBestFor(bestFor: CatalogModel['bestFor'], notes?: CatalogModel['notes']): string {
  if (Array.isArray(bestFor)) {
    const list = bestFor.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    if (list.length > 0) return list.join(', ');
  } else if (typeof bestFor === 'string' && bestFor.trim().length > 0) {
    return bestFor;
  }
  if (typeof notes === 'string' && notes.trim().length > 0) return notes;
  return 'General production workloads';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface SearchableModelComboboxProps {
  id?: string;
  value: string;
  onChange: (slug: string) => void;
  models: CatalogModel[];
  placeholder?: string;
  ariaLabel: string;
  optionPrefix?: string;
  compact?: boolean;
}

function SearchableModelCombobox({
  id,
  value,
  onChange,
  models,
  placeholder = 'Type to search model or provider...',
  ariaLabel,
  optionPrefix = '',
  compact = false,
}: SearchableModelComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const selectedModel = useMemo(
    () => models.find((m) => String(m.slug) === value) || null,
    [models, value]
  );

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => {
      const name = String(m.name || '').toLowerCase();
      const provider = String(m.provider || '').toLowerCase();
      const slug = String(m.slug || '').toLowerCase();
      return name.includes(q) || provider.includes(q) || slug.includes(q);
    });
  }, [models, query]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const displayLabel = selectedModel
    ? `${optionPrefix}${selectedModel.name} (${selectedModel.provider} · Score ${fmtScore(selectedModel.score)})`
    : placeholder;

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) setQuery('');
            return next;
          });
        }}
        className={`${
          compact ? 'min-h-[36px] rounded-xl px-3 py-1 text-xs' : 'min-h-[44px] rounded-xl px-3.5 py-2 text-xs'
        } flex w-full items-center justify-between gap-2 border border-slate-300 bg-white font-semibold text-slate-900 hover:border-slate-400 focus:border-emerald-700 focus:outline-none cursor-pointer`}
      >
        <span className="truncate text-left">{displayLabel}</span>
        <span className="shrink-0 text-[10px] text-slate-500" aria-hidden="true">
          {open ? '▲' : '▼'}
        </span>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/80 p-2">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              aria-label={`Search ${ariaLabel}`}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <ul
            role="listbox"
            aria-label={`${ariaLabel} options`}
            className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs"
          >
            {filteredModels.length === 0 ? (
              <li className="px-3.5 py-3 text-slate-500">No matching models found.</li>
            ) : (
              filteredModels.map((m) => {
                const isSelected = String(m.slug) === value;
                return (
                  <li key={m.slug}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(String(m.slug));
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 font-bold text-emerald-950'
                          : 'font-medium text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">
                        {optionPrefix}
                        {m.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500">
                        {m.provider} · {fmtScore(m.score)}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function DynamicCompareClient({
  models,
  initialSlugs,
  initialA,
  initialB,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  initialSlugs: string[];
  initialA?: string;
  initialB?: string;
}) {
  const router = useRouter();
  const catalogModels = models as CatalogModel[];

  const sortedCatalog = useMemo(() => {
    return [...catalogModels].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }, [catalogModels]);

  const [modelASlug, setModelASlug] = useState<string>(() => {
    if (initialA && catalogModels.some((m) => String(m.slug) === initialA)) return initialA;
    if (initialSlugs[0] && catalogModels.some((m) => String(m.slug) === initialSlugs[0])) return initialSlugs[0];
    return String(sortedCatalog[0]?.slug || catalogModels[0]?.slug || '');
  });

  const [modelBSlug, setModelBSlug] = useState<string>(() => {
    if (initialB && catalogModels.some((m) => String(m.slug) === initialB)) return initialB;
    if (initialSlugs[1] && catalogModels.some((m) => String(m.slug) === initialSlugs[1])) return initialSlugs[1];
    const second = sortedCatalog.find(
      (m) => String(m.slug) !== (initialA || initialSlugs[0] || sortedCatalog[0]?.slug)
    );
    return String(second?.slug || sortedCatalog[1]?.slug || catalogModels[1]?.slug || catalogModels[0]?.slug || '');
  });

  const [extraSlugs, setExtraSlugs] = useState<string[]>(() => {
    return initialSlugs.slice(2, 6);
  });

  const extraAvailableModels = useMemo(() => {
    return sortedCatalog.filter((m) => {
      const s = String(m.slug);
      return s !== modelASlug && s !== modelBSlug && !extraSlugs.includes(s);
    });
  }, [sortedCatalog, modelASlug, modelBSlug, extraSlugs]);

  const [pickerSlug, setPickerSlug] = useState<string>(() => {
    const unused = sortedCatalog.find(
      (m) => String(m.slug) !== modelASlug && String(m.slug) !== modelBSlug
    );
    return String(unused?.slug || sortedCatalog[0]?.slug || '');
  });

  useEffect(() => {
    if (extraAvailableModels.length === 0) return;
    if (!extraAvailableModels.some((m) => String(m.slug) === pickerSlug)) {
      setPickerSlug(String(extraAvailableModels[0].slug));
    }
  }, [extraAvailableModels, pickerSlug]);

  const [providerTab, setProviderTab] = useState<string>('ALL');
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');

  useEffect(() => {
    if (initialA && catalogModels.some((m) => String(m.slug) === initialA)) {
      setModelASlug(initialA);
    } else if (initialSlugs[0] && catalogModels.some((m) => String(m.slug) === initialSlugs[0])) {
      setModelASlug(initialSlugs[0]);
    }

    if (initialB && catalogModels.some((m) => String(m.slug) === initialB)) {
      setModelBSlug(initialB);
    } else if (initialSlugs[1] && catalogModels.some((m) => String(m.slug) === initialSlugs[1])) {
      setModelBSlug(initialSlugs[1]);
    }

    if (initialSlugs.length > 2) {
      setExtraSlugs(initialSlugs.slice(2, 6));
    }
  }, [initialA, initialB, initialSlugs, catalogModels]);

  const activeSlugs = useMemo(() => {
    return Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean)));
  }, [modelASlug, modelBSlug, extraSlugs]);

  const comparedModels = useMemo(() => {
    return activeSlugs
      .map((slug) => catalogModels.find((m) => String(m.slug) === slug))
      .filter((m): m is CatalogModel => Boolean(m))
      .map((m) => {
        const eff = getEffectiveModelRates(m, endpointMode);
        return {
          ...m,
          inputPer1M: eff.inputPer1M ?? m.inputPer1M ?? null,
          outputPer1M: eff.outputPer1M ?? m.outputPer1M ?? null,
          tokPerSec: eff.tokPerSec ?? m.tokPerSec ?? null,
          _activeLatencyMs: eff.latencyMs,
          _activeHost: eff.host,
          _activeProviderType: eff.providerType,
          _isCheapestThirdParty: eff.isCheapestThirdParty,
          _savingsPercent: eff.savingsPercent,
        };
      });
  }, [activeSlugs, catalogModels, endpointMode]);

  const modelA = useMemo(
    () => catalogModels.find((m) => String(m.slug) === modelASlug) || comparedModels[0],
    [catalogModels, modelASlug, comparedModels]
  );

  const modelB = useMemo(
    () => catalogModels.find((m) => String(m.slug) === modelBSlug) || comparedModels[1],
    [catalogModels, modelBSlug, comparedModels]
  );

  function handleCompareNow(e: React.FormEvent) {
    e.preventDefault();
    const list = Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean)));
    const params = new URLSearchParams();
    params.set('models', list.join(','));
    if (modelASlug) params.set('a', modelASlug);
    if (modelBSlug) params.set('b', modelBSlug);
    router.push(`/compare?${params.toString()}`);
  }

  function addExtraModel(slug: string) {
    if (!slug || slug === modelASlug || slug === modelBSlug) return;
    setExtraSlugs((prev) => {
      if (prev.includes(slug)) return prev;
      return [...prev.slice(-3), slug];
    });
  }

  function removeExtraModel(slug: string) {
    setExtraSlugs((prev) => prev.filter((s) => s !== slug));
  }

  const popularMatchups = useMemo(() => {
    const top = sortedCatalog.slice(0, 8);
    const pairs: Array<{ a: CatalogModel; b: CatalogModel }> = [];
    for (let i = 0; i < top.length && pairs.length < 6; i++) {
      for (let j = i + 1; j < top.length && pairs.length < 6; j++) {
        pairs.push({ a: top[i], b: top[j] });
      }
    }
    return pairs;
  }, [sortedCatalog]);

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of sortedCatalog) {
      if (m.provider) set.add(String(m.provider));
    }
    return Array.from(set);
  }, [sortedCatalog]);

  const groupedMatchups = useMemo(() => {
    const filteredModels =
      providerTab === 'ALL'
        ? sortedCatalog
        : sortedCatalog.filter((m) => String(m.provider) === providerTab);

    return filteredModels.slice(0, 12).map((primary) => {
      const opponents = sortedCatalog
        .filter((other) => String(other.slug) !== String(primary.slug))
        .slice(0, 4);
      return {
        primary,
        opponents,
      };
    });
  }, [sortedCatalog, providerTab]);

  const bestScoreVal = useMemo(() => {
    const nums = comparedModels
      .map((m) => (typeof m.score === 'number' ? m.score : -Infinity))
      .filter((n) => Number.isFinite(n));
    return nums.length > 0 ? Math.max(...nums) : null;
  }, [comparedModels]);

  const bestValueVal = useMemo(() => {
    const nums = comparedModels
      .map((m) =>
        typeof m.score === 'number' && typeof m.outputPer1M === 'number' && m.outputPer1M > 0
          ? m.score / m.outputPer1M
          : -Infinity
      )
      .filter((n) => Number.isFinite(n));
    return nums.length > 0 ? Math.max(...nums) : null;
  }, [comparedModels]);

  const bestSpeedVal = useMemo(() => {
    const nums = comparedModels
      .map((m) => (typeof m.tokPerSec === 'number' ? m.tokPerSec : -Infinity))
      .filter((n) => Number.isFinite(n));
    return nums.length > 0 ? Math.max(...nums) : null;
  }, [comparedModels]);

  const lowestLatencyMs = useMemo(() => {
    const nums = comparedModels
      .map((m) =>
        typeof m._activeLatencyMs === 'number' && Number.isFinite(m._activeLatencyMs)
          ? m._activeLatencyMs
          : Infinity
      )
      .filter((n) => Number.isFinite(n));
    return nums.length > 0 ? Math.min(...nums) : null;
  }, [comparedModels]);

  const lowestOutputPrice = useMemo(() => {
    const nums = comparedModels
      .map((m) => (typeof m.outputPer1M === 'number' ? m.outputPer1M : Infinity))
      .filter((n) => Number.isFinite(n));
    return nums.length > 0 ? Math.min(...nums) : null;
  }, [comparedModels]);

  const dynamicJsonLd = useMemo(
    () => buildCompareDynamicJsonLd(comparedModels, modelA, modelB),
    [comparedModels, modelA, modelB]
  );

  return (
    <section className="space-y-10 pb-16" aria-label="Head-to-Head and Multi-Model LLM Comparison">
      {dynamicJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(dynamicJsonLd) }}
        />
      ) : null}
      <form
        onSubmit={handleCompareNow}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Select Model A &amp; Model B
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare any two models head-to-head—or add extra models for a multi-column breakdown.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
            <Link
              href="/leaderboard"
              className="text-xs font-semibold text-emerald-800 hover:underline w-fit"
            >
              ← Back to Leaderboard
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <label htmlFor="pb-select-model-a" className="block text-xs font-bold text-slate-700">
              Select Model A
            </label>
            <SearchableModelCombobox
              id="pb-select-model-a"
              value={modelASlug}
              onChange={setModelASlug}
              models={sortedCatalog}
              placeholder="Type model name or provider..."
              ariaLabel="Select Model A"
            />
          </div>

          <div className="md:col-span-5 space-y-1.5">
            <label htmlFor="pb-select-model-b" className="block text-xs font-bold text-slate-700">
              Select Model B
            </label>
            <SearchableModelCombobox
              id="pb-select-model-b"
              value={modelBSlug}
              onChange={setModelBSlug}
              models={sortedCatalog}
              placeholder="Type model name or provider..."
              ariaLabel="Select Model B"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-900 transition-colors cursor-pointer"
            >
              Compare Now
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-500">Additional models ({extraSlugs.length}/4):</span>
            {extraSlugs.map((slug) => {
              const found = catalogModels.find((m) => String(m.slug) === slug);
              return (
                <span
                  key={slug}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-950 ring-1 ring-emerald-200"
                >
                  <span>{found?.name || slug}</span>
                  <button
                    type="button"
                    onClick={() => removeExtraModel(slug)}
                    aria-label={`Remove ${found?.name || slug}`}
                    className="text-emerald-700 hover:text-rose-600 font-bold cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              );
            })}
            {extraSlugs.length === 0 ? (
              <span className="text-slate-600 font-medium">None added (2-model A vs B view)</span>
            ) : null}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[320px]">
            <div className="flex-1">
              <SearchableModelCombobox
                value={pickerSlug}
                onChange={setPickerSlug}
                models={extraAvailableModels}
                placeholder="Search model to add..."
                ariaLabel="Add another model to compare"
                optionPrefix="+ "
                compact
              />
            </div>
            <button
              type="button"
              onClick={() => addExtraModel(pickerSlug)}
              className="min-h-[36px] shrink-0 rounded-xl bg-slate-900 px-3.5 py-1 font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>
      </form>

      {comparedModels.length > 0 ? (
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                <th className="py-5 px-6 w-48">Metric</th>
                {comparedModels.map((m, idx) => (
                  <th key={m.slug} className="py-5 px-6 min-w-[210px]">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800">
                        {idx === 0 ? 'A' : idx === 1 ? 'B' : `#${idx + 1}`}
                      </span>
                      <Link
                        href={`/models/${m.slug}`}
                        className="text-sm font-extrabold normal-case tracking-normal text-slate-900 hover:text-emerald-800"
                      >
                        {m.name}
                      </Link>
                    </div>
                    <div className="text-[11px] font-semibold normal-case text-slate-500 mt-0.5">
                      {m.provider}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-sm">
              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Benchmark Score</td>
                {comparedModels.map((m) => {
                  const isBest =
                    bestScoreVal !== null &&
                    typeof m.score === 'number' &&
                    m.score === bestScoreVal;
                  return (
                    <td
                      key={m.slug}
                      className={`py-5 px-6 font-mono font-extrabold ${
                        isBest ? 'bg-emerald-50/70 text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      {typeof m.score === 'number' ? m.score.toFixed(1) : '—'}{' '}
                      {isBest ? (
                        <span className="ml-2 rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                          Top Score
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Value (Score/$)</td>
                {comparedModels.map((m) => {
                  const val =
                    typeof m.score === 'number' && typeof m.outputPer1M === 'number' && m.outputPer1M > 0
                      ? Number((m.score / m.outputPer1M).toFixed(1))
                      : null;
                  const isBest =
                    bestValueVal !== null &&
                    val !== null &&
                    Math.abs(val - bestValueVal) < 0.05;
                  return (
                    <td
                      key={m.slug}
                      className={`py-5 px-6 font-mono font-bold ${
                        isBest ? 'bg-teal-50/70 text-teal-900' : 'text-slate-800'
                      }`}
                    >
                      {val !== null ? `${val.toFixed(1)} pts/$` : '—'}{' '}
                      {isBest ? (
                        <span className="ml-2 rounded-full bg-teal-700 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                          Best Value
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">API Price (In / Out / 1M)</td>
                {comparedModels.map((m) => {
                  const isCheapestOut =
                    lowestOutputPrice !== null &&
                    typeof m.outputPer1M === 'number' &&
                    m.outputPer1M === lowestOutputPrice;
                  return (
                    <td
                      key={m.slug}
                      className={`py-5 px-6 font-mono font-bold ${
                        isCheapestOut ? 'bg-emerald-50/50 text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      <div>
                        {fmtPrice(m.inputPer1M)} / {fmtPrice(m.outputPer1M)}
                      </div>
                      <div className="mt-0.5 font-sans text-[11px] font-medium text-slate-600">
                        {m._activeHost}
                        {m._isCheapestThirdParty && m._savingsPercent > 0
                          ? ` (-${m._savingsPercent}% vs official)`
                          : ''}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Latency (TTFT)</td>
                {comparedModels.map((m) => {
                  const hasLatency =
                    typeof m._activeLatencyMs === 'number' && Number.isFinite(m._activeLatencyMs);
                  const isLowestLatency =
                    hasLatency &&
                    lowestLatencyMs !== null &&
                    m._activeLatencyMs === lowestLatencyMs;
                  return (
                    <td
                      key={m.slug}
                      className={`py-5 px-6 font-mono font-bold ${
                        isLowestLatency ? 'bg-emerald-50/60 text-emerald-900' : 'text-slate-800'
                      }`}
                    >
                      <div>
                        {hasLatency ? `<${m._activeLatencyMs}ms` : '—'}{' '}
                        {isLowestLatency ? (
                          <span className="ml-2 rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                            Lowest Latency
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 font-sans text-[11px] font-medium text-slate-500">
                        via {m._activeHost}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Generation Speed</td>
                {comparedModels.map((m) => {
                  const hasSpeed = typeof m.tokPerSec === 'number' && Number.isFinite(m.tokPerSec);
                  const isFastest =
                    hasSpeed && bestSpeedVal !== null && m.tokPerSec === bestSpeedVal;
                  return (
                    <td
                      key={m.slug}
                      className={`py-5 px-6 font-mono font-bold ${
                        isFastest ? 'bg-sky-50/70 text-sky-900' : 'text-teal-700'
                      }`}
                    >
                      <div>
                        {hasSpeed ? `~${m.tokPerSec} tok/s` : '—'}{' '}
                        {isFastest ? (
                          <span className="ml-2 rounded-full bg-sky-700 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                            Fastest
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 font-sans text-[11px] font-medium text-slate-500">
                        via {m._activeHost}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Context Window</td>
                {comparedModels.map((m) => (
                  <td key={m.slug} className="py-5 px-6 font-mono text-xs font-semibold text-slate-800">
                    {m.contextWindow ?? '—'}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Best For</td>
                {comparedModels.map((m) => (
                  <td key={m.slug} className="py-5 px-6 text-xs text-slate-600 leading-relaxed">
                    {formatBestFor(m.bestFor, m.notes)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Modalities</td>
                {comparedModels.map((m) => (
                  <td key={m.slug} className="py-5 px-6 text-xs font-semibold text-slate-800">
                    {getModalitiesDisplay(m)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">JSON / Structured Output</td>
                {comparedModels.map((m) => (
                  <td key={m.slug} className="py-5 px-6 text-xs font-semibold text-slate-800">
                    {getStructuredJsonDisplay(m)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Prompt Caching</td>
                {comparedModels.map((m) => (
                  <td key={m.slug} className="py-5 px-6 font-mono text-xs font-semibold text-slate-800">
                    {getPromptCachingDisplay(m)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-5 px-6 font-bold text-slate-700">Batch API</td>
                {comparedModels.map((m) => (
                  <td key={m.slug} className="py-5 px-6 font-mono text-xs font-semibold text-slate-800">
                    {getBatchDiscountDisplay(m)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900">Popular &amp; Trending Matchups</h2>
          {modelA && modelB ? (
            <Link
              href={`/compare/${modelA.slug}-vs-${modelB.slug}`}
              className="text-xs font-bold text-emerald-800 hover:underline"
            >
              Open dedicated page: {modelA.name} vs {modelB.name} →
            </Link>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {popularMatchups.map(({ a, b }) => (
            <div
              key={`${a.slug}-${b.slug}`}
              className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <Link
                  href={`/compare/${a.slug}-vs-${b.slug}`}
                  className="text-sm font-bold text-slate-900 hover:text-emerald-800"
                >
                  {a.name} vs. {b.name}
                </Link>
                <div className="text-[11px] font-mono text-slate-600">
                  Score {fmtScore(a.score)} vs {fmtScore(b.score)} · {fmtPrice(a.inputPer1M)}/{fmtPrice(a.outputPer1M)} vs {fmtPrice(b.inputPer1M)}/{fmtPrice(b.outputPer1M)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModelASlug(String(a.slug));
                  setModelBSlug(String(b.slug));
                }}
                className="text-left text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Load into comparator above ↑
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              All Head-to-Head Model Matchups
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grouped by primary model with scores, official API pricing, and throughput.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setProviderTab('ALL')}
              className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                providerTab === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All
            </button>
            {providers.map((provName) => {
              const provSlug = provName
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '');
              return (
                <button
                  key={provSlug || provName}
                  type="button"
                  onClick={() => setProviderTab(provName)}
                  className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                    providerTab === provName
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {provName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {groupedMatchups.map(({ primary, opponents }) => (
            <div
              key={primary.slug}
              className="rounded-2xl border border-slate-200/80 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <span className="text-xs font-extrabold text-slate-900">
                  {primary.name} Comparisons
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Score {fmtScore(primary.score)} · {fmtPrice(primary.inputPer1M)}/{fmtPrice(primary.outputPer1M)}
                </span>
              </div>
              <ul className="divide-y divide-slate-100 text-xs">
                {opponents.map((opp) => (
                  <li key={opp.slug} className="py-1">
                    <Link
                      href={`/compare/${primary.slug}-vs-${opp.slug}`}
                      className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-2.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-800 transition-colors"
                    >
                      <span className="truncate">
                        {primary.name} vs. {opp.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {fmtScore(primary.score)} vs {fmtScore(opp.score)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
