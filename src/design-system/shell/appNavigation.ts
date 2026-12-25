/**
 * PromptBill Stage 7B — Canonical Application Information Architecture
 *
 * Strictly derived from verified routes under `src/app/` (53 page.tsx files).
 * Zero invented destinations: no `/providers` index and no `/settings` route exist.
 */

import {
  Activity,
  BarChart3,
  Bell,
  Bookmark,
  Building2,
  Calculator,
  Clock,
  Code2,
  Cpu,
  FlaskConical,
  FolderKanban,
  Gauge,
  GitBranch,
  GitCompareArrows,
  History,
  Info,
  Layers,
  LayoutDashboard,
  LineChart,
  Play,
  Scale,
  ShieldCheck,
  Sparkles,
  Table2,
  Tag,
  Terminal,
  Trophy,
  Wrench,
} from 'lucide-react';
import type { AppNavGroup, AppNavItem } from './AppShellTypes';

export interface RouteInventoryEntry {
  path: string;
  label: string;
  surface: 'editorial' | 'app' | 'system';
  dynamic?: boolean;
  group: string;
}

/** Complete inventory of the 53 actual `src/app/.../page.tsx` routes. */
export const PROMPTBILL_ROUTE_INVENTORY: readonly RouteInventoryEntry[] = [
  // Public editorial / trust / commercial
  { path: '/', label: 'Homepage (Stage 6B Unified)', surface: 'editorial', group: 'Public' },
  { path: '/about', label: 'About PromptBill', surface: 'editorial', group: 'Research & Info' },
  { path: '/methodology', label: 'Methodology', surface: 'editorial', group: 'Research & Info' },
  { path: '/advertise', label: 'Advertise', surface: 'editorial', group: 'Research & Info' },
  { path: '/contact', label: 'Contact', surface: 'editorial', group: 'Research & Info' },
  { path: '/enquiry', label: 'Enquiry', surface: 'editorial', group: 'Research & Info' },
  { path: '/privacy-policy', label: 'Privacy Policy', surface: 'editorial', group: 'Legal' },
  { path: '/terms', label: 'Terms of Use', surface: 'editorial', group: 'Legal' },
  { path: '/deals', label: 'Deals', surface: 'editorial', group: 'Pricing' },
  // Application workspace
  { path: '/dashboard', label: 'Dashboard', surface: 'app', group: 'Workspace' },
  { path: '/workloads', label: 'Saved Workloads', surface: 'app', group: 'Workspace' },
  { path: '/watchlist', label: 'Watchlist', surface: 'app', group: 'Workspace' },
  { path: '/alerts', label: 'Alerts', surface: 'app', group: 'Workspace' },
  // Models, intelligence & comparisons
  { path: '/models', label: 'AI Models Directory', surface: 'app', group: 'Intelligence' },
  { path: '/models/[slug]', label: 'Model Detail', surface: 'app', dynamic: true, group: 'Intelligence' },
  { path: '/leaderboard', label: 'Benchmark Leaderboard', surface: 'app', group: 'Intelligence' },
  { path: '/compare', label: 'Compare Models', surface: 'app', group: 'Intelligence' },
  { path: '/compare/[slug]', label: 'Model vs Model Pair', surface: 'app', dynamic: true, group: 'Intelligence' },
  { path: '/compare/providers/[slug]', label: 'Provider Matchup', surface: 'app', dynamic: true, group: 'Providers' },
  { path: '/alternatives', label: 'Model Alternatives', surface: 'app', group: 'Intelligence' },
  { path: '/alternatives/[slug]', label: 'Alternatives for Model', surface: 'app', dynamic: true, group: 'Intelligence' },
  { path: '/updates', label: 'Catalog Updates', surface: 'app', group: 'Intelligence' },
  { path: '/providers/[provider]', label: 'Provider Hub', surface: 'app', dynamic: true, group: 'Providers' },
  { path: '/tiers/[tier]', label: 'Pricing Tier Hub', surface: 'app', dynamic: true, group: 'Pricing' },
  { path: '/cost/[slug]', label: 'Model Cost Breakdown', surface: 'app', dynamic: true, group: 'Pricing' },
  { path: '/best/[category]', label: 'Best-Of Category Hub', surface: 'app', dynamic: true, group: 'Research & Guides' },
  // Guides
  { path: '/best-llms-for-coding', label: 'Best for Coding', surface: 'editorial', group: 'Research & Guides' },
  { path: '/best-open-weight-llms', label: 'Best Open-Weight', surface: 'editorial', group: 'Research & Guides' },
  { path: '/cheapest-llms-for-classification', label: 'Cheapest Classification', surface: 'editorial', group: 'Research & Guides' },
  { path: '/fastest-llms-tokens-per-second', label: 'Fastest (tok/s)', surface: 'editorial', group: 'Research & Guides' },
  // Pricing
  { path: '/pricing', label: 'API Pricing', surface: 'app', group: 'Pricing & Tools' },
  { path: '/pricing/cheapest-models', label: 'Cheapest Models', surface: 'app', group: 'Pricing & Tools' },
  { path: '/pricing/price-history', label: 'Price History', surface: 'app', group: 'Pricing & Tools' },
  { path: '/pricing/ai-subscriptions', label: 'AI Subscriptions', surface: 'app', group: 'Pricing & Tools' },
  { path: '/pricing/image-models', label: 'Image Model Pricing', surface: 'app', group: 'Pricing & Tools' },
  { path: '/pricing/video-models', label: 'Video Model Pricing', surface: 'app', group: 'Pricing & Tools' },
  // Calculators, tools & playground
  { path: '/calculator', label: 'Cost Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/playground', label: 'LLM Playground', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools', label: 'All Tools', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/llm-selector', label: 'LLM Selector', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/token-counter', label: 'Token Counter', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/routing-simulator', label: 'Routing Simulator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/cache-batch-calculator', label: 'Cache & Batch Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/budget-margin-calculator', label: 'Budget & Margin Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/agent-rag-calculator', label: 'Agent & RAG Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/rate-limit-calculator', label: 'Rate Limit Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/self-hosting-calculator', label: 'Self-Hosting Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/embeddings-calculator', label: 'Embeddings Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/image-cost-calculator', label: 'Image Cost Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/video-cost-calculator', label: 'Video Cost Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/audio-voice-calculator', label: 'Audio & Voice Calculator', surface: 'app', group: 'Pricing & Tools' },
  { path: '/tools/fine-tuning-calculator', label: 'Fine-Tuning Calculator', surface: 'app', group: 'Pricing & Tools' },
  // System / Admin
  { path: '/admin', label: 'Admin Queue', surface: 'system', group: 'System' },
];

export const APP_NAV_GROUPS: AppNavGroup[] = [
  {
    id: 'workspace',
    heading: 'Workspace',
    collapsible: true,
    defaultExpanded: true,
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        href: '/dashboard',
        icon: LayoutDashboard,
        description: 'Workspace overview, telemetry & saved workloads',
        keywords: ['overview', 'home', 'summary', 'kpi'],
      },
      {
        id: 'workloads',
        label: 'Saved Workloads',
        href: '/workloads',
        icon: FolderKanban,
        description: 'Reusable 30-day traffic & budget profiles',
        keywords: ['budgets', 'profiles', 'traffic', 'local'],
      },
      {
        id: 'watchlist',
        label: 'Watchlist',
        href: '/watchlist',
        icon: Bookmark,
        description: 'Tracked models and local pricing watch items',
        keywords: ['bookmarks', 'saved', 'starred'],
      },
      {
        id: 'alerts',
        label: 'Alerts',
        href: '/alerts',
        icon: Bell,
        description: 'Deprecation, successor & price-change alerts',
        keywords: ['notifications', 'changes', 'deprecation'],
      },
    ],
  },
  {
    id: 'intelligence',
    heading: 'Intelligence',
    collapsible: true,
    defaultExpanded: true,
    items: [
      {
        id: 'models',
        label: 'AI Models',
        href: '/models',
        icon: Cpu,
        description: 'Full catalog of tracked models & capabilities',
        keywords: ['catalog', 'directory', 'llm', 'specs'],
      },
      {
        id: 'leaderboard',
        label: 'Leaderboard',
        href: '/leaderboard',
        icon: Trophy,
        description: 'Benchmarks, quality scores, throughput & value',
        keywords: ['rankings', 'scores', 'elo', 'benchmarks'],
      },
      {
        id: 'compare',
        label: 'Compare',
        href: '/compare',
        icon: Scale,
        description: 'Side-by-side pricing, context & workload matrix',
        keywords: ['diff', 'vs', 'matrix', 'endpoints'],
      },
      {
        id: 'alternatives',
        label: 'Alternatives',
        href: '/alternatives',
        icon: GitCompareArrows,
        description: 'Lower-cost and open-weight successor matches',
        keywords: ['replacements', 'switch', 'cheaper'],
      },
      {
        id: 'updates',
        label: 'Catalog Updates',
        href: '/updates',
        icon: Activity,
        description: 'Immutable release, rate & benchmark timeline',
        keywords: ['changelog', 'releases', 'history', 'feed'],
      },
    ],
  },
  {
    id: 'pricing-tools',
    heading: 'Pricing & Tools',
    collapsible: true,
    defaultExpanded: true,
    items: [
      {
        id: 'pricing',
        label: 'API Pricing',
        href: '/pricing',
        icon: Table2,
        description: 'Canonical per-1M token & multimodal rate sheets',
        keywords: ['rates', 'tokens', 'table', 'usd'],
      },
      {
        id: 'price-history',
        label: 'Price History',
        href: '/pricing/price-history',
        icon: History,
        description: 'Historical price-drop and revision observations',
        keywords: ['trends', 'cuts', 'timeline'],
      },
      {
        id: 'cheapest-models',
        label: 'Cheapest Models',
        href: '/pricing/cheapest-models',
        icon: Tag,
        description: 'Lowest-cost verified endpoints by modality',
        keywords: ['budget', 'low cost', 'economy'],
      },
      {
        id: 'calculator',
        label: 'Cost Calculator',
        href: '/calculator',
        icon: Calculator,
        description: 'Interactive 30-day spend with cache & batch',
        keywords: ['estimator', 'simulator', 'spend', 'monthly'],
      },
      {
        id: 'tools',
        label: 'All Tools',
        href: '/tools',
        icon: Wrench,
        description: 'Directory of all 13 PromptBill calculators',
        keywords: ['multimodal', 'utilities', 'directory'],
      },
      {
        id: 'llm-selector',
        label: 'LLM Selector',
        href: '/tools/llm-selector',
        icon: Sparkles,
        description: 'Match a model to budget, speed & capability caps',
        keywords: ['finder', 'recommend', 'pick'],
      },
      {
        id: 'token-counter',
        label: 'Token Counter',
        href: '/tools/token-counter',
        icon: Terminal,
        description: 'Count prompt tokens across model families',
        keywords: ['tokenizer', 'length', 'characters'],
      },
      {
        id: 'routing-simulator',
        label: 'Routing Simulator',
        href: '/tools/routing-simulator',
        icon: GitBranch,
        description: 'Split traffic between frontier & economy models',
        keywords: ['cascade', 'mix', 'optimization'],
      },
      {
        id: 'playground',
        label: 'Playground',
        href: '/playground',
        icon: Play,
        description: 'Test prompts across models interactively',
        keywords: ['sandbox', 'run', 'prompt'],
      },
    ],
  },
  {
    id: 'providers',
    heading: 'Provider Hubs',
    collapsible: true,
    defaultExpanded: false,
    items: [
      {
        id: 'provider-openai',
        label: 'OpenAI',
        href: '/providers/openai',
        icon: Building2,
        description: 'GPT, o-series, image & audio models',
        keywords: ['gpt', 'o1', 'o3', 'o4'],
      },
      {
        id: 'provider-anthropic',
        label: 'Anthropic',
        href: '/providers/anthropic',
        icon: Building2,
        description: 'Claude family pricing, cache & benchmarks',
        keywords: ['claude', 'opus', 'sonnet', 'haiku'],
      },
      {
        id: 'provider-google',
        label: 'Google',
        href: '/providers/google',
        icon: Building2,
        description: 'Gemini text, multimodal & embedding endpoints',
        keywords: ['gemini', 'flash', 'pro'],
      },
      {
        id: 'provider-deepseek',
        label: 'DeepSeek',
        href: '/providers/deepseek',
        icon: Building2,
        description: 'Open-weight reasoning & economy API rates',
        keywords: ['r1', 'v3', 'chat', 'reasoner'],
      },
      {
        id: 'provider-mistral',
        label: 'Mistral AI',
        href: '/providers/mistral-ai',
        icon: Building2,
        description: 'Mistral, Codestral & embedding catalog',
        keywords: ['mistral', 'codestral', 'pixtral'],
      },
      {
        id: 'provider-meta',
        label: 'Meta',
        href: '/providers/meta',
        icon: Building2,
        description: 'Llama open-weight models across hosts',
        keywords: ['llama', 'open'],
      },
      {
        id: 'provider-matchups',
        label: 'Provider Matchups',
        href: '/compare/providers/anthropic-vs-google',
        icon: LineChart,
        description: 'Head-to-head ecosystem comparison (Anthropic vs Google)',
        keywords: ['vs', 'ecosystem', 'compare providers'],
      },
    ],
  },
  {
    id: 'research',
    heading: 'Research & Guides',
    collapsible: true,
    defaultExpanded: false,
    items: [
      {
        id: 'methodology',
        label: 'Methodology',
        href: '/methodology',
        icon: ShieldCheck,
        description: 'Pricing verification rules & evidence standards',
        keywords: ['provenance', 'trust', 'audit', 'sources'],
      },
      {
        id: 'guide-coding',
        label: 'Best for Coding',
        href: '/best-llms-for-coding',
        icon: Code2,
        description: 'Models ranked by coding benchmarks & cost',
        keywords: ['swe-bench', 'programming', 'dev'],
      },
      {
        id: 'guide-open-weight',
        label: 'Best Open-Weight',
        href: '/best-open-weight-llms',
        icon: Layers,
        description: 'Permissive & self-hostable open models',
        keywords: ['mit', 'apache', 'self-host'],
      },
      {
        id: 'guide-fastest',
        label: 'Fastest (tok/s)',
        href: '/fastest-llms-tokens-per-second',
        icon: Gauge,
        description: 'Highest-throughput verified endpoints',
        keywords: ['speed', 'latency', 'throughput'],
      },
      {
        id: 'about',
        label: 'About',
        href: '/about',
        icon: Info,
        description: 'Project scope, editorial standards & contact',
        keywords: ['promptbill', 'team', 'info'],
      },
    ],
  },
];

/** Optional compact mobile bottom quick-bar items (off by default in analytical workspace). */
export const APP_MOBILE_BOTTOM_NAV_ITEMS: readonly AppNavItem[] = [
  { id: 'mobile-dashboard', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { id: 'mobile-models', label: 'Models', href: '/models', icon: Cpu },
  { id: 'mobile-pricing', label: 'Pricing', href: '/pricing', icon: Table2 },
  { id: 'mobile-calculator', label: 'Calculator', href: '/calculator', icon: Calculator },
];

export const APP_EXTRA_COMMAND_ITEMS: readonly Omit<AppNavItem, 'icon'>[] = [
  { id: 'cmd-cache-batch', label: 'Cache & Batch Calculator', href: '/tools/cache-batch-calculator', description: 'Quantify prompt cache and batch API discounts' },
  { id: 'cmd-embeddings', label: 'Embeddings Cost Calculator', href: '/tools/embeddings-calculator', description: 'Indexing, re-indexing & query cost math' },
  { id: 'cmd-image-cost', label: 'Image Cost Calculator', href: '/tools/image-cost-calculator', description: 'Per-image, MP & image-token billing tiers' },
  { id: 'cmd-video-cost', label: 'Video Cost Calculator', href: '/tools/video-cost-calculator', description: 'Per-second & resolution video generation spend' },
  { id: 'cmd-audio-cost', label: 'Audio & Voice Calculator', href: '/tools/audio-voice-calculator', description: 'STT, TTS, music & realtime audio pricing' },
  { id: 'cmd-fine-tuning', label: 'Fine-Tuning Calculator', href: '/tools/fine-tuning-calculator', description: 'Training + hosting/inference break-even' },
  { id: 'cmd-self-hosting', label: 'Self-Hosting Calculator', href: '/tools/self-hosting-calculator', description: 'GPU instance break-even vs metered APIs' },
  { id: 'cmd-agent-rag', label: 'Agent & RAG Calculator', href: '/tools/agent-rag-calculator', description: 'Multi-step retrieval & agent loop spend' },
  { id: 'cmd-rate-limit', label: 'Rate Limit Calculator', href: '/tools/rate-limit-calculator', description: 'RPM / TPM capacity planning & burst headroom' },
  { id: 'cmd-budget-margin', label: 'Budget & Margin Calculator', href: '/tools/budget-margin-calculator', description: 'Unit economics & gross margin targets' },
  { id: 'cmd-subscriptions', label: 'AI Subscriptions', href: '/pricing/ai-subscriptions', description: 'Compare flat-rate consumer & pro plans' },
  { id: 'cmd-public-home', label: 'Public Homepage', href: '/', description: 'Return to editorial PromptBill homepage' },
];

export { BarChart3, Clock, FlaskConical };

function normalizePath(p: string): string {
  const clean = (p || '/').split('?')[0].split('#')[0];
  if (clean.length > 1 && clean.endsWith('/')) return clean.slice(0, -1);
  return clean || '/';
}

/**
 * Returns the single most specific nav item href matching `currentPath`
 * (longest-prefix wins so `/pricing/price-history` never highlights `/pricing`).
 */
export function resolveActiveNavHref(currentPath: string, navGroups: readonly AppNavGroup[]): string | null {
  const path = normalizePath(currentPath);
  const allHrefs = navGroups.flatMap((g) => g.items.map((i) => normalizePath(i.href)));
  let best: string | null = null;
  for (const href of allHrefs) {
    const exact = path === href;
    const prefix = href !== '/' && path.startsWith(`${href}/`);
    if (exact || prefix) {
      if (best === null || href.length > best.length) {
        best = href;
      }
    }
  }
  return best;
}

export function isNavItemActive(currentPath: string, href: string, allGroups: readonly AppNavGroup[]): boolean {
  const active = resolveActiveNavHref(currentPath, allGroups);
  return active !== null && active === normalizePath(href);
}

export interface AppBreadcrumb {
  label: string;
  href?: string;
}

const ROUTE_BREADCRUMB_PARENTS: Record<string, { label: string; href?: string }> = {
  '/dashboard': { label: 'Workspace' },
  '/workloads': { label: 'Workspace', href: '/dashboard' },
  '/watchlist': { label: 'Workspace', href: '/dashboard' },
  '/alerts': { label: 'Workspace', href: '/dashboard' },
  '/pricing/price-history': { label: 'API Pricing', href: '/pricing' },
  '/pricing/cheapest-models': { label: 'API Pricing', href: '/pricing' },
  '/pricing/ai-subscriptions': { label: 'API Pricing', href: '/pricing' },
  '/pricing/image-models': { label: 'API Pricing', href: '/pricing' },
  '/pricing/video-models': { label: 'API Pricing', href: '/pricing' },
};

function formatSlugLabel(segment: string): string {
  return decodeURIComponent(segment)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Resolves concise route-aware breadcrumbs for any verified PromptBill route.
 * Always roots at Public Home (`/`) so users have a predictable escape path.
 */
export function resolveAppBreadcrumbs(
  currentPath: string,
  navGroups: readonly AppNavGroup[] = APP_NAV_GROUPS,
): AppBreadcrumb[] {
  const path = normalizePath(currentPath);
  if (path === '/') return [{ label: 'Home' }];

  const crumbs: AppBreadcrumb[] = [{ label: 'Home', href: '/' }];
  const exactNav = navGroups
    .flatMap((g) => g.items)
    .find((item) => normalizePath(item.href) === path);
  const exactExtra = APP_EXTRA_COMMAND_ITEMS.find((item) => normalizePath(item.href) === path);

  const explicitParent = ROUTE_BREADCRUMB_PARENTS[path];
  if (explicitParent) {
    crumbs.push(explicitParent);
    crumbs.push({ label: exactNav?.label ?? exactExtra?.label ?? formatSlugLabel(path.split('/').pop() ?? '') });
    return crumbs;
  }

  if (path.startsWith('/tools/')) {
    crumbs.push({ label: 'All Tools', href: '/tools' });
    crumbs.push({ label: exactNav?.label ?? exactExtra?.label ?? formatSlugLabel(path.slice('/tools/'.length)) });
    return crumbs;
  }

  if (path.startsWith('/models/')) {
    crumbs.push({ label: 'AI Models', href: '/models' });
    crumbs.push({ label: formatSlugLabel(path.slice('/models/'.length)) });
    return crumbs;
  }

  if (path.startsWith('/providers/')) {
    crumbs.push({ label: 'AI Models', href: '/models' });
    crumbs.push({ label: exactNav?.label ?? formatSlugLabel(path.slice('/providers/'.length)) });
    return crumbs;
  }

  if (exactNav) {
    crumbs.push({ label: exactNav.label });
    return crumbs;
  }

  const inventoryMatch = PROMPTBILL_ROUTE_INVENTORY.find((r) => !r.dynamic && normalizePath(r.path) === path);
  if (inventoryMatch) {
    crumbs.push({ label: inventoryMatch.label });
    return crumbs;
  }

  const tail = path.split('/').filter(Boolean).pop() ?? 'Workspace';
  crumbs.push({ label: formatSlugLabel(tail) });
  return crumbs;
}
