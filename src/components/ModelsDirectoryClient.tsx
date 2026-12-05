"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  Sparkles,
  ChevronDown,
  Check,
  X,
  RotateCcw,
  LayoutGrid,
  Table as TableIcon,
  Layers,
  Scale,
  Zap,
  ShieldCheck,
  Cpu,
  Calculator,
  ExternalLink,
} from 'lucide-react';
import {
  computeBlendedPrice,
  formatCurrency,
  parseContextTokens,
} from '../lib/pricingEngine';
import {
  normalizeProvider,
  extractRawTagList,
  humanizeInlineTagsInText,
  stripIngestionArtifacts,
} from '../lib/taxonomy';
import {
  modelSupportsModality,
  normalizeModelModality,
  normalizeModelModalities,
  normalizeModelPricingUnit,
  pricingUnitLabel,
  type ModelModalities,
  type ModelModality,
  type ModelPricingUnit,
} from '../lib/modelTypes';

type SortField = 'score' | 'value' | 'price_asc' | 'speed' | 'context';
type ViewMode = 'table' | 'cards';
type PricingMode = '1m' | 'blended' | 'monthly10k';
type PresetKey = 'none' | 'rag' | 'agentic' | 'volume' | 'long_context';

const PAGE_SIZES = [25, 50, 100] as const;

const WORKLOAD_PRESETS: {
  key: PresetKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'rag',
    label: 'RAG & Support (High Cache / Low Cost)',
    description: 'Models with prompt caching or low output cost (≤ $2.00/1M), ranked by Score/$.',
  },
  {
    key: 'agentic',
    label: 'Agentic Coding (High Reasoning + Tool Use)',
    description: 'Top coding & reasoning models ranked by benchmark capability.',
  },
  {
    key: 'volume',
    label: 'High-Volume Extraction (<$0.20/1M & Fast)',
    description: 'Ultra-low-cost models under $0.20/1M output ranked by speed & efficiency.',
  },
  {
    key: 'long_context',
    label: 'Long Context (1M+ Window)',
    description: 'Models supporting 1,000,000+ token context windows.',
  },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface EnrichedModel {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  modality: ModelModality;
  modalities: ModelModalities;
  pricingUnit: ModelPricingUnit;
  rank: number | null;
  score: number | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M: number | null;
  blendedPer1M: number | null;
  monthly10kCost: number | null;
  contextWindow: string | null;
  contextTokens: number;
  isLongContext1M: boolean;
  tokPerSec: number | null;
  latencyMs: number | null;
  isNonGenerative: boolean;
  isInputOnly: boolean;
  hasPromptCaching: boolean;
  cacheDiscountPct: number | null;
  licenseType: 'Open Weight' | 'Closed';
  provenanceStatus: 'Verified' | 'Estimated';
  scorePerDollar: number | null;
  cheapestHost: string | null;
  cheapestInPer1M: number | null;
  cheapestOutPer1M: number | null;
  fastestHost: string | null;
  fastestTokPerSec: number | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  endpoints: any[];
  cleanProse: string | null;
  tagPills: string[];
  searchBlob: string;
  isCodingOrAgentic: boolean;
}

function fmtPrice(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  if (val === 0) return '$0.00';
  return formatCurrency(val);
}

function normalizeLicense(rawLicense: unknown, rawLabel?: unknown): 'Open Weight' | 'Closed' {
  const combined = `${String(rawLicense || '')} ${String(rawLabel || '')}`.trim();
  if (!combined) return 'Closed';
  if (/open/i.test(combined) || /apache|mit|llama|gemma|qwen|deepseek|mistral|kimi/i.test(combined)) {
    return 'Open Weight';
  }
  return 'Closed';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeProvenance(m: any): 'Verified' | 'Estimated' {
  const ev = String(m.evidence || '').toLowerCase();
  const pr = String(m.pricingProvenance?.status || '').toLowerCase();
  if (ev === 'verified' || pr === 'verified') return 'Verified';
  return 'Estimated';
}

function detectNonGenerative(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  m: any,
  inputPer1M: number | null,
  outputPer1M: number | null,
  rawTokPerSec: number | null
): boolean {
  if (m.isNonGenerative === true) return true;
  const maxOut = String(m.maxOutputTokens ?? '').trim().toLowerCase();
  if (maxOut === '0' || maxOut === '0 tokens' || maxOut === 'n/a (classifier)' || maxOut === 'single-pass') {
    return true;
  }
  const blob = [m.slug, m.id, m.name, m.family, m.tier, m.bestFor, m.notes]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const hasClassifierKeyword =
    /\b(decision|classifier|classification|rerank|reranker|embedding|embeddings|moderation|reward[- ]?model|guard|detector|scoring[- ]?model|single[- ]?pass)\b/.test(
      blob
    ) || /\bd1\.3\b/.test(blob);
  return (
    hasClassifierKeyword &&
    (outputPer1M === 0 || (inputPer1M !== null && outputPer1M === null) || rawTokPerSec === null)
  );
}

function ProviderMonogram({ provider }: { provider: string }) {
  const initials = provider
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const palette: Record<string, string> = {
    OpenAI: 'bg-emerald-950 text-emerald-100 border-emerald-800',
    Anthropic: 'bg-amber-950 text-amber-100 border-amber-800',
    Google: 'bg-sky-950 text-sky-100 border-sky-800',
    Qwen: 'bg-violet-950 text-violet-100 border-violet-800',
    DeepSeek: 'bg-blue-950 text-blue-100 border-blue-800',
    Meta: 'bg-indigo-950 text-indigo-100 border-indigo-800',
    'Mistral AI': 'bg-orange-950 text-orange-100 border-orange-800',
    xAI: 'bg-slate-900 text-slate-100 border-slate-700',
    Cohere: 'bg-teal-950 text-teal-100 border-teal-800',
    'Moonshot AI': 'bg-zinc-900 text-zinc-100 border-zinc-700',
    'Liquid AI': 'bg-cyan-950 text-cyan-100 border-cyan-800',
  };

  const cls = palette[provider] || 'bg-slate-800 text-white border-slate-700';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border font-mono text-[10px] font-bold tracking-tight ${cls}`}
    >
      {initials || 'AI'}
    </span>
  );
}

export function ModelsDirectoryClient({
  models,
  lastVerifiedDate,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  lastVerifiedDate?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const providerDropdownRef = useRef<HTMLDivElement | null>(null);

  const [search, setSearch] = useState<string>(() => searchParams.get('q') || '');
  const [modalityFilter, setModalityFilter] = useState<ModelModality | 'all'>('text');
  const [selectedProviders, setSelectedProviders] = useState<string[]>(() => {
    const raw = searchParams.get('provider');
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
  });
  const [activePreset, setActivePreset] = useState<PresetKey>(() => {
    const p = searchParams.get('preset') as PresetKey;
    return ['rag', 'agentic', 'volume', 'long_context'].includes(p) ? p : 'none';
  });
  const [onlyOpenWeight, setOnlyOpenWeight] = useState<boolean>(
    () => searchParams.get('license') === 'open'
  );
  const [onlyVerified, setOnlyVerified] = useState<boolean>(
    () => searchParams.get('verified') === '1'
  );
  const [only1MContext, setOnly1MContext] = useState<boolean>(
    () => searchParams.get('ctx1m') === '1'
  );
  const [onlyPromptCaching, setOnlyPromptCaching] = useState<boolean>(
    () => searchParams.get('cache') === '1'
  );
  const [onlyInputOnly, setOnlyInputOnly] = useState<boolean>(
    () => searchParams.get('inputOnly') === '1'
  );
  const [pricingMode, setPricingMode] = useState<PricingMode>(() => {
    const pm = searchParams.get('priceMode') as PricingMode;
    return ['1m', 'blended', 'monthly10k'].includes(pm) ? pm : '1m';
  });
  const [sortBy, setSortBy] = useState<SortField>(() => {
    const s = searchParams.get('sort') as SortField;
    return ['score', 'value', 'price_asc', 'speed', 'context'].includes(s) ? s : 'score';
  });
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const v = searchParams.get('view') as ViewMode;
    return v === 'cards' ? 'cards' : 'table';
  });
  const [perPage, setPerPage] = useState<number>(() => {
    const pp = Number(searchParams.get('perPage'));
    return PAGE_SIZES.includes(pp as (typeof PAGE_SIZES)[number]) ? pp : 25;
  });
  const [page, setPage] = useState<number>(() => {
    const pg = Number(searchParams.get('page'));
    return Number.isFinite(pg) && pg >= 1 ? Math.floor(pg) : 1;
  });

  const [providerMenuOpen, setProviderMenuOpen] = useState(false);
  const [providerSearch, setProviderSearch] = useState('');
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [drawerSlug, setDrawerSlug] = useState<string | null>(null);

  const [drawerInTokens, setDrawerInTokens] = useState<number>(2000);
  const [drawerOutTokens, setDrawerOutTokens] = useState<number>(500);
  const [drawerCallsPerDay, setDrawerCallsPerDay] = useState<number>(10000);
  const [drawerCacheHit, setDrawerCacheHit] = useState<number>(30);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setProviderMenuOpen(false);
        setDrawerSlug(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        providerDropdownRef.current &&
        !providerDropdownRef.current.contains(e.target as Node)
      ) {
        setProviderMenuOpen(false);
      }
    }
    if (providerMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [providerMenuOpen]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (selectedProviders.length > 0) params.set('provider', selectedProviders.join(','));
    if (activePreset !== 'none') params.set('preset', activePreset);
    if (onlyOpenWeight) params.set('license', 'open');
    if (onlyVerified) params.set('verified', '1');
    if (only1MContext) params.set('ctx1m', '1');
    if (onlyPromptCaching) params.set('cache', '1');
    if (onlyInputOnly) params.set('inputOnly', '1');
    if (pricingMode !== '1m') params.set('priceMode', pricingMode);
    if (sortBy !== 'score') params.set('sort', sortBy);
    if (viewMode !== 'table') params.set('view', viewMode);
    if (perPage !== 25) params.set('perPage', String(perPage));
    if (page > 1) params.set('page', String(page));

    const nextQuery = params.toString();
    const currentQuery = searchParams.toString();
    if (nextQuery !== currentQuery) {
      const targetUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;
      router.replace(targetUrl, { scroll: false });
    }
  }, [
    search,
    selectedProviders,
    activePreset,
    onlyOpenWeight,
    onlyVerified,
    only1MContext,
    onlyPromptCaching,
    onlyInputOnly,
    pricingMode,
    sortBy,
    viewMode,
    perPage,
    page,
    pathname,
    router,
    searchParams,
  ]);

  const enrichedModels = useMemo<EnrichedModel[]>(() => {
    return models.map((m) => {
      const canon = normalizeProvider(m.provider);
      const inputPer1M =
        typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M) && m.inputPer1M >= 0
          ? m.inputPer1M
          : null;
      const outputPer1M =
        typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M) && m.outputPer1M >= 0
          ? m.outputPer1M
          : null;
      const cachedInputPer1M =
        typeof m.cachedInputPer1M === 'number' &&
        Number.isFinite(m.cachedInputPer1M) &&
        m.cachedInputPer1M >= 0
          ? m.cachedInputPer1M
          : null;

      const score =
        typeof m.score === 'number' && Number.isFinite(m.score)
          ? m.score
          : typeof m.qualityScore === 'number' && Number.isFinite(m.qualityScore)
          ? m.qualityScore
          : null;
      const modality = normalizeModelModality(m.modality);
      const modalities = normalizeModelModalities(m.modalities, modality);
      const pricingUnit = normalizeModelPricingUnit(m.pricingUnit);

      const rawTps =
        typeof m.tokPerSec === 'number' && Number.isFinite(m.tokPerSec) && m.tokPerSec > 0
          ? m.tokPerSec
          : typeof m.speedTokensPerSec === 'number' &&
            Number.isFinite(m.speedTokensPerSec) &&
            m.speedTokensPerSec > 0
          ? m.speedTokensPerSec
          : null;

      const isNonGenerative = detectNonGenerative(m, inputPer1M, outputPer1M, rawTps);
      const tokPerSec = isNonGenerative ? null : rawTps;
      const isInputOnly = inputPer1M !== null && outputPer1M === 0;

      const tokenPriced = pricingUnit === 'per_1m_tokens';
      const blendedPer1M = tokenPriced
        ? computeBlendedPrice(inputPer1M, outputPer1M, 3, 1)
        : null;

      const monthly10kCost =
        tokenPriced && inputPer1M !== null && outputPer1M !== null
          ? (450_000_000 * inputPer1M + 150_000_000 * outputPer1M) / 1_000_000
          : null;

      const scorePerDollar =
        modality === 'text' &&
        tokenPriced &&
        score !== null &&
        outputPer1M !== null &&
        outputPer1M > 0
          ? Number((score / outputPer1M).toFixed(1))
          : null;

      const contextTokens = parseContextTokens(m.contextWindow) ?? 0;
      const isLongContext1M = contextTokens >= 1_000_000;

      const hasPromptCaching =
        cachedInputPer1M !== null && inputPer1M !== null && inputPer1M > 0 && cachedInputPer1M < inputPer1M;
      const cacheDiscountPct =
        hasPromptCaching && inputPer1M !== null && cachedInputPer1M !== null
          ? Math.round(((inputPer1M - cachedInputPer1M) / inputPer1M) * 100)
          : null;

      const endpoints = Array.isArray(m.hostingEndpoints) ? m.hostingEndpoints : [];
      let latencyMs: number | null = null;
      let cheapestHost: string | null = null;
      let cheapestInPer1M: number | null = inputPer1M;
      let cheapestOutPer1M: number | null = outputPer1M;
      let fastestHost: string | null = null;
      let fastestTokPerSec: number | null = tokPerSec;

      for (const ep of endpoints) {
        if (!ep) continue;
        if (ep.providerType === 'Official API' && typeof ep.latencyMs === 'number' && ep.latencyMs > 0) {
          latencyMs = ep.latencyMs;
        }
        if (
          typeof ep.outputPer1M === 'number' &&
          ep.outputPer1M >= 0 &&
          (cheapestOutPer1M === null || ep.outputPer1M < cheapestOutPer1M)
        ) {
          cheapestOutPer1M = ep.outputPer1M;
          cheapestInPer1M = typeof ep.inputPer1M === 'number' ? ep.inputPer1M : cheapestInPer1M;
          cheapestHost = ep.host || null;
        }
        if (
          !isNonGenerative &&
          typeof ep.tokPerSec === 'number' &&
          ep.tokPerSec > 0 &&
          (fastestTokPerSec === null || ep.tokPerSec > fastestTokPerSec)
        ) {
          fastestTokPerSec = ep.tokPerSec;
          fastestHost = ep.host || null;
        }
      }

      if (latencyMs === null) {
        const anyLat = endpoints.find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (ep: any) => typeof ep?.latencyMs === 'number' && ep.latencyMs > 0
        );
        if (anyLat) latencyMs = anyLat.latencyMs;
      }

      const rawDesc = stripIngestionArtifacts(String(m.bestFor || m.notes || ''));
      const csvTags = extractRawTagList(rawDesc);
      const tagPills = csvTags || [];
      const cleanProse =
        !csvTags && rawDesc.length > 0 ? humanizeInlineTagsInText(rawDesc) : null;

      const licenseType = normalizeLicense(m.license, m.licenseLabel);
      const provenanceStatus = normalizeProvenance(m);

      const searchBlob = [
        m.name,
        m.slug,
        canon.name,
        m.family,
        m.tier,
        cleanProse,
        tagPills.join(' '),
        licenseType,
        provenanceStatus,
        m.contextWindow,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const isCodingOrAgentic =
        (typeof m.co === 'number' && m.co >= 70) ||
        (typeof m.ag === 'number' && m.ag >= 70) ||
        /\b(code|coding|agentic|software|engineering|tool|reasoning|frontier)\b/i.test(searchBlob);

      return {
        raw: m,
        slug: String(m.slug),
        name: String(m.name),
        provider: canon.name,
        providerSlug: canon.slug,
        modality,
        modalities,
        pricingUnit,
        rank: typeof m.rank === 'number' ? m.rank : null,
        score,
        inputPer1M,
        outputPer1M,
        cachedInputPer1M,
        blendedPer1M,
        monthly10kCost,
        contextWindow: m.contextWindow || null,
        contextTokens,
        isLongContext1M,
        tokPerSec,
        latencyMs,
        isNonGenerative,
        isInputOnly,
        hasPromptCaching,
        cacheDiscountPct,
        licenseType,
        provenanceStatus,
        scorePerDollar,
        cheapestHost,
        cheapestInPer1M,
        cheapestOutPer1M,
        fastestHost,
        fastestTokPerSec,
        endpoints,
        cleanProse,
        tagPills,
        searchBlob,
        isCodingOrAgentic,
      };
    });
  }, [models]);

  const canonicalProviders = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; count: number }>();
    for (const m of enrichedModels) {
      const existing = map.get(m.providerSlug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(m.providerSlug, {
          slug: m.providerSlug,
          name: m.provider,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
  }, [enrichedModels]);

  const modalityCounts = useMemo(() => {
    const counts: Record<ModelModality, number> = {
      text: 0,
      image: 0,
      video: 0,
      audio: 0,
      embedding: 0,
    };
    for (const model of enrichedModels) {
      for (const modality of model.modalities) counts[modality] += 1;
    }
    return counts;
  }, [enrichedModels]);

  const filteredDropdownProviders = useMemo(() => {
    const q = providerSearch.trim().toLowerCase();
    if (!q) return canonicalProviders;
    return canonicalProviders.filter(
      (p) => p.name.toLowerCase().includes(q) || p.slug.includes(q)
    );
  }, [canonicalProviders, providerSearch]);

  const filteredSortedModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const queryTokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const filtered = enrichedModels.filter((m) => {
      if (selectedProviders.length > 0 && !selectedProviders.includes(m.providerSlug)) {
        return false;
      }
      if (modalityFilter !== 'all' && !modelSupportsModality(m, modalityFilter)) return false;
      if (onlyOpenWeight && m.licenseType !== 'Open Weight') return false;
      if (onlyVerified && m.provenanceStatus !== 'Verified') return false;
      if (only1MContext && !m.isLongContext1M) return false;
      if (onlyPromptCaching && !m.hasPromptCaching) return false;
      if (onlyInputOnly && !m.isInputOnly) return false;

      if (activePreset === 'rag') {
        const affordable = m.outputPer1M !== null && m.outputPer1M <= 2.0;
        if (!m.hasPromptCaching && !affordable) return false;
      } else if (activePreset === 'agentic') {
        if (!m.isCodingOrAgentic && (m.score ?? 0) < 75) return false;
      } else if (activePreset === 'volume') {
        if (m.outputPer1M === null || m.outputPer1M > 0.2) return false;
      } else if (activePreset === 'long_context') {
        if (!m.isLongContext1M) return false;
      }

      if (queryTokens.length > 0) {
        for (const token of queryTokens) {
          if (!m.searchBlob.includes(token)) return false;
        }
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'value') {
        return (b.scorePerDollar ?? -Infinity) - (a.scorePerDollar ?? -Infinity);
      }
      if (sortBy === 'price_asc') {
        const aVal =
          pricingMode === 'blended'
            ? a.blendedPer1M
            : pricingMode === 'monthly10k'
            ? a.monthly10kCost
            : a.outputPer1M;
        const bVal =
          pricingMode === 'blended'
            ? b.blendedPer1M
            : pricingMode === 'monthly10k'
            ? b.monthly10kCost
            : b.outputPer1M;
        return (aVal ?? Infinity) - (bVal ?? Infinity);
      }
      if (sortBy === 'speed') {
        return (b.tokPerSec ?? -Infinity) - (a.tokPerSec ?? -Infinity);
      }
      if (sortBy === 'context') {
        return b.contextTokens - a.contextTokens;
      }
      const scoreDiff = (b.score ?? -Infinity) - (a.score ?? -Infinity);
      if (scoreDiff !== 0) return scoreDiff;
      return (a.rank ?? 9999) - (b.rank ?? 9999);
    });
  }, [
    enrichedModels,
    search,
    selectedProviders,
    modalityFilter,
    onlyOpenWeight,
    onlyVerified,
    only1MContext,
    onlyPromptCaching,
    onlyInputOnly,
    activePreset,
    sortBy,
    pricingMode,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedModels.length / perPage));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const visibleModels = useMemo(() => {
    const start = (safePage - 1) * perPage;
    return filteredSortedModels.slice(start, start + perPage);
  }, [filteredSortedModels, safePage, perPage]);

  const applyPreset = useCallback(
    (preset: PresetKey) => {
      if (activePreset === preset) {
        setActivePreset('none');
        setSortBy('score');
        setPage(1);
        return;
      }
      setActivePreset(preset);
      setPage(1);
      if (preset === 'rag') {
        setSortBy('value');
      } else if (preset === 'agentic') {
        setSortBy('score');
      } else if (preset === 'volume') {
        setSortBy('speed');
      } else if (preset === 'long_context') {
        setSortBy('score');
      }
    },
    [activePreset]
  );

  const toggleProvider = useCallback((slug: string) => {
    setSelectedProviders((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
    setPage(1);
  }, []);

  const toggleCompareModel = useCallback((slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  }, []);

  const resetAllFilters = useCallback(() => {
    setSearch('');
    setModalityFilter('text');
    setSelectedProviders([]);
    setActivePreset('none');
    setOnlyOpenWeight(false);
    setOnlyVerified(false);
    setOnly1MContext(false);
    setOnlyPromptCaching(false);
    setOnlyInputOnly(false);
    setPricingMode('1m');
    setSortBy('score');
    setPage(1);
  }, []);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    selectedProviders.length > 0 ||
    modalityFilter !== 'text' ||
    activePreset !== 'none' ||
    onlyOpenWeight ||
    onlyVerified ||
    only1MContext ||
    onlyPromptCaching ||
    onlyInputOnly;

  const selectedCompareModels = useMemo(
    () =>
      compareSlugs
        .map((s) => enrichedModels.find((m) => m.slug === s))
        .filter((m): m is EnrichedModel => Boolean(m)),
    [compareSlugs, enrichedModels]
  );

  const drawerModel = useMemo(
    () => (drawerSlug ? enrichedModels.find((m) => m.slug === drawerSlug) ?? null : null),
    [drawerSlug, enrichedModels]
  );

  const drawer30DayEstimate = useMemo(() => {
    if (
      !drawerModel ||
      drawerModel.pricingUnit !== 'per_1m_tokens' ||
      drawerModel.inputPer1M === null ||
      drawerModel.outputPer1M === null
    ) {
      return null;
    }
    const monthlyCalls = Math.max(0, drawerCallsPerDay) * 30;
    const totalInTokens = monthlyCalls * Math.max(0, drawerInTokens);
    const totalOutTokens = monthlyCalls * Math.max(0, drawerOutTokens);
    const cacheShare =
      drawerModel.cachedInputPer1M !== null ? Math.min(100, Math.max(0, drawerCacheHit)) / 100 : 0;
    const effectiveInRate =
      (1 - cacheShare) * drawerModel.inputPer1M +
      cacheShare * (drawerModel.cachedInputPer1M ?? drawerModel.inputPer1M);

    const inputSpend = (totalInTokens * effectiveInRate) / 1_000_000;
    const outputSpend = (totalOutTokens * drawerModel.outputPer1M) / 1_000_000;
    return {
      monthlyCalls,
      inputSpend,
      outputSpend,
      totalSpend: inputSpend + outputSpend,
    };
  }, [drawerModel, drawerInTokens, drawerOutTokens, drawerCallsPerDay, drawerCacheHit]);

  return (
    <div className="space-y-6 pb-20">
      <section
        aria-label="AI Models Directory and Workload Command Bar"
        className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-800">
              <span>promptbill.online/models</span>
              {lastVerifiedDate ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Synced {lastVerifiedDate}</span>
                </>
              ) : null}
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight text-slate-950">
              AI Models Directory &amp; Workload Matcher — {enrichedModels.length} Models
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-800">
              <Cpu className="h-3.5 w-3.5 text-emerald-700" />
              <span>{canonicalProviders.length} Providers</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-900 ring-1 ring-emerald-200/80">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              <span>
                {enrichedModels.filter((m) => m.provenanceStatus === 'Verified').length} Verified
              </span>
            </span>
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by model, provider, or describe your workload..."
            aria-label="Search by model, provider, or describe your workload"
            className="h-12 w-full rounded-2xl border border-slate-300 bg-slate-50/70 pl-11 pr-20 text-sm text-slate-950 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-700/15 focus:outline-none transition-all"
          />
          {search ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            >
              Clear
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex absolute right-3.5 top-1/2 -translate-y-1/2 items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-400"
            >
              /
            </kbd>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
            <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
            <span>Workload Presets:</span>
          </span>
          {WORKLOAD_PRESETS.map((preset) => {
            const active = activePreset === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key)}
                title={preset.description}
                aria-pressed={active}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-800 text-white shadow-xs ring-2 ring-emerald-800/20'
                    : 'border border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <span>{preset.label}</span>
                {active ? <X className="h-3 w-3 ml-0.5" /> : null}
              </button>
            );
          })}
        </div>
      </section>

      <section
        aria-label="Directory Filters and Pricing Controls"
        className="sticky top-[59px] z-20 rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-md p-3.5 sm:p-4 shadow-xs space-y-3"
      >
        <div
          role="tablist"
          aria-label="Filter models by modality"
          className="flex gap-2 overflow-x-auto"
        >
          {([
            ['text', 'Text LLMs'],
            ['image', 'Image'],
            ['video', 'Video'],
            ['audio', 'Audio'],
            ['embedding', 'Embeddings'],
            ['all', 'All Models'],
          ] as const).map(([modality, label]) => {
            const count =
              modality === 'all' ? enrichedModels.length : modalityCounts[modality];
            const active = modalityFilter === modality;
            return (
              <button
                key={modality}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setModalityFilter(modality);
                  setPage(1);
                }}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-slate-950 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div ref={providerDropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={providerMenuOpen}
                onClick={() => setProviderMenuOpen((o) => !o)}
                className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedProviders.length > 0
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span>
                  {selectedProviders.length === 0
                    ? `Providers (${canonicalProviders.length})`
                    : selectedProviders.length === 1
                    ? canonicalProviders.find((p) => p.slug === selectedProviders[0])?.name ||
                      '1 Provider'
                    : `${selectedProviders.length} Providers`}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    providerMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {providerMenuOpen ? (
                <div className="absolute left-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl z-30 space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={providerSearch}
                      onChange={(e) => setProviderSearch(e.target.value)}
                      placeholder="Filter providers..."
                      aria-label="Filter providers"
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-xs text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                    />
                  </div>

                  {selectedProviders.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProviders([]);
                        setPage(1);
                      }}
                      className="w-full rounded-lg bg-slate-100 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Clear selected ({selectedProviders.length})
                    </button>
                  ) : null}

                  <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {filteredDropdownProviders.map((prov) => {
                      const checked = selectedProviders.includes(prov.slug);
                      return (
                        <li key={prov.slug}>
                          <button
                            type="button"
                            onClick={() => toggleProvider(prov.slug)}
                            className="flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs hover:bg-slate-50 rounded-lg"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ProviderMonogram provider={prov.name} />
                              <span className="font-semibold text-slate-900 truncate">
                                {prov.name}
                              </span>
                            </span>
                            <span className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[11px] text-slate-500">
                                {prov.count}
                              </span>
                              <span
                                className={`inline-flex h-4 w-4 items-center justify-center rounded border ${
                                  checked
                                    ? 'border-emerald-700 bg-emerald-700 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {checked ? <Check className="h-3 w-3" /> : null}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              aria-pressed={onlyOpenWeight}
              onClick={() => {
                setOnlyOpenWeight((v) => !v);
                setPage(1);
              }}
              className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                onlyOpenWeight
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Open Weight
            </button>

            <button
              type="button"
              aria-pressed={onlyVerified}
              onClick={() => {
                setOnlyVerified((v) => !v);
                setPage(1);
              }}
              className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                onlyVerified
                  ? 'border-emerald-800 bg-emerald-800 text-white'
                  : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Verified Only
            </button>

            <button
              type="button"
              aria-pressed={only1MContext}
              onClick={() => {
                setOnly1MContext((v) => !v);
                setPage(1);
              }}
              className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                only1MContext
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100'
              }`}
            >
              1M+ Context
            </button>

            <button
              type="button"
              aria-pressed={onlyPromptCaching}
              onClick={() => {
                setOnlyPromptCaching((v) => !v);
                setPage(1);
              }}
              className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                onlyPromptCaching
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Prompt Caching
            </button>

            <button
              type="button"
              aria-pressed={onlyInputOnly}
              onClick={() => {
                setOnlyInputOnly((v) => !v);
                setPage(1);
              }}
              className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                onlyInputOnly
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Input-Only ($0 Out)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Global Pricing Display Mode"
              className="inline-flex h-9 rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                aria-pressed={pricingMode === '1m'}
                onClick={() => setPricingMode('1m')}
                className={`rounded-lg px-2.5 transition-colors cursor-pointer ${
                  pricingMode === '1m'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                1M Tokens
              </button>
              <button
                type="button"
                aria-pressed={pricingMode === 'blended'}
                onClick={() => setPricingMode('blended')}
                className={`rounded-lg px-2.5 transition-colors cursor-pointer ${
                  pricingMode === 'blended'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                3:1 Blended
              </button>
              <button
                type="button"
                aria-pressed={pricingMode === 'monthly10k'}
                onClick={() => setPricingMode('monthly10k')}
                className={`rounded-lg px-2.5 transition-colors cursor-pointer ${
                  pricingMode === 'monthly10k'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Est. 10K Calls/Day
              </button>
            </div>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortField);
                setPage(1);
              }}
              aria-label="Sort models"
              className="h-9 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
            >
              <option value="score">Sort: Benchmark Score</option>
              <option value="value">Sort: Score/$ Value</option>
              <option value="price_asc">Sort: Lowest Output Price</option>
              <option value="speed">Sort: Fastest Speed</option>
              <option value="context">Sort: Context Window</option>
            </select>

            <div
              role="group"
              aria-label="Directory layout view"
              className="inline-flex h-9 rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <TableIcon className="h-3.5 w-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 transition-colors cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Cards</span>
              </button>
            </div>

            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Models per page"
              className="h-9 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
            >
              {PAGE_SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  {sz} / page
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Showing <strong className="text-slate-950">{visibleModels.length}</strong> of{' '}
              <strong className="text-slate-950">{filteredSortedModels.length}</strong> matching
              models
            </span>
            {selectedProviders.map((slug) => {
              const p = canonicalProviders.find((item) => item.slug === slug);
              if (!p) return null;
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => toggleProvider(slug)}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
                >
                  <span>{p.name}</span>
                  <X className="h-3 w-3" />
                </button>
              );
            })}
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset all</span>
              </button>
            ) : null}
          </div>

          <div className="text-[11px] text-slate-500">
            Click any row to inspect 30-day spend &amp; endpoints · Select 2–4 checkboxes to compare
          </div>
        </div>
      </section>

      {visibleModels.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center space-y-3">
          <p className="text-sm font-bold text-slate-900">
            No models matched your current filters or workload criteria.
          </p>
          <p className="text-xs text-slate-500">
            Try clearing a provider filter, disabling one of the quick toggles, or resetting presets.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 pl-4 pr-3">Model &amp; Provider</th>
                <th className="py-3.5 px-3">Benchmark Score</th>
                <th className="py-3.5 px-3">Score/$ Value</th>
                <th className="py-3.5 px-3">
                  {pricingMode === 'blended'
                    ? '3:1 Blended'
                    : pricingMode === 'monthly10k'
                    ? 'Est. 10K Calls/Day'
                    : 'API Pricing'}
                </th>
                <th className="py-3.5 px-3">Context Window</th>
                <th className="py-3.5 pl-3 pr-4">Latency &amp; Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleModels.map((m) => {
                const isSelectedForCompare = compareSlugs.includes(m.slug);
                const scorePct =
                  m.score !== null ? Math.max(4, Math.min(100, Math.round(m.score))) : 0;

                const hasCheaperRouter =
                  m.cheapestHost &&
                  m.cheapestOutPer1M !== null &&
                  m.outputPer1M !== null &&
                  m.cheapestOutPer1M < m.outputPer1M;

                return (
                  <tr
                    key={m.slug}
                    onClick={() => setDrawerSlug(m.slug)}
                    className={`group cursor-pointer transition-colors ${
                      isSelectedForCompare
                        ? 'bg-emerald-50/50 hover:bg-emerald-50/80'
                        : 'hover:bg-slate-50/90'
                    }`}
                  >
                    <td className="py-3.5 pl-4 pr-3 align-top">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelectedForCompare}
                          onChange={() => toggleCompareModel(m.slug)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${m.name} for side-by-side comparison`}
                          className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700 cursor-pointer"
                        />
                        <ProviderMonogram provider={m.provider} />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/models/${m.slug}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-bold text-slate-950 hover:text-emerald-800 hover:underline"
                            >
                              {m.name}
                            </Link>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                m.licenseType === 'Open Weight'
                                  ? 'bg-sky-50 text-sky-900 ring-1 ring-sky-200/80'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {m.licenseType}
                            </span>
                            <span
                              title={`Provenance: ${m.provenanceStatus}`}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-slate-50 text-slate-700 ring-1 ring-slate-200/80"
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  m.provenanceStatus === 'Verified'
                                    ? 'bg-emerald-600'
                                    : 'bg-amber-500'
                                }`}
                              />
                              {m.provenanceStatus}
                            </span>
                          </div>

                          <div className="text-[11px] font-medium text-slate-500">
                            {m.provider}
                            {m.cleanProse ? ` · ${m.cleanProse}` : ''}
                          </div>

                          {m.tagPills.length > 0 ? (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {m.tagPills.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      {m.score !== null ? (
                        <div className="w-24 space-y-1">
                          <div className="font-mono text-xs sm:text-sm font-extrabold text-slate-950">
                            {m.score.toFixed(1)}
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-700"
                              style={{ width: `${scorePct}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 ring-1 ring-amber-200">
                          Unbenchmarked
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      {m.isInputOnly ? (
                        <span className="inline-flex items-center rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-900 ring-1 ring-violet-200">
                          Input-Only
                        </span>
                      ) : m.scorePerDollar !== null ? (
                        <span className="font-mono text-xs sm:text-sm font-bold text-emerald-800">
                          {m.scorePerDollar.toFixed(1)}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-slate-400">N/A</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      {pricingMode === 'blended' ? (
                        <div className="font-mono text-xs sm:text-sm font-bold text-slate-950">
                          {fmtPrice(m.blendedPer1M)}
                          <span className="ml-1 font-sans text-[10px] font-normal text-slate-500">
                            / 1M
                          </span>
                        </div>
                      ) : pricingMode === 'monthly10k' ? (
                        <div className="font-mono text-xs sm:text-sm font-bold text-slate-950">
                          {fmtPrice(m.monthly10kCost)}
                          <span className="ml-1 font-sans text-[10px] font-normal text-slate-500">
                            / mo
                          </span>
                        </div>
                      ) : (
                        <div className="font-mono text-xs sm:text-sm font-bold text-slate-950">
                          <div>
                            {fmtPrice(m.inputPer1M)}{' '}
                            <span className="font-normal text-slate-400">/</span>{' '}
                            {fmtPrice(m.outputPer1M)}
                          </div>
                          <div className="mt-0.5 font-sans text-[10px] font-normal text-slate-500">
                            Input / Output · {pricingUnitLabel(m.pricingUnit)}
                          </div>
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {hasCheaperRouter ? (
                          <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200/80">
                            {m.cheapestHost}: {fmtPrice(m.cheapestInPer1M)}/
                            {fmtPrice(m.cheapestOutPer1M)}
                          </span>
                        ) : null}
                        {m.hasPromptCaching && m.cacheDiscountPct !== null && m.cacheDiscountPct > 0 ? (
                          <span className="inline-flex items-center rounded-md bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-teal-800 ring-1 ring-teal-200/80">
                            Cache -{m.cacheDiscountPct}%
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      {m.contextWindow ? (
                        <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                          {m.contextWindow}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-slate-400">N/A</span>
                      )}
                    </td>

                    <td className="py-3.5 pl-3 pr-4 align-top whitespace-nowrap">
                      {m.isNonGenerative ? (
                        <span className="inline-flex items-center rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200/80">
                          Single-pass
                        </span>
                      ) : (
                        <div className="space-y-0.5 font-mono text-xs">
                          <div className="flex items-center gap-1.5">
                            {m.latencyMs !== null ? (
                              <span className="text-slate-600">{m.latencyMs}ms TTFT</span>
                            ) : null}
                            {m.latencyMs !== null && m.tokPerSec !== null ? (
                              <span className="text-slate-300">·</span>
                            ) : null}
                            {m.tokPerSec !== null ? (
                              <span className="font-bold text-teal-800">{m.tokPerSec} tok/s</span>
                            ) : m.latencyMs === null ? (
                              <span className="text-slate-400">N/A</span>
                            ) : null}
                          </div>
                          {m.fastestHost &&
                          m.fastestTokPerSec !== null &&
                          m.tokPerSec !== null &&
                          m.fastestTokPerSec > m.tokPerSec ? (
                            <div className="font-sans text-[10px] font-medium text-sky-700">
                              {m.fastestHost}: {m.fastestTokPerSec} tok/s
                            </div>
                          ) : null}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleModels.map((m) => {
            const isSelectedForCompare = compareSlugs.includes(m.slug);
            return (
              <div
                key={m.slug}
                onClick={() => setDrawerSlug(m.slug)}
                className={`group cursor-pointer rounded-2xl border bg-white p-5 shadow-2xs transition-all flex flex-col justify-between gap-4 ${
                  isSelectedForCompare
                    ? 'border-emerald-700 ring-2 ring-emerald-700/15'
                    : 'border-slate-200 hover:border-emerald-600 hover:shadow-sm'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelectedForCompare}
                        onChange={() => toggleCompareModel(m.slug)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${m.name} for comparison`}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-800 cursor-pointer"
                      />
                      <ProviderMonogram provider={m.provider} />
                      <div className="min-w-0">
                        <Link
                          href={`/models/${m.slug}`}
                          onClick={(e) => e.stopPropagation()}
                          className="block truncate text-sm font-extrabold text-slate-950 group-hover:text-emerald-800 hover:underline"
                        >
                          {m.name}
                        </Link>
                        <div className="text-[11px] font-medium text-slate-500">
                          {m.provider} · {m.licenseType}
                        </div>
                      </div>
                    </div>

                    {m.score !== null ? (
                      <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 font-mono text-xs font-extrabold text-emerald-900 ring-1 ring-emerald-200">
                        {m.score.toFixed(1)}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 ring-1 ring-amber-200">
                        Unbenchmarked
                      </span>
                    )}
                  </div>

                  {m.cleanProse ? (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {m.cleanProse}
                    </p>
                  ) : null}

                  {m.tagPills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tagPills.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 font-mono text-xs">
                  <div>
                    <div className="font-sans text-[10px] font-semibold uppercase text-slate-400">
                      {pricingMode === 'blended'
                        ? 'Blended'
                        : pricingMode === 'monthly10k'
                        ? '10K/Day'
                        : 'In / Out'}
                    </div>
                    <div className="font-bold text-slate-950 truncate">
                      {pricingMode === 'blended'
                        ? fmtPrice(m.blendedPer1M)
                        : pricingMode === 'monthly10k'
                        ? fmtPrice(m.monthly10kCost)
                        : `${fmtPrice(m.inputPer1M)}/${fmtPrice(m.outputPer1M)}`}
                    </div>
                    {pricingMode === '1m' ? (
                      <div className="font-sans text-[9px] text-slate-500">
                        {pricingUnitLabel(m.pricingUnit)}
                      </div>
                    ) : null}
                  </div>
                  <div>
                    <div className="font-sans text-[10px] font-semibold uppercase text-slate-400">
                      Context
                    </div>
                    <div className="font-bold text-slate-800">{m.contextWindow || 'N/A'}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-sans text-[10px] font-semibold uppercase text-slate-400">
                      Speed
                    </div>
                    <div className="font-bold text-teal-800">
                      {m.isNonGenerative
                        ? 'Single-pass'
                        : m.tokPerSec !== null
                        ? `${m.tokPerSec} tok/s`
                        : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="text-slate-600">
          Page <strong className="text-slate-950">{safePage}</strong> of{' '}
          <strong className="text-slate-950">{totalPages}</strong> ·{' '}
          <strong className="text-slate-950">{filteredSortedModels.length}</strong> models
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            ← Previous
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            Next →
          </button>
        </div>
      </div>

      {selectedCompareModels.length >= 2 ? (
        <div
          role="region"
          aria-label="Selected models comparison tray"
          className="fixed bottom-16 lg:bottom-5 inset-x-0 z-30 mx-auto max-w-4xl px-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/95 backdrop-blur-md px-4 py-3 text-white shadow-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <Scale className="h-4 w-4" />
                <span>Compare ({selectedCompareModels.length}/4):</span>
              </span>
              {selectedCompareModels.map((item) => (
                <span
                  key={item.slug}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-100"
                >
                  <span>{item.name}</span>
                  <button
                    type="button"
                    onClick={() => toggleCompareModel(item.slug)}
                    aria-label={`Remove ${item.name}`}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareSlugs([])}
                className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-400 hover:text-white"
              >
                Clear
              </button>
              <Link
                href={`/compare?models=${selectedCompareModels.map((m) => m.slug).join(',')}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 transition-colors"
              >
                <span>Compare {selectedCompareModels.length} Models Side-by-Side →</span>
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {drawerModel ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${drawerModel.name} quick preview`}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-2xs"
          onClick={() => setDrawerSlug(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 sm:p-7 shadow-2xl border-l border-slate-200 space-y-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <ProviderMonogram provider={drawerModel.provider} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">
                      {drawerModel.name}
                    </h2>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {drawerModel.licenseType}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-500 mt-0.5">
                    {drawerModel.provider} · {drawerModel.provenanceStatus} · Context:{' '}
                    {drawerModel.contextWindow || 'N/A'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDrawerSlug(null)}
                aria-label="Close quick preview"
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                  Benchmark
                </div>
                <div className="mt-1 text-base font-extrabold text-slate-950">
                  {drawerModel.score !== null ? (
                    drawerModel.score.toFixed(1)
                  ) : (
                    <span className="font-sans text-xs text-amber-800">Unbenchmarked</span>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                  Score/$
                </div>
                <div className="mt-1 text-base font-extrabold text-emerald-800">
                  {drawerModel.isInputOnly
                    ? 'Input-Only'
                    : drawerModel.scorePerDollar !== null
                    ? drawerModel.scorePerDollar.toFixed(1)
                    : 'N/A'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                  3:1 Blended
                </div>
                <div className="mt-1 text-base font-extrabold text-slate-950">
                  {fmtPrice(drawerModel.blendedPer1M)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                  Throughput
                </div>
                <div className="mt-1 text-sm font-extrabold text-teal-800">
                  {drawerModel.isNonGenerative
                    ? 'Single-pass'
                    : drawerModel.tokPerSec !== null
                    ? `${drawerModel.tokPerSec} tok/s`
                    : 'N/A'}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                  <Calculator className="h-4 w-4 text-emerald-700" />
                  <span>Mini 30-Day Spend Estimator</span>
                </h3>
                {drawerModel.cachedInputPer1M !== null ? (
                  <span className="font-mono text-[11px] font-semibold text-teal-800">
                    Cached Read: {fmtPrice(drawerModel.cachedInputPer1M)}/1M
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    Input Tokens/Call
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={drawerInTokens}
                    onChange={(e) => setDrawerInTokens(Number(e.target.value) || 0)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono font-semibold text-slate-900"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    Output Tokens/Call
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={drawerOutTokens}
                    onChange={(e) => setDrawerOutTokens(Number(e.target.value) || 0)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono font-semibold text-slate-900"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-600">Calls / Day</span>
                  <input
                    type="number"
                    min={1}
                    step={1000}
                    value={drawerCallsPerDay}
                    onChange={(e) => setDrawerCallsPerDay(Number(e.target.value) || 0)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono font-semibold text-slate-900"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    Cache Hit (%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    disabled={drawerModel.cachedInputPer1M === null}
                    value={drawerModel.cachedInputPer1M === null ? 0 : drawerCacheHit}
                    onChange={(e) => setDrawerCacheHit(Number(e.target.value) || 0)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </label>
              </div>

              {drawer30DayEstimate ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 pt-3">
                  <div className="text-xs text-slate-700">
                    <strong>{drawer30DayEstimate.monthlyCalls.toLocaleString('en-US')}</strong>{' '}
                    calls/mo · Input: {fmtPrice(drawer30DayEstimate.inputSpend)} · Output:{' '}
                    {fmtPrice(drawer30DayEstimate.outputSpend)}
                  </div>
                  <div className="font-mono text-base font-extrabold text-emerald-950">
                    {fmtPrice(drawer30DayEstimate.totalSpend)}
                    <span className="font-sans text-xs font-normal text-slate-600"> / 30 days</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {drawerModel.pricingUnit === 'per_1m_tokens'
                    ? 'Pricing unavailable for automated 30-day estimation.'
                    : 'This estimator applies only to token-billed models.'}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                <Layers className="h-3.5 w-3.5 text-emerald-700" />
                <span>Hosting Endpoints &amp; Routers</span>
              </h3>

              {drawerModel.endpoints.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                        <th className="py-2.5 px-3">Host</th>
                        <th className="py-2.5 px-3">Input ({pricingUnitLabel(drawerModel.pricingUnit)})</th>
                        <th className="py-2.5 px-3">Output ({pricingUnitLabel(drawerModel.pricingUnit)})</th>
                        <th className="py-2.5 px-3">Speed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {drawerModel.endpoints.map((ep: any, idx: number) => (
                        <tr key={`${ep.host}-${idx}`}>
                          <td className="py-2.5 px-3 font-sans">
                            <div className="font-bold text-slate-900">{ep.host}</div>
                            <div className="text-[10px] text-slate-500">{ep.providerType}</div>
                          </td>
                          <td className="py-2.5 px-3">{fmtPrice(ep.inputPer1M)}</td>
                          <td className="py-2.5 px-3">{fmtPrice(ep.outputPer1M)}</td>
                          <td className="py-2.5 px-3 text-teal-800">
                            {drawerModel.isNonGenerative
                              ? 'Single-pass'
                              : typeof ep.tokPerSec === 'number' && ep.tokPerSec > 0
                              ? `${ep.tokPerSec} tok/s`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 font-mono text-xs text-slate-800">
                  Official API Rate: {fmtPrice(drawerModel.inputPer1M)} Input /{' '}
                  {fmtPrice(drawerModel.outputPer1M)} Output · {pricingUnitLabel(drawerModel.pricingUnit)}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => toggleCompareModel(drawerModel.slug)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-bold transition-colors cursor-pointer ${
                  compareSlugs.includes(drawerModel.slug)
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  {compareSlugs.includes(drawerModel.slug)
                    ? 'Added to Compare Tray'
                    : '+ Add to Compare'}
                </span>
              </button>

              <Link
                href={`/models/${drawerModel.slug}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-5 text-xs font-bold text-white hover:bg-slate-800 transition-colors"
              >
                <span>Open Full Model Page</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
