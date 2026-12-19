import { NextResponse } from 'next/server';
import historyModels from '../../../../public/data/worker-history.json';
import type { HistoryModel } from '../../../lib/openrouterHistory';
import {
  assertPlainHistoryMap,
  fetchOpenRouterLiveModels,
  mergeLiveWithStoredHistory,
  REDIS_HISTORY_KEY,
  safeJsonParse,
  toModelHistoryRecords,
  trimModelHistoryRecords,
  trimStoredHistoryMap,
  type StoredModelHistory,
} from '../../../lib/openrouterHistory';

export const dynamic = 'force-dynamic';

export async function GET() {
  const todayIso = new Date().toISOString().slice(0, 10);
  let stored: Record<string, StoredModelHistory> = {};

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.KV_REST_API_READ_ONLY_TOKEN;

  if (url && token) {
    try {
      // ~5.9MB payload: must stay `no-store` (never Data-Cache eligible,
      // Next.js rejects items >2MB). Trimmed immediately to bound memory.
      const res = await fetch(`${url}/get/${encodeURIComponent(REDIS_HISTORY_KEY)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: string | null };
        if (data.result) {
          // One clean parse (+ legacy double-encode unwrap); corrupted or
          // character-indexed payloads reset to {} instead of being merged.
          stored = trimStoredHistoryMap(assertPlainHistoryMap(safeJsonParse(data.result)));
        }
      }
    } catch {
      // Fall back to live OpenRouter + catalog merge
    }
  }

  try {
    const liveModels = await fetchOpenRouterLiveModels();
    const { updatedMap } = mergeLiveWithStoredHistory(stored, liveModels, todayIso);
    const series = trimModelHistoryRecords(
      toModelHistoryRecords(updatedMap, historyModels as HistoryModel[])
    );
    return NextResponse.json({ ok: true, series, updatedAt: todayIso });
  } catch {
    const series = trimModelHistoryRecords(
      toModelHistoryRecords(stored, historyModels as HistoryModel[])
    );
    return NextResponse.json({ ok: true, series, updatedAt: todayIso });
  }
}
