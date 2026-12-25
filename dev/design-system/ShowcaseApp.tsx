import React, { useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Bookmark,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Alert,
  AppShellLayout,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  ChartContainer,
  ChartLegend,
  ChartTooltipCard,
  Checkbox,
  Container,
  DashboardGrid,
  DataTableContainer,
  Dialog,
  Drawer,
  DropdownMenu,
  EmptyState,
  ErrorState,
  FilterBar,
  FilterChip,
  IconButton,
  Input,
  MetricCard,
  PB_COLORS,
  PB_ELEVATION,
  PB_RADII,
  PB_SPACING,
  PB_TYPOGRAPHY,
  PB_Z_INDEX,
  Pagination,
  Panel,
  Popover,
  RadioGroup,
  RangeSlider,
  SearchInput,
  SectionHeader,
  SegmentedControl,
  Select,
  Skeleton,
  StatGrid,
  StatusBadge,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
  ThemeToggle,
  Tooltip,
  getContrastRatio,
  useTheme,
  type AppNavGroup,
  type SortDirection,
} from '../../src/design-system';
import { PrecisionMark } from '../../src/components/home/PrecisionMark';

interface DemoRow {
  model: string;
  provider: string;
  score: number;
  input: number;
  output: number;
  blended: number;
  status: 'Verified' | 'Estimated' | 'Deprecated';
}

const DEMO_ROWS: DemoRow[] = [
  { model: 'GPT-6.2 Astra Pro', provider: 'OpenAI', score: 96.5, input: 8.0, output: 40.0, blended: 16.0, status: 'Verified' },
  { model: 'Claude Fable 5.2', provider: 'Anthropic', score: 93.2, input: 8.0, output: 40.0, blended: 16.0, status: 'Verified' },
  { model: 'GPT-6.2 Sol Pro', provider: 'OpenAI', score: 92.8, input: 2.0, output: 10.0, blended: 4.0, status: 'Verified' },
  { model: 'Gemini 4 Neon', provider: 'Google', score: 92.3, input: 3.0, output: 15.0, blended: 6.0, status: 'Estimated' },
  { model: 'DeepSeek V4.1 Flash', provider: 'DeepSeek', score: 82.4, input: 0.05, output: 0.48, blended: 0.16, status: 'Verified' },
];

const SHELL_NAV: AppNavGroup[] = [
  {
    id: 'workspace',
    heading: 'Workspace',
    items: [
      { id: 'dash', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { id: 'work', label: 'Saved Workloads', href: '/workloads', icon: FolderKanban, badge: '3' },
      { id: 'watch', label: 'Watchlist', href: '/watchlist', icon: Bookmark, badge: '8' },
      { id: 'alerts', label: 'Alerts Inbox', href: '/alerts', icon: Bell },
    ],
  },
  {
    id: 'catalog',
    heading: 'Intelligence',
    items: [
      { id: 'models', label: 'Models Directory', href: '/models', icon: Layers },
      { id: 'activity', label: 'Catalog Timeline', href: '/updates', icon: Activity },
      { id: 'settings', label: 'Preferences', href: '/dashboard', icon: Settings },
    ],
  },
];

export function ShowcaseApp() {
  const { theme } = useTheme();
  const [sectionTab, setSectionTab] = useState<'tokens' | 'components' | 'data' | 'shell'>('tokens');
  const [segment, setSegment] = useState<'official' | 'cheapest'>('official');
  const [activeFilter, setActiveFilter] = useState<'all' | 'verified' | 'budget'>('all');
  const [searchVal, setSearchVal] = useState('');
  const [selectVal, setSelectVal] = useState('openai');
  const [radioVal, setRadioVal] = useState('balanced');
  const [checkedA, setCheckedA] = useState(true);
  const [switchA, setSwitchA] = useState(true);
  const [sliderVal, setSliderVal] = useState(12.5);
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [alertVisible, setAlertVisible] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showStates, setShowStates] = useState<'normal' | 'loading' | 'empty' | 'error'>('normal');

  const dialogTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogInputRef = useRef<HTMLInputElement>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);

  const palette = theme === 'light' ? PB_COLORS.light : PB_COLORS.dark;

  const sortedRows = [...DEMO_ROWS]
    .filter((r) => {
      if (activeFilter === 'verified') return r.status === 'Verified';
      if (activeFilter === 'budget') return r.input <= 3;
      return true;
    })
    .sort((a, b) => (sortDir === 'asc' ? a.blended - b.blended : b.blended - a.blended));

  const swatches = [
    { name: 'Canvas (--pb-bg)', value: palette.bg, fg: palette.ink },
    { name: 'Surface (--pb-surface)', value: palette.surface, fg: palette.ink },
    { name: 'Subtle (--pb-surface-subtle)', value: palette.surfaceSubtle, fg: palette.ink },
    { name: 'Primary Ink (--pb-ink)', value: palette.ink, fg: palette.bg },
    { name: 'Muted Ink (--pb-ink-muted)', value: palette.inkMuted, fg: palette.surface },
    { name: 'Violet Accent (--pb-accent)', value: palette.accent, fg: palette.accentInk },
    { name: 'Verified (--pb-verified)', value: palette.verified, fg: theme === 'light' ? '#FFFFFF' : '#0B0B0E' },
    { name: 'Estimated (--pb-estimated)', value: palette.estimated, fg: theme === 'light' ? '#FFFFFF' : '#0B0B0E' },
    { name: 'Danger (--pb-danger)', value: palette.danger, fg: theme === 'light' ? '#FFFFFF' : '#0B0B0E' },
    { name: 'Info (--pb-info)', value: palette.info, fg: theme === 'light' ? '#FFFFFF' : '#0B0B0E' },
  ];

  return (
    <div data-pb-surface="showcase" data-pb-theme={theme} suppressHydrationWarning className="min-h-dvh">
      <div data-pb-inert-target="true" className="flex min-h-dvh flex-col">
        {/* Top bar */}
        <header className="pb-header">
          <Container className="flex h-full items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <PrecisionMark size={26} />
              <span className="text-[15px] font-semibold tracking-[-0.025em]" style={{ color: 'var(--pb-ink)' }}>
                PromptBill Design System
              </span>
              <Badge variant="accent">Stage 7A · Dev Only</Badge>
            </div>
            <div className="flex items-center gap-2">
              <span className="pb-mono hidden text-[11px] sm:inline" style={{ color: 'var(--pb-ink-muted)' }}>
                noindex · 127.0.0.1
              </span>
              <ThemeToggle />
            </div>
          </Container>
        </header>

        <main className="flex-1 py-8 sm:py-10">
          <Container className="space-y-8">
            <SectionHeader
              as="h1"
              eyebrow="Production Design Foundations"
              title="Stage 7A Component & Token Showcase"
              description="Interactive development-only reference derived from the approved Stage 6B homepage. Zero production routes or search indexing."
              action={
                <Tabs
                  label="Showcase sections"
                  value={sectionTab}
                  onChange={setSectionTab}
                  options={[
                    { id: 'tokens', label: 'Tokens' },
                    { id: 'components', label: 'Components' },
                    { id: 'data', label: 'Data & Charts' },
                    { id: 'shell', label: 'Stage 7B Shell' },
                  ]}
                />
              }
            />

            {sectionTab === 'tokens' && (
              <div className="space-y-8">
                {/* Color Swatches */}
                <Card padding="lg" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="pb-h3">Semantic Color Tokens ({theme} mode)</h2>
                    <span className="text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                      Toggle theme in header to verify parity & WCAG AA contrast
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {swatches.map((s) => {
                      const ratio = s.value.startsWith('#') && s.fg.startsWith('#') ? getContrastRatio(s.fg, s.value) : null;
                      return (
                        <div key={s.name} className="overflow-hidden rounded-xl" style={{ border: '1px solid var(--pb-border)' }}>
                          <div
                            className="flex h-20 items-end justify-between p-2.5"
                            style={{ backgroundColor: s.value, color: s.fg }}
                          >
                            <span className="pb-mono text-[11px] font-semibold">{s.value}</span>
                            {ratio !== null && <span className="pb-mono text-[10px]">{ratio}:1</span>}
                          </div>
                          <div className="p-2.5 text-[11px] font-medium" style={{ color: 'var(--pb-ink-secondary)', backgroundColor: 'var(--pb-surface)' }}>
                            {s.name}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>

                {/* Chart Palette */}
                <Card padding="lg" className="space-y-3">
                  <h2 className="pb-h3">Data Visualization Series Palette (6 colors)</h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {Object.entries(palette.chart)
                      .filter(([k]) => /^[1-6]$/.test(k))
                      .map(([idx, hex]) => (
                        <div key={idx} className="pb-panel flex items-center gap-2.5 p-3">
                          <span className="h-6 w-6 shrink-0 rounded-md" style={{ backgroundColor: hex }} />
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold" style={{ color: 'var(--pb-ink)' }}>Series {idx}</p>
                            <p className="pb-mono text-[10px]" style={{ color: 'var(--pb-ink-muted)' }}>{hex}</p>
                          </div>
                        </div>
                      ))}
                  </div>
                </Card>

                {/* Typography Specimens */}
                <Card padding="lg" className="space-y-5">
                  <h2 className="pb-h3">Typography Hierarchy (Inter + System Mono Tabular)</h2>
                  <div className="space-y-4 divide-y divide-[var(--pb-border-hairline)]">
                    <div className="pt-0">
                      <p className="pb-eyebrow">Eyebrow · {PB_TYPOGRAPHY.scale.eyebrow.size} / 600 / +0.08em</p>
                      <p className="pb-display mt-2">Display Headline</p>
                    </div>
                    <div className="pt-4">
                      <p className="pb-h2">Section Heading (H2 · tight tracking)</p>
                    </div>
                    <div className="pt-4">
                      <p className="pb-h3">Subsection / Card Title (H3)</p>
                      <p className="mt-1 text-[15px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
                        Body copy prioritizes comfortable measure, calm neutral contrast, and crisp legibility across warm alabaster light and obsidian dark canvases.
                      </p>
                      <p className="pb-mono mt-2 text-[14px]" style={{ color: 'var(--pb-ink)' }}>
                        Tabular numeric: $160.00 · $880.00 · 96.5 pts · 2026-12-22
                      </p>
                    </div>
                  </div>
                </Card>

                {/* Spacing, Radii, Elevation & Z-index */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card padding="lg" className="space-y-3">
                    <h2 className="pb-h3">Spacing & Radii Scales</h2>
                    <div className="space-y-2">
                      {Object.entries(PB_SPACING)
                        .filter(([k]) => ['1', '2', '3', '4', '6', '8', '12'].includes(k))
                        .map(([k, val]) => (
                          <div key={k} className="flex items-center gap-3 text-[12px]">
                            <span className="pb-mono w-10" style={{ color: 'var(--pb-ink-muted)' }}>s-{k}</span>
                            <div className="h-3 rounded" style={{ width: `calc(${val} * 2)`, backgroundColor: 'var(--pb-accent)' }} />
                            <span className="pb-mono" style={{ color: 'var(--pb-ink-secondary)' }}>{val}</span>
                          </div>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-3 pt-3">
                      {Object.entries(PB_RADII).map(([k, val]) => (
                        <div
                          key={k}
                          className="pb-mono flex h-12 w-16 items-center justify-center text-[11px]"
                          style={{
                            borderRadius: val,
                            border: '1px solid var(--pb-border-strong)',
                            backgroundColor: 'var(--pb-surface-subtle)',
                            color: 'var(--pb-ink)',
                          }}
                        >
                          {k}
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card padding="lg" className="space-y-3">
                    <h2 className="pb-h3">Elevation & Z-Index Conventions</h2>
                    <div className="grid grid-cols-3 gap-3">
                      {Object.entries(theme === 'light' ? PB_ELEVATION.light : PB_ELEVATION.dark).map(([name, shadow]) => (
                        <div
                          key={name}
                          className="flex h-16 items-center justify-center rounded-xl text-[12px] font-medium"
                          style={{
                            backgroundColor: 'var(--pb-surface)',
                            border: '1px solid var(--pb-border)',
                            boxShadow: shadow,
                            color: 'var(--pb-ink)',
                          }}
                        >
                          shadow-{name}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {Object.entries(PB_Z_INDEX).map(([k, v]) => (
                        <Badge key={k} variant="neutral">
                          <span className="pb-mono">{k}: {v}</span>
                        </Badge>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>
            )}

            {sectionTab === 'components' && (
              <div className="space-y-6">
                {/* Buttons & Badges */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card padding="lg" className="space-y-4">
                    <h2 className="pb-h3">Buttons & Icon Buttons</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="primary" leftIcon={<Sparkles size={15} aria-hidden="true" />}>Primary</Button>
                      <Button variant="secondary" rightIcon={<ArrowRight size={15} aria-hidden="true" />}>Secondary</Button>
                      <Button variant="ghost">Ghost</Button>
                      <Button variant="danger" leftIcon={<Trash2 size={15} aria-hidden="true" />}>Danger</Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="primary">Small</Button>
                      <Button size="lg" variant="secondary">Large</Button>
                      <Button loading variant="primary">Loading…</Button>
                      <Button disabled variant="secondary">Disabled</Button>
                      <IconButton label="Add item"><Plus size={16} aria-hidden="true" /></IconButton>
                      <IconButton variant="ghost" label="Search"><Search size={16} aria-hidden="true" /></IconButton>
                    </div>
                  </Card>

                  <Card padding="lg" className="space-y-4">
                    <h2 className="pb-h3">Badges, Status Indicators & Navigation</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status="Verified" />
                      <StatusBadge status="Estimated" />
                      <StatusBadge status="Deprecated" />
                      <StatusBadge status="Unavailable" />
                      <Badge variant="info">Info</Badge>
                      <Badge variant="accent">Frontier</Badge>
                    </div>
                    <Breadcrumbs
                      items={[
                        { label: 'Home', href: '/' },
                        { label: 'Design System', href: '/design-system' },
                        { label: 'Components' },
                      ]}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <DropdownMenu
                        label="Dropdown Menu"
                        items={[
                          { label: 'Export CSV', description: 'Download current projection', onSelect: () => {} },
                          { label: 'Share URL', description: 'Versioned v=1 link', onSelect: () => {} },
                          { label: 'Delete snapshot', description: 'Disabled example', disabled: true },
                        ]}
                      />
                      <Popover triggerLabel="Open Popover">
                        <p className="text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>Canonical Provenance</p>
                        <p className="mt-1 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                          All calculations stay consistent across UI, calculators, and comparisons.
                        </p>
                      </Popover>
                      <Tooltip content="Press Escape or blur to dismiss tooltip">
                        <Button size="sm" variant="ghost">Hover / Focus Tooltip</Button>
                      </Tooltip>
                    </div>
                  </Card>
                </div>

                {/* Form Controls */}
                <Card padding="lg" className="space-y-5">
                  <h2 className="pb-h3">Form Controls & Interactive Filters</h2>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    <Input label="Workspace label" placeholder="Production RAG pipeline" hint="Stored locally in browser." />
                    <Input label="Invalid example" defaultValue="-50" error="Must be a non-negative token count." />
                    <Select
                      label="Provider"
                      value={selectVal}
                      onChange={(e) => setSelectVal(e.target.value)}
                      options={[
                        { value: 'openai', label: 'OpenAI Official API' },
                        { value: 'anthropic', label: 'Anthropic Official API' },
                        { value: 'google', label: 'Google Gemini API' },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    <div className="space-y-3">
                      <SearchInput value={searchVal} onChange={(e) => setSearchVal(e.target.value)} onClear={() => setSearchVal('')} placeholder="Search models…" />
                      <RangeSlider
                        label="Monthly input tokens"
                        value={sliderVal}
                        min={0.5}
                        max={50}
                        step={0.5}
                        valueLabel={`${sliderVal.toFixed(1)}M`}
                        onChange={setSliderVal}
                      />
                    </div>
                    <div className="space-y-3">
                      <Checkbox checked={checkedA} onChange={(e) => setCheckedA(e.target.checked)} label="Include batch discounts" description="Applies documented tier discounts only." />
                      <Switch checked={switchA} onChange={setSwitchA} label="Show frontier line" description="Render Pareto curve on scatter plots." />
                    </div>
                    <RadioGroup
                      name="endpoint-pref"
                      legend="Default routing priority"
                      value={radioVal}
                      onChange={setRadioVal}
                      options={[
                        { value: 'balanced', label: 'Balanced quality / cost' },
                        { value: 'cheapest', label: 'Lowest verified rate' },
                      ]}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2" style={{ borderTop: '1px solid var(--pb-border-hairline)' }}>
                    <SegmentedControl
                      label="Endpoint pricing mode"
                      size="sm"
                      value={segment}
                      onChange={setSegment}
                      options={[
                        { id: 'official', label: 'Official API' },
                        { id: 'cheapest', label: 'Cheapest host' },
                      ]}
                    />
                    <FilterBar label="Table filters">
                      <FilterChip active={activeFilter === 'all'} onClick={() => setActiveFilter('all')}>All</FilterChip>
                      <FilterChip active={activeFilter === 'verified'} onClick={() => setActiveFilter('verified')}>Verified</FilterChip>
                      <FilterChip active={activeFilter === 'budget'} onClick={() => setActiveFilter('budget')}>≤ $3/M in</FilterChip>
                    </FilterBar>
                  </div>
                </Card>

                {/* Modals & Alerts */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card padding="lg" className="space-y-4">
                    <h2 className="pb-h3">Accessible Dialog & Drawer (Focus Trap)</h2>
                    <p className="text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
                      Opening either overlay transfers focus inside, sets background inert, traps Tab / Shift+Tab, closes on Escape, and restores focus to the trigger.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button ref={dialogTriggerRef} variant="primary" onClick={() => setDialogOpen(true)}>
                        Open Modal Dialog
                      </Button>
                      <Button ref={drawerTriggerRef} variant="secondary" onClick={() => setDrawerOpen(true)}>
                        Open Side Drawer
                      </Button>
                    </div>
                  </Card>

                  <Card padding="lg" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="pb-h3">Feedback States</h2>
                      <SegmentedControl
                        label="Feedback state preview"
                        size="sm"
                        value={showStates}
                        onChange={setShowStates}
                        options={[
                          { id: 'normal', label: 'Alerts' },
                          { id: 'loading', label: 'Loading' },
                          { id: 'empty', label: 'Empty' },
                          { id: 'error', label: 'Error' },
                        ]}
                      />
                    </div>
                    {showStates === 'normal' && (
                      <div className="space-y-2">
                        {alertVisible && (
                          <Alert variant="verified" title="Catalog verified" onDismiss={() => setAlertVisible(false)}>
                            323 models synchronized from canonical sources.
                          </Alert>
                        )}
                        <Alert variant="estimated" title="Estimated quote">
                          Unverified router endpoint rates are labeled transparently.
                        </Alert>
                      </div>
                    )}
                    {showStates === 'loading' && (
                      <div className="space-y-2.5 py-2">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-5/6" />
                      </div>
                    )}
                    {showStates === 'empty' && (
                      <EmptyState
                        title="No matching models"
                        description="Try relaxing your provider or budget filters to view active records."
                        action={<Button size="sm" variant="secondary" onClick={() => setShowStates('normal')}>Reset</Button>}
                      />
                    )}
                    {showStates === 'error' && (
                      <ErrorState
                        description="The local preview could not reach the catalog endpoint."
                        onRetry={() => setShowStates('normal')}
                      />
                    )}
                  </Card>
                </div>
              </div>
            )}

            {sectionTab === 'data' && (
              <div className="space-y-6">
                <StatGrid columns={4}>
                  <MetricCard label="Included Models" value="323" hint="Across all lifecycle statuses" />
                  <MetricCard label="Providers" value="28" hint="Canonical creator labs" />
                  <MetricCard label="Verified Endpoints" value="334" badge={{ label: 'Primary', variant: 'verified' }} />
                  <MetricCard label="Sample Estimate" value="$160.00" hint="10M monthly · Official API" badge={{ label: '3:1', variant: 'accent' }} />
                </StatGrid>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    <ChartContainer
                      title="Representative Cost Comparison (Blended 3:1 USD / 1M)"
                      subtitle="Built with ChartContainer + design-system chart palette"
                      legend={[
                        { label: 'Frontier', color: palette.chart[1] },
                        { label: 'Efficiency', color: palette.chart[2] },
                      ]}
                      footnote="Sample values mirror real Stage 6B catalog records."
                    >
                      <svg viewBox="0 0 560 200" className="h-auto w-full min-w-[300px]" role="img" aria-label="Sample bar chart of blended model prices">
                        {[0, 5, 10, 15, 20].map((tick) => {
                          const x = 150 + (tick / 20) * 380;
                          return (
                            <g key={tick}>
                              <line x1={x} x2={x} y1={16} y2={176} stroke="var(--pb-grid-line)" strokeWidth="1" />
                              <text x={x} y={192} textAnchor="middle" fontSize="11" fill="var(--pb-ink-muted)" style={{ fontFamily: 'var(--pb-font-mono)' }}>
                                ${tick}
                              </text>
                            </g>
                          );
                        })}
                        {DEMO_ROWS.map((row, idx) => {
                          const y = 26 + idx * 31;
                          const w = Math.max(4, (row.blended / 20) * 380);
                          return (
                            <g key={row.model}>
                              <text x={140} y={y + 13} textAnchor="end" fontSize="12" fill="var(--pb-ink-secondary)">
                                {row.model}
                              </text>
                              <rect x={150} y={y} width={w} height={18} rx={4} fill={row.blended >= 10 ? palette.chart[1] : palette.chart[2]} />
                              <text x={156 + w} y={y + 13} fontSize="11" fill="var(--pb-ink)" style={{ fontFamily: 'var(--pb-font-mono)' }}>
                                ${row.blended.toFixed(2)}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </ChartContainer>
                  </div>
                  <div className="flex flex-col justify-between gap-4 lg:col-span-4">
                    <ChartTooltipCard
                      title="GPT-6.2 Sol Pro"
                      rows={[
                        { label: 'Score', value: '92.8' },
                        { label: 'Input / 1M', value: '$2.00' },
                        { label: 'Output / 1M', value: '$10.00' },
                        { label: 'Blended 3:1', value: '$4.00' },
                      ]}
                    />
                    <Panel className="space-y-2">
                      <p className="text-[12px] font-semibold" style={{ color: 'var(--pb-ink)' }}>Legend Component</p>
                      <ChartLegend
                        items={[
                          { label: 'Pareto Frontier', color: palette.chart[1], shape: 'line' },
                          { label: 'Verified', color: palette.chart[2] },
                          { label: 'Estimated', color: palette.chart[4] },
                        ]}
                      />
                    </Panel>
                  </div>
                </div>

                <DataTableContainer label="Design system sample data grid">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Model</TableHeaderCell>
                        <TableHeaderCell>Provider</TableHeaderCell>
                        <TableHeaderCell className="text-right">Score</TableHeaderCell>
                        <TableHeaderCell
                          className="text-right"
                          sortDirection={sortDir}
                          onSort={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                        >
                          Blended / 1M
                        </TableHeaderCell>
                        <TableHeaderCell className="text-right">Status</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedRows.map((row) => (
                        <TableRow key={row.model}>
                          <TableCell className="font-semibold" style={{ color: 'var(--pb-ink)' }}>{row.model}</TableCell>
                          <TableCell>{row.provider}</TableCell>
                          <TableCell className="pb-mono text-right">{row.score.toFixed(1)}</TableCell>
                          <TableCell className="pb-mono text-right font-semibold" style={{ color: 'var(--pb-ink)' }}>${row.blended.toFixed(2)}</TableCell>
                          <TableCell className="text-right"><StatusBadge status={row.status} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </DataTableContainer>

                <Pagination page={page} totalPages={3} onPageChange={setPage} />
              </div>
            )}

            {sectionTab === 'shell' && (
              <div className="overflow-hidden rounded-2xl" style={{ border: '1px solid var(--pb-border-strong)' }}>
                <AppShellLayout
                  currentPath="/workloads"
                  navGroups={SHELL_NAV}
                  breadcrumbs={[{ label: 'Workspace', href: '/dashboard' }, { label: 'Saved Workloads' }]}
                  pageTitle="Saved Workloads (Stage 7B Shell Preview)"
                  pageSubtitle="Collapsible sidebar, sticky header, breadcrumbs, and mobile focus-trapped drawer."
                  pageActions={<Button size="sm" variant="primary" leftIcon={<Plus size={14} aria-hidden="true" />}>New workload</Button>}
                  onOpenSearch={() => setDialogOpen(true)}
                  brandSlot={
                    <span className="flex items-center gap-2">
                      <PrecisionMark size={22} />
                      <span className="text-[14px] font-semibold" style={{ color: 'var(--pb-ink)' }}>PromptBill</span>
                    </span>
                  }
                >
                  <DashboardGrid columns={3}>
                    <MetricCard label="Active Workloads" value="3" hint="Browser-local storage" />
                    <MetricCard label="Watched Models" value="8" hint="Price revision tracking" />
                    <MetricCard label="Projected 30-day" value="$184.20" badge={{ label: 'Verified', variant: 'verified' }} />
                  </DashboardGrid>
                  <Card padding="md">
                    <p className="text-[13px]" style={{ color: 'var(--pb-ink-secondary)' }}>
                      This preview demonstrates the Stage 7B workspace architecture without altering any existing secondary route.
                    </p>
                  </Card>
                </AppShellLayout>
              </div>
            )}
          </Container>
        </main>
      </div>

      {/* Modal Dialog Demo */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        ariaLabel="Sample modal dialog"
        initialFocusRef={dialogInputRef}
        returnFocusRef={dialogTriggerRef}
      >
        <div className="flex items-center justify-between p-5" style={{ borderBottom: '1px solid var(--pb-border)' }}>
          <h2 className="pb-h3">Accessible Modal Dialog</h2>
          <IconButton label="Close modal" onClick={() => setDialogOpen(false)}>
            <X size={16} aria-hidden="true" />
          </IconButton>
        </div>
        <div className="space-y-4 p-5">
          <Input ref={dialogInputRef} label="Quick search inside dialog" placeholder="Focus lands here automatically…" />
          <p className="text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
            Background elements are marked <code>inert</code> and <code>aria-hidden</code> while this modal is open.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setDialogOpen(false)}>Confirm</Button>
          </div>
        </div>
      </Dialog>

      {/* Side Drawer Demo */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        ariaLabel="Sample side drawer"
        side="right"
        initialFocusRef={drawerCloseRef}
        returnFocusRef={drawerTriggerRef}
      >
        <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid var(--pb-border)' }}>
          <h2 className="pb-h3">Accessible Side Drawer</h2>
          <IconButton ref={drawerCloseRef} label="Close drawer" onClick={() => setDrawerOpen(false)}>
            <X size={16} aria-hidden="true" />
          </IconButton>
        </div>
        <div className="mt-4 space-y-3">
          <p className="text-[13px]" style={{ color: 'var(--pb-ink-secondary)' }}>
            Press Tab and Shift+Tab repeatedly — focus cycles cleanly inside this drawer and restores to the trigger button on Escape.
          </p>
          <Button variant="secondary" className="w-full" onClick={() => setDrawerOpen(false)}>Action 1</Button>
          <Button variant="primary" className="w-full" onClick={() => setDrawerOpen(false)}>Done</Button>
        </div>
      </Drawer>
    </div>
  );
}
