export type CalculatorId = 'cache-batch' | 'budget-margin' | 'agent-rag' | 'rate-limit';

export interface CalculatorRouteInfo {
  id: CalculatorId;
  path: string;
  shortLabel: string;
  title: string;
}

export const CALCULATOR_ROUTES: readonly CalculatorRouteInfo[] = [
  {
    id: 'cache-batch',
    path: '/tools/cache-batch-calculator',
    shortLabel: 'Cache & Batch',
    title: 'Prompt Cache, Batch API & Context-Fit Calculator',
  },
  {
    id: 'budget-margin',
    path: '/tools/budget-margin-calculator',
    shortLabel: 'Budget & Margin',
    title: 'AI Budget, Break-Even & SaaS Margin Calculator',
  },
  {
    id: 'agent-rag',
    path: '/tools/agent-rag-calculator',
    shortLabel: 'Agent & RAG',
    title: 'Agent, Chatbot & RAG Workflow Cost Calculator',
  },
  {
    id: 'rate-limit',
    path: '/tools/rate-limit-calculator',
    shortLabel: 'Rate Limits',
    title: 'LLM Rate-Limit, Throughput & Concurrency Calculator',
  },
] as const;

export type NumericParamRule = {
  type: 'number';
  param: string;
  min?: number;
  max?: number;
  integer?: boolean;
  nullable?: boolean;
};

export type BooleanParamRule = {
  type: 'boolean';
  param: string;
};

export type EnumParamRule<V extends string = string> = {
  type: 'enum';
  param: string;
  allowed: readonly V[];
};

export type ParamRule = NumericParamRule | BooleanParamRule | EnumParamRule;

export type ParamSchema<T extends object> = {
  [K in keyof T]?: ParamRule;
};

const SAFE_SLUG_PATTERN = /^[a-zA-Z0-9._/-]{1,120}$/;

export function sanitizeModelSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !SAFE_SLUG_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function buildCrossToolUrl(targetPath: string, modelSlug: string | null | undefined): string {
  const safeSlug = sanitizeModelSlug(modelSlug);
  if (!safeSlug) return targetPath;
  const params = new URLSearchParams();
  params.set('model', safeSlug);
  return `${targetPath}?${params.toString()}`;
}

export function buildCalculatorShareUrl<T extends object>(
  origin: string,
  pathname: string,
  modelSlug: string | null | undefined,
  inputs: T,
  schema: ParamSchema<T>,
): string {
  const params = new URLSearchParams();
  const safeSlug = sanitizeModelSlug(modelSlug);
  if (safeSlug) {
    params.set('model', safeSlug);
  }

  for (const key of Object.keys(schema) as Array<keyof T>) {
    const rule = schema[key];
    if (!rule) continue;
    const value = inputs[key];

    if (rule.type === 'number') {
      if (value === null || value === undefined) {
        if (rule.nullable) {
          params.set(rule.param, 'none');
        }
        continue;
      }
      if (typeof value === 'number' && Number.isFinite(value)) {
        params.set(rule.param, String(value));
      }
    } else if (rule.type === 'boolean') {
      if (typeof value === 'boolean') {
        params.set(rule.param, value ? '1' : '0');
      }
    } else if (rule.type === 'enum') {
      if (typeof value === 'string' && rule.allowed.includes(value)) {
        params.set(rule.param, value);
      }
    }
  }

  const query = params.toString();
  const base = origin ? `${origin.replace(/\/+$/, '')}${pathname}` : pathname;
  return query ? `${base}?${query}` : base;
}

export function parseCalculatorParams<T extends object>(
  search: string,
  schema: ParamSchema<T>,
  defaults: T,
): { modelSlug: string | null; inputs: T; hasInputParams: boolean } {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const modelSlug = sanitizeModelSlug(params.get('model'));
  const result: T = { ...defaults };
  let hasInputParams = false;

  for (const key of Object.keys(schema) as Array<keyof T>) {
    const rule = schema[key];
    if (!rule) continue;
    const raw = params.get(rule.param);
    if (raw === null) continue;

    if (rule.type === 'number') {
      const trimmed = raw.trim().toLowerCase();
      if (rule.nullable && (trimmed === '' || trimmed === 'none' || trimmed === 'null')) {
        (result as Record<string, unknown>)[key as string] = null;
        hasInputParams = true;
        continue;
      }
      if (trimmed === '') continue;
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) continue;
      let val = rule.integer ? Math.round(parsed) : parsed;
      if (rule.min !== undefined) val = Math.max(rule.min, val);
      if (rule.max !== undefined) val = Math.min(rule.max, val);
      (result as Record<string, unknown>)[key as string] = val;
      hasInputParams = true;
    } else if (rule.type === 'boolean') {
      const trimmed = raw.trim().toLowerCase();
      if (trimmed === '1' || trimmed === 'true') {
        (result as Record<string, unknown>)[key as string] = true;
        hasInputParams = true;
      } else if (trimmed === '0' || trimmed === 'false') {
        (result as Record<string, unknown>)[key as string] = false;
        hasInputParams = true;
      }
    } else if (rule.type === 'enum') {
      if (rule.allowed.includes(raw)) {
        (result as Record<string, unknown>)[key as string] = raw;
        hasInputParams = true;
      }
    }
  }

  return { modelSlug, inputs: result, hasInputParams };
}

export interface ExportRow {
  label: string;
  value: string | number | boolean | null;
  unit?: string;
  note?: string;
}

export interface CalculatorExportPayload {
  toolId: CalculatorId;
  toolTitle: string;
  exportedAt: string;
  shareUrl: string;
  model: {
    name: string;
    slug?: string | null;
    provider: string;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    contextWindow?: string | number | null;
  } | null;
  assumptions: ExportRow[];
  results: ExportRow[];
  sourceNote: string;
}

export function buildCalculatorExportJson(payload: CalculatorExportPayload): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      toolId: payload.toolId,
      toolTitle: payload.toolTitle,
      exportedAt: payload.exportedAt,
      shareUrl: payload.shareUrl,
      sourceNote: payload.sourceNote,
      model: payload.model,
      assumptions: payload.assumptions,
      results: payload.results,
    },
    null,
    2,
  );
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCalculatorExportCsv(payload: CalculatorExportPayload): string {
  const lines: string[] = ['Section,Metric,Value,Unit,Note'];

  const pushRow = (section: string, metric: string, value: string | number | boolean | null | undefined, unit = '', note = '') => {
    lines.push(
      [section, metric, value, unit, note].map(escapeCsvCell).join(','),
    );
  };

  pushRow('Metadata', 'Tool', payload.toolTitle);
  pushRow('Metadata', 'Exported At (UTC)', payload.exportedAt);
  pushRow('Metadata', 'Share URL', payload.shareUrl);
  pushRow('Metadata', 'Source Note', payload.sourceNote);

  if (payload.model) {
    pushRow('Model', 'Name', payload.model.name);
    pushRow('Model', 'Slug', payload.model.slug);
    pushRow('Model', 'Provider', payload.model.provider);
    if (payload.model.inputPer1M !== undefined) {
      pushRow('Model', 'Input Price', payload.model.inputPer1M ?? 'N/A', 'USD / 1M tokens');
    }
    if (payload.model.outputPer1M !== undefined) {
      pushRow('Model', 'Output Price', payload.model.outputPer1M ?? 'N/A', 'USD / 1M tokens');
    }
    if (payload.model.contextWindow !== undefined) {
      pushRow('Model', 'Context Window', payload.model.contextWindow ?? 'N/A', 'tokens');
    }
  }

  for (const row of payload.assumptions) {
    pushRow('Assumption', row.label, row.value ?? 'N/A', row.unit ?? '', row.note ?? '');
  }

  for (const row of payload.results) {
    pushRow('Result', row.label, row.value ?? 'N/A', row.unit ?? '', row.note ?? '');
  }

  return `${lines.join('\n')}\n`;
}

export function buildExportFilename(toolId: CalculatorId, modelSlug: string | null | undefined, ext: 'json' | 'csv'): string {
  const safeSlug = sanitizeModelSlug(modelSlug)?.replace(/[^a-zA-Z0-9_-]/g, '-') ?? 'scenario';
  return `promptbill-${toolId}-${safeSlug}.${ext}`;
}
