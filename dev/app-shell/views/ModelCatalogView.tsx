import React, { useMemo, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, Scale } from 'lucide-react';
import { formatCurrency } from '@/lib/pricingEngine';
import {
  Badge,
  Button,
  Card,
  DataTableContainer,
  EmptyState,
  FilterBar,
  FilterChip,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/design-system';
import type { CatalogModelRow } from '../types';

type SortKey = 'score' | 'blended3to1' | 'inputPer1M' | 'outputPer1M' | 'tokensPerSec' | 'name';
type ChipFilter = 'all' | 'open' | 'reasoning' | 'budget' | 'verified';

const PAGE_SIZE = 15;

export interface ModelCatalogViewProps {
  rows: CatalogModelRow[];
  widthMode: 'standard' | 'wide';
  onToggleWidthMode: () => void;
  onCompareSelected: (slugs: string[]) => void;
  onOpenModelInCalculator: (slug: string) => void;
}

function fmtPrice(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

export function ModelCatalogView({
  rows,
  widthMode,
  onToggleWidthMode,
  onCompareSelected,
  onOpenModelInCalculator,
}: ModelCatalogViewProps) {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('all');
  const [chip, setChip] = useState<ChipFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);

  const providerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) map.set(r.providerSlug, r.provider);
    return [
      { value: 'all', label: 'All providers' },
      ...[...map.entries()]
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (provider !== 'all' && r.providerSlug !== provider) return false;
        if (chip === 'open' && !r.openWeights) return false;
        if (chip === 'reasoning' && !r.reasoning) return false;
        if (chip === 'budget' && (r.blended3to1 === null || r.blended3to1 > 1.0)) return false;
        if (chip === 'verified' && r.evidenceStatus !== 'Verified') return false;
        if (q) {
          const hit =
            r.name.toLowerCase().includes(q) ||
            r.provider.toLowerCase().includes(q) ||
            r.slug.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'name') {
          return sortDir === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
        }
        const av = a[sortKey];
        const bv = b[sortKey];
        if (av === null && bv === null) return a.name.localeCompare(b.name);
        if (av === null) return 1;
        if (bv === null) return -1;
        return sortDir === 'asc' ? av - bv : bv - av;
      });
  }, [rows, query, provider, chip, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'blended3to1' || key === 'inputPer1M' || key === 'outputPer1M' || key === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const toggleSelect = (slug: string, checked: boolean) => {
    setSelectedSlugs((prev) => {
      if (checked) {
        if (prev.includes(slug) || prev.length >= 4) return prev;
        return [...prev, slug];
      }
      return prev.filter((s) => s !== slug);
    });
  };

  const clearFilters = () => {
    setQuery('');
    setProvider('all');
    setChip('all');
    setSortKey('score');
    setSortDir('desc');
    setPage(1);
  };

  const selectedModels = useMemo(
    () => selectedSlugs.map((slug) => rows.find((r) => r.slug === slug)).filter((r): r is CatalogModelRow => Boolean(r)),
    [selectedSlugs, rows],
  );

  return (
    <div className="space-y-5">
      <div
        className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: 'var(--pb-border)' }}
      >
        <div className="min-w-0 space-y-1">
          <span className="pb-eyebrow">Intelligence Catalog</span>
          <h1 className="pb-h2 text-[1.45rem] sm:text-[1.75rem]">AI Models</h1>
          <p className="text-[14px]" style={{ color: 'var(--pb-ink-muted)' }}>
            Analytical table of {rows.length} active text models with sortable rates, context windows, and evidence status.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="hidden xl:inline-flex">
            <Button variant="secondary" size="sm" onClick={onToggleWidthMode}>
              {widthMode === 'wide' ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
              {widthMode === 'wide' ? 'Standard' : 'Wide Table'}
            </Button>
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={clearFilters}
            disabled={!query && provider === 'all' && chip === 'all'}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={selectedSlugs.length === 0}
            onClick={() => onCompareSelected(selectedSlugs)}
          >
            <Scale size={14} aria-hidden="true" />
            Compare ({selectedSlugs.length})
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <Card padding="md" className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px] md:items-end">
          <SearchInput
            label="Filter models"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            onClear={() => {
              setQuery('');
              setPage(1);
            }}
            placeholder="Filter by model name, provider, or slug..."
          />
          <Select
            label="Provider"
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              setPage(1);
            }}
            options={providerOptions}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <FilterBar>
            <FilterChip active={chip === 'all'} onClick={() => { setChip('all'); setPage(1); }}>
              All active
            </FilterChip>
            <FilterChip active={chip === 'open'} onClick={() => { setChip('open'); setPage(1); }}>
              Open weights
            </FilterChip>
            <FilterChip active={chip === 'reasoning'} onClick={() => { setChip('reasoning'); setPage(1); }}>
              Reasoning
            </FilterChip>
            <FilterChip active={chip === 'budget'} onClick={() => { setChip('budget'); setPage(1); }}>
              Budget &le; $1.00
            </FilterChip>
            <FilterChip active={chip === 'verified'} onClick={() => { setChip('verified'); setPage(1); }}>
              Verified only
            </FilterChip>
          </FilterBar>
          <span className="pb-mono text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
            {filtered.length} matching
          </span>
        </div>
      </Card>

      {/* Selected models strip */}
      {selectedModels.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
          style={{
            backgroundColor: 'var(--pb-accent-soft)',
            border: '1px solid var(--pb-accent-border)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-semibold" style={{ color: 'var(--pb-accent-text)' }}>
              Selected ({selectedModels.length}/4):
            </span>
            {selectedModels.map((m) => (
              <Badge key={m.slug} variant="accent">
                {m.name}
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelectedSlugs([])}>
              Clear
            </Button>
            <Button variant="primary" size="sm" onClick={() => onCompareSelected(selectedSlugs)}>
              Open in /compare
            </Button>
          </div>
        </div>
      )}

      {/* Analytical Table */}
      {pageRows.length === 0 ? (
        <EmptyState
          title="No matching models"
          description="Try broadening your search query, switching provider, or clearing the active filter chip."
          action={<Button variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <div className="space-y-4">
          <DataTableContainer label="Sortable AI model pricing and quality catalog">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell className="w-10">
                    <span className="sr-only">Select</span>
                  </TableHeaderCell>
                  <TableHeaderCell
                    sortDirection={sortKey === 'name' ? sortDir : 'none'}
                    onSort={() => handleSort('name')}
                  >
                    Model
                  </TableHeaderCell>
                  <TableHeaderCell
                    align="right"
                    sortDirection={sortKey === 'score' ? sortDir : 'none'}
                    onSort={() => handleSort('score')}
                  >
                    Score
                  </TableHeaderCell>
                  <TableHeaderCell className="hidden xl:table-cell">Context</TableHeaderCell>
                  <TableHeaderCell
                    align="right"
                    className="hidden md:table-cell"
                    sortDirection={sortKey === 'inputPer1M' ? sortDir : 'none'}
                    onSort={() => handleSort('inputPer1M')}
                  >
                    Input / 1M
                  </TableHeaderCell>
                  <TableHeaderCell
                    align="right"
                    className="hidden md:table-cell"
                    sortDirection={sortKey === 'outputPer1M' ? sortDir : 'none'}
                    onSort={() => handleSort('outputPer1M')}
                  >
                    Output / 1M
                  </TableHeaderCell>
                  <TableHeaderCell
                    align="right"
                    sortDirection={sortKey === 'blended3to1' ? sortDir : 'none'}
                    onSort={() => handleSort('blended3to1')}
                  >
                    Blended 3:1
                  </TableHeaderCell>
                  <TableHeaderCell
                    align="right"
                    className="hidden lg:table-cell"
                    sortDirection={sortKey === 'tokensPerSec' ? sortDir : 'none'}
                    onSort={() => handleSort('tokensPerSec')}
                  >
                    Speed
                  </TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">Evidence</TableHeaderCell>
                  <TableHeaderCell align="right" className="hidden sm:table-cell">
                    Calc
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((row) => {
                  const checked = selectedSlugs.includes(row.slug);
                  const disabledCheck = !checked && selectedSlugs.length >= 4;
                  const evStatus =
                    row.evidenceStatus === 'Verified'
                      ? 'verified'
                      : row.evidenceStatus === 'Estimated'
                        ? 'estimated'
                        : 'unavailable';
                  return (
                    <TableRow key={row.slug}>
                      <TableCell>
                        <input
                          type="checkbox"
                          className="pb-checkbox"
                          aria-label={`Select ${row.name} for comparison`}
                          checked={checked}
                          disabled={disabledCheck}
                          onChange={(e) => toggleSelect(row.slug, e.target.checked)}
                        />
                      </TableCell>
                      <TableCell className="max-w-[145px] min-[380px]:max-w-[185px] sm:max-w-none">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold sm:inline-flex"
                            style={{
                              backgroundColor: 'var(--pb-logo-chip-bg)',
                              border: '1px solid var(--pb-border)',
                              color: '#111113',
                            }}
                            aria-hidden="true"
                          >
                            {row.provider.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold" style={{ color: 'var(--pb-ink)' }}>
                              {row.name}
                            </p>
                            <p className="truncate text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                              {row.provider}
                              {row.openWeights ? ' · Open' : ''}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell align="right" className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {row.score !== null ? row.score.toFixed(1) : '—'}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell pb-mono text-[12px]">
                        {row.contextWindow ?? '—'}
                      </TableCell>
                      <TableCell align="right" className="hidden md:table-cell pb-mono">
                        {fmtPrice(row.inputPer1M)}
                      </TableCell>
                      <TableCell align="right" className="hidden md:table-cell pb-mono">
                        {fmtPrice(row.outputPer1M)}
                      </TableCell>
                      <TableCell align="right" className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {fmtPrice(row.blended3to1)}
                      </TableCell>
                      <TableCell align="right" className="hidden lg:table-cell pb-mono text-[12px]">
                        {row.tokensPerSec !== null ? `${Math.round(row.tokensPerSec)} t/s` : '—'}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <StatusBadge status={evStatus} />
                      </TableCell>
                      <TableCell align="right" className="hidden sm:table-cell">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenModelInCalculator(row.slug)}
                        >
                          Estimate
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </DataTableContainer>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            summary={`Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} of ${filtered.length} models`}
          />
        </div>
      )}
    </div>
  );
}
