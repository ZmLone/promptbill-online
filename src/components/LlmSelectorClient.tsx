'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Award,
  TrendingUp,
  Zap,
  SlidersHorizontal,
  ArrowRight,
  CheckSquare,
  Square,
  Scale,
  DollarSign,
  AlertTriangle,
  Info,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { formatCurrency } from '../lib/pricingEngine';
import type { LlmSelectorModel } from '../lib/llmSelectorData';
import {
  DEFAULT_SELECTOR_REQUIREMENTS,
  evaluateLlmSelector,
  type SelectorLicenseConstraint,
  type SelectorLifecyclePolicy,
  type SelectorPrimaryUseCase,
  type SelectorRequiredCapability,
  type SelectorRequirements,
  type SelectorSortMode,
} from '../lib/llmSelectorEngine';
import {
  formatLicenseCategoryLabel,
  formatLifecycleLabel,
  getCompatibleCalculatorLinksForDiscovery,
  type InputModalityFilterKey,
  type OutputModalityFilterKey,
} from '../lib/discoveryFoundation';
import { CANONICAL_USE_CASE_IDS, CANONICAL_USE_CASE_METADATA } from '../lib/modelUseCases';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import { ModelStatusBadge } from './ModelStatusBadge';
import CalculatorActionBar from './CalculatorActionBar';
import {
  LLM_SELECTOR_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
  type LlmSelectorShareInputs,
} from '../lib/calculatorShare';

interface LlmSelectorClientProps {
  models: readonly LlmSelectorModel[];
}

type TokenMixPreset = 'standard' | 'short' | 'long' | 'generation' | 'custom';

const MIX_PRESETS: Record<Exclude<TokenMixPreset, 'custom'>, { label: string; input: number; output: number }> = {
  short: { label: 'Chat · 500 in / 100 out', input: 500, output: 100 },
  standard: { label: 'Standard · 3,500 in / 500 out', input: 3_500, output: 500 },
  long: { label: 'Documents · 32K in / 500 out', input: 32_000, output: 500 },
  generation: { label: 'Writing · 500 in / 3K out', input: 500, output: 3_000 },
};

const INPUT_OPTIONS: { key: InputModalityFilterKey; label: string }[] = [
  { key: 'text', label: 'Text' },
  { key: 'image', label: 'Image' },
  { key: 'video', label: 'Video' },
  { key: 'audio', label: 'Audio / Speech' },
];

const OUTPUT_OPTIONS: { key: OutputModalityFilterKey; label: string }[] = [
  { key: 'text', label: 'Text' },
  { key: 'image', label: 'Image' },
  { key: 'video', label: 'Video' },
  { key: 'audio', label: 'Audio / Speech' },
  { key: 'embedding', label: 'Embeddings' },
];

const CAPABILITY_OPTIONS: { key: SelectorRequiredCapability; label: string }[] = [
  { key: 'tools', label: 'Tool Calling' },
  { key: 'structuredOutput', label: 'Structured Output' },
  { key: 'reasoning', label: 'Reasoning' },
  { key: 'caching', label: 'Prompt Caching' },
  { key: 'batch', label: 'Batch API' },
];

const QUICK_USE_CASES: { id: SelectorPrimaryUseCase; label: string }[] = [
  { id: 'all', label: 'All Workloads' },
  { id: 'coding', label: 'Coding' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'agents', label: 'Agents' },
  { id: 'rag', label: 'RAG' },
  { id: 'classification', label: 'Classification' },
  { id: 'extraction', label: 'Extraction' },
  { id: 'long_context', label: 'Long Context' },
  { id: 'fast', label: 'Fast (150+ tok/s)' },
];

function fmtNum(val: number | null, digits = 1): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : 'N/A';
}

function fmtPrice(val: number | null, isFree = false): string {
  if (val === 0 && isFree) return '$0 (Free)';
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

const subscribeOnce = () => () => {};

export const LlmSelectorClient: React.FC<LlmSelectorClientProps> = ({ models }) => {
  const hydrated = React.useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [search] = useState(() => (typeof window === 'undefined' ? '' : window.location.search));
  const query = hydrated ? search : '';
  return <SelectorForm key={query} models={models} query={query} />;
};

function parseExtendedSelectorQuery(
  query: string,
  validLabs: ReadonlySet<string>,
  validHosts: ReadonlySet<string>,
): {
  initial: SelectorRequirements;
  mix: TokenMixPreset;
  notice: string | null;
} {
  if (!query) {
    return {
      initial: { ...DEFAULT_SELECTOR_REQUIREMENTS },
      mix: 'standard',
      notice: null,
    };
  }

  // First parse legacy backward-compatible params via LLM_SELECTOR_PARAM_SCHEMA
  const legacyDefaults: LlmSelectorShareInputs = {
    goal: 'all',
    maxOutputPrice: 40,
    minScore: 0,
    openWeightOnly: false,
    sortMode: 'best',
    monthlyCallsPreset: 50_000,
    mix: 'standard',
  };
  const legacyParsed = parseCalculatorParams<LlmSelectorShareInputs>(
    query,
    LLM_SELECTOR_PARAM_SCHEMA,
    legacyDefaults,
  );

  const params = new URLSearchParams(query);
  const ignored: string[] = [];

  if (legacyParsed.ignoredInvalidParams.includes('__query__')) {
    return {
      initial: { ...DEFAULT_SELECTOR_REQUIREMENTS },
      mix: 'standard',
      notice: 'Shared URL parameters were too long or malformed; using default filters.',
    };
  }

  const req: SelectorRequirements = {
    ...DEFAULT_SELECTOR_REQUIREMENTS,
    requiredInputs: [...DEFAULT_SELECTOR_REQUIREMENTS.requiredInputs],
    requiredOutputs: [...DEFAULT_SELECTOR_REQUIREMENTS.requiredOutputs],
    requiredCapabilities: [],
  };

  // Use-case: support canonical IDs + legacy `task`
  const rawTask = params.get('task')?.trim();
  if (rawTask) {
    const validUseCases = new Set<string>(['all', 'fast', ...CANONICAL_USE_CASE_IDS]);
    if (validUseCases.has(rawTask)) {
      req.useCase = rawTask as SelectorPrimaryUseCase;
    } else {
      ignored.push('task');
    }
  }

  // Mix & custom token assumptions
  let mix: TokenMixPreset = legacyParsed.inputs.mix;
  const preset = MIX_PRESETS[mix];
  req.inputTokensPerCall = preset.input;
  req.outputTokensPerCall = preset.output;

  const rawInTok = params.get('inTok');
  const rawOutTok = params.get('outTok');
  if (rawInTok !== null || rawOutTok !== null) {
    const inVal = Number(rawInTok ?? req.inputTokensPerCall);
    const outVal = Number(rawOutTok ?? req.outputTokensPerCall);
    if (Number.isFinite(inVal) && inVal >= 0 && inVal <= 2_000_000 && Number.isFinite(outVal) && outVal >= 0 && outVal <= 500_000) {
      req.inputTokensPerCall = Math.round(inVal);
      req.outputTokensPerCall = Math.round(outVal);
      mix = 'custom';
    } else {
      ignored.push('inTok/outTok');
    }
  }

  // Monthly calls volume (support both legacy `budget` calls preset and `calls`)
  const rawCalls = params.get('calls');
  if (rawCalls !== null) {
    const c = Number(rawCalls);
    if (Number.isFinite(c) && c >= 0 && c <= 50_000_000) {
      req.monthlyCalls = Math.round(c);
    } else {
      ignored.push('calls');
    }
  } else if (params.has('budget')) {
    req.monthlyCalls = legacyParsed.inputs.monthlyCallsPreset;
  }

  // Max monthly USD budget
  const rawMaxBudget = params.get('maxBudget');
  if (rawMaxBudget !== null && rawMaxBudget.trim() !== '') {
    const b = Number(rawMaxBudget);
    if (Number.isFinite(b) && b >= 0 && b <= 10_000_000) {
      req.maxMonthlyBudgetUsd = b;
    } else {
      ignored.push('maxBudget');
    }
  }

  // Max output price
  if (params.has('maxPrice')) {
    const rawP = params.get('maxPrice');
    if (rawP === 'any') {
      req.maxOutputPricePer1M = null;
    } else {
      const p = Number(rawP);
      if (Number.isFinite(p) && p >= 0 && p <= 500) {
        req.maxOutputPricePer1M = p;
      } else {
        ignored.push('maxPrice');
      }
    }
  }

  // Min score
  if (params.has('minScore')) {
    if (!legacyParsed.ignoredInvalidParams.includes('minScore')) {
      req.minScore = legacyParsed.inputs.minScore;
    } else {
      ignored.push('minScore');
    }
  }

  // Min context
  const rawMinCtx = params.get('minCtx');
  if (rawMinCtx !== null) {
    const c = Number(rawMinCtx);
    if (Number.isFinite(c) && c >= 0 && c <= 10_000_000) {
      req.minContextTokens = Math.round(c);
    } else {
      ignored.push('minCtx');
    }
  }

  // Cache & Batch %
  const rawCache = params.get('cache');
  if (rawCache !== null) {
    const v = Number(rawCache);
    if (Number.isFinite(v) && v >= 0 && v <= 100) req.cacheHitPercent = v;
    else ignored.push('cache');
  }
  const rawBatch = params.get('batch');
  if (rawBatch !== null) {
    const v = Number(rawBatch);
    if (Number.isFinite(v) && v >= 0 && v <= 100) req.batchPercent = v;
    else ignored.push('batch');
  }

  // Required inputs/outputs/capabilities
  const rawInputs = params.get('in');
  if (rawInputs !== null) {
    const valid = new Set<string>(['text', 'image', 'video', 'audio']);
    const list = rawInputs.split(',').map((s) => s.trim()).filter(Boolean);
    const parsed = list.filter((s) => valid.has(s)) as InputModalityFilterKey[];
    if (parsed.length !== list.length) ignored.push('in');
    req.requiredInputs = parsed;
  }
  const rawOutputs = params.get('out');
  if (rawOutputs !== null) {
    const valid = new Set<string>(['text', 'image', 'video', 'audio', 'embedding']);
    const list = rawOutputs.split(',').map((s) => s.trim()).filter(Boolean);
    const parsed = list.filter((s) => valid.has(s)) as OutputModalityFilterKey[];
    if (parsed.length !== list.length) ignored.push('out');
    req.requiredOutputs = parsed;
  }
  const rawCaps = params.get('caps');
  if (rawCaps !== null) {
    const valid = new Set<string>(['tools', 'structuredOutput', 'reasoning', 'caching', 'batch']);
    const list = rawCaps.split(',').map((s) => s.trim()).filter(Boolean);
    const parsed = list.filter((s) => valid.has(s)) as SelectorRequiredCapability[];
    if (parsed.length !== list.length) ignored.push('caps');
    req.requiredCapabilities = parsed;
  }

  // License requirement (supports canonical `license` and legacy `openWeight=true`)
  const rawLic = params.get('license');
  if (rawLic) {
    const valid = new Set<string>(['any', 'open_any', 'open_permissive', 'self_host_permissive', 'self_host_any']);
    if (valid.has(rawLic)) req.licenseRequirement = rawLic as SelectorLicenseConstraint;
    else ignored.push('license');
  } else if (legacyParsed.inputs.openWeightOnly) {
    req.licenseRequirement = 'open_any';
  }

  // Lifecycle policy
  const rawLife = params.get('lifecycle');
  if (rawLife) {
    const valid = new Set<string>(['active_only', 'include_legacy', 'include_all_with_warnings']);
    if (valid.has(rawLife)) req.lifecyclePolicy = rawLife as SelectorLifecyclePolicy;
    else ignored.push('lifecycle');
  }

  // Endpoint mode
  const rawMode = params.get('mode');
  if (rawMode) {
    if (rawMode === 'cheapest' || rawMode === 'first-party' || rawMode === 'official') {
      req.endpointMode = rawMode === 'official' ? 'first-party' : rawMode;
    } else {
      ignored.push('mode');
    }
  }

  // Developer & host filters
  const rawDev = params.get('dev');
  if (rawDev && rawDev !== 'all') {
    if (validLabs.has(rawDev)) req.developerFilter = rawDev;
    else ignored.push('dev');
  }
  const rawHost = params.get('host');
  if (rawHost && rawHost !== 'all') {
    if (validHosts.has(rawHost)) req.servingHostFilter = rawHost;
    else ignored.push('host');
  }

  // Sort mode
  if (params.has('sort')) {
    if (!legacyParsed.ignoredInvalidParams.includes('sort')) {
      req.sortMode = legacyParsed.inputs.sortMode;
    } else {
      ignored.push('sort');
    }
  }

  const notice =
    ignored.length > 0
      ? `Ignored invalid URL parameter(s): ${Array.from(new Set(ignored)).join(', ')}.`
      : null;

  return { initial: req, mix, notice };
}

const SelectorForm: React.FC<LlmSelectorClientProps & { query: string }> = ({ models, query }) => {
  const router = useRouter();
  const hasUserInteracted = useRef<boolean>(false);

  const facets = useMemo(() => {
    const labsMap = new Map<string, string>();
    const hostsMap = new Map<string, string>();
    for (const m of models) {
      labsMap.set(m.providerSlug, m.provider);
      for (const h of m.servingHosts) {
        hostsMap.set(h.slug, h.name);
      }
    }
    const labs = Array.from(labsMap, ([slug, name]) => ({ slug, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const hosts = Array.from(hostsMap, ([slug, name]) => ({ slug, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    return {
      labs,
      hosts,
      labSet: new Set(labs.map((l) => l.slug)),
      hostSet: new Set(hosts.map((h) => h.slug)),
    };
  }, [models]);

  const parsedInit = useMemo(
    () => parseExtendedSelectorQuery(query, facets.labSet, facets.hostSet),
    [query, facets.labSet, facets.hostSet],
  );

  const [req, setReq] = useState<SelectorRequirements>(() => parsedInit.initial);
  const [mix, setMix] = useState<TokenMixPreset>(() => parsedInit.mix);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [showExclusions, setShowExclusions] = useState<boolean>(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const [visibleLimit, setVisibleLimit] = useState<number>(20);

  const updateReq = useCallback(
    (updater: (prev: SelectorRequirements) => SelectorRequirements) => {
      hasUserInteracted.current = true;
      setVisibleLimit(20);
      setReq(updater);
    },
    [],
  );

  const buildShareQueryParams = useCallback((): URLSearchParams => {
    const params = new URLSearchParams();
    if (req.useCase !== 'all') params.set('task', req.useCase);
    if (mix !== 'standard' && mix !== 'custom') params.set('mix', mix);
    if (mix === 'custom') {
      params.set('inTok', String(req.inputTokensPerCall));
      params.set('outTok', String(req.outputTokensPerCall));
    }
    if (req.monthlyCalls !== 50_000) params.set('calls', String(req.monthlyCalls));
    if (req.maxMonthlyBudgetUsd !== null) params.set('maxBudget', String(req.maxMonthlyBudgetUsd));
    if (req.maxOutputPricePer1M !== 40) {
      params.set('maxPrice', req.maxOutputPricePer1M === null ? 'any' : String(req.maxOutputPricePer1M));
    }
    if (req.minScore > 0) params.set('minScore', String(req.minScore));
    if (req.minContextTokens > 0) params.set('minCtx', String(req.minContextTokens));
    if (req.cacheHitPercent > 0) params.set('cache', String(req.cacheHitPercent));
    if (req.batchPercent > 0) params.set('batch', String(req.batchPercent));
    if (req.requiredInputs.join(',') !== 'text') params.set('in', req.requiredInputs.join(','));
    if (req.requiredOutputs.join(',') !== 'text') params.set('out', req.requiredOutputs.join(','));
    if (req.requiredCapabilities.length > 0) params.set('caps', req.requiredCapabilities.join(','));
    if (req.licenseRequirement !== 'any') params.set('license', req.licenseRequirement);
    if (req.lifecyclePolicy !== 'active_only') params.set('lifecycle', req.lifecyclePolicy);
    if (req.endpointMode !== 'cheapest') params.set('mode', req.endpointMode);
    if (req.developerFilter !== 'all') params.set('dev', req.developerFilter);
    if (req.servingHostFilter !== 'all') params.set('host', req.servingHostFilter);
    if (req.sortMode !== 'best') params.set('sort', req.sortMode);
    return params;
  }, [req, mix]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hasUserInteracted.current) return;
    const qs = buildShareQueryParams().toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [buildShareQueryParams]);

  const evaluation = useMemo(() => evaluateLlmSelector(models, req), [models, req]);
  const { recommendations, excluded, exclusionSummary, totalEvaluated } = evaluation;

  const spotlights = useMemo(() => {
    if (recommendations.length === 0) return [];
    const byScore = [...recommendations]
      .filter((r) => r.relevantBenchmark.score !== null)
      .sort((a, b) => (b.relevantBenchmark.score ?? -1) - (a.relevantBenchmark.score ?? -1))[0];
    const byValue = [...recommendations]
      .filter((r) => r.workloadValueScore !== null)
      .sort((a, b) => (b.workloadValueScore ?? -1) - (a.workloadValueScore ?? -1))[0];
    const byCost = [...recommendations]
      .filter((r) => r.endpoint.monthlyTotalCost !== null)
      .sort((a, b) => (a.endpoint.monthlyTotalCost ?? Infinity) - (b.endpoint.monthlyTotalCost ?? Infinity))[0];
    const bySpeed = [...recommendations]
      .filter((r) => r.endpoint.tokPerSec !== null)
      .sort((a, b) => (b.endpoint.tokPerSec ?? -1) - (a.endpoint.tokPerSec ?? -1))[0];

    const cards = [];
    if (byScore) {
      cards.push({
        badge: `Highest ${byScore.relevantBenchmark.label}`,
        icon: Award,
        accent: 'border-emerald-300 bg-emerald-50/70 text-emerald-950',
        badgeClass: 'bg-emerald-800 text-white',
        rec: byScore,
        note: `${fmtNum(byScore.relevantBenchmark.score)} (${byScore.model.benchmarkProvenance.status}) · ${fmtPrice(byScore.endpoint.monthlyTotalCost, byScore.endpoint.isFreeOffer)}/mo`,
      });
    }
    if (byValue) {
      cards.push({
        badge: 'Best Workload Value',
        icon: TrendingUp,
        accent: 'border-slate-300 bg-slate-50/80 text-slate-900',
        badgeClass: 'bg-slate-900 text-white',
        rec: byValue,
        note: `${fmtNum(byValue.workloadValueScore)} Score/$ · ${byValue.endpoint.host}`,
      });
    }
    if (byCost) {
      cards.push({
        badge: 'Lowest Est. Monthly Cost',
        icon: DollarSign,
        accent: 'border-teal-200 bg-teal-50/60 text-slate-900',
        badgeClass: 'bg-teal-800 text-white',
        rec: byCost,
        note: `${fmtPrice(byCost.endpoint.monthlyTotalCost, byCost.endpoint.isFreeOffer)}/mo via ${byCost.endpoint.host}`,
      });
    }
    if (bySpeed) {
      cards.push({
        badge: 'Fastest Measured Speed',
        icon: Zap,
        accent: 'border-sky-200 bg-sky-50/60 text-slate-900',
        badgeClass: 'bg-sky-800 text-white',
        rec: bySpeed,
        note: `${bySpeed.endpoint.tokPerSec?.toLocaleString('en-US')} tok/s (${bySpeed.model.speedProvenance.status})`,
      });
    }
    return cards;
  }, [recommendations]);

  const toggleCompare = (slug: string) => {
    setSelectedForCompare((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 6) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  const handleJumpToCompare = () => {
    if (selectedForCompare.length < 2) return;
    const params = new URLSearchParams();
    params.set('models', selectedForCompare.join(','));
    params.set('mode', req.endpointMode);
    if (req.monthlyCalls > 0) {
      params.set('workloadInput', String(req.monthlyCalls * req.inputTokensPerCall));
      params.set('workloadOutput', String(req.monthlyCalls * req.outputTokensPerCall));
    }
    router.push(`/compare?${params.toString()}`);
  };

  const activeModelSlug = selectedForCompare[0] ?? recommendations[0]?.model.slug ?? null;

  const getShareUrl = useCallback(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    // Use legacy share builder when inputs fit legacy schema, otherwise full query string
    const qs = buildShareQueryParams().toString();
    if (!qs) {
      return buildCalculatorShareUrl(
        origin,
        '/tools/llm-selector',
        null,
        {
          goal: 'all',
          maxOutputPrice: 40,
          minScore: 0,
          openWeightOnly: false,
          sortMode: 'best',
          monthlyCallsPreset: 50_000,
          mix: 'standard',
        },
        LLM_SELECTOR_PARAM_SCHEMA,
      );
    }
    return `${origin}/tools/llm-selector?${qs}`;
  }, [buildShareQueryParams]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const top = recommendations[0]?.model ?? null;
    return {
      toolId: 'llm-selector',
      toolTitle: 'PromptBill Intelligent Model Finder',
      exportedAt: new Date().toISOString(),
      shareUrl: getShareUrl(),
      sourceNote:
        'Hard eligibility constraints exclude models with unconfirmed capabilities, incompatible modalities, inactive lifecycle status (unless opted in), or missing pricing when budget/token pricing applies. No model is claimed universally best.',
      model: top
        ? {
            name: top.name,
            slug: top.slug,
            provider: top.provider,
            inputPer1M: top.inputPer1M,
            outputPer1M: top.outputPer1M,
            cachedInputPer1M: top.cachedInputPer1M,
            contextWindow: top.contextWindow,
          }
        : null,
      assumptions: [
        { label: 'Primary use case', value: req.useCase, unit: 'canonical' },
        { label: 'Required inputs', value: req.requiredInputs.join(', ') || 'none', unit: 'hard' },
        { label: 'Required outputs', value: req.requiredOutputs.join(', ') || 'none', unit: 'hard' },
        { label: 'Required capabilities', value: req.requiredCapabilities.join(', ') || 'none', unit: 'hard' },
        { label: 'Monthly calls', value: req.monthlyCalls, unit: 'calls/mo' },
        { label: 'Input tokens / call', value: req.inputTokensPerCall, unit: 'tokens' },
        { label: 'Output tokens / call', value: req.outputTokensPerCall, unit: 'tokens' },
        { label: 'Cache hit %', value: req.cacheHitPercent, unit: '%' },
        { label: 'Batch share %', value: req.batchPercent, unit: '%' },
        { label: 'Endpoint policy', value: req.endpointMode, unit: 'mode' },
        { label: 'Lifecycle policy', value: req.lifecyclePolicy, unit: 'hard' },
        { label: 'License constraint', value: req.licenseRequirement, unit: 'hard' },
      ],
      results: recommendations.slice(0, 15).map((rec) => ({
        label: `${rec.model.name} (${rec.model.provider} via ${rec.endpoint.host})`,
        value:
          rec.endpoint.monthlyTotalCost !== null
            ? Number(rec.endpoint.monthlyTotalCost.toFixed(4))
            : rec.relevantBenchmark.score,
        unit: rec.endpoint.monthlyTotalCost !== null ? 'USD/mo' : 'score',
        note: `${rec.relevantBenchmark.label}: ${fmtNum(rec.relevantBenchmark.score)} · Value: ${fmtNum(rec.workloadValueScore)} Score/$ · ${rec.qualificationReasons.join('; ')}`,
      })),
    };
  }, [recommendations, req, getShareUrl]);

  function resetAll() {
    hasUserInteracted.current = true;
    setReq({
      ...DEFAULT_SELECTOR_REQUIREMENTS,
      requiredInputs: [...DEFAULT_SELECTOR_REQUIREMENTS.requiredInputs],
      requiredOutputs: [...DEFAULT_SELECTOR_REQUIREMENTS.requiredOutputs],
      requiredCapabilities: [],
    });
    setMix('standard');
    setVisibleLimit(20);
  }

  return (
    <div className="space-y-4">
      <CalculatorActionBar
        currentToolId="llm-selector"
        modelSlug={activeModelSlug}
        getShareUrl={getShareUrl}
        getExportPayload={getExportPayload}
        urlNotice={parsedInit.notice}
      />

      {/* Section 1: Workload & Soft Ranking Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Step 1 · Workload &amp; Soft Preferences
            </p>
            <h2 className="text-base font-bold text-slate-950">
              Define your workload volume, use case, and ranking priority
            </h2>
          </div>
          <EndpointModeSwitcher
            mode={req.endpointMode}
            onChange={(mode) => updateReq((r) => ({ ...r, endpointMode: mode }))}
          />
        </div>

        {/* Primary Use Case pills + full canonical dropdown */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Primary use case (soft preference &amp; relevant benchmark):</span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <span>All 15 canonical use cases:</span>
              <select
                aria-label="Select canonical use case"
                value={req.useCase}
                onChange={(e) =>
                  updateReq((r) => ({ ...r, useCase: e.target.value as SelectorPrimaryUseCase }))
                }
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
              >
                <option value="all">All Workloads</option>
                <option value="fast">Fast Throughput (150+ tok/s)</option>
                {CANONICAL_USE_CASE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {CANONICAL_USE_CASE_METADATA[id].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto table-scroll-x whitespace-nowrap pb-1 text-xs">
            {QUICK_USE_CASES.map((tab) => {
              const active = req.useCase === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateReq((r) => ({ ...r, useCase: tab.id }))}
                  className={`shrink-0 min-h-10 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workload inputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Token mix preset</span>
            <select
              value={mix}
              onChange={(e) => {
                const next = e.target.value as TokenMixPreset;
                setMix(next);
                if (next !== 'custom') {
                  updateReq((r) => ({
                    ...r,
                    inputTokensPerCall: MIX_PRESETS[next].input,
                    outputTokensPerCall: MIX_PRESETS[next].output,
                  }));
                }
              }}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
            >
              {Object.entries(MIX_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
              <option value="custom">Custom tokens/call</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Input / Output tokens</span>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={0}
                max={2_000_000}
                step={100}
                aria-label="Input tokens per request"
                value={req.inputTokensPerCall}
                onChange={(e) => {
                  setMix('custom');
                  const val = Math.max(0, Math.min(2_000_000, Number(e.target.value) || 0));
                  updateReq((r) => ({ ...r, inputTokensPerCall: val }));
                }}
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900"
              />
              <input
                type="number"
                min={0}
                max={500_000}
                step={50}
                aria-label="Output tokens per request"
                value={req.outputTokensPerCall}
                onChange={(e) => {
                  setMix('custom');
                  const val = Math.max(0, Math.min(500_000, Number(e.target.value) || 0));
                  updateReq((r) => ({ ...r, outputTokensPerCall: val }));
                }}
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900"
              />
            </div>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Monthly calls</span>
            <input
              type="number"
              min={0}
              max={50_000_000}
              step={5000}
              value={req.monthlyCalls}
              onChange={(e) =>
                updateReq((r) => ({
                  ...r,
                  monthlyCalls: Math.max(0, Math.min(50_000_000, Number(e.target.value) || 0)),
                }))
              }
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Cache hit % / Batch %</span>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                aria-label="Prompt cache hit percentage"
                value={req.cacheHitPercent}
                onChange={(e) =>
                  updateReq((r) => ({
                    ...r,
                    cacheHitPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900"
              />
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                aria-label="Batch API share percentage"
                value={req.batchPercent}
                onChange={(e) =>
                  updateReq((r) => ({
                    ...r,
                    batchPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900"
              />
            </div>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Ranking priority</span>
            <select
              value={req.sortMode}
              onChange={(e) =>
                updateReq((r) => ({ ...r, sortMode: e.target.value as SelectorSortMode }))
              }
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
            >
              <option value="best">Workload Fit &amp; Task Score</option>
              <option value="value">Best Workload Value (Score/$)</option>
              <option value="price">Lowest Monthly Cost</option>
              <option value="speed">Fastest Speed (tok/s)</option>
            </select>
          </label>
        </div>

        {/* Section 2: Hard Eligibility Constraints */}
        <div className="border-t border-slate-200 pt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Step 2 · Hard Eligibility Constraints
              </p>
              <p className="text-xs text-slate-600">
                Models failing any enabled requirement—or lacking confirmed evidence—are strictly excluded and explained below.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {showAdvanced ? 'Hide extra constraints' : 'More constraints'}
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-emerald-800 hover:underline"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {/* Required input modalities */}
            <fieldset className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <legend className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Required Input Modalities
              </legend>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {INPUT_OPTIONS.map((opt) => {
                  const active = req.requiredInputs.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateReq((r) => ({
                          ...r,
                          requiredInputs: active
                            ? r.requiredInputs.filter((k) => k !== opt.key)
                            : [...r.requiredInputs, opt.key],
                        }))
                      }
                      className={`min-h-8 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-emerald-800 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Required output modalities */}
            <fieldset className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <legend className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Required Output Modalities
              </legend>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {OUTPUT_OPTIONS.map((opt) => {
                  const active = req.requiredOutputs.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateReq((r) => ({
                          ...r,
                          requiredOutputs: active
                            ? r.requiredOutputs.filter((k) => k !== opt.key)
                            : [...r.requiredOutputs, opt.key],
                        }))
                      }
                      className={`min-h-8 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-emerald-800 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Required confirmed capabilities */}
            <fieldset className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <legend className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Required Capabilities (Confirmed Only)
              </legend>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {CAPABILITY_OPTIONS.map((opt) => {
                  const active = req.requiredCapabilities.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateReq((r) => ({
                          ...r,
                          requiredCapabilities: active
                            ? r.requiredCapabilities.filter((k) => k !== opt.key)
                            : [...r.requiredCapabilities, opt.key],
                        }))
                      }
                      className={`min-h-8 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-emerald-800 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Monthly budget cap (USD)</span>
              <input
                type="number"
                min={0}
                step={25}
                placeholder="No budget cap"
                value={req.maxMonthlyBudgetUsd ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  updateReq((r) => ({
                    ...r,
                    maxMonthlyBudgetUsd: raw === '' ? null : Math.max(0, Number(raw) || 0),
                  }));
                }}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
              />
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Minimum context window</span>
              <select
                value={String(req.minContextTokens)}
                onChange={(e) =>
                  updateReq((r) => ({ ...r, minContextTokens: Number(e.target.value) || 0 }))
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
              >
                <option value="0">Fit request tokens only</option>
                <option value="32000">32K+ tokens</option>
                <option value="128000">128K+ tokens</option>
                <option value="200000">200K+ tokens</option>
                <option value="1000000">1M+ tokens</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-slate-700">License &amp; self-hosting</span>
              <select
                value={req.licenseRequirement}
                onChange={(e) =>
                  updateReq((r) => ({
                    ...r,
                    licenseRequirement: e.target.value as SelectorLicenseConstraint,
                  }))
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
              >
                <option value="any">Any license (API or open weights)</option>
                <option value="open_any">Any open weights</option>
                <option value="open_permissive">Open-source (Permissive only)</option>
                <option value="self_host_permissive">Self-hostable (Permissive)</option>
                <option value="self_host_any">Any self-hostable weights</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Lifecycle eligibility</span>
              <select
                value={req.lifecyclePolicy}
                onChange={(e) =>
                  updateReq((r) => ({
                    ...r,
                    lifecyclePolicy: e.target.value as SelectorLifecyclePolicy,
                  }))
                }
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
              >
                <option value="active_only">Active &amp; Preview only (Recommended)</option>
                <option value="include_legacy">Include Legacy models</option>
                <option value="include_all_with_warnings">Include Deprecated / Retired (with warnings)</option>
              </select>
            </label>
          </div>

          {showAdvanced ? (
            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Max output $/1M</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="No cap"
                  value={req.maxOutputPricePer1M ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    updateReq((r) => ({
                      ...r,
                      maxOutputPricePer1M: raw === '' ? null : Math.max(0, Number(raw) || 0),
                    }));
                  }}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Min benchmark score</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={2}
                  value={req.minScore}
                  onChange={(e) =>
                    updateReq((r) => ({
                      ...r,
                      minScore: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Min speed (tok/s)</span>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  step={10}
                  value={req.minSpeedTokPerSec}
                  onChange={(e) =>
                    updateReq((r) => ({
                      ...r,
                      minSpeedTokPerSec: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Developer (hard filter)</span>
                <select
                  value={req.developerFilter}
                  onChange={(e) => updateReq((r) => ({ ...r, developerFilter: e.target.value }))}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="all">Any developer</option>
                  {facets.labs.map((l) => (
                    <option key={l.slug} value={l.slug}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Serving host (hard filter)</span>
                <select
                  value={req.servingHostFilter}
                  onChange={(e) => updateReq((r) => ({ ...r, servingHostFilter: e.target.value }))}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="all">Any serving host</option>
                  {facets.hosts.map((h) => (
                    <option key={h.slug} value={h.slug}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </div>
      </section>

      {/* Lifecycle warning when inactive models are opted into */}
      {req.lifecyclePolicy === 'include_all_with_warnings' ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-800" aria-hidden="true" />
          <p>
            <strong>Deprecated &amp; retired models included:</strong> Inactive models are sorted
            below active models and flagged with warnings. Avoid starting new production workloads
            on deprecated or retired endpoints.
          </p>
        </div>
      ) : null}

      {/* Coverage & Exclusion Transparency Bar */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-slate-800" aria-live="polite">
            <Info className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <span>
              <strong>{recommendations.length}</strong> eligible models ·{' '}
              <strong>{excluded.length}</strong> excluded of {totalEvaluated} catalog models
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedForCompare.length >= 2 ? (
              <button
                type="button"
                onClick={handleJumpToCompare}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 font-semibold text-white hover:bg-emerald-900"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                Compare {selectedForCompare.length} selected
              </button>
            ) : null}
            <button
              type="button"
              aria-expanded={showExclusions}
              onClick={() => setShowExclusions((v) => !v)}
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-100"
            >
              {showExclusions ? 'Hide exclusion breakdown' : 'Why were models excluded?'}
            </button>
          </div>
        </div>

        {showExclusions && exclusionSummary.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <p className="font-semibold text-slate-900">
              Primary exclusion reasons across {excluded.length} excluded models:
            </p>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {exclusionSummary.map((entry) => (
                <li
                  key={entry.code}
                  className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-slate-700"
                >
                  <span>{entry.label}</span>
                  <span className="font-mono font-bold text-slate-900">{entry.count}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* Qualifying Leaders (never claims one universally best model) */}
      {spotlights.length > 0 ? (
        <section aria-label="Qualifying workload leaders" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {spotlights.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.badge}
                className={`rounded-xl border p-4 space-y-2 ${card.accent}`}
              >
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${card.badgeClass}`}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {card.badge}
                </span>
                <div>
                  <Link
                    href={`/models/${card.rec.model.slug}`}
                    className="block font-bold text-slate-950 hover:underline"
                  >
                    {card.rec.model.name}
                  </Link>
                  <p className="text-xs text-slate-600">{card.rec.model.provider}</p>
                </div>
                <p className="text-xs font-mono text-slate-800">{card.note}</p>
              </div>
            );
          })}
        </section>
      ) : null}

      {/* Shortlist Results */}
      {recommendations.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <p className="text-base font-bold text-slate-950">
            No catalog models satisfy all active hard constraints.
          </p>
          <p className="mx-auto max-w-xl text-xs text-slate-600">
            Required capability and modality checks strictly exclude models where support is
            unconfirmed or unknown. Try relaxing a capability requirement, increasing your monthly
            budget, or opening the exclusion breakdown above.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Reset all constraints
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            Ordered deterministically by <strong>{req.sortMode}</strong> priority with explicit
            trade-offs. No single model is universally best—validate finalists on your own prompts.
          </p>

          <ul className="space-y-3" aria-label="Recommended models">
            {recommendations.slice(0, visibleLimit).map((rec, idx) => {
              const { model, endpoint } = rec;
              const checked = selectedForCompare.includes(model.slug);
              const calcLinks = getCompatibleCalculatorLinksForDiscovery({
                slug: model.slug,
                modality: model.modality,
                pricingUnit: model.pricingUnit,
                hasTokenRates: endpoint.hasPricingData,
                readyCategories: model.readyCategories,
                isSelfHostable:
                  model.selfHostable === 'yes_permissive' || model.selfHostable === 'yes_restricted',
              }).slice(0, 3);

              return (
                <li
                  key={model.slug}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleCompare(model.slug)}
                        aria-label={`${checked ? 'Remove' : 'Select'} ${model.name} for comparison`}
                        className="mt-0.5 text-slate-600 hover:text-emerald-800 shrink-0"
                      >
                        {checked ? (
                          <CheckSquare className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                        ) : (
                          <Square className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-500">
                            #{idx + 1}
                          </span>
                          <Link
                            href={`/models/${model.slug}`}
                            className="text-base font-bold text-slate-950 hover:underline"
                          >
                            {model.name}
                          </Link>
                          <ModelStatusBadge status={model.lifecycleStatus} />
                          {rec.canonicalUseCaseMatch ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Verified use-case fit
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-600">
                          Developer:{' '}
                          <Link
                            href={`/providers/${model.providerSlug}`}
                            className="font-semibold text-slate-800 hover:underline"
                          >
                            {model.provider}
                          </Link>
                          {' · '}Active endpoint: <strong>{endpoint.host}</strong> ({endpoint.providerType})
                          {' · '}
                          {formatLicenseCategoryLabel(model.licenseCategory)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center sm:gap-5 text-right font-mono text-xs">
                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wider text-slate-500">
                          Est. Monthly
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {fmtPrice(endpoint.monthlyTotalCost, endpoint.isFreeOffer)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {fmtPrice(endpoint.inputPer1M, endpoint.isFreeOffer)} /{' '}
                          {fmtPrice(endpoint.outputPer1M, endpoint.isFreeOffer)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wider text-slate-500">
                          {rec.relevantBenchmark.label}
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {fmtNum(rec.relevantBenchmark.score)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {model.benchmarkProvenance.status}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wider text-slate-500">
                          Workload Value
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {rec.workloadValueScore !== null
                            ? `${fmtNum(rec.workloadValueScore)}/$`
                            : 'N/A'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wider text-slate-500">
                          Speed / Context
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {endpoint.tokPerSec !== null ? `${endpoint.tokPerSec} tok/s` : 'N/A'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {model.contextWindow ?? 'Unknown'} ctx
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Lifecycle warnings */}
                  {rec.warnings.length > 0 ? (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                      <span>{rec.warnings.join(' ')}</span>
                    </div>
                  ) : null}

                  {/* Why it qualifies & Trade-offs */}
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs">
                    {rec.qualificationReasons.length > 0 ? (
                      <div className="rounded-lg bg-emerald-50/60 p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-emerald-950">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          Why it qualifies
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                          {rec.qualificationReasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {rec.tradeoffs.length > 0 ? (
                      <div className="rounded-lg bg-slate-50 p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                          <AlertTriangle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          Trade-offs &amp; missing data
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                          {rec.tradeoffs.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  {/* Action links */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-slate-500">
                        Status: {formatLifecycleLabel(model.lifecycleKey)} · Evidence:{' '}
                        {model.evidenceStatus} ({model.evidenceConfidence})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-semibold">
                      <Link
                        href={`/alternatives/${model.slug}`}
                        prefetch={false}
                        className="text-slate-700 hover:text-emerald-800 hover:underline"
                      >
                        Alternatives
                      </Link>
                      <Link
                        href={`/compare?a=${encodeURIComponent(model.slug)}&mode=${req.endpointMode}`}
                        prefetch={false}
                        className="text-slate-700 hover:text-emerald-800 hover:underline"
                      >
                        Compare
                      </Link>
                      {calcLinks.map((cl) => (
                        <Link
                          key={cl.id}
                          href={cl.href}
                          prefetch={false}
                          className="text-emerald-800 hover:underline"
                        >
                          {cl.label}
                        </Link>
                      ))}
                      <Link
                        href={`/models/${model.slug}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1 text-slate-900 hover:underline"
                      >
                        Model specs <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {recommendations.length > visibleLimit ? (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 20)}
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Show more eligible models ({recommendations.length - visibleLimit} remaining)
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default LlmSelectorClient;
