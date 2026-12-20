'use client';

import { formatIsoDateUpper, isoDateOnly } from '../lib/deterministicFormat';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  SlidersHorizontal,
  ShieldCheck,
  FileText,
  Columns3,
  RotateCcw,
  ChevronsUpDown,
  ChevronDown,
  X,
} from 'lucide-react';
import type { EndpointSelectionMode } from '../lib/endpointPricing';
import type { LeaderboardModel } from '../lib/leaderboardData';
import { seedVoteCounts, useVoteCounts } from '../lib/votesClient';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';
import {
  modelSupportsModality,
  pricingUnitLabel,
  type ModelModality,
} from '../lib/modelTypes';

type SortKey = 'score' | 'value' | 'inputPrice' | 'outputPrice' | 'speed' | 'elo' | 'community';
type LifecycleStatus = 'Active' | 'Preview' | 'Deprecated' | 'Legacy';
type EvidenceStatus = 'Verified' | 'Estimated' | 'Unavailable';
type LicenseStatus = 'Closed' | 'Open Weight';
type TaskFilter = 'ALL' | 'Coding' | 'Reasoning' | 'Long Context' | 'Budget' | 'Real-Time';
type LeaderboardThemeKey = ModelModality | 'all';

const DESKTOP_PAGE_SIZES = [15, 25, 50, 100] as const;
const MOBILE_PAGE_SIZE = 7;

const LEADERBOARD_THEMES: Record<
  LeaderboardThemeKey,
  {
    page: string;
    header: string;
    accent: string;
    activeTab: string;
    orb: string;
    eyebrow: string;
    statCard: string;
  }
> = {
  text: {
    page: 'bg-transparent',
    header: 'border-transparent bg-transparent text-slate-950',
    accent: 'text-emerald-800',
    activeTab: 'bg-emerald-300 text-slate-950 ring-1 ring-emerald-100',
    orb: 'bg-emerald-400/15',
    eyebrow: 'text-emerald-800',
    statCard: 'border-emerald-200 shadow-emerald-950/5',
  },
  image: {
    page: 'bg-transparent',
    header: 'border-transparent bg-transparent text-slate-950',
    accent: 'text-fuchsia-800',
    activeTab: 'bg-fuchsia-300 text-violet-950 ring-1 ring-fuchsia-100',
    orb: 'bg-fuchsia-400/15',
    eyebrow: 'text-fuchsia-800',
    statCard: 'border-fuchsia-200 shadow-fuchsia-950/5',
  },
  video: {
    page: 'bg-transparent',
    header: 'border-transparent bg-transparent text-slate-950',
    accent: 'text-indigo-800',
    activeTab: 'bg-indigo-300 text-slate-950 ring-1 ring-indigo-100',
    orb: 'bg-indigo-400/15',
    eyebrow: 'text-indigo-800',
    statCard: 'border-indigo-200 shadow-indigo-950/5',
  },
  audio: {
    page: 'bg-transparent',
    header: 'border-transparent bg-transparent text-slate-950',
    accent: 'text-cyan-800',
    activeTab: 'bg-cyan-300 text-slate-950 ring-1 ring-cyan-100',
    orb: 'bg-cyan-400/15',
    eyebrow: 'text-cyan-800',
    statCard: 'border-cyan-200 shadow-cyan-950/5',
  },
  embedding: {
    page: 'bg-transparent',
    header: 'border-transparent bg-transparent text-slate-950',
    accent: 'text-amber-800',
    activeTab: 'bg-amber-300 text-slate-950 ring-1 ring-amber-100',
    orb: 'bg-amber-400/15',
    eyebrow: 'text-amber-800',
    statCard: 'border-amber-200 shadow-amber-950/5',
  },
  all: {
    page: 'bg-transparent',
    header: 'border-transparent bg-transparent text-slate-950',
    accent: 'text-slate-600',
    activeTab: 'bg-white text-slate-950 ring-1 ring-slate-200',
    orb: 'bg-slate-300/15',
    eyebrow: 'text-slate-600',
    statCard: 'border-slate-200 shadow-slate-950/5',
  },
};

const MODALITY_LABELS: Record<LeaderboardThemeKey, string> = {
  text: 'Text',
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
  embedding: 'Embeddings',
  all: 'All Models',
};

function formatPrice(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  if (val > 0 && val < 0.1) return `$${val.toFixed(2)}`;
  return `$${val.toFixed(2)}`;
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactSearchText(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (!needle) return true;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i++;
  }
  return i === needle.length;
}

function editDistanceWithin(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  const dp = Array.from({ length: b.length + 1 }, (_, idx) => idx);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    let rowMin = dp[0];
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
      if (dp[j] < rowMin) rowMin = dp[j];
    }
    if (rowMin > maxDist) return false;
  }
  return dp[b.length] <= maxDist;
}

type EnrichedModel = Omit<LeaderboardModel, 'rates'> & {
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  batchDiscount: number | null;
  outputPer1M: number | null;
  tokPerSec: number | null;
  scorePerDollar: number | null;
  activeHost: string;
  activeProviderType: string;
  isCheapestThirdParty: boolean;
  savingsPercent: number;
};

function scoreIntelligentSearch(m: EnrichedModel, rawQuery: string): number {
  const normQuery = normalizeSearchText(rawQuery);
  const compactQuery = compactSearchText(rawQuery);
  if (!normQuery && !compactQuery) return 1;

  const normName = normalizeSearchText(m.name);
  const compactName = compactSearchText(m.name);
  const normFull = normalizeSearchText(
    `${m.name} ${m.provider} ${m.family || ''} ${m.slug} ${m.licenseNorm} ${m.lifecycleNorm} ${m.cleanSummary}`
  );
  const compactFull = compactSearchText(
    `${m.name}${m.provider}${m.family || ''}${m.slug}`
  );
  const words = normFull.split(' ').filter(Boolean);

  if (compactName === compactQuery || normName === normQuery) return 1000;
  if (compactName.startsWith(compactQuery) || normName.startsWith(normQuery)) return 880;
  if (compactQuery.length >= 2 && compactName.includes(compactQuery)) return 750;
  if (normFull.includes(normQuery)) return 680;
  if (compactQuery.length >= 2 && compactFull.includes(compactQuery)) return 620;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length > 0) {
    let matchedTokens = 0;
    let bonus = 0;
    for (const tok of tokens) {
      const tokCompact = compactSearchText(tok);
      if (words.some((w) => w.startsWith(tok))) {
        matchedTokens++;
        bonus += 45;
      } else if (normFull.includes(tok) || (tokCompact && compactFull.includes(tokCompact))) {
        matchedTokens++;
        bonus += 30;
      } else if (
        tok.length >= 4 &&
        words.some((w) => editDistanceWithin(tok, w, tok.length >= 6 ? 2 : 1))
      ) {
        matchedTokens++;
        bonus += 15;
      }
    }
    if (matchedTokens === tokens.length) {
      return 440 + bonus;
    }
  }

  if (compactQuery.length >= 3 && isSubsequence(compactQuery, compactName)) {
    return 260 - Math.max(0, compactName.length - compactQuery.length);
  }

  if (
    compactQuery.length >= 4 &&
    words.some((w) => editDistanceWithin(compactQuery, w, compactQuery.length >= 6 ? 2 : 1))
  ) {
    return 190;
  }

  return 0;
}

function getBadgeExplanation(
  type: 'evidence' | 'lifecycle' | 'license',
  value: string
): {
  title: string;
  meaning: string;
  impact: string;
} {
  if (type === 'evidence') {
    if (value === 'Verified') {
      return {
        title: 'Verified Provenance',
        meaning: 'Token rates & benchmark metrics are cross-checked against official provider docs.',
        impact: 'Safe for production cost estimates and procurement comparisons.',
      };
    }
    if (value === 'Estimated') {
      return {
        title: 'Estimated Telemetry',
        meaning: 'Derived from third-party router rates or preliminary benchmark runs.',
        impact: 'Confirm exact pricing on the provider console before high-volume runs.',
      };
    }
    return {
      title: 'Telemetry Unavailable',
      meaning: 'Official benchmark or pricing figures are currently pending publication.',
      impact: 'Excluded from value-per-dollar ranking calculations.',
    };
  }

  if (type === 'lifecycle') {
    if (value === 'Active') {
      return {
        title: 'Active Production Release',
        meaning: 'Generally available (GA) endpoint with full provider SLA & ongoing support.',
        impact: 'Recommended for new production deployments.',
      };
    }
    if (value === 'Preview') {
      return {
        title: 'Preview / Beta Endpoint',
        meaning: 'Early-access release whose rate limits, pricing, or weights may still shift.',
        impact: 'Ideal for evaluation; pin model versions before shipping.',
      };
    }
    if (value === 'Legacy') {
      return {
        title: 'Legacy Generation',
        meaning: 'Superseded by a newer flagship or workhorse release from the same provider.',
        impact: 'Still callable, but newer tiers usually offer higher Score/$ efficiency.',
      };
    }
    return {
      title: 'Deprecated / Scheduled Sunset',
      meaning: 'Provider has announced retirement or migration off this model ID.',
      impact: 'Avoid for new builds; migrate existing workloads to an Active replacement.',
    };
  }

  if (value === 'Open Weight') {
    return {
      title: 'Open-Weight Model',
      meaning: 'Model weights are downloadable for self-hosting or multi-cloud inference.',
      impact: 'Zero vendor lock-in; deploy on Groq, Together, Fireworks, or private GPUs.',
    };
  }

  return {
    title: 'Closed Proprietary API',
    meaning: 'Hosted exclusively via official provider APIs or authorized cloud partners.',
    impact: 'Managed infrastructure with zero GPU maintenance overhead.',
  };
}

function Sparkline({
  variant,
}: {
  variant: 'emerald' | 'teal' | 'sky';
}) {
  const stroke =
    variant === 'emerald' ? '#10b981' : variant === 'teal' ? '#0d9488' : '#0284c7';
  const fillId = `pb-spark-${variant}`;

  const paths: Record<'emerald' | 'teal' | 'sky', string> = {
    emerald: 'M2 24 L18 22 L32 23 L48 16 L62 18 L76 11 L90 14 L104 6 L116 12 L126 4',
    teal: 'M2 25 L20 24 L36 18 L52 17 L68 12 L84 14 L98 9 L114 7 L126 5',
    sky: 'M2 23 L18 21 L34 22 L50 18 L66 13 L82 12 L98 8 L112 9 L126 4',
  };

  const areaPaths: Record<'emerald' | 'teal' | 'sky', string> = {
    emerald: `${paths.emerald} L126 28 L2 28 Z`,
    teal: `${paths.teal} L126 28 L2 28 Z`,
    sky: `${paths.sky} L126 28 L2 28 Z`,
  };

  return (
    <svg
      viewBox="0 0 128 28"
      className="h-7 w-28 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPaths[variant]} fill={`url(#${fillId})`} />
      <path
        d={paths[variant]}
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LeaderboardTableClient({
  models,
  lastVerifiedDate,
  initialVotes = {},
}: {
  models: LeaderboardModel[];
  lastVerifiedDate?: string;
  initialVotes?: Record<string, number>;
}) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [modalityFilter, setModalityFilter] = useState<ModelModality | 'all'>('text');
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [evidenceFilter, setEvidenceFilter] = useState<'ALL' | EvidenceStatus>('ALL');
  const [licenseFilter, setLicenseFilter] = useState<'ALL' | LicenseStatus>('ALL');
  const [lifecycleFilter, setLifecycleFilter] = useState<'ALL' | LifecycleStatus>('ALL');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('ALL');
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');
  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [desktopPageSize, setDesktopPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  // Viewport class must match the server render on first paint — a
  // mount-effect flip (desktop 25/page -> mobile 7/page) collapsed the
  // table after hydration and pushed everything below it up.
  // useSyncExternalStore reads the real value during hydration's first
  // commit; the false snapshot is only for the server pass.
  const isMobileViewport = useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia('(max-width: 767px)');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia('(max-width: 767px)').matches,
    () => false,
  );
  const voteSlugs = useMemo(() => models.map((m) => m.slug), [models]);
  // Seed the shared vote cache from the server-rendered counts BEFORE the
  // first client render reads it, so the Community sort and row counts
  // paint with real numbers instead of 0 -> N after the background fetch.
  // Render-phase seeding is safe here (pure cache write, no state update).
  seedVoteCounts(initialVotes);
  const { counts: liveVoteCounts, voted: votedSlugs, toggle: toggleVote } = useVoteCounts(voteSlugs);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [quickCompareBase, setQuickCompareBase] = useState<string | null>(null);

  // Column visibility popover state
  const [columnsOpen, setColumnsOpen] = useState<boolean>(false);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);
  const [visibleCols, setVisibleCols] = useState({
    context: false,
    elo: false,
    badges: false,
    breakdown: false,
  });

  // Fixed desktop column bar when scrolled past table header
  const tableTopRef = useRef<HTMLDivElement | null>(null);
  const [showFloatingHeader, setShowFloatingHeader] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-modality', modalityFilter);
    return () => root.removeAttribute('data-modality');
  }, [modalityFilter]);

  useEffect(() => {
    function handleScroll() {
      if (!tableTopRef.current) return;
      const rect = tableTopRef.current.getBoundingClientRect();
      setShowFloatingHeader(rect.top < 64 && rect.bottom > 180);
    }
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (columnsMenuRef.current && !columnsMenuRef.current.contains(e.target as Node)) {
        setColumnsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const enrichedModels = useMemo<EnrichedModel[]>(() => {
    return models.map((model) => {
      const rates = endpointMode === 'cheapest' ? model.rates.cheapest : model.rates.official;
      return {
        ...model,
        inputPer1M: rates.inputPer1M,
        cachedInputPer1M: rates.cachedInputPer1M,
        batchDiscount: rates.batchDiscount,
        outputPer1M: rates.outputPer1M,
        tokPerSec: rates.tokPerSec,
        scorePerDollar: rates.scorePerDollar,
        activeHost: rates.host,
        activeProviderType: rates.providerType,
        isCheapestThirdParty: rates.isCheapestThirdParty,
        savingsPercent: rates.savingsPercent,
      };
    });
  }, [models, endpointMode]);

  function buildCompareUrl(slugs: string[]): string {
    const unique = Array.from(new Set(slugs.filter(Boolean)));
    if (unique.length === 0) return '/compare';
    const query = new URLSearchParams();
    query.set('models', unique.join(','));
    if (unique[0]) query.set('a', unique[0]);
    if (unique[1]) query.set('b', unique[1]);
    return `/compare?${query.toString()}`;
  }

  function navigateToCompare(slugs: string[]) {
    const unique = Array.from(new Set(slugs.filter(Boolean)));
    try {
      window.localStorage.setItem('promptbill_compare_slugs', JSON.stringify(unique));
      window.sessionStorage.setItem('promptbill_compare_slugs', JSON.stringify(unique));
    } catch {
      // ignore storage errors
    }
    router.push(buildCompareUrl(unique));
  }

  function handleCompareClick(slug: string) {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((s) => s !== slug);
      }
      return prev.length >= 4 ? [...prev.slice(1), slug] : [...prev, slug];
    });

    if (quickCompareBase && quickCompareBase !== slug) {
      const pair = [quickCompareBase, slug];
      setQuickCompareBase(null);
      navigateToCompare(pair);
    } else {
      setQuickCompareBase((prev) => (prev === slug ? null : slug));
    }
  }

  const providersWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of enrichedModels) {
      if (!m.provider) continue;
      const key = String(m.provider);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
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

  const hasAnyElo = useMemo(
    () => enrichedModels.some((m) => typeof m.elo === 'number' && Number.isFinite(m.elo)),
    [enrichedModels]
  );

  const verifiedTotalCount = useMemo(
    () => enrichedModels.filter((m) => m.evidenceNorm === 'Verified').length,
    [enrichedModels]
  );

  const maxScore = useMemo(() => {
    const vals = enrichedModels.map((m) => (typeof m.score === 'number' ? m.score : 0));
    return Math.max(100, ...vals);
  }, [enrichedModels]);

  const formattedVerifiedDate = useMemo(() => {
    // Deterministic: derived from the ISO string itself — no Date/timezone,
    // so server HTML and the first client render are identical (no #418).
    const raw = (lastVerifiedDate ?? '').trim();
    return raw ? formatIsoDateUpper(raw) : '—';
  }, [lastVerifiedDate]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    modalityFilter !== 'text' ||
    providerFilter !== 'ALL' ||
    evidenceFilter !== 'ALL' ||
    licenseFilter !== 'ALL' ||
    lifecycleFilter !== 'ALL' ||
    taskFilter !== 'ALL';

  function resetAllFilters() {
    setSearchQuery('');
    setModalityFilter('text');
    setProviderFilter('ALL');
    setEvidenceFilter('ALL');
    setLicenseFilter('ALL');
    setLifecycleFilter('ALL');
    setTaskFilter('ALL');
    setSortBy('score');
    setSortDir('desc');
    setCurrentPage(1);
  }

  function toggleSelectionOnly(slug: string) {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  }

  const filteredAndSorted = useMemo(() => {
    const trimmedQuery = searchQuery.trim();

    const scored = enrichedModels
      .filter((m) => {
        if (modalityFilter !== 'all' && !modelSupportsModality(m, modalityFilter)) return false;
        if (providerFilter !== 'ALL' && m.provider !== providerFilter) return false;
        if (evidenceFilter !== 'ALL' && m.evidenceNorm !== evidenceFilter) return false;
        if (licenseFilter !== 'ALL' && m.licenseNorm !== licenseFilter) return false;
        if (lifecycleFilter !== 'ALL' && m.lifecycleNorm !== lifecycleFilter) return false;

        if (taskFilter === 'Coding') {
          if (!/code|coding|refactor|software|swe/i.test(`${m.name} ${m.cleanSummary}`)) {
            return false;
          }
        } else if (taskFilter === 'Reasoning') {
          if (
            (m.score ?? 0) < 85 &&
            !/reason|math|logic|frontier|pro/i.test(`${m.name} ${m.cleanSummary}`)
          ) {
            return false;
          }
        } else if (taskFilter === 'Long Context') {
          if (m.contextTokens < 256_000) return false;
        } else if (taskFilter === 'Budget') {
          if ((m.outputPer1M ?? Infinity) > 2.0) return false;
        } else if (taskFilter === 'Real-Time') {
          if ((m.tokPerSec ?? 0) < 120) return false;
        }

        return true;
      })
      .map((m) => ({
        model: m,
        searchRank: trimmedQuery ? scoreIntelligentSearch(m, trimmedQuery) : 1,
      }))
      .filter((entry) => entry.searchRank > 0);

    const dir = sortDir === 'desc' ? -1 : 1;

    return scored
      .sort((a, b) => {
        if (trimmedQuery && b.searchRank !== a.searchRank) {
          return b.searchRank - a.searchRank;
        }
        const ma = a.model;
        const mb = b.model;
        if (sortBy === 'score') {
          const av = ma.score ?? -Infinity;
          const bv = mb.score ?? -Infinity;
          return (av - bv) * dir;
        }
        if (sortBy === 'value') {
          const av = ma.scorePerDollar ?? -Infinity;
          const bv = mb.scorePerDollar ?? -Infinity;
          return (av - bv) * dir;
        }
        if (sortBy === 'inputPrice') {
          const av = ma.inputPer1M ?? Infinity;
          const bv = mb.inputPer1M ?? Infinity;
          return (av - bv) * dir;
        }
        if (sortBy === 'outputPrice') {
          const av = ma.outputPer1M ?? Infinity;
          const bv = mb.outputPer1M ?? Infinity;
          return (av - bv) * dir;
        }
        if (sortBy === 'speed') {
          const av = ma.tokPerSec ?? -Infinity;
          const bv = mb.tokPerSec ?? -Infinity;
          return (av - bv) * dir;
        }
        if (sortBy === 'elo') {
          const av = ma.elo ?? -Infinity;
          const bv = mb.elo ?? -Infinity;
          return (av - bv) * dir;
        }
        if (sortBy === 'community') {
          const av = liveVoteCounts[ma.slug] ?? initialVotes[ma.slug] ?? 0;
          const bv = liveVoteCounts[mb.slug] ?? initialVotes[mb.slug] ?? 0;
          if (av !== bv) return (av - bv) * dir;
          return (mb.score ?? -Infinity) - (ma.score ?? -Infinity);
        }
        return 0;
      })
      .map((entry) => entry.model);
  }, [
    enrichedModels,
    searchQuery,
    modalityFilter,
    providerFilter,
    evidenceFilter,
    licenseFilter,
    lifecycleFilter,
    taskFilter,
    sortBy,
    sortDir,
    liveVoteCounts,
    initialVotes,
  ]);

  const effectivePageSize = isMobileViewport ? MOBILE_PAGE_SIZE : desktopPageSize;
  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedModels = useMemo(() => {
    const startIdx = (safePage - 1) * effectivePageSize;
    return filteredAndSorted.slice(startIdx, startIdx + effectivePageSize).map((item, offset) => ({
      ...item,
      dynamicRank: startIdx + offset + 1,
    }));
  }, [filteredAndSorted, safePage, effectivePageSize]);

  const modalityModels = useMemo(
    () =>
      modalityFilter === 'all'
        ? enrichedModels
        : enrichedModels.filter((model) => modelSupportsModality(model, modalityFilter)),
    [enrichedModels, modalityFilter]
  );

  const highlights = useMemo(() => {
    const byScore = [...modalityModels].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0];
    const byValue = [...modalityModels].sort(
      (a, b) => (b.scorePerDollar ?? -1) - (a.scorePerDollar ?? -1)
    )[0];
    const bySpeed = [...modalityModels].sort(
      (a, b) => (b.tokPerSec ?? -1) - (a.tokPerSec ?? -1)
    )[0];
    return { byScore, byValue, bySpeed };
  }, [modalityModels]);

  // Verified count scoped to the active modality view so the numerator can
  // never exceed the view size (e.g. 189 verified of 180 Text models).
  const verifiedInView = useMemo(
    () =>
      Math.max(
        0,
        Math.min(
          modalityModels.length,
          modalityModels.filter((m) => m.evidenceNorm === 'Verified').length
        )
      ),
    [modalityModels]
  );

  const theme = LEADERBOARD_THEMES[modalityFilter];
  const showTextMetrics = modalityFilter === 'text' || modalityFilter === 'all';
  const benchmarkedModelCount = modalityModels.filter((model) => model.score !== null).length;

  function handleSortToggle(nextKey: SortKey) {
    setCurrentPage(1);
    if (sortBy === nextKey) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(nextKey);
      setSortDir(nextKey === 'inputPrice' || nextKey === 'outputPrice' ? 'asc' : 'desc');
    }
  }

  return (
    <section
      data-modality={modalityFilter}
      className={`relative isolate space-y-6 pb-28 md:pb-16 ${theme.page}`}
     
    >
      {/* Fixed Top Column Bar on Scroll */}
      {showFloatingHeader ? (
        <div
          aria-hidden="false"
          className="hidden md:block fixed top-[calc(4rem+var(--site-banner-offset))] inset-x-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-lg shadow-xs"
        >
          <div className="mx-auto max-w-7xl px-6">
            <div className="grid grid-cols-12 items-center py-3 text-xs font-semibold text-slate-600">
              <div className="col-span-1">Rank</div>
              <div className="col-span-3">Model Name</div>
              <div className="col-span-3">
                <button
                  type="button"
                  onClick={() => handleSortToggle('score')}
                  className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                >
                  Benchmark Score <ChevronsUpDown className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>
              <div className="col-span-1">
                {showTextMetrics ? (
                  <button
                    type="button"
                    onClick={() => handleSortToggle('value')}
                    className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                  >
                    Score/$
                  </button>
                ) : (
                  'Native unit'
                )}
              </div>
              <div className="col-span-1 text-right">
                <button
                  type="button"
                  onClick={() => handleSortToggle('inputPrice')}
                  className="hover:text-slate-950 cursor-pointer"
                >
                  Input Price
                </button>
              </div>
              <div className="col-span-1 text-right">
                <button
                  type="button"
                  onClick={() => handleSortToggle('outputPrice')}
                  className="hover:text-slate-950 cursor-pointer"
                >
                  Output Price
                </button>
              </div>
              <div className="col-span-1 text-right">
                {showTextMetrics ? (
                  <button
                    type="button"
                    onClick={() => handleSortToggle('speed')}
                    className="hover:text-slate-950 cursor-pointer"
                  >
                    Speed
                  </button>
                ) : (
                  'Modality'
                )}
              </div>
              <div className="col-span-1 text-right">Action</div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Toolbar below the single server-rendered page heading and summary
          in page.tsx. No heading here: one heading per route keeps the
          page structure unambiguous. */}
      <div
        data-modality={modalityFilter}
        className="relative isolate flex flex-col justify-between gap-4 border-b border-slate-200 pb-2 sm:pb-3 lg:flex-row lg:items-center"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className={`absolute -right-14 -top-20 h-64 w-64 rounded-full blur-3xl transition-colors duration-700 ${theme.orb} animate-pulse`}
          />
          {modalityFilter === 'text' ? (
            <div
              className="absolute inset-0 opacity-[0.12]"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(167,243,208,.42) 1px, transparent 1px), linear-gradient(90deg, rgba(167,243,208,.42) 1px, transparent 1px)',
                backgroundSize: '32px 32px',
                maskImage: 'linear-gradient(90deg, transparent, black)',
              }}
            />
          ) : null}
          {modalityFilter === 'image' || modalityFilter === 'embedding' ? (
            <div
              className="absolute inset-y-0 right-0 w-1/2 opacity-15"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,.55) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.55) 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />
          ) : null}
          {modalityFilter === 'video' ? (
            <div className="leaderboard-video-filmstrip absolute right-8 top-6 flex h-24 gap-2 opacity-30">
              {Array.from({ length: 5 }, (_, index) => (
                <span
                  key={index}
                  className="h-full w-4 rounded-md border border-indigo-100 bg-indigo-300/10"
                />
              ))}
            </div>
          ) : null}
          {modalityFilter === 'audio' ? (
            <div className="absolute right-8 top-1/2 flex -translate-y-1/2 items-center gap-1 opacity-45">
              {[18, 30, 42, 24, 54, 34, 20, 46, 28, 38, 16].map((height, index) => (
                <span
                  key={index}
                  className="w-1.5 rounded-full bg-cyan-200 animate-pulse"
                  style={{ height, animationDelay: `${index * 90}ms` }}
                />
              ))}
            </div>
          ) : null}
        </div>
        <div className="relative z-10 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-700">
            Viewing: {MODALITY_LABELS[modalityFilter]} catalog
          </p>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-700 sm:text-sm">
            Prices use each model&apos;s native billing unit; switch endpoint mode to compare official
            vs. cheapest-host rates. Models without a benchmark score stay unbenchmarked.
          </p>
        </div>

        <div className="relative z-10 flex flex-col lg:items-end gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-800/15 bg-white/65 px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-slate-800 uppercase shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
              DATA LAST VERIFIED: {formattedVerifiedDate}
            </span>
            <span className="inline-flex items-center rounded-full border border-slate-900/10 bg-white/65 px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs">
              {verifiedInView} of {modalityModels.length} in view verified · {verifiedTotalCount} of {enrichedModels.length} active models verified
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <EndpointModeSwitcher
              mode={endpointMode}
              onChange={(next) => {
                setEndpointMode(next);
                setCurrentPage(1);
              }}
            />
            <Link prefetch={false}
              href="/pricing"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-900 shadow-2xs transition-colors hover:border-slate-950 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              API Pricing Table
            </Link>
            <button
              type="button"
              onClick={() => navigateToCompare(selectedSlugs)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-950 px-4 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              {selectedSlugs.length >= 2
                ? `Compare ${selectedSlugs.length} Models →`
                : 'Compare Models →'}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Three KPI Highlight Cards with Sparklines */}
      {showTextMetrics ? (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-stretch">
        {highlights.byScore ? (
          <div className="flex h-full flex-col justify-between gap-5 border-t border-slate-200 px-1 py-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  #1 BENCHMARK SCORE
                </span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 font-mono text-xs font-bold text-emerald-800 ring-1 ring-emerald-200/80">
                  {highlights.byScore.score} / 100
                </span>
              </div>

              <div>
                <Link prefetch={false}
                  href={`/models/${highlights.byScore.slug}`}
                  className="text-lg font-extrabold text-slate-950 hover:text-emerald-800 transition-colors"
                >
                  {highlights.byScore.name}
                </Link>
                <p className="text-xs text-slate-600 mt-0.5">
                  {highlights.byScore.provider} · {highlights.byScore.licenseNorm} ·{' '}
                  {highlights.byScore.lifecycleNorm}
                </p>
              </div>
            </div>

            <div className="flex items-end justify-between gap-2 pt-2">
              <div className="text-xs text-slate-500">
                API In / Out:{' '}
                <span className="font-mono font-bold text-slate-950">
                  {formatPrice(highlights.byScore.inputPer1M)} /{' '}
                  {formatPrice(highlights.byScore.outputPer1M)}
                </span>
              </div>
              <Sparkline variant="emerald" />
            </div>
          </div>
        ) : null}

        {highlights.byValue ? (
          <div className="flex h-full flex-col justify-between gap-5 border-t border-slate-200 px-1 py-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  #1 SCORE/$ EFFICIENCY
                </span>
                <span className="rounded-full bg-teal-50 px-3 py-1 font-mono text-xs font-bold text-teal-800 ring-1 ring-teal-200/80">
                  {highlights.byValue.scorePerDollar} pts/$
                </span>
              </div>

              <div>
                <Link prefetch={false}
                  href={`/models/${highlights.byValue.slug}`}
                  className="text-lg font-extrabold text-slate-950 hover:text-teal-800 transition-colors"
                >
                  {highlights.byValue.name}
                </Link>
                <p className="text-xs text-slate-600 mt-0.5">
                  {highlights.byValue.provider} · Score {highlights.byValue.score} ·{' '}
                  {highlights.byValue.tokPerSec?.toLocaleString('en-US') ?? '—'} tok/s
                </p>
              </div>
            </div>

            <div className="flex items-end justify-between gap-2 pt-2">
              <div className="text-xs text-slate-500">
                API In / Out:{' '}
                <span className="font-mono font-bold text-slate-950">
                  {formatPrice(highlights.byValue.inputPer1M)} /{' '}
                  {formatPrice(highlights.byValue.outputPer1M)}
                </span>
              </div>
              <Sparkline variant="teal" />
            </div>
          </div>
        ) : null}

        {highlights.bySpeed ? (
          <div className="flex h-full flex-col justify-between gap-5 border-t border-slate-200 px-1 py-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  #1 OUTPUT SPEED
                </span>
                <span className="rounded-full bg-sky-50 px-3 py-1 font-mono text-xs font-bold text-sky-800 ring-1 ring-sky-200/80">
                  {highlights.bySpeed.tokPerSec?.toLocaleString('en-US')} tok/s
                </span>
              </div>

              <div>
                <Link prefetch={false}
                  href={`/models/${highlights.bySpeed.slug}`}
                  className="text-lg font-extrabold text-slate-950 hover:text-sky-800 transition-colors"
                >
                  {highlights.bySpeed.name}
                </Link>
                <p className="text-xs text-slate-600 mt-0.5">
                  {highlights.bySpeed.provider} · {highlights.bySpeed.licenseNorm} · Score{' '}
                  {highlights.bySpeed.score ?? '—'}
                </p>
              </div>
            </div>

            <div className="flex items-end justify-between gap-2 pt-2">
              <div className="text-xs text-slate-500">
                API In / Out:{' '}
                <span className="font-mono font-bold text-slate-950">
                  {formatPrice(highlights.bySpeed.inputPer1M)} /{' '}
                  {formatPrice(highlights.bySpeed.outputPer1M)}
                </span>
              </div>
              <Sparkline variant="sky" />
            </div>
          </div>
        ) : null}
      </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-stretch">
          {[
            { label: 'Models in this modality', value: modalityModels.length },
            { label: 'With benchmark scores', value: benchmarkedModelCount },
            { label: 'Unbenchmarked', value: modalityModels.length - benchmarkedModelCount },
          ].map((metric) => (
            <div
              key={metric.label}
              className="h-full border-t border-slate-200 px-1 py-4"
            >
              <div className="text-2xl font-extrabold tabular-nums text-slate-950">
                {metric.value}
              </div>
              <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {metric.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Compare Queue Banner when models are selected */}
      {selectedSlugs.length > 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-emerald-950">
              Compare Queue ({selectedSlugs.length}/4):
            </span>
            {selectedSlugs.map((slug) => {
              const found = enrichedModels.find((m) => m.slug === slug);
              return (
                <span
                  key={slug}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-slate-800 ring-1 ring-emerald-200"
                >
                  <span>{found?.name || slug}</span>
                  <button
                    type="button"
                    onClick={() => toggleSelectionOnly(slug)}
                    aria-label={`Remove ${found?.name || slug}`}
                    className="text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedSlugs([]);
                setQuickCompareBase(null);
              }}
              className="font-semibold text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => navigateToCompare(selectedSlugs)}
              className="inline-flex min-h-[40px] items-center rounded-lg bg-emerald-800 px-3.5 font-bold text-white hover:bg-emerald-900 transition-colors cursor-pointer"
            >
              {selectedSlugs.length >= 2
                ? `Compare ${selectedSlugs.length} Now →`
                : 'Open /compare →'}
            </button>
          </div>
        </div>
      ) : null}

      {/* 3. Unified Filter Bar + Table Card matching screenshot */}
      <div
        ref={tableTopRef}
        className="min-h-[1180px] overflow-visible rounded-2xl border border-slate-200/90 bg-white shadow-2xs md:min-h-[1520px]"
      >
        {/* Modality filter: a wrapped button group (not tablist — filtering
            does not swap tab panels, so role=tab would be incorrect ARIA). */}
        <div
          role="group"
          aria-label="Filter models by modality"
          className="flex flex-wrap gap-2 border-b border-slate-200/80 px-4 py-3"
        >
          {([
            ['text', 'Text LLMs'],
            ['image', 'Image'],
            ['video', 'Video'],
            ['audio', 'Audio'],
            ['embedding', 'Embeddings'],
            ['all', 'All Models'],
          ] as const).map(([modality, label]) => {
            const count = modality === 'all' ? enrichedModels.length : modalityCounts[modality];
            const active = modalityFilter === modality;
            return (
              <button
                key={modality}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setModalityFilter(modality);
                  setCurrentPage(1);
                }}
                className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  active
                    ? 'border border-emerald-900 bg-emerald-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-800 hover:border-emerald-800 hover:text-emerald-950'
                }`}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Intelligent Search Box */}
            <div className="relative w-full sm:w-64 lg:w-72">
              <Search className="w-4 h-4 text-slate-600 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search models..."
                aria-label="Search models intelligently"
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-slate-400 focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  aria-label="Clear model search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            {/* All Providers Dropdown */}
            <div className="relative inline-flex items-center">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute left-3" />
              <select
                value={providerFilter}
                onChange={(e) => {
                  setProviderFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by provider"
                className="min-h-[40px] appearance-none rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-semibold text-slate-800 hover:border-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Providers</option>
                {providersWithCounts.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.count})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-600 pointer-events-none absolute right-2.5" />
            </div>

            {/* License Dropdown */}
            <div className="relative inline-flex items-center">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute left-3" />
              <select
                value={licenseFilter}
                onChange={(e) => {
                  setLicenseFilter(e.target.value as typeof licenseFilter);
                  setCurrentPage(1);
                }}
                aria-label="Filter by license"
                className="min-h-[40px] appearance-none rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-semibold text-slate-800 hover:border-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="ALL">License: Open/Closed</option>
                <option value="Closed">License: Closed</option>
                <option value="Open Weight">License: Open Weight</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-600 pointer-events-none absolute right-2.5" />
            </div>

            {/* Task Dropdown */}
            <div className="relative inline-flex items-center">
              <FileText className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute left-3" />
              <select
                value={taskFilter}
                onChange={(e) => {
                  setTaskFilter(e.target.value as TaskFilter);
                  setCurrentPage(1);
                }}
                aria-label="Filter by task"
                className="min-h-[40px] appearance-none rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-semibold text-slate-800 hover:border-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="ALL">Task: All</option>
                <option value="Coding">Task: Coding</option>
                <option value="Reasoning">Task: Reasoning</option>
                <option value="Long Context">Task: Long Context (256K+)</option>
                <option value="Budget">Task: Budget (≤$2/1M)</option>
                <option value="Real-Time">Task: Real-Time (120+ tok/s)</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-600 pointer-events-none absolute right-2.5" />
            </div>

            {/* Columns Popover */}
            <div ref={columnsMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setColumnsOpen((prev) => !prev)}
                aria-expanded={columnsOpen}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-slate-300 cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5 text-slate-500" />
                <span>Columns</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-600" />
              </button>

              {columnsOpen ? (
                <div className="absolute left-0 z-40 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl space-y-2 text-xs">
                  <div className="font-bold text-slate-900 pb-1 border-b border-slate-100">
                    Extra Columns &amp; Status
                  </div>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-slate-700">Context Window</span>
                    <input
                      type="checkbox"
                      checked={visibleCols.context}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, context: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                  </label>
                  {hasAnyElo ? (
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-slate-700">Arena Elo Rating</span>
                      <input
                        type="checkbox"
                        checked={visibleCols.elo}
                        onChange={(e) =>
                          setVisibleCols((prev) => ({ ...prev, elo: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-emerald-700"
                      />
                    </label>
                  ) : null}
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-slate-700">Provenance &amp; SLA Badges</span>
                    <input
                      type="checkbox"
                      checked={visibleCols.badges}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, badges: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-slate-700">Cost Breakdown (cached / batch)</span>
                    <input
                      type="checkbox"
                      checked={visibleCols.breakdown}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, breakdown: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                  </label>
                  <div className="pt-1 border-t border-slate-100 space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Evidence Filter
                    </span>
                    <select
                      value={evidenceFilter}
                      onChange={(e) => {
                        setEvidenceFilter(e.target.value as typeof evidenceFilter);
                        setCurrentPage(1);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-800"
                    >
                      <option value="ALL">All Evidence</option>
                      <option value="Verified">Verified Only</option>
                      <option value="Estimated">Estimated</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Lifecycle Filter
                    </span>
                    <select
                      value={lifecycleFilter}
                      onChange={(e) => {
                        setLifecycleFilter(e.target.value as typeof lifecycleFilter);
                        setCurrentPage(1);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-800"
                    >
                      <option value="ALL">All Lifecycles</option>
                      <option value="Active">Active</option>
                      <option value="Preview">Preview</option>
                      <option value="Deprecated">Deprecated</option>
                      <option value="Legacy">Legacy</option>
                    </select>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Community Top sort */}
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <span>Sort</span>
            <select
              value={sortBy === 'community' ? 'community' : '__other__'}
              onChange={(e) => {
                if (e.target.value === 'community') {
                  setSortBy('community');
                  setSortDir('desc');
                  setCurrentPage(1);
                } else {
                  setSortBy('score');
                  setSortDir('desc');
                  setCurrentPage(1);
                }
              }}
              aria-label="Sort by community votes"
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 font-semibold text-slate-800"
            >
              <option value="__other__">Benchmark</option>
              <option value="community">Community Top</option>
            </select>
          </label>

          {/* Reset Button */}
          <button
            type="button"
            onClick={resetAllFilters}
            disabled={!hasActiveFilters && sortBy === 'score' && sortDir === 'desc'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset</span>
          </button>
        </div>

        {/* Empty State */}
        {filteredAndSorted.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              No models match your current search or filter combination.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-950 px-5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table matching screenshot */}
            <div className="hidden md:block overflow-x-auto table-scroll-x">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/60 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 pl-6 pr-3 w-20">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('score')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Rank</span>
                        <ChevronsUpDown className="w-3.5 h-3.5 text-slate-600" />
                      </button>
                    </th>
                    <th className="py-3.5 px-4 min-w-[200px]">Model Name</th>
                    <th className="py-3.5 px-4 min-w-[220px]">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('score')}
                        className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Benchmark Score</span>
                        <ChevronsUpDown className="w-3.5 h-3.5 text-slate-600" />
                      </button>
                    </th>
                    {showTextMetrics ? (
                      <th className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortToggle('value')}
                          className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                        >
                          <span>Score/$ Efficiency</span>
                        </button>
                      </th>
                    ) : null}
                    {visibleCols.context && showTextMetrics ? (
                      <th className="py-3.5 px-4 whitespace-nowrap">Context</th>
                    ) : null}
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('inputPrice')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Input Price</span>
                      </button>
                    </th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('outputPrice')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Output Price</span>
                      </button>
                    </th>
                    {visibleCols.elo && hasAnyElo ? (
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortToggle('elo')}
                          className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer"
                        >
                          <span>Elo</span>
                        </button>
                      </th>
                    ) : null}
                    {showTextMetrics ? (
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortToggle('speed')}
                          className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer"
                        >
                          <span>Speed (tok/s)</span>
                        </button>
                      </th>
                    ) : null}
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('community')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Community</span>
                        <ChevronsUpDown className="w-3.5 h-3.5 text-slate-600" />
                      </button>
                    </th>
                    {visibleCols.breakdown ? (
                      <th className="py-3.5 px-4 whitespace-nowrap">Cached / Batch</th>
                    ) : null}
                    <th className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedModels.map((m) => {
                    const { dynamicRank } = m;
                    const scorePct =
                      typeof m.score === 'number'
                        ? Math.max(4, Math.min(100, Math.round((m.score / maxScore) * 100)))
                        : 0;
                    const isSelected = selectedSlugs.includes(m.slug);
                    const isCompareAnchor = quickCompareBase === m.slug;

                    const evInfo = getBadgeExplanation('evidence', m.evidenceNorm);
                    const lcInfo = getBadgeExplanation('lifecycle', m.lifecycleNorm);
                    const licInfo = getBadgeExplanation('license', m.licenseNorm);

                    return (
                      <tr
                        key={m.slug}
                        className={`group/row transition-colors ${
                          isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50/90'
                        }`}
                      >
                        <td className="py-4 pl-6 pr-3 font-mono text-xs font-bold text-slate-800">
                          #{dynamicRank}
                        </td>

                        <td className="py-4 px-4">
                          <div className="flex items-start gap-2.5">
                            <ProviderLogo
                              provider={m.provider}
                              providerSlug={m.providerSlug}
                              modelId={m.id}
                              modelName={m.name}
                              modelSlug={m.slug}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link prefetch={false}
                                  href={`/models/${m.slug}`}
                                  className="text-sm font-bold text-slate-950 group-hover/row:text-emerald-800 transition-colors"
                                >
                                  {m.name}
                                </Link>

                                {visibleCols.badges ? (
                                  <>
                                <span className="relative inline-flex items-center group/ev">
                                  <span
                                    tabIndex={0}
                                    aria-label={"Evidence: " + evInfo.title + ". " + evInfo.meaning}
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                                      m.evidenceNorm === 'Verified'
                                        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                                        : 'bg-amber-50 text-amber-950 ring-1 ring-amber-300'
                                    }`}
                                  >
                                    {m.evidenceNorm}
                                  </span>
                                  <span
                                    data-tooltip="evidence" aria-hidden="true"
                                    className="pointer-events-none opacity-0 group-hover/ev:opacity-100 group-focus-within/ev:opacity-100 transition-opacity absolute left-0 bottom-full mb-2 z-40 w-60 rounded-xl bg-slate-950 p-3 text-left text-white shadow-xl"
                                  >
                                    <span className="block text-xs font-bold text-emerald-300">
                                      {evInfo.title}
                                    </span>
                                    <span className="mt-1 block text-[11px] text-slate-200">
                                      {evInfo.meaning}
                                    </span>
                                  </span>
                                </span>

                                <span className="relative inline-flex items-center group/lc">
                                  <span tabIndex={0}
                                    aria-label={"Lifecycle: " + lcInfo.title + ". " + lcInfo.meaning}
                                    className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200 cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700">
                                    {m.lifecycleNorm}
                                  </span>
                                  <span
                                    data-tooltip="lifecycle" aria-hidden="true"
                                    className="pointer-events-none opacity-0 group-hover/lc:opacity-100 group-focus-within/lc:opacity-100 transition-opacity absolute left-0 bottom-full mb-2 z-40 w-60 rounded-xl bg-slate-950 p-3 text-left text-white shadow-xl"
                                  >
                                    <span className="block text-xs font-bold text-sky-300">
                                      {lcInfo.title}
                                    </span>
                                    <span className="mt-1 block text-[11px] text-slate-200">
                                      {lcInfo.meaning}
                                    </span>
                                  </span>
                                </span>

                                <span className="relative inline-flex items-center group/lic">
                                  <span tabIndex={0}
                                    aria-label={"License: " + licInfo.title + ". " + licInfo.meaning}
                                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600">
                                    {m.licenseNorm}
                                  </span>
                                  <span
                                    data-tooltip="license" aria-hidden="true"
                                    className="pointer-events-none opacity-0 group-hover/lic:opacity-100 group-focus-within/lic:opacity-100 transition-opacity absolute left-0 bottom-full mb-2 z-40 w-60 rounded-xl bg-slate-950 p-3 text-left text-white shadow-xl"
                                  >
                                    <span className="block text-xs font-bold text-amber-300">
                                      {licInfo.title}
                                    </span>
                                    <span className="mt-1 block text-[11px] text-slate-200">
                                      {licInfo.meaning}
                                    </span>
                                  </span>
                                </span>
                                  </>
                                ) : null}
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">{m.provider}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          {typeof m.score === 'number' ? (
                            <div className="flex items-center gap-3">
                              <div className="h-2 w-28 sm:w-32 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-emerald-700 to-teal-500 transition-all duration-500"
                                  style={{ width: `${scorePct}%` }}
                                />
                              </div>
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {m.score.toFixed(1)}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900 ring-1 ring-amber-200">
                              Unbenchmarked
                            </span>
                          )}
                        </td>

                        {showTextMetrics ? (
                          <td className="py-4 px-4 whitespace-nowrap">
                            {m.scorePerDollar !== null ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 font-mono text-xs font-bold text-emerald-800 ring-1 ring-emerald-200/70">
                                {m.scorePerDollar.toFixed(1)} pts/$
                              </span>
                            ) : (
                              <span className="font-mono text-xs text-slate-600">—</span>
                            )}
                          </td>
                        ) : null}

                        {visibleCols.context && showTextMetrics ? (
                          <td className="py-4 px-4 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                            {m.contextWindow || '—'}
                          </td>
                        ) : null}

                        <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          <div>{formatPrice(m.inputPer1M)}</div>
                          <div className="font-sans text-[9px] font-normal text-slate-500">
                            {pricingUnitLabel(m.pricingUnit)}
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          <div>{formatPrice(m.outputPer1M)}</div>
                          <div className="font-sans text-[9px] font-normal text-slate-500">
                            {pricingUnitLabel(m.pricingUnit)}
                          </div>
                          {m.isCheapestThirdParty && m.savingsPercent > 0 ? (
                            <div className="font-sans text-[10px] font-semibold text-emerald-700">
                              -{m.savingsPercent}% via {m.activeHost}
                            </div>
                          ) : null}
                        </td>

                        {visibleCols.elo && hasAnyElo ? (
                          <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                            {typeof m.elo === 'number' ? m.elo : '—'}
                          </td>
                        ) : null}

                        {showTextMetrics ? (
                          <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {typeof m.tokPerSec === 'number' ? `${m.tokPerSec.toLocaleString('en-US')} tok/s` : '—'}
                          </td>
                        ) : null}

                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleVote(m.slug)}
                            aria-pressed={votedSlugs.has(m.slug)}
                            aria-label={`Upvote ${m.name} (${(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')} community votes)`}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 font-mono text-xs font-bold tabular-nums transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                              votedSlugs.has(m.slug)
                                ? 'border-emerald-900 bg-emerald-900 text-white'
                                : 'border-slate-300 bg-white text-slate-900 hover:border-emerald-800 hover:text-emerald-900'
                            }`}
                          >
                            ▲ {(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')}
                          </button>
                        </td>

                        {visibleCols.breakdown ? (
                          <td className="py-4 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                            <div>Cache read {formatPrice(m.cachedInputPer1M)}</div>
                            <div className="font-sans text-[10px] font-normal text-slate-600">
                              {typeof m.batchDiscount === 'number' && m.batchDiscount > 0
                                ? `Batch −${Math.round(m.batchDiscount * 100)}%`
                                : 'No batch discount listed'}
                            </div>
                          </td>
                        ) : null}

                        <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCompareClick(m.slug)}
                            aria-pressed={isSelected}
                            aria-label={isSelected ? `Remove ${m.name} from compare queue` : `Add ${m.name} to compare queue`}
                            className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                              isCompareAnchor
                                ? 'border-amber-700 bg-amber-100 text-amber-950'
                                : isSelected
                                ? 'border-emerald-900 bg-emerald-900 text-white'
                                : 'border-slate-300 bg-white text-slate-900 hover:border-emerald-800 hover:bg-slate-50'
                            }`}
                          >
                            {isCompareAnchor
                              ? 'Pick 2nd →'
                              : isSelected
                              ? '✓ Added'
                              : '+ Compare'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (7 Models Per Page) */}
            <div className="md:hidden divide-y divide-slate-100">
              {paginatedModels.map((m) => {
                const { dynamicRank } = m;
                const isSelected = selectedSlugs.includes(m.slug);
                return (
                  <article
                    key={m.slug}
                    className={`p-4 space-y-3 ${isSelected ? 'bg-emerald-50/40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-500">
                            #{dynamicRank}
                          </span>
                          <Link prefetch={false}
                            href={`/models/${m.slug}`}
                            className="text-sm font-bold text-slate-950 hover:text-emerald-800 truncate"
                          >
                            {m.name}
                          </Link>
                        </div>
                        <div className="text-xs text-slate-500">
                          {m.provider} · {m.licenseNorm} · {m.lifecycleNorm}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-base font-extrabold text-slate-950">
                          {typeof m.score === 'number' ? (
                            m.score.toFixed(1)
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-900">
                              Unbenchmarked
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600 uppercase">
                          Score
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-600">Efficiency</div>
                        <div className="font-mono font-bold text-emerald-800 mt-0.5">
                          {m.scorePerDollar !== null ? `${m.scorePerDollar.toFixed(1)} pts/$` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-600">
                          In / Out ({pricingUnitLabel(m.pricingUnit)})
                        </div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {formatPrice(m.inputPer1M)} / {formatPrice(m.outputPer1M)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-600">Speed</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {typeof m.tokPerSec === 'number' ? `${m.tokPerSec.toLocaleString('en-US')} tok/s` : '—'}
                        </div>
                      </div>
                    </div>

                    <p className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-600">Community votes</span>
                      <button
                        type="button"
                        onClick={() => toggleVote(m.slug)}
                        aria-pressed={votedSlugs.has(m.slug)}
                        aria-label={`Upvote ${m.name} (${(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')} community votes)`}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 font-mono text-xs font-bold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                          votedSlugs.has(m.slug)
                            ? 'border-emerald-900 bg-emerald-900 text-white'
                            : 'border-slate-300 bg-white text-slate-900'
                        }`}
                      >
                        ▲ {(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')}
                      </button>
                    </p>

                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => handleCompareClick(m.slug)}
                        aria-pressed={isSelected}
                        aria-label={isSelected ? `Remove ${m.name} from compare queue` : `Add ${m.name} to compare queue`}
                        className={`min-h-[44px] flex-1 rounded-full border font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                          isSelected
                            ? 'border-emerald-800 bg-emerald-800 text-white'
                            : 'border-slate-200 bg-white text-slate-800'
                        }`}
                      >
                        {isSelected ? '✓ In Compare' : '+ Compare'}
                      </button>
                      <Link prefetch={false}
                        href={`/models/${m.slug}`}
                        className="min-h-[40px] flex-1 inline-flex items-center justify-center rounded-full border border-slate-200 bg-slate-50 font-semibold text-slate-900"
                      >
                        Specs &amp; Cost →
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 4. Pagination Bar */}
      {filteredAndSorted.length > 0 ? (
        <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-1 py-3.5 text-xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-slate-600">
            {!isMobileViewport ? (
              <>
                <span>Show:</span>
                <select
                  value={desktopPageSize}
                  onChange={(e) => {
                    setDesktopPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  aria-label="Rows per page"
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-800"
                >
                  {DESKTOP_PAGE_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} rows
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <span>Showing 7 models per page ·</span>
            )}
            <span>
              Page <strong className="text-slate-900">{safePage}</strong> of{' '}
              <strong className="text-slate-900">{totalPages}</strong> ({filteredAndSorted.length}{' '}
              models)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3.5 font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              ← Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3.5 font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              Next →
            </button>
          </div>
        </div>
      ) : null}

      {/* Sticky Mobile Compare Bar */}
      {selectedSlugs.length > 0 ? (
        <div className="md:hidden fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 rounded-2xl border border-emerald-700 bg-slate-950/95 px-4 py-3 text-white shadow-xl backdrop-blur-xs flex items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-bold text-emerald-300">{selectedSlugs.length} selected</span>
            <span className="text-slate-300"> (up to 4)</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setSelectedSlugs([]);
                setQuickCompareBase(null);
              }}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2.5 text-slate-300 hover:text-white"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => navigateToCompare(selectedSlugs)}
              className="min-h-[40px] inline-flex items-center rounded-xl bg-emerald-500 px-3.5 font-bold text-slate-950 cursor-pointer"
            >
              Compare →
            </button>
          </div>
        </div>
      ) : null}

      {/* 5. Methodology, definitions & provenance overview */}
      <footer
        data-geo-facts="true"
        className="space-y-4 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-600"
      >
        <div className="space-y-1">
          <h2 className="text-sm font-extrabold text-slate-950">
            Leaderboard Methodology, Definitions &amp; Citation Standard
          </h2>
          <p>
            PromptBill (
            <a
              href="https://promptbill.online/leaderboard"
              className="font-semibold text-emerald-800 underline"
            >
              promptbill.online/leaderboard
            </a>
            ) evaluates {enrichedModels.length} language models ({verifiedTotalCount} Verified) as of{' '}
            <time dateTime={isoDateOnly(lastVerifiedDate) || undefined}>{formattedVerifiedDate}</time>
            . Rankings combine composite capability benchmarks, official API token pricing per 1
            million tokens, context window limits, and measured generation throughput.
          </p>
        </div>

        <dl className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-1">
            <dt className="font-bold text-slate-900">Score/$ Efficiency Formula</dt>
            <dd>
              Calculated as{' '}
              <code className="font-mono text-slate-800">
                Composite Score ÷ Output Price ($/1M)
              </code>
              . Higher values indicate greater reasoning and coding capability per dollar spent on
              generated tokens.
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-1">
            <dt className="font-bold text-slate-900">Provenance &amp; SLA Lifecycle</dt>
            <dd>
              <strong>Verified</strong> entries match official provider rate cards;{' '}
              <strong>Estimated</strong> entries derive from router telemetry.{' '}
              <strong>Active</strong> denotes production GA endpoints, distinguishing them from{' '}
              <strong>Preview</strong>, <strong>Legacy</strong>, or <strong>Deprecated</strong> IDs.
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-1">
            <dt className="font-bold text-slate-900">Hosting &amp; Licensing</dt>
            <dd>
              <strong>Closed</strong> models run on proprietary managed APIs, whereas{' '}
              <strong>Open Weight</strong> models release weights for self-hosting or multi-provider
              inference.
            </dd>
          </div>
        </dl>
      </footer>
    </section>
  );
}
