'use client';
import { taskScore, workloadValue, rankMetric } from '../lib/ranking';
import { formatTokenPrice } from '@/lib/formatPrice';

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

type SortKey = 'score' | 'value' | 'inputPrice' | 'outputPrice' | 'speed' | 'context' | 'elo' | 'community';
type LifecycleStatus = 'Active' | 'Preview' | 'Deprecated' | 'Legacy';
type EvidenceStatus = 'Verified' | 'Estimated' | 'Unavailable';
type LicenseStatus = 'Closed' | 'Open Weight' | 'Unknown';
type TaskFilter = 'ALL' | 'Coding' | 'Reasoning' | 'Long Context' | 'Budget' | 'Real-Time';
type LeaderboardThemeKey = ModelModality | 'all';

const DESKTOP_PAGE_SIZES = [15, 25, 50, 100] as const;
const MOBILE_PAGE_SIZE = 7;

const MODALITY_LABELS: Record<LeaderboardThemeKey, string> = {
  text: 'Text',
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
  embedding: 'Embeddings',
  all: 'All Models',
};

function BenchmarkEvidence({ model }: { model: Pick<LeaderboardModel, 'benchmarkVerified' | 'benchmarkSourceUrl' | 'name'> }) {
  const label = model.benchmarkVerified ? 'Verified benchmark' : model.benchmarkSourceUrl ? 'Unverified benchmark' : 'Source unavailable';
  return model.benchmarkSourceUrl ? (
    <a className="text-[var(--pb-accent-text)] underline underline-offset-2" href={model.benchmarkSourceUrl} aria-label={`${label} source for ${model.name}`}>
      {label}
    </a>
  ) : <span className="text-[var(--pb-ink-muted)]">{label}</span>;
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
        meaning: 'The catalog marks both base pricing and composite benchmark evidence as verified.',
        impact: 'Confirm individual rates and benchmark dates before adopting a model.',
      };
    }
    if (value === 'Estimated') {
      return {
        title: 'Estimated Telemetry',
        meaning: 'Pricing or benchmark evidence lacks full verification.',
        impact: 'Confirm exact pricing on the provider console before high-volume runs.',
      };
    }
    return {
      title: 'Telemetry Unavailable',
      meaning: 'A base rate or composite score is missing.',
      impact: 'Check availability of each metric separately.',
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

  if (value === 'Unknown') return {
    title: 'Weight availability unknown',
    meaning: 'No confirmed weight access is listed.',
    impact: 'Check the publisher’s model card before planning a deployment.',
  };
  if (value === 'Open Weight') {
    return {
      title: 'Open-Weight Model',
      meaning: 'Model weights are downloadable for self-hosting or multi-cloud inference.',
      impact: 'Check license restrictions and hardware needs before deploying.',
    };
  }

  return {
    title: 'Closed Proprietary API',
    meaning: 'Hosted exclusively via official provider APIs or authorized cloud partners.',
    impact: 'Managed infrastructure with zero GPU maintenance overhead.',
  };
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
  const [verifiedBenchmarksOnly, setVerifiedBenchmarksOnly] = useState(false);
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
      const score = taskScore(model, taskFilter);
      return {
        ...model,
        score,
        inputPer1M: rates.inputPer1M,
        cachedInputPer1M: rates.cachedInputPer1M,
        batchDiscount: rates.batchDiscount,
        outputPer1M: rates.outputPer1M,
        tokPerSec: rates.tokPerSec,
        scorePerDollar: model.pricingUnit === 'per_1m_tokens'
          ? workloadValue(score, rates.inputPer1M, rates.outputPer1M) : null,
        activeHost: rates.host,
        activeProviderType: rates.providerType,
        isCheapestThirdParty: rates.isCheapestThirdParty,
        savingsPercent: rates.savingsPercent,
      };
    });
  }, [models, endpointMode, taskFilter]);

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
    verifiedBenchmarksOnly ||
    licenseFilter !== 'ALL' ||
    lifecycleFilter !== 'ALL' ||
    taskFilter !== 'ALL';

  function resetAllFilters() {
    setSearchQuery('');
    setModalityFilter('text');
    setProviderFilter('ALL');
    setEvidenceFilter('ALL');
    setVerifiedBenchmarksOnly(false);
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
        if (verifiedBenchmarksOnly && (m.score === null || !m.benchmarkVerified)) return false;
        if (evidenceFilter !== 'ALL' && m.evidenceNorm !== evidenceFilter) return false;
        if (licenseFilter !== 'ALL' && m.licenseNorm !== licenseFilter) return false;
        if (lifecycleFilter !== 'ALL' && m.lifecycleNorm !== lifecycleFilter) return false;

        if (taskFilter === 'Coding' || taskFilter === 'Reasoning') {
          if (m.score === null) return false;
        } else if (taskFilter === 'Long Context') {
          if (m.contextTokens < 256_000) return false;
        } else if (taskFilter === 'Budget') {
          if ((m.outputPer1M ?? Infinity) > 2.0) return false;
        } else if (taskFilter === 'Real-Time') {
          if ((m.tokPerSec ?? 0) < 150) return false;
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
        if (sortBy === 'score') return rankMetric(ma.score, mb.score, dir);
        if (sortBy === 'value') return rankMetric(ma.scorePerDollar, mb.scorePerDollar, dir);
        if (sortBy === 'inputPrice') return rankMetric(ma.inputPer1M, mb.inputPer1M, dir);
        if (sortBy === 'outputPrice') return rankMetric(ma.outputPer1M, mb.outputPer1M, dir);
        if (sortBy === 'speed') return rankMetric(ma.tokPerSec, mb.tokPerSec, dir);
        if (sortBy === 'context') return rankMetric(ma.contextTokens || null, mb.contextTokens || null, dir);
        if (sortBy === 'elo') return rankMetric(ma.elo, mb.elo, dir);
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
    verifiedBenchmarksOnly,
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

  const scoreLabel = taskFilter === 'Coding' || taskFilter === 'Reasoning' ? taskFilter : 'Composite';
  const modalityModels = filteredAndSorted;
  const highlights = useMemo(() => {
    if (modalityFilter !== 'text') return null;

    function leader(key: 'score' | 'scorePerDollar' | 'tokPerSec') {
      const ranked = modalityModels
        .filter((model) => model[key] !== null && (key === 'tokPerSec' || model.benchmarkVerified))
        .sort((a, b) => rankMetric(a[key], b[key], -1) || a.slug.localeCompare(b.slug));
      return ranked[0]?.[key] === ranked[1]?.[key] ? undefined : ranked[0];
    }
    return { byScore: leader('score'), byValue: leader('scorePerDollar'), bySpeed: leader('tokPerSec') };
  }, [modalityModels, modalityFilter]);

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

  const showTextMetrics = modalityFilter === 'text' || modalityFilter === 'all';
  const benchmarkedModelCount = modalityModels.filter((model) => model.score !== null).length;
  const overview: {
    label: string;
    value: string | number | undefined;
    model?: EnrichedModel;
    unit?: string;
  }[] = highlights ? [
    {
      label: `Verified ${scoreLabel.toLowerCase()} score`,
      value: highlights.byScore?.score?.toFixed(1),
      model: highlights.byScore,
    },
    {
      label: 'Score per dollar · verified benchmark',
      value: highlights.byValue?.scorePerDollar?.toFixed(1),
      model: highlights.byValue,
    },
    {
      label: 'Highest listed throughput',
      value: highlights.bySpeed?.tokPerSec?.toLocaleString('en-US'),
      unit: 'tok/s',
      model: highlights.bySpeed,
    },
  ] : [
    { label: 'Matching models', value: modalityModels.length },
    { label: 'With benchmark scores', value: benchmarkedModelCount },
    { label: 'Unbenchmarked', value: modalityModels.length - benchmarkedModelCount },
  ];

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
      className="relative min-w-0 space-y-6"
    >
      {/* Toolbar below the single server-rendered page heading and summary
          in page.tsx. No heading here: one heading per route keeps the
          page structure unambiguous. */}
      <div
        data-modality={modalityFilter}
        className="relative isolate flex flex-col justify-between gap-4 border-b border-[var(--pb-border)] pb-2 sm:pb-3 lg:flex-row lg:items-center"
      >
        <div className="relative z-10 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
            Viewing: {MODALITY_LABELS[modalityFilter]} catalog
          </p>
          <p className="max-w-2xl text-xs leading-relaxed text-[var(--pb-ink-muted)] sm:text-sm">
            Prices use each model&apos;s native billing unit; switch endpoint mode to compare official
            vs. cheapest-host rates. Benchmark bars use a 0–{maxScore} scale for the selected task
            across the catalog. Evidence is labeled beside each score.
          </p>
        </div>

        <div className="relative z-10 flex flex-col lg:items-end gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--pb-accent)] bg-[var(--pb-surface)] px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-[var(--pb-ink)] uppercase shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
              LATEST DATA CHECK: {formattedVerifiedDate}
            </span>
            <span className="inline-flex items-center rounded-full border border-slate-900/10 bg-[var(--pb-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--pb-ink)] shadow-2xs">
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
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-4 text-xs font-bold text-[var(--pb-ink)] shadow-2xs transition-colors hover:border-slate-950 hover:bg-[var(--pb-surface-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)]"
            >
              API Pricing Table
            </Link>
            <button
              type="button"
              onClick={() => navigateToCompare(selectedSlugs)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--pb-accent)] px-4 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--pb-accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)]"
            >
              {selectedSlugs.length >= 2
                ? `Compare ${selectedSlugs.length} Models →`
                : 'Compare Models →'}
            </button>
          </div>
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3" aria-label="Ranking evidence overview">
        {overview.map(({ label, value, model, unit }) => (
          <div key={label} className="pb-panel min-w-0 space-y-1.5 p-4">
            <dt className="text-xs font-medium text-[var(--pb-ink-muted)]">{label}</dt>
            <dd className="pb-mono text-xl font-semibold">
              {value ?? 'Unavailable'} {value !== undefined && unit && <span className="text-xs">{unit}</span>}
            </dd>
            {model && (
              <dd className="text-xs">
                <Link prefetch={false} href={`/models/${model.slug}`} className="text-[var(--pb-accent-text)] hover:underline">
                  {model.name}
                </Link>
                {unit === 'tok/s' && <span className="text-[var(--pb-ink-muted)]"> · {model.activeHost}</span>}
              </dd>
            )}
          </div>
        ))}
      </dl>

      {/* Compare Queue Banner when models are selected */}
      {selectedSlugs.length > 0 ? (
        <div className="rounded-2xl border border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[var(--pb-accent-text)]">
              Compare Queue ({selectedSlugs.length}/4):
            </span>
            {selectedSlugs.map((slug) => {
              const found = enrichedModels.find((m) => m.slug === slug);
              return (
                <span
                  key={slug}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pb-surface)] px-3 py-1 font-semibold text-[var(--pb-ink)] ring-1 ring-[var(--pb-accent-border)]"
                >
                  <span>{found?.name || slug}</span>
                  <button
                    type="button"
                    onClick={() => toggleSelectionOnly(slug)}
                    aria-label={`Remove ${found?.name || slug}`}
                    className="text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)] cursor-pointer"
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
              className="font-semibold text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)] cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => navigateToCompare(selectedSlugs)}
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[var(--pb-accent)] px-3.5 font-bold text-white hover:bg-[var(--pb-accent-hover)] transition-colors cursor-pointer"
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
        className="pb-panel min-w-0"
      >
        {/* Modality filter: a wrapped button group (not tablist — filtering
            does not swap tab panels, so role=tab would be incorrect ARIA). */}
        <div
          role="group"
          aria-label="Filter models by modality"
          className="flex flex-wrap gap-2 border-b border-[var(--pb-border)] px-4 py-3"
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
                  if (modality !== 'text' && modality !== 'all' &&
                      (sortBy === 'value' || sortBy === 'speed' || sortBy === 'context' || sortBy === 'elo')) {
                    setSortBy('score');
                    setSortDir('desc');
                  }
                  setCurrentPage(1);
                }}
                className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                  active
                    ? 'border border-[var(--pb-accent)] bg-[var(--pb-accent)] text-white'
                    : 'border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink)] hover:border-[var(--pb-accent)] hover:text-[var(--pb-accent-text)]'
                }`}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--pb-border)] px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {/* Intelligent Search Box */}
            <div className="relative w-full sm:w-64 lg:w-72">
              <Search className="w-4 h-4 text-[var(--pb-ink-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search models..."
                aria-label="Search models intelligently"
                className="min-h-[40px] w-full rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] pl-9 pr-8 text-xs font-medium text-[var(--pb-ink)] placeholder:text-[var(--pb-ink-muted)] focus:border-[var(--pb-border-strong)] focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  aria-label="Clear model search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            {/* All Providers Dropdown */}
            <div className="relative inline-flex items-center">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] pointer-events-none absolute left-3" />
              <select
                value={providerFilter}
                onChange={(e) => {
                  setProviderFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by provider"
                className="min-h-[40px] appearance-none rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] pl-8 pr-7 text-xs font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)] focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Providers</option>
                {providersWithCounts.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.count})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] pointer-events-none absolute right-2.5" />
            </div>

            {/* License Dropdown */}
            <div className="relative inline-flex items-center">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] pointer-events-none absolute left-3" />
              <select
                value={licenseFilter}
                onChange={(e) => {
                  setLicenseFilter(e.target.value as typeof licenseFilter);
                  setCurrentPage(1);
                }}
                aria-label="Filter by license"
                className="min-h-[40px] appearance-none rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] pl-8 pr-7 text-xs font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)] focus:outline-none cursor-pointer"
              >
                <option value="ALL">All weight access</option>
                <option value="Unknown">Weight access unknown</option>
                <option value="Closed">License: Closed</option>
                <option value="Open Weight">License: Open Weight</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] pointer-events-none absolute right-2.5" />
            </div>

            {/* Task Dropdown */}
            <div className="relative inline-flex items-center">
              <FileText className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] pointer-events-none absolute left-3" />
              <select
                value={taskFilter}
                onChange={(e) => {
                  setTaskFilter(e.target.value as TaskFilter);
                  setCurrentPage(1);
                }}
                aria-label="Filter by task"
                className="min-h-[40px] appearance-none rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] pl-8 pr-7 text-xs font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)] focus:outline-none cursor-pointer"
              >
                <option value="ALL">Task: All</option>
                <option value="Coding">Task: Coding benchmark</option>
                <option value="Reasoning">Task: Reasoning benchmark</option>
                <option value="Long Context">Task: Long Context (256K+)</option>
                <option value="Budget">Task: Budget (≤$2/1M output)</option>
                <option value="Real-Time">Task: Fast (150+ tok/s)</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] pointer-events-none absolute right-2.5" />
            </div>

            {/* Columns Popover */}
            <div ref={columnsMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setColumnsOpen((prev) => !prev)}
                aria-expanded={columnsOpen}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] px-3 text-xs font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)] cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5 text-[var(--pb-ink-muted)]" />
                <span>Columns</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)]" />
              </button>

              {columnsOpen ? (
                <div className="absolute left-0 z-40 mt-1.5 w-56 rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-3 shadow-xl space-y-2 text-xs">
                  <div className="font-bold text-[var(--pb-ink)] pb-1 border-b border-[var(--pb-border)]">
                    Extra Columns &amp; Status
                  </div>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-[var(--pb-ink-muted)]">Context Window</span>
                    <input
                      type="checkbox"
                      checked={visibleCols.context}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, context: e.target.checked }))
                      }
                      className="rounded border-[var(--pb-border-strong)] text-[var(--pb-accent-text)]"
                    />
                  </label>
                  {hasAnyElo ? (
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[var(--pb-ink-muted)]">Arena Elo Rating</span>
                      <input
                        type="checkbox"
                        checked={visibleCols.elo}
                        onChange={(e) =>
                          setVisibleCols((prev) => ({ ...prev, elo: e.target.checked }))
                        }
                        className="rounded border-[var(--pb-border-strong)] text-[var(--pb-accent-text)]"
                      />
                    </label>
                  ) : null}
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-[var(--pb-ink-muted)]">Provenance &amp; SLA Badges</span>
                    <input
                      type="checkbox"
                      checked={visibleCols.badges}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, badges: e.target.checked }))
                      }
                      className="rounded border-[var(--pb-border-strong)] text-[var(--pb-accent-text)]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-[var(--pb-ink-muted)]">Cost Breakdown (cached / batch)</span>
                    <input
                      type="checkbox"
                      checked={visibleCols.breakdown}
                      onChange={(e) =>
                        setVisibleCols((prev) => ({ ...prev, breakdown: e.target.checked }))
                      }
                      className="rounded border-[var(--pb-border-strong)] text-[var(--pb-accent-text)]"
                    />
                  </label>
                  <div className="pt-1 border-t border-[var(--pb-border)] space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[var(--pb-ink-muted)]">
                      Evidence Filter
                    </span>
                    <select
                      value={evidenceFilter}
                      onChange={(e) => {
                        setEvidenceFilter(e.target.value as typeof evidenceFilter);
                        setCurrentPage(1);
                      }}
                      className="w-full rounded-lg border border-[var(--pb-border)] px-2 py-1 text-xs font-medium text-[var(--pb-ink)]"
                    >
                      <option value="ALL">All Evidence</option>
                      <option value="Verified">Verified Only</option>
                      <option value="Estimated">Estimated</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[var(--pb-ink-muted)]">
                      Lifecycle Filter
                    </span>
                    <select
                      value={lifecycleFilter}
                      onChange={(e) => {
                        setLifecycleFilter(e.target.value as typeof lifecycleFilter);
                        setCurrentPage(1);
                      }}
                      className="w-full rounded-lg border border-[var(--pb-border)] px-2 py-1 text-xs font-medium text-[var(--pb-ink)]"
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
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pb-ink-muted)]">
            <span>Sort</span>
            <select
              value={sortBy}
              onChange={(event) => {
                const key = event.target.value as SortKey;
                setSortBy(key);
                setSortDir(key === 'inputPrice' || key === 'outputPrice' ? 'asc' : 'desc');
                setCurrentPage(1);
              }}
              aria-label="Sort leaderboard"
              className="min-h-[40px] rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] px-2.5 font-semibold text-[var(--pb-ink)]"
            >
              <option value="score">Benchmark score</option>
              {showTextMetrics && <option value="value">Score per dollar</option>}
              <option value="inputPrice">Input price</option>
              <option value="outputPrice">Output price</option>
              {showTextMetrics && <option value="speed">Throughput</option>}
              {showTextMetrics && <option value="context">Context length</option>}
              {showTextMetrics && <option value="elo">Arena Elo</option>}
              <option value="community">Community Top</option>
            </select>
          </label>

          <label className="inline-flex min-h-10 items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={verifiedBenchmarksOnly}
              className="accent-[var(--pb-accent)]"
              onChange={(event) => {
                setVerifiedBenchmarksOnly(event.target.checked);
                setCurrentPage(1);
              }}
            />
            Verified benchmarks only
          </label>
          {/* Reset Button */}
          <button
            type="button"
            onClick={resetAllFilters}
            disabled={!hasActiveFilters && sortBy === 'score' && sortDir === 'desc'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] px-3.5 text-xs font-semibold text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)] hover:text-[var(--pb-ink)] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[var(--pb-ink-muted)]" />
            <span>Reset</span>
          </button>
        </div>

        {/* Empty State */}
        {filteredAndSorted.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--pb-ink)]">
              {verifiedBenchmarksOnly
                ? 'No verified benchmark scores match these filters.'
                : 'No models match your current search or filter combination.'}
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--pb-accent)] px-5 text-xs font-semibold text-white hover:bg-[var(--pb-accent-hover)] cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table matching screenshot */}
            <div className="hidden md:block pb-scroll-x" role="region" aria-label="Leaderboard results" tabIndex={0}>
              <table className="w-full min-w-[920px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-xs font-semibold text-[var(--pb-ink-muted)]">
                    <th className="py-3.5 pl-6 pr-3 w-16 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('score')}
                        className="inline-flex items-center gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                      >
                        <span>Rank</span>
                        <ChevronsUpDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)]" />
                      </button>
                    </th>
                    <th className="py-3.5 px-3 min-w-[180px]">Model Name</th>
                    <th className="py-3.5 px-3 min-w-[155px]">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('score')}
                        className="inline-flex items-center gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                      >
                        <span>{scoreLabel} score</span>
                        <ChevronsUpDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)]" />
                      </button>
                    </th>
                    {showTextMetrics ? (
                      <th className="py-3.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortToggle('value')}
                          className="inline-flex items-center gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                        >
                          <span>Score/$</span>
                        </button>
                      </th>
                    ) : null}
                    {visibleCols.context && showTextMetrics ? (
                      <th className="py-3.5 px-3 whitespace-nowrap">Context</th>
                    ) : null}
                    <th className="py-3.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('inputPrice')}
                        className="inline-flex items-center justify-end gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                      >
                        <span>Input Price</span>
                      </button>
                    </th>
                    <th className="py-3.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('outputPrice')}
                        className="inline-flex items-center justify-end gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                      >
                        <span>Output Price</span>
                      </button>
                    </th>
                    {visibleCols.elo && hasAnyElo ? (
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortToggle('elo')}
                          className="inline-flex items-center justify-end gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                        >
                          <span>Elo</span>
                        </button>
                      </th>
                    ) : null}
                    {showTextMetrics ? (
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortToggle('speed')}
                          className="inline-flex items-center justify-end gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                        >
                          <span>Speed (tok/s)</span>
                        </button>
                      </th>
                    ) : null}
                    <th className="py-3.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('community')}
                        className="inline-flex items-center justify-end gap-1 hover:text-[var(--pb-ink)] cursor-pointer"
                      >
                        <span>Community</span>
                        <ChevronsUpDown className="w-3.5 h-3.5 text-[var(--pb-ink-muted)]" />
                      </button>
                    </th>
                    {visibleCols.breakdown ? (
                      <th className="py-3.5 px-3 whitespace-nowrap">Cached / Batch</th>
                    ) : null}
                    <th className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pb-border)] text-sm">
                  {paginatedModels.map((m) => {
                    const { dynamicRank } = m;
                    const scorePct =
                      typeof m.score === 'number'
                        ? Math.max(0, Math.min(100, (m.score / maxScore) * 100))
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
                          isSelected ? 'bg-[var(--pb-accent-soft)]' : 'hover:bg-[var(--pb-surface-subtle)]'
                        }`}
                      >
                        <td className="py-4 pl-6 pr-3 font-mono text-xs font-bold text-[var(--pb-ink)]">
                          #{dynamicRank}
                        </td>

                        <td className="py-4 px-3">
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
                                  className="text-sm font-bold text-[var(--pb-ink)] group-hover/row:text-[var(--pb-accent-text)] transition-colors"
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
                                        ? 'bg-[var(--pb-accent-soft)] text-[var(--pb-accent-text)] ring-1 ring-[var(--pb-accent-border)]'
                                        : 'bg-[var(--pb-estimated-soft)] text-[var(--pb-estimated)] ring-1 ring-amber-300'
                                    }`}
                                  >
                                    {m.evidenceNorm}
                                  </span>
                                  <span
                                    data-tooltip="evidence" aria-hidden="true"
                                    className="pointer-events-none opacity-0 group-hover/ev:opacity-100 group-focus-within/ev:opacity-100 transition-opacity absolute left-0 bottom-full mb-2 z-40 w-60 rounded-xl bg-[var(--pb-surface)] border border-[var(--pb-border-strong)] p-3 text-left shadow-xl"
                                  >
                                    <span className="block text-xs font-bold text-[var(--pb-verified)]">
                                      {evInfo.title}
                                    </span>
                                    <span className="mt-1 block text-[11px] text-[var(--pb-ink)]">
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
                                    className="pointer-events-none opacity-0 group-hover/lc:opacity-100 group-focus-within/lc:opacity-100 transition-opacity absolute left-0 bottom-full mb-2 z-40 w-60 rounded-xl bg-[var(--pb-surface)] border border-[var(--pb-border-strong)] p-3 text-left shadow-xl"
                                  >
                                    <span className="block text-xs font-bold text-sky-300">
                                      {lcInfo.title}
                                    </span>
                                    <span className="mt-1 block text-[11px] text-[var(--pb-ink)]">
                                      {lcInfo.meaning}
                                    </span>
                                  </span>
                                </span>

                                <span className="relative inline-flex items-center group/lic">
                                  <span tabIndex={0}
                                    aria-label={"License: " + licInfo.title + ". " + licInfo.meaning}
                                    className="rounded-md bg-[var(--pb-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--pb-ink-muted)] cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600">
                                    {m.licenseNorm}
                                  </span>
                                  <span
                                    data-tooltip="license" aria-hidden="true"
                                    className="pointer-events-none opacity-0 group-hover/lic:opacity-100 group-focus-within/lic:opacity-100 transition-opacity absolute left-0 bottom-full mb-2 z-40 w-60 rounded-xl bg-[var(--pb-surface)] border border-[var(--pb-border-strong)] p-3 text-left shadow-xl"
                                  >
                                    <span className="block text-xs font-bold text-[var(--pb-estimated)]">
                                      {licInfo.title}
                                    </span>
                                    <span className="mt-1 block text-[11px] text-[var(--pb-ink)]">
                                      {licInfo.meaning}
                                    </span>
                                  </span>
                                </span>
                                  </>
                                ) : null}
                              </div>
                              <div className="text-xs text-[var(--pb-ink-muted)] mt-0.5">{m.provider}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-3">
                          {typeof m.score === 'number' ? (
                            <div className="flex items-center gap-3">
                              <div aria-hidden="true" className="h-2 w-20 overflow-hidden rounded-full bg-[var(--pb-surface-subtle)]">
                                <div
                                  className="h-full rounded-full bg-[var(--pb-chart-1)] motion-safe:transition-[width] motion-safe:duration-500"
                                  style={{ width: `${scorePct}%` }}
                                />
                              </div>
                              <span className="font-mono text-xs font-bold text-[var(--pb-ink)]">
                                {m.score.toFixed(1)}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full bg-[var(--pb-estimated-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--pb-estimated)] ring-1 ring-[var(--pb-estimated-border)]">
                              Unbenchmarked
                            </span>
                          )}
                          {m.score !== null && <p className="mt-1 text-[11px]"><BenchmarkEvidence model={m} /></p>}
                        </td>

                        {showTextMetrics ? (
                          <td className="py-4 px-3 whitespace-nowrap">
                            {m.scorePerDollar !== null ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--pb-accent-soft)] px-3 py-1 font-mono text-xs font-bold text-[var(--pb-accent-text)] ring-1 ring-[var(--pb-accent-border)]">
                                {m.scorePerDollar.toFixed(1)} pts/$
                              </span>
                            ) : (
                              <span className="font-mono text-xs text-[var(--pb-ink-muted)]">—</span>
                            )}
                          </td>
                        ) : null}

                        {visibleCols.context && showTextMetrics ? (
                          <td className="py-4 px-3 font-mono text-xs font-semibold text-[var(--pb-ink-muted)] whitespace-nowrap">
                            {m.contextWindow || '—'}
                          </td>
                        ) : null}

                        <td className="py-4 px-3 text-right font-mono text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                          <div>{formatTokenPrice(m.inputPer1M)}</div>
                          <div className="font-sans text-[9px] font-normal text-[var(--pb-ink-muted)]">
                            {pricingUnitLabel(m.pricingUnit)}
                          </div>
                        </td>

                        <td className="py-4 px-3 text-right font-mono text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                          <div>{formatTokenPrice(m.outputPer1M)}</div>
                          <div className="font-sans text-[9px] font-normal text-[var(--pb-ink-muted)]">
                            {pricingUnitLabel(m.pricingUnit)}
                          </div>
                          {m.isCheapestThirdParty && m.savingsPercent > 0 ? (
                            <div className="font-sans text-[10px] font-semibold text-[var(--pb-accent-text)]">
                              -{m.savingsPercent}% via {m.activeHost}
                            </div>
                          ) : null}
                        </td>

                        {visibleCols.elo && hasAnyElo ? (
                          <td className="py-4 px-3 text-right font-mono text-xs font-semibold text-[var(--pb-ink-muted)] whitespace-nowrap">
                            {typeof m.elo === 'number' ? m.elo : '—'}
                          </td>
                        ) : null}

                        {showTextMetrics ? (
                          <td className="py-4 px-3 text-right font-mono text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                            {typeof m.tokPerSec === 'number' ? `${m.tokPerSec.toLocaleString('en-US')} tok/s` : '—'}
                          </td>
                        ) : null}

                        <td className="py-4 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleVote(m.slug)}
                            aria-pressed={votedSlugs.has(m.slug)}
                            aria-label={`Upvote ${m.name} (${(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')} community votes)`}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 font-mono text-xs font-bold tabular-nums transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                              votedSlugs.has(m.slug)
                                ? 'border-[var(--pb-accent)] bg-[var(--pb-accent)] text-white'
                                : 'border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink)] hover:border-[var(--pb-accent)] hover:text-[var(--pb-accent-text)]'
                            }`}
                          >
                            ▲ {(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')}
                          </button>
                        </td>

                        {visibleCols.breakdown ? (
                          <td className="py-4 px-3 font-mono text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                            <div>Cache read {formatTokenPrice(m.cachedInputPer1M)}</div>
                            <div className="font-sans text-[10px] font-normal text-[var(--pb-ink-muted)]">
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
                            className={`inline-flex min-h-[44px] items-center rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                              isCompareAnchor
                                ? 'border-amber-700 bg-amber-100 text-[var(--pb-estimated)]'
                                : isSelected
                                ? 'border-[var(--pb-accent)] bg-[var(--pb-accent)] text-white'
                                : 'border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink)] hover:border-[var(--pb-accent)] hover:bg-[var(--pb-surface-subtle)]'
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
            <div className="md:hidden divide-y divide-[var(--pb-border)]">
              {paginatedModels.map((m) => {
                const { dynamicRank } = m;
                const isSelected = selectedSlugs.includes(m.slug);
                return (
                  <article
                    key={m.slug}
                    className={`p-4 space-y-3 ${isSelected ? 'bg-[var(--pb-accent-soft)]' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--pb-ink-muted)]">
                            #{dynamicRank}
                          </span>
                          <Link prefetch={false}
                            href={`/models/${m.slug}`}
                            className="text-sm font-bold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] truncate"
                          >
                            {m.name}
                          </Link>
                        </div>
                        <div className="text-xs text-[var(--pb-ink-muted)]">
                          {m.provider} · {m.licenseNorm} · {m.lifecycleNorm}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-base font-extrabold text-[var(--pb-ink)]">
                          {typeof m.score === 'number' ? (
                            m.score.toFixed(1)
                          ) : (
                            <span className="rounded-full bg-[var(--pb-estimated-soft)] px-2 py-1 text-[10px] font-bold text-[var(--pb-estimated)]">
                              Unbenchmarked
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-semibold text-[var(--pb-ink-muted)] uppercase">
                          Score
                        </div>
                      </div>
                    </div>

                    {m.score !== null && <p className="text-[11px]"><BenchmarkEvidence model={m} /></p>}
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--pb-surface-subtle)] p-2.5 text-xs">
                      <div>
                        <div className="text-[10px] text-[var(--pb-ink-muted)]">Efficiency</div>
                        <div className="font-mono font-bold text-[var(--pb-accent-text)] mt-0.5">
                          {m.scorePerDollar !== null ? `${m.scorePerDollar.toFixed(1)} pts/$` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--pb-ink-muted)]">
                          In / Out ({pricingUnitLabel(m.pricingUnit)})
                        </div>
                        <div className="font-mono font-bold text-[var(--pb-ink)] mt-0.5">
                          {formatTokenPrice(m.inputPer1M)} / {formatTokenPrice(m.outputPer1M)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--pb-ink-muted)]">Speed</div>
                        <div className="font-mono font-bold text-[var(--pb-ink)] mt-0.5">
                          {typeof m.tokPerSec === 'number' ? `${m.tokPerSec.toLocaleString('en-US')} tok/s` : '—'}
                        </div>
                      </div>
                    </div>

                    <p className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--pb-ink-muted)]">Community votes</span>
                      <button
                        type="button"
                        onClick={() => toggleVote(m.slug)}
                        aria-pressed={votedSlugs.has(m.slug)}
                        aria-label={`Upvote ${m.name} (${(liveVoteCounts[m.slug] ?? initialVotes[m.slug] ?? 0).toLocaleString('en-US')} community votes)`}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 font-mono text-xs font-bold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                          votedSlugs.has(m.slug)
                            ? 'border-[var(--pb-accent)] bg-[var(--pb-accent)] text-white'
                            : 'border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink)]'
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
                        className={`min-h-[44px] flex-1 rounded-full border font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                          isSelected
                            ? 'border-[var(--pb-accent)] bg-[var(--pb-accent)] text-white'
                            : 'border-[var(--pb-border)] bg-[var(--pb-surface)] text-[var(--pb-ink)]'
                        }`}
                      >
                        {isSelected ? '✓ In Compare' : '+ Compare'}
                      </button>
                      <Link prefetch={false}
                        href={`/models/${m.slug}`}
                        className="min-h-[40px] flex-1 inline-flex items-center justify-center rounded-full border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] font-semibold text-[var(--pb-ink)]"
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
        <div className="flex flex-col justify-between gap-3 border-t border-[var(--pb-border)] px-1 py-3.5 text-xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-[var(--pb-ink-muted)]">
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
                  className="min-h-[40px] rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface)] px-2.5 font-semibold text-[var(--pb-ink)]"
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
              Page <strong className="text-[var(--pb-ink)]">{safePage}</strong> of{' '}
              <strong className="text-[var(--pb-ink)]">{totalPages}</strong> ({filteredAndSorted.length}{' '}
              models)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="min-h-[40px] rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface)] px-3.5 font-semibold text-[var(--pb-ink)] disabled:opacity-40 hover:bg-[var(--pb-surface-subtle)] cursor-pointer"
            >
              ← Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[40px] rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface)] px-3.5 font-semibold text-[var(--pb-ink)] disabled:opacity-40 hover:bg-[var(--pb-surface-subtle)] cursor-pointer"
            >
              Next →
            </button>
          </div>
        </div>
      ) : null}

      {/* Sticky Mobile Compare Bar */}
      {selectedSlugs.length > 0 ? (
        <div className="md:hidden fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 rounded-2xl border border-[var(--pb-accent-border)] bg-[var(--pb-surface)] px-3 py-2 shadow-xl backdrop-blur-xs flex items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-bold text-[var(--pb-verified)]">{selectedSlugs.length} selected</span>
            <span className="text-[var(--pb-ink-muted)]"> (up to 4)</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setSelectedSlugs([]);
                setQuickCompareBase(null);
              }}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2.5 text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)]"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => navigateToCompare(selectedSlugs)}
              className="pb-btn-primary pb-btn-sm"
            >
              Compare →
            </button>
          </div>
        </div>
      ) : null}

      {/* 5. Methodology, definitions & provenance overview */}
      <footer
        data-key-facts="true"
        className="space-y-4 border-t border-[var(--pb-border)] pt-5 text-xs leading-relaxed text-[var(--pb-ink-muted)]"
      >
        <div className="space-y-1">
          <h2 className="text-sm font-extrabold text-[var(--pb-ink)]">
            Leaderboard Methodology, Definitions &amp; Citation Standard
          </h2>
          <p>
            PromptBill (
            <a
              href="https://promptbill.online/leaderboard"
              className="font-semibold text-[var(--pb-accent-text)] underline"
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
          <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-1">
            <dt className="font-bold text-[var(--pb-ink)]">Score/$ Efficiency Formula</dt>
            <dd>
              Calculated as{' '}
              <code className="font-mono text-[var(--pb-ink)]">
                {scoreLabel} score ÷ cost of 1,000 calls
              </code>
              . Each call uses 3,500 input and 500 output tokens at standard rates. Free or incomplete quotes have no ratio.
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-1">
            <dt className="font-bold text-[var(--pb-ink)]">Provenance &amp; SLA Lifecycle</dt>
            <dd>
              <strong>Verified</strong> requires verified base pricing and composite benchmark records.{' '}
              <strong>Estimated</strong> means at least one record lacks verification. Endpoint rates and speeds can have different sources.{' '}
              <strong>Active</strong> denotes production GA endpoints, distinguishing them from{' '}
              <strong>Preview</strong>, <strong>Legacy</strong>, or <strong>Deprecated</strong> IDs.
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-1">
            <dt className="font-bold text-[var(--pb-ink)]">Hosting &amp; Licensing</dt>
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
