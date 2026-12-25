'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bell,
  Bookmark,
  Calculator,
  Check,
  Clock,
  Cpu,
  Database,
  DollarSign,
  FileText,
  FolderKanban,
  Gauge,
  GitBranch,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Mic,
  Scale,
  Server,
  SlidersHorizontal,
  Sparkles,
  Table2,
  TrendingUp,
  Video,
  Wrench,
} from 'lucide-react';
import { formatCurrency } from '@/lib/pricingEngine';
import { LazyProviderLogo } from '@/components/LazyProviderLogo';

export interface StagingModelOption {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  inputPer1M: number | null;
  outputPer1M: number | null;
  score: number | null;
}

interface PlatformSuiteSectionProps {
  stagingModels: StagingModelOption[];
}

type ToolTabId = 'core' | 'advanced' | 'multimodal' | 'shortlists';

interface ToolCardItem {
  href: string;
  title: string;
  desc: string;
  meta: string;
  Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
}

const TOOL_TABS: { id: ToolTabId; label: string; items: ToolCardItem[] }[] = [
  {
    id: 'core',
    label: 'Core Cost Tools',
    items: [
      {
        href: '/pricing',
        title: 'API Token Pricing Table',
        desc: 'Compare input, cached read, cache write, and output rates across official APIs, routers, and inference clouds.',
        meta: 'Multi-endpoint',
        Icon: Table2,
      },
      {
        href: '/compare',
        title: 'Head-to-Head Compare',
        desc: 'Evaluate up to 6 models side by side across workload cost, benchmarks, capabilities, context, and hosting.',
        meta: 'Matrix & CSV',
        Icon: Scale,
      },
      {
        href: '/tools/token-counter',
        title: 'Live Prompt Tokenizer',
        desc: 'Inspect real token counts for code, JSON, emoji, and multilingual text across major model families.',
        meta: 'Instant count',
        Icon: FileText,
      },
      {
        href: '/tools/llm-selector',
        title: 'Interactive LLM Selector',
        desc: 'Filter active models by task domain, monthly budget cap, context window, latency tier, and license.',
        meta: 'Workload match',
        Icon: SlidersHorizontal,
      },
      {
        href: '/tools/routing-simulator',
        title: 'Hybrid Routing Simulator',
        desc: 'Model traffic splits between fast economy models and frontier reasoning models to optimize API spend.',
        meta: 'Traffic split',
        Icon: GitBranch,
      },
      {
        href: '/tools/cache-batch-calculator',
        title: 'Cache & Batch Calculator',
        desc: 'Measure compounding savings from prompt caching reads, cache writes, and asynchronous batch API tiers.',
        meta: 'Optimization',
        Icon: Layers,
      },
    ],
  },
  {
    id: 'advanced',
    label: 'Advanced & Capacity',
    items: [
      {
        href: '/tools/budget-margin-calculator',
        title: 'Budget & Margin Planner',
        desc: 'Translate per-user token usage into SaaS gross margins, pricing tiers, and monthly spend ceilings.',
        meta: 'Unit economics',
        Icon: DollarSign,
      },
      {
        href: '/tools/agent-rag-calculator',
        title: 'Agent & RAG Cost Estimator',
        desc: 'Account for multi-step tool calls, retrieved context chunks, retries, and reasoning tokens per workflow.',
        meta: 'Multi-step',
        Icon: Activity,
      },
      {
        href: '/tools/rate-limit-calculator',
        title: 'Rate Limit & Concurrency',
        desc: 'Check RPM, TPM, throughput, and concurrency headroom before rolling out production traffic.',
        meta: 'Capacity',
        Icon: Gauge,
      },
      {
        href: '/tools/self-hosting-calculator',
        title: 'Self-Hosting Break-Even',
        desc: 'Compare dedicated GPU hosting costs against metered API pricing across utilization curves.',
        meta: 'API vs GPU',
        Icon: Server,
      },
      {
        href: '/pricing/price-history',
        title: 'Historical Price Trends',
        desc: 'Track dated rate observations per host and source without mixing unrelated router quotes.',
        meta: 'Time series',
        Icon: TrendingUp,
      },
      {
        href: '/pricing/ai-subscriptions',
        title: 'AI Subscription Plans',
        desc: 'Separate flat-fee consumer and developer seats cleanly from metered pay-per-token API pricing.',
        meta: 'Flat-fee plans',
        Icon: Calculator,
      },
    ],
  },
  {
    id: 'multimodal',
    label: 'Multimodal & Fine-Tuning',
    items: [
      {
        href: '/tools/embeddings-calculator',
        title: 'Embeddings Cost Calculator',
        desc: 'Estimate indexing, re-indexing, and real-time query spend across verified embedding models.',
        meta: 'Vectors',
        Icon: Database,
      },
      {
        href: '/tools/image-cost-calculator',
        title: 'Image Generation Cost',
        desc: 'Model per-image, per-megapixel, and image-token billing tiers with verified batch discounts.',
        meta: 'Image gen',
        Icon: ImageIcon,
      },
      {
        href: '/tools/video-cost-calculator',
        title: 'Video Generation Cost',
        desc: 'Compare per-second, per-minute, and per-clip rates including resolution tiers and minimum charges.',
        meta: 'Video gen',
        Icon: Video,
      },
      {
        href: '/tools/audio-voice-calculator',
        title: 'Audio & Voice Cost',
        desc: 'Speech-to-text, text-to-speech, music generation, and realtime audio token schedules.',
        meta: '4 modes',
        Icon: Mic,
      },
      {
        href: '/tools/fine-tuning-calculator',
        title: 'Fine-Tuning Cost Calculator',
        desc: 'Separate one-time training costs from recurring inference using verified end-to-end schedules.',
        meta: 'Training',
        Icon: Wrench,
      },
      {
        href: '/pricing/image-models',
        title: 'Image Model Pricing Hub',
        desc: 'Dedicated modality table keeping image billing units isolated from text-token comparisons.',
        meta: 'Catalog hub',
        Icon: Layers,
      },
    ],
  },
  {
    id: 'shortlists',
    label: 'Curated Shortlists',
    items: [
      {
        href: '/best-llms-for-coding',
        title: 'Best LLMs for Coding',
        desc: 'Models ranked by coding benchmark performance and repository agent efficiency.',
        meta: 'Coding',
        Icon: Cpu,
      },
      {
        href: '/best-open-weight-llms',
        title: 'Open-Weight Directory',
        desc: 'MIT, Apache 2.0, and inspectable weights available across self-host and inference clouds.',
        meta: 'Open license',
        Icon: Layers,
      },
      {
        href: '/cheapest-llms-for-classification',
        title: 'Lowest-Cost Classification',
        desc: 'Economy models suited for high-volume extraction, tagging, and routing pipelines.',
        meta: 'High volume',
        Icon: DollarSign,
      },
      {
        href: '/fastest-llms-tokens-per-second',
        title: 'Highest Throughput (tok/s)',
        desc: 'Low-latency endpoints optimized for streaming chat and interactive developer tooling.',
        meta: 'Latency',
        Icon: Gauge,
      },
      {
        href: '/alternatives',
        title: 'Model Alternatives Finder',
        desc: 'Find direct successors and lower-cost replacements preserving required capabilities.',
        meta: 'Migration',
        Icon: GitBranch,
      },
      {
        href: '/leaderboard',
        title: 'Benchmark Leaderboard',
        desc: 'Complete sortable rankings across quality, coding, reasoning, speed, and workload value.',
        meta: 'All active',
        Icon: Activity,
      },
    ],
  },
];

function fmtRate(v: number | null): string {
  return typeof v === 'number' && Number.isFinite(v) ? formatCurrency(v) : 'N/A';
}

export function PlatformSuiteSection({ stagingModels }: PlatformSuiteSectionProps) {
  const [activeTab, setActiveTab] = useState<ToolTabId>('core');
  const [stagedSlugs, setStagedSlugs] = useState<string[]>(() =>
    stagingModels.slice(0, 3).map((m) => m.slug),
  );

  const currentTab = TOOL_TABS.find((t) => t.id === activeTab) ?? TOOL_TABS[0];

  const toggleStage = (slug: string) => {
    setStagedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((s) => s !== slug) : prev;
      }
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  const stagedList = useMemo(
    () => stagingModels.filter((m) => stagedSlugs.includes(m.slug)),
    [stagingModels, stagedSlugs],
  );

  const compareUrl = `/compare?models=${encodeURIComponent(stagedSlugs.join(','))}`;

  return (
    <section
      id="tools"
      aria-labelledby="tools-heading"
      className="py-16 sm:py-20"
      style={{ borderTop: '1px solid var(--pb-border)' }}
    >
      <div className="pb-container space-y-12">
        {/* Tools Discovery Hub */}
        <div className="space-y-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2">
              <p className="pb-eyebrow">Platform Suite</p>
              <h2 id="tools-heading" className="pb-h2">
                Purpose-Built Calculators &amp; Shortlists
              </h2>
              <p className="text-[15px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
                Dedicated engineering tools for text, multimodal, fine-tuning, and infrastructure
                decisions — all backed by the same canonical pricing engine.
              </p>
            </div>
            <Link prefetch={false} href="/tools" className="pb-link inline-flex items-center gap-1 text-[13px]">
              View all tools <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div role="tablist" aria-label="Tool categories" className="pb-tablist">
            {TOOL_TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="pb-tab"
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {currentTab.items.map(({ href, title, desc, meta, Icon }) => (
              <Link
                key={href}
                prefetch={false}
                href={href}
                className="pb-card pb-card-interactive pb-card-lift group flex h-full flex-col justify-between p-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: 'var(--pb-accent-soft)',
                        color: 'var(--pb-accent-text)',
                      }}
                    >
                      <Icon size={17} aria-hidden={true} />
                    </span>
                    <span className="pb-badge-neutral">{meta}</span>
                  </div>
                  <div>
                    <h3 className="pb-h3 flex items-center gap-1.5 group-hover:underline">
                      {title}
                    </h3>
                    <p
                      className="mt-1.5 text-[13px] leading-relaxed"
                      style={{ color: 'var(--pb-ink-muted)' }}
                    >
                      {desc}
                    </p>
                  </div>
                </div>
                <span
                  className="mt-4 inline-flex items-center gap-1 text-[12px] font-medium"
                  style={{ color: 'var(--pb-accent-text)' }}
                >
                  Open tool <ArrowRight size={13} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Hybrid Application & Playground Bridge (preserves #community-playground & #llm-playground anchors) */}
        <div
          id="community-playground"
          className="grid scroll-mt-24 grid-cols-1 gap-5 lg:grid-cols-12"
        >
          {/* Multi-Model Playground & Compare Launcher */}
          <div
            id="llm-playground"
            className="pb-card scroll-mt-24 flex flex-col justify-between p-6 lg:col-span-7"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="pb-eyebrow">Side-by-Side Testing</p>
                  <h3 className="text-[1.25rem] font-semibold tracking-[-0.02em]" style={{ color: 'var(--pb-ink)' }}>
                    Stage Models for Playground &amp; Compare
                  </h3>
                  <p className="max-w-xl text-[13px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
                    Pick up to 4 active models to inspect side by side in the live LLM Playground
                    or launch directly into the workload comparison matrix.
                  </p>
                </div>
                <span className="pb-badge-accent pb-mono">{stagedSlugs.length} / 4 staged</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Select models to stage">
                {stagingModels.slice(0, 6).map((m) => {
                  const selected = stagedSlugs.includes(m.slug);
                  return (
                    <button
                      key={m.slug}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleStage(m.slug)}
                      className="flex min-h-[54px] items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--pb-accent-soft)' : 'var(--pb-surface-subtle)',
                        border: `1px solid ${selected ? 'var(--pb-accent-border)' : 'var(--pb-border)'}`,
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <LazyProviderLogo
                          provider={m.provider}
                          providerSlug={m.providerSlug}
                          modelId={m.id}
                          modelName={m.name}
                          modelSlug={m.slug}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                            {m.name}
                          </span>
                          <span className="pb-mono block truncate text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                            {fmtRate(m.inputPer1M)} / {fmtRate(m.outputPer1M)}
                          </span>
                        </div>
                      </div>
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: selected ? 'var(--pb-accent)' : 'transparent',
                          border: `1px solid ${selected ? 'var(--pb-accent)' : 'var(--pb-border-strong)'}`,
                          color: 'var(--pb-accent-ink)',
                        }}
                      >
                        {selected && <Check size={12} aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {stagedList.length > 0 && (
                <p className="text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  Staged: <strong style={{ color: 'var(--pb-ink-secondary)' }}>{stagedList.map((m) => m.name).join(', ')}</strong>
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5 pt-4" style={{ borderTop: '1px solid var(--pb-border-hairline)' }}>
              <Link prefetch={false} href="/playground" className="pb-btn-primary">
                <Sparkles size={15} aria-hidden="true" />
                Open LLM Playground
              </Link>
              <Link prefetch={false} href={compareUrl} className="pb-btn-secondary">
                <Scale size={15} aria-hidden="true" />
                Compare staged ({stagedSlugs.length})
              </Link>
            </div>
          </div>

          {/* Local-First Professional Workspace Bridge */}
          <div className="pb-card flex flex-col justify-between p-6 lg:col-span-5">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="pb-eyebrow">Application Workspace</p>
                <h3 className="text-[1.25rem] font-semibold tracking-[-0.02em]" style={{ color: 'var(--pb-ink)' }}>
                  Local-First Spend Tracking
                </h3>
                <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
                  Save traffic workloads, watch models for price revisions, and back up everything
                  as JSON in your browser. No mandatory account or sign-in.
                </p>
              </div>

              <ul className="space-y-1.5">
                {[
                  { href: '/dashboard', label: 'Workspace Dashboard', desc: 'Watches, workloads & local backups', Icon: LayoutDashboard },
                  { href: '/workloads', label: 'Saved Workloads', desc: 'Reusable 30-day token & budget profiles', Icon: FolderKanban },
                  { href: '/watchlist', label: 'Model Watchlist', desc: 'Track pricing & lifecycle snapshots', Icon: Bookmark },
                  { href: '/alerts', label: 'Alerts Inbox', desc: 'Reviewed price & deprecation events', Icon: Bell },
                  { href: '/updates', label: 'Catalog Timeline', desc: 'Dated revisions & rate observations', Icon: Clock },
                ].map(({ href, label, desc, Icon }) => (
                  <li key={href}>
                    <Link
                      prefetch={false}
                      href={href}
                      className="flex min-h-[48px] items-center justify-between gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-[var(--pb-surface-subtle)]"
                      style={{ border: '1px solid var(--pb-border-hairline)' }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Icon size={16} aria-hidden={true} />
                        <div className="min-w-0">
                          <span className="block text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                            {label}
                          </span>
                          <span className="block truncate text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                            {desc}
                          </span>
                        </div>
                      </div>
                      <ArrowRight size={14} style={{ color: 'var(--pb-ink-muted)', flexShrink: 0 }} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 pt-3 text-[11px]" style={{ borderTop: '1px solid var(--pb-border-hairline)', color: 'var(--pb-ink-muted)' }}>
              Stored locally in your browser · Export / restore JSON anytime
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
